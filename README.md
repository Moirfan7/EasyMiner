# EasyMiner ⚡

EasyMiner is a premium, lightweight, and modern desktop digital coin mining dashboard for **Zcash (ZEC)**, **Ravencoin (RVN)**, and **DigiByte (DGB)**. It runs a highly-optimized **XMRig CPU Miner** in the background, mining the CPU-friendly RandomX algorithm, while the **unMineable pool** automatically converts your shares and pays you out directly to your wallet.

Designed with a sleek, glassmorphic dark-mode interface, EasyMiner makes CPU mining accessible to everyone in just one click.

---

## 🎨 Features
- **One-Click Setup:** Automatically downloads and extracts the correct XMRig binary (with user permission).
- **Core Allocation Slider:** Select how many CPU cores you want to allocate for mining, with real-time hardware load descriptions.
- **Dynamic Live Stats:** Track your hashrate speed, accepted/rejected shares, connection uptime, and current mining algorithm.
- **Glowing SVG Performance Chart:** Renders your historical hashrate performance in real-time.
- **Live Terminal Console Drawer:** Displays the active stdout stream from the XMRig process.
- **Bilingual Support:** Interface includes clear descriptions in both English and Hindi.
- **Persistent Settings:** Automatically saves your last used wallet address, selected coin, and core allocation.

---

## 🛠️ Tech Stack
- **Frontend:** React, Vite, Vanilla CSS (Glassmorphism design system)
- **Backend:** Node.js, Express, Socket.io (real-time duplex communication)
- **Mining Engine:** XMRig (RandomX CPU mining)
- **Mining Pool:** unMineable (ZEC / RVN / DGB conversion)

---

## 🚀 Installation & Usage

### Option A: One-Click Startup (Recommended)
1. Download or clone this repository.
2. Double-click the **`run.bat`** file in the root folder.
3. The script will automatically:
   - Check if Node.js is installed.
   - Install missing dependencies for both backend and frontend.
   - Spin up the Express backend and Vite frontend.
   - Open the web dashboard in your default browser at `http://localhost:5173`.

### Option B: Manual Startup
If you prefer running services manually via your command-line interface:

1. **Install Dependencies:**
   Run the following command in the root project folder:
   ```bash
   npm install
   ```
2. **Start Services:**
   Run the startup script:
   ```bash
   npm start
   ```
3. Open your browser and navigate to `http://localhost:5173`.

---

## ⚙️ How to Mine (माइनिंग कैसे करें)
1. **Choose Coin:** Select your preferred payout asset from the top grid (Zcash, Ravencoin, or DigiByte).
2. **Paste Wallet:** Paste your real public wallet address for the selected coin.
3. **Choose Cores:** Use the slider to allocate CPU cores. It is recommended to use half of your logical cores (e.g., 4 cores if you have an 8-core CPU) to keep your laptop cool and quiet.
4. **Click Start:** Press the glowing **"Start Mining"** button.
5. **Grant Permission:** A popup will request permission to download the necessary mining binary files to your local folder. Click "Allow & Download".
6. **Watch it run:** Once downloaded, mining starts automatically. You can monitor logs in the console drawer at the bottom and watch your hashrate on the live chart.

---

## ⚠️ Critical: Antivirus Exclusion Required (एंटीवायरस छूट)
Mining engines like XMRig are frequently flagged as Potentially Unwanted Applications (PUA) by antivirus systems. **This is normal and safe, as long as you download it from official sources like this repo.**

Before starting the miner, you **must add the project folder to your Antivirus/Windows Defender exclusions list**.

### How to add an exclusion in Windows Defender:
1. Open **Windows Security** (search for it in the Start menu).
2. Click **Virus & threat protection**.
3. Under *Virus & threat protection settings*, click **Manage settings**.
4. Scroll down to *Exclusions* and click **Add or remove exclusions**.
5. Click **Add an exclusion** -> Select **Folder**.
6. Select the path: `D:\mining software` (or the folder where you cloned this repository).
7. Accept the Windows UAC permission prompt.

*Alternatively, run PowerShell as Administrator and run:*
```powershell
Add-MpPreference -ExclusionPath "D:\mining software"
```

---

## 📊 Earnings & Payouts
EasyMiner utilizes **unMineable's conversion engine**. 
- You mine Monero's CPU-friendly algorithm (**RandomX**).
- The pool automatically converts these shares into your chosen coin (**ZEC / RVN / DGB**).
- Payouts are sent **automatically** once you cross the minimum threshold:
  - **Ravencoin (RVN):** ~50 RVN
  - **DigiByte (DGB):** ~92 DGB
  - **Zcash (ZEC):** ~0.04 ZEC
- To track your live pending balance, go to `https://unmineable.com/`, select your coin, and search for your wallet address.

---

## 📄 License
This project is licensed under the MIT License.
