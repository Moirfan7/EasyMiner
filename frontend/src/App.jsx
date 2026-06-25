import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { 
  Play, 
  Square, 
  Cpu, 
  Wallet, 
  Activity, 
  Download, 
  Terminal, 
  AlertTriangle, 
  CheckCircle, 
  RefreshCw, 
  Info,
  Layers,
  Clock,
  Check
} from 'lucide-react';

const SOCKET_URL = 'http://localhost:3001';

// Validation Regex Patterns
const WALLET_REGEX = {
  ZEC: /^t[1-9A-HJ-NP-Za-km-z]{34}$/, // Zcash transparent t-address
  RVN: /^R[1-9A-HJ-NP-Za-km-z]{33}$/, // Ravencoin address starts with R
  DGB: /^(D|S)[1-9A-HJ-NP-Za-km-z]{33}$|^dgb1[a-zA-Z0-9]{38,58}$/ // DigiByte Legacy/SegWit or Bech32
};

function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState('stopped'); // stopped, downloading, starting, mining, error
  const [installed, setInstalled] = useState(false);
  const [cpuCores, setCpuCores] = useState(4);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState('');
  
  // Form Config
  const [coin, setCoin] = useState('RVN');
  const [wallet, setWallet] = useState('');
  const [threads, setThreads] = useState(2);
  
  // Realtime Stats
  const [stats, setStats] = useState({
    hashrate: 0,
    hashrateHistory: [],
    sharesAccepted: 0,
    sharesRejected: 0,
    uptime: 0,
    difficulty: 0,
    algo: 'rx/0'
  });
  
  // Logs & UI
  const [logs, setLogs] = useState([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const logsEndRef = useRef(null);

  // Initialize Socket.io Connection
  useEffect(() => {
    const newSocket = io(SOCKET_URL);
    setSocket(newSocket);

    newSocket.on('connect', () => {
      setConnected(true);
      setErrorMsg('');
    });

    newSocket.on('disconnect', () => {
      setConnected(false);
      setStatus('stopped');
    });

    newSocket.on('init', (data) => {
      setStatus(data.status);
      setInstalled(data.installed);
      setCpuCores(data.cpuCores);
      if (data.config) {
        setCoin(data.config.coin || 'RVN');
        setWallet(data.config.wallet || '');
        setThreads(data.config.threads || Math.max(1, Math.floor(data.cpuCores / 2)));
      }
      if (data.logs) {
        setLogs(data.logs);
      }
    });

    newSocket.on('status-update', (data) => {
      setStatus(data.status);
      if (data.installed !== undefined) setInstalled(data.installed);
      if (data.error) setErrorMsg(data.error);
    });

    newSocket.on('download-progress', (data) => {
      setDownloadProgress(data.progress);
      if (data.status) setDownloadStatus(data.status);
    });

    newSocket.on('log', (line) => {
      setLogs((prevLogs) => {
        const nextLogs = [...prevLogs, line];
        if (nextLogs.length > 200) nextLogs.shift();
        return nextLogs;
      });
    });

    newSocket.on('stats-update', (data) => {
      setStats((prev) => ({
        ...prev,
        ...data
      }));
    });

    return () => newSocket.disconnect();
  }, []);

  // Scroll to bottom of logs
  useEffect(() => {
    if (autoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  // Wallet address validation
  const isWalletValid = () => {
    if (!wallet) return null;
    const regex = WALLET_REGEX[coin];
    if (regex) {
      return regex.test(wallet.trim());
    }
    return wallet.length > 20; // fallback
  };

  const handleStartMining = () => {
    if (!wallet.trim()) {
      setErrorMsg('Please enter a wallet address.');
      return;
    }
    
    if (isWalletValid() === false) {
      setErrorMsg(`Invalid ${coin} Wallet Address format. Please double check.`);
      return;
    }

    setErrorMsg('');

    if (!installed) {
      setShowPermissionModal(true);
      return;
    }

    // Trigger mining
    socket.emit('start-mining', {
      coin,
      wallet: wallet.trim(),
      threads
    });
  };

  const handleStopMining = () => {
    socket.emit('stop-mining');
  };

  const handleConfirmDownload = () => {
    setShowPermissionModal(false);
    socket.emit('request-download');
  };

  const handleClearLogs = () => {
    setLogs([]);
  };

  // Uptime conversion helper (seconds to hh:mm:ss)
  const formatUptime = (seconds) => {
    if (!seconds) return '00:00:00';
    const hrs = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const mins = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  };

  // Core Slider Load Level description
  const getCoreLoadLabel = () => {
    const ratio = threads / cpuCores;
    if (ratio <= 0.25) return { text: 'Low (Safe for normal laptop usage)', class: 'low' };
    if (ratio <= 0.5) return { text: 'Medium (Optimal efficiency, runs cool)', class: 'medium' };
    if (ratio <= 0.75) return { text: 'Heavy (Loud fans, high performance)', class: 'heavy' };
    return { text: 'Extreme (Full CPU load, laptop may lag)', class: 'extreme' };
  };

  // Draw custom SVG chart for hashrate
  const renderHashrateChart = () => {
    const history = stats.hashrateHistory;
    if (!history || history.length === 0) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
          Waiting for hashrate data...
        </div>
      );
    }

    const width = 500;
    const height = 150;
    const padding = 15;
    const maxVal = Math.max(...history, 10);
    const minVal = 0;
    const valRange = maxVal - minVal;

    const points = history.map((val, idx) => {
      const x = (idx / Math.max(1, history.length - 1)) * (width - padding * 2) + padding;
      const y = height - ((val - minVal) / valRange) * (height - padding * 2) - padding;
      return { x, y, val };
    });

    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const areaPath = points.length > 0 
      ? `${linePath} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z` 
      : '';

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg">
        <defs>
          <linearGradient id="chartGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.4" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        
        {/* Grid lines */}
        <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="var(--border-color)" strokeDasharray="4 4" />
        <line x1={padding} y1={height / 2} x2={width - padding} y2={height / 2} stroke="var(--border-color)" strokeDasharray="4 4" />
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="var(--border-color)" />

        {/* Shaded Area */}
        {areaPath && <path d={areaPath} fill="url(#chartGlow)" />}

        {/* Glowing Line */}
        {linePath && (
          <path 
            d={linePath} 
            fill="none" 
            stroke="var(--primary)" 
            strokeWidth="3" 
            strokeLinecap="round" 
            strokeLinejoin="round" 
            style={{ filter: 'drop-shadow(0px 0px 4px var(--primary))' }}
          />
        )}

        {/* Current Node Pulse */}
        {points.length > 0 && (
          <circle 
            cx={points[points.length - 1].x} 
            cy={points[points.length - 1].y} 
            r="5" 
            fill="var(--primary)" 
            style={{ filter: 'drop-shadow(0px 0px 8px var(--primary))' }}
          />
        )}
      </svg>
    );
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-logo">
            <Cpu size={24} />
          </div>
          <div>
            <h1 className="brand-title">EasyMiner v1.0</h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              {connected ? '⚡ Connected to Local Backend' : '❌ Disconnected'}
            </p>
          </div>
        </div>

        <div className={`status-badge ${status}`}>
          <span className="glowing-dot"></span>
          <span>{status === 'stopped' ? 'Stopped' : status}</span>
        </div>
      </header>

      {/* Hindi Banner Info */}
      <div className="hindi-banner">
        <Info size={16} className="hindi-banner-icon" />
        <p>
          <strong>सूचना:</strong> EasyMiner background CPU mining set karta hai. Antivirus isse blocks kar sakta hai, toh is application path `d:\mining software\bin\` ko Antivirus settings me **Exclusion** (छूट) list me shamil karein.
        </p>
      </div>

      <div className="dashboard-grid">
        {/* Left Side: Configuration Card */}
        <section className="glass-card">
          <h2 className="card-title">
            <Layers size={18} color="var(--primary)" />
            Mining Settings (सेटअप)
          </h2>

          {/* Coin selection */}
          <div className="input-group">
            <label className="input-label">1. Select Digital Coin</label>
            <div className="coin-grid">
              {[
                { id: 'ZEC', name: 'Zcash', color: '#f4b73f', letter: 'Z' },
                { id: 'RVN', name: 'Ravencoin', color: '#e05a47', letter: 'R' },
                { id: 'DGB', name: 'DigiByte', color: '#0066cc', letter: 'D' }
              ].map((c) => (
                <div 
                  key={c.id} 
                  className={`coin-card ${coin === c.id ? 'selected' : ''}`}
                  onClick={() => {
                    if (status === 'stopped' || status === 'error') {
                      setCoin(c.id);
                    }
                  }}
                  style={{ pointerEvents: (status !== 'stopped' && status !== 'error') ? 'none' : 'auto' }}
                >
                  <div className="coin-icon-wrapper" style={{ borderColor: coin === c.id ? 'transparent' : 'rgba(255,255,255,0.08)' }}>
                    <span style={{ color: coin === c.id ? '#060814' : c.color }}>{c.letter}</span>
                  </div>
                  <span className="coin-name">{c.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Wallet Address Input */}
          <div className="input-group">
            <label className="input-label">2. Paste Wallet Address</label>
            <div className="input-wrapper">
              <Wallet size={16} className="input-icon" />
              <input 
                type="text" 
                className="app-input" 
                placeholder={`Enter your ${coin} Wallet Address`}
                value={wallet}
                onChange={(e) => setWallet(e.target.value)}
                disabled={status !== 'stopped' && status !== 'error'}
              />
            </div>
            
            {/* Validation Message */}
            {wallet && (
              <div className={`input-validation-msg ${isWalletValid() ? 'success' : 'error'}`}>
                {isWalletValid() ? (
                  <>
                    <CheckCircle size={12} />
                    <span>Valid address format</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={12} />
                    <span>Format looks incorrect for {coin}</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* CPU Cores Selector */}
          <div className="slider-container">
            <div className="slider-header">
              <label className="input-label">3. Core Selection (कितने CPU Core use karein)</label>
              <span className="slider-value">{threads} Cores</span>
            </div>
            
            <input 
              type="range" 
              min="1" 
              max={cpuCores} 
              className="app-slider"
              value={threads}
              onChange={(e) => setThreads(parseInt(e.target.value))}
              disabled={status !== 'stopped' && status !== 'error'}
            />

            <div className="slider-ticks">
              <span>1 Core</span>
              <span>{Math.floor(cpuCores / 2)} Cores (Recommended)</span>
              <span>{cpuCores} Max Cores</span>
            </div>

            <div className={`cores-load-desc ${getCoreLoadLabel().class}`}>
              {getCoreLoadLabel().text}
            </div>
          </div>

          {/* Action button */}
          <div style={{ marginTop: '1rem' }}>
            {status === 'stopped' || status === 'error' ? (
              <button 
                className="action-btn start" 
                onClick={handleStartMining}
                disabled={!connected || !wallet}
              >
                <Play size={18} fill="currentColor" />
                Start Mining
              </button>
            ) : (
              <button 
                className="action-btn stop" 
                onClick={handleStopMining}
              >
                {status === 'downloading' ? (
                  <>
                    <RefreshCw className="animate-spin" size={18} />
                    Downloading... (Stop)
                  </>
                ) : (
                  <>
                    <Square size={18} fill="currentColor" />
                    Stop Mining
                  </>
                )}
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="hindi-banner" style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--danger)' }}>
              <AlertTriangle size={16} className="hindi-banner-icon" />
              <p>{errorMsg}</p>
            </div>
          )}
        </section>

        {/* Right Side: Stats Dashboard & Live Chart */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Mini Stats Display */}
          <div className="stats-cards-row">
            <div className="mini-stat-card">
              <span className="mini-stat-label">Coin Mining</span>
              <span className="mini-stat-value highlight">{status === 'mining' ? coin : 'Idle'}</span>
            </div>
            
            <div className="mini-stat-card">
              <span className="mini-stat-label">Hashrate</span>
              <span className="mini-stat-value">{stats.hashrate} H/s</span>
            </div>

            <div className="mini-stat-card">
              <span className="mini-stat-label">Shares (Acc / Rej)</span>
              <span className="mini-stat-value">
                <span style={{ color: 'var(--success)' }}>{stats.sharesAccepted}</span>
                <span style={{ color: 'var(--text-muted)' }}> / </span>
                <span style={{ color: 'var(--danger)' }}>{stats.sharesRejected}</span>
              </span>
            </div>

            <div className="mini-stat-card">
              <span className="mini-stat-label">Mining Duration</span>
              <span className="mini-stat-value" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '1.15rem' }}>
                <Clock size={14} style={{ color: 'var(--text-secondary)' }} />
                {formatUptime(stats.uptime)}
              </span>
            </div>
          </div>

          {/* Performance chart card */}
          <div className="glass-card" style={{ flex: 'none' }}>
            <h2 className="card-title">
              <Activity size={18} color="var(--primary)" />
              Performance Chart (माइनिंग परफॉर्मेंस)
            </h2>
            <div className="chart-container">
              {renderHashrateChart()}
            </div>
          </div>

          {/* Console logger card */}
          <div className="glass-card log-card">
            <h2 className="card-title">
              <Terminal size={18} color="var(--secondary)" />
              System Console Logs (लाइव प्रक्रिया)
              
              <div className="log-actions">
                <button className="log-action-btn" onClick={handleClearLogs}>
                  Clear
                </button>
                <button 
                  className="log-action-btn" 
                  onClick={() => setAutoScroll(!autoScroll)}
                  style={{ borderColor: autoScroll ? 'var(--primary)' : 'var(--border-color)', color: autoScroll ? 'var(--primary)' : 'var(--text-secondary)' }}
                >
                  AutoScroll
                </button>
              </div>
            </h2>

            <div className="log-terminal">
              {logs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Console idle. Launch miner to view processes...</div>
              ) : (
                logs.map((line, idx) => (
                  <div 
                    key={idx} 
                    className={`log-line ${line.includes('[XMRig Error]') ? 'error' : ''}`}
                  >
                    {line}
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        </section>
      </div>

      {/* Permission Pop-Up Modal */}
      {showPermissionModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <Download size={22} color="var(--primary)" />
              <h3 className="modal-title">Permission Required (स्वीकृति आवश्यक)</h3>
            </div>
            
            <div className="modal-body">
              <p>
                EasyMiner requires downloading **XMRig {XMRIG_VERSION}** (an optimized CPU miner) to run the mining in the background.
              </p>
              <p>
                <strong>Download Destination:</strong><br />
                <code>d:\mining software\bin\xmrig-{XMRIG_VERSION}.zip</code> (~3.5 MB)
              </p>
              <p style={{ color: 'var(--warning)', fontSize: '0.85rem' }}>
                ⚠️ **Note:** Windows Defender may flag this download. You will need to explicitly allow it or add an antivirus exclusion for the folder path.
              </p>
            </div>

            <div className="modal-footer">
              <button 
                className="modal-btn cancel" 
                onClick={() => setShowPermissionModal(false)}
              >
                Deny (रद्द करें)
              </button>
              <button 
                className="modal-btn confirm" 
                onClick={handleConfirmDownload}
              >
                Allow & Download (डाउनलोड करें)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Downloading Progress Indicator inside UI */}
      {status === 'downloading' && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <RefreshCw className="animate-spin" size={20} color="var(--warning)" />
              <h3 className="modal-title">
                {downloadStatus === 'extracting' ? 'Extracting Files...' : 'Downloading Miner...'}
              </h3>
            </div>
            
            <div className="modal-body">
              <div className="progress-container">
                <div className="progress-info">
                  <span>{downloadStatus === 'extracting' ? 'Unzipping archive' : 'Downloading binary'}</span>
                  <span>{downloadProgress}%</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${downloadProgress}%` }}></div>
                </div>
              </div>
              <p style={{ fontSize: '0.8rem', textAlign: 'center', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                Please keep this page open. This will only take a moment.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
