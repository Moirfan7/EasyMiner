@echo off
title EasyMiner - One Click Launcher
echo =========================================
echo       EASYMINER ONE-CLICK LAUNCHER
echo =========================================
echo.

:: Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed on this system.
    echo Please install Node.js from https://nodejs.org/ first.
    pause
    exit /b 1
)

:: Check for node_modules
if not exist "node_modules\" (
    echo [INFO] Dependencies not found. Installing now...
    cmd.exe /c npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install dependencies. Please run "npm install" manually.
        pause
        exit /b 1
    )
)

echo [INFO] Starting Backend and Frontend services...
echo [INFO] The dashboard will open in your default browser in 5 seconds.
echo.

:: Start a background process that waits 5 seconds then opens the dashboard URL
start /b cmd /c "timeout /t 5 /nobreak >nul && start http://localhost:5173"

:: Start the servers
cmd.exe /c npm start
