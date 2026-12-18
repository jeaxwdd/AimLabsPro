@echo off
:: Opens the local game URL in the default browser after a short delay,
:: giving the Vite server time to boot. Called from start.bat.
setlocal
set "PORT=%~1"
if "%PORT%"=="" set "PORT=3000"
set "TARGET=http://localhost:%PORT%/"
ping -n 3 127.0.0.1 >nul
start "" "%TARGET%"
exit /b 0
