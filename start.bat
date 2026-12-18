@echo off
setlocal EnableExtensions
title AIMLABS PRO ULTIMATE
cd /d "%~dp0"

:: Default Node.js commands (re-resolved below if node is not on PATH)
set "NODE_CMD=node"
set "NPM_CMD=npm"

:: Test if 'node' works in standard PATH
node -v >nul 2>&1
if errorlevel 1 (
    :: Not in PATH: search standard Node.js installation paths
    if exist "C:\Program Files\nodejs\node.exe" (
        set "PATH=C:\Program Files\nodejs;%PATH%"
        set "NODE_CMD=C:\Program Files\nodejs\node.exe"
        set "NPM_CMD=C:\Program Files\nodejs\npm.cmd"
    ) else if exist "C:\Program Files (x86)\nodejs\node.exe" (
        set "PATH=C:\Program Files (x86)\nodejs;%PATH%"
        set "NODE_CMD=C:\Program Files (x86)\nodejs\node.exe"
        set "NPM_CMD=C:\Program Files (x86)\nodejs\npm.cmd"
    ) else if exist "%LOCALAPPDATA%\Programs\node\node.exe" (
        set "PATH=%LOCALAPPDATA%\Programs\node;%PATH%"
        set "NODE_CMD=%LOCALAPPDATA%\Programs\node\node.exe"
        set "NPM_CMD=%LOCALAPPDATA%\Programs\node\npm.cmd"
    )
)

echo ===================================================================
echo             AIMLABS PRO ULTIMATE - FPS AIM TRAINER
echo ===================================================================
echo.

:: Check again if Node.js is executable
"%NODE_CMD%" -v >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed on this computer.
    echo Node.js is required to run the local game server.
    echo.
    echo Please download and install Node.js ^(LTS^) from:
    echo   https://nodejs.org/
    echo.
    echo Press any key to open the Node.js download page in your browser...
    pause >nul
    start "" "https://nodejs.org/"
    exit /b 1
)

:: First-time setup: install dependencies when they are missing
if not exist "node_modules\vite\bin\vite.js" (
    echo [1/3] First-time setup detected: installing dependencies, please wait...
    echo       This only happens once and may take a minute.
    call "%NPM_CMD%" install
    if errorlevel 1 (
        echo.
        echo [ERROR] Dependency installation failed.
        echo Check your internet connection, then run "npm install" manually.
        pause
        exit /b 1
    )
    echo.
)

echo [1/2] Starting game server on http://localhost:3000/ ...
echo ===================================================================
echo.

:: Launch the browser after the server had 2s to boot.
start "" browser.cmd 3000

:: Start the Vite dev server (strict port so the URL is always correct)
"%NODE_CMD%" "node_modules\vite\bin\vite.js" --port 3000 --strictPort

if errorlevel 1 (
    echo.
    echo [WARNING] Port 3000 is busy - starting the game on port 3001 instead.
    echo           The browser will open on the correct address automatically.
    echo.
    start "" browser.cmd 3001
    "%NODE_CMD%" "node_modules\vite\bin\vite.js" --port 3001 --strictPort
)

pause
