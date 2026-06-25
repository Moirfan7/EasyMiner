const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, exec } = require('child_process');
const AdmZip = require('adm-zip');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = 3001;
const XMRIG_VERSION = '6.21.0';
const XMRIG_URL = `https://github.com/xmrig/xmrig/releases/download/v${XMRIG_VERSION}/xmrig-${XMRIG_VERSION}-msvc-win64.zip`;

// Paths
const workspaceDir = path.resolve(__dirname, '..');
const binDir = path.join(workspaceDir, 'bin');
const xmrigFolder = path.join(binDir, `xmrig-${XMRIG_VERSION}`);
const exePath = path.join(xmrigFolder, 'xmrig.exe');
const settingsPath = path.join(__dirname, 'settings.json');

// State
let minerProcess = null;
let miningStatus = 'stopped'; // 'stopped', 'downloading', 'starting', 'mining', 'error'
let hashrateHistory = [];
const maxHistoryLength = 30;
let minerLogs = [];
const maxLogLength = 200;
let currentConfig = {
  coin: 'RVN',
  wallet: '',
  threads: Math.max(1, Math.floor(os.cpus().length / 2))
};
let apiInterval = null;

// Ensure directories exist
if (!fs.existsSync(binDir)) {
  fs.mkdirSync(binDir, { recursive: true });
}

// Load settings
if (fs.existsSync(settingsPath)) {
  try {
    currentConfig = { ...currentConfig, ...JSON.parse(fs.readFileSync(settingsPath, 'utf8')) };
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
}

// Save settings helper
function saveSettings(config) {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
}

// Check if XMRig is installed
function isInstalled() {
  return fs.existsSync(exePath);
}

// Kill any stray XMRig processes on startup
function killStrayMiners() {
  return new Promise((resolve) => {
    const cmd = os.platform() === 'win32' ? 'taskkill /F /IM xmrig.exe' : 'killall -9 xmrig';
    exec(cmd, (err) => {
      // Ignore errors (e.g. process not found)
      resolve();
    });
  });
}

// Clean log lines from terminal ANSI escape sequences
function cleanLog(data) {
  return data.toString().replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '').trim();
}

function addLog(text) {
  const timestamp = new Date().toLocaleTimeString();
  const logLine = `[${timestamp}] ${text}`;
  minerLogs.push(logLine);
  if (minerLogs.length > maxLogLength) {
    minerLogs.shift();
  }
  io.emit('log', logLine);
}

// Download and Extract XMRig
async function downloadMiner(socket) {
  if (miningStatus === 'downloading') return;
  miningStatus = 'downloading';
  io.emit('status-update', { status: 'downloading' });
  addLog('Downloading mining binary from GitHub...');

  const zipPath = path.join(binDir, 'xmrig.zip');

  try {
    const response = await fetch(XMRIG_URL);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const contentLength = parseInt(response.headers.get('content-length') || '0', 10);
    const reader = response.body.getReader();
    const writer = fs.createWriteStream(zipPath);

    let receivedLength = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      writer.write(Buffer.from(value));
      receivedLength += value.length;
      if (contentLength > 0) {
        const progress = Math.round((receivedLength / contentLength) * 100);
        socket.emit('download-progress', { progress });
      }
    }
    writer.end();

    // Wait for file write completion
    await new Promise((resolve, reject) => {
      writer.on('finish', resolve);
      writer.on('error', reject);
    });

    addLog('Download complete. Extracting files...');
    socket.emit('download-progress', { progress: 100, status: 'extracting' });

    // Extract ZIP
    const zip = new AdmZip(zipPath);
    zip.extractAllTo(binDir, true);

    // Delete Zip
    fs.unlinkSync(zipPath);

    // Verify installation
    if (isInstalled()) {
      addLog('XMRig installed successfully!');
      miningStatus = 'stopped';
      io.emit('status-update', { status: 'stopped', installed: true });
    } else {
      throw new Error('Extraction failed. xmrig.exe not found at target location.');
    }
  } catch (error) {
    addLog(`Error during installation: ${error.message}`);
    miningStatus = 'error';
    io.emit('status-update', { status: 'error', error: error.message });
    if (fs.existsSync(zipPath)) {
      try { fs.unlinkSync(zipPath); } catch (_) {}
    }
  }
}

// Start mining
async function startMining(config) {
  if (minerProcess) {
    addLog('Mining process is already running.');
    return;
  }

  currentConfig = { ...currentConfig, ...config };
  saveSettings(currentConfig);

  if (!isInstalled()) {
    addLog('Error: XMRig binary is not installed.');
    miningStatus = 'error';
    io.emit('status-update', { status: 'error', error: 'Miner not installed.' });
    return;
  }

  await killStrayMiners();

  miningStatus = 'starting';
  io.emit('status-update', { status: 'starting' });
  addLog(`Starting mining process for ${currentConfig.coin}...`);
  addLog(`Wallet: ${currentConfig.wallet}`);
  addLog(`Cores allocated: ${currentConfig.threads}`);

  // Format user address for unMineable
  // Format: COIN:ADDRESS.WORKER_NAME#REFERRAL (using standard ref code to lower fee to 0.75%)
  const workerName = 'EasyMinerDesktop';
  const userParam = `${currentConfig.coin}:${currentConfig.wallet}.${workerName}#e9n5-e21s`;

  // Start API on 12345
  const args = [
    '-o', 'rx.unmineable.com:3333',
    '-o', 'rx.unmineable.com:13333',
    '-a', 'rx',
    '-k',
    '-u', userParam,
    '-t', currentConfig.threads.toString(),
    '--http-enabled',
    '--http-port=12345'
  ];

  try {
    addLog(`Running: xmrig.exe ${args.join(' ')}`);
    
    // Spawn miner in its folder so it can access config/driver files if needed
    minerProcess = spawn(exePath, args, { cwd: xmrigFolder });
    miningStatus = 'mining';
    io.emit('status-update', { status: 'mining' });

    minerProcess.stdout.on('data', (data) => {
      const line = cleanLog(data);
      if (line) addLog(line);
    });

    minerProcess.stderr.on('data', (data) => {
      const line = cleanLog(data);
      if (line) addLog(`[XMRig Error] ${line}`);
    });

    minerProcess.on('close', (code) => {
      addLog(`Mining process stopped (Exit Code: ${code})`);
      minerProcess = null;
      miningStatus = 'stopped';
      hashrateHistory = [];
      clearInterval(apiInterval);
      io.emit('status-update', { status: 'stopped' });
      io.emit('stats-update', { hashrate: 0, hashrateHistory: [], sharesAccepted: 0, sharesRejected: 0 });
    });

    // Start fetching XMRig Stats API
    let sharesAccepted = 0;
    let sharesRejected = 0;

    apiInterval = setInterval(async () => {
      try {
        const statsRes = await fetch('http://127.0.0.1:12345/1/summary');
        if (statsRes.ok) {
          const stats = await statsRes.json();
          const hashrate = Math.round(stats.hashrate.total[0] || 0); // 10-sec avg hashrate
          sharesAccepted = stats.results.shares_good || 0;
          sharesRejected = stats.results.shares_bad || 0;

          hashrateHistory.push(hashrate);
          if (hashrateHistory.length > maxHistoryLength) {
            hashrateHistory.shift();
          }

          io.emit('stats-update', {
            hashrate,
            hashrateHistory,
            sharesAccepted,
            sharesRejected,
            uptime: stats.connection.uptime || 0,
            difficulty: stats.connection.diff || 0,
            algo: stats.algo || 'rx/0'
          });
        }
      } catch (err) {
        // API might take a second to boot up
      }
    }, 2000);

  } catch (err) {
    addLog(`Failed to spawn XMRig process: ${err.message}`);
    miningStatus = 'error';
    io.emit('status-update', { status: 'error', error: err.message });
  }
}

// Stop mining
async function stopMining() {
  if (!minerProcess) return;
  addLog('Stopping miner process...');
  clearInterval(apiInterval);
  
  if (minerProcess) {
    minerProcess.kill();
  }
  await killStrayMiners();
}

// Socket communication
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  // Send init data
  socket.emit('init', {
    status: miningStatus,
    config: currentConfig,
    cpuCores: os.cpus().length,
    installed: isInstalled(),
    logs: minerLogs
  });

  socket.on('start-mining', async (config) => {
    await startMining(config);
  });

  socket.on('stop-mining', async () => {
    await stopMining();
  });

  socket.on('request-download', async () => {
    await downloadMiner(socket);
  });

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// App API endpoints (Fallback/Diagnostics)
app.get('/status', (req, res) => {
  res.json({
    status: miningStatus,
    config: currentConfig,
    cpuCores: os.cpus().length,
    installed: isInstalled()
  });
});

// Kill process on exit
process.on('SIGINT', async () => {
  await stopMining();
  process.exit();
});
process.on('SIGTERM', async () => {
  await stopMining();
  process.exit();
});

// Start listening
killStrayMiners().then(() => {
  server.listen(PORT, () => {
    console.log(`EasyMiner backend running on http://localhost:${PORT}`);
  });
});
