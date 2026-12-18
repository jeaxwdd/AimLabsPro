@echo off
setlocal EnableExtensions
title AIMLABS PRO ULTIMATE
cd /d "%~dp0"

:: =====================================================
::  AIMLABS PRO - ONE-CLICK LAUNCHER
::  No Python. No Node.js. No npm install. No downloads.
::  The whole game is embedded in dist\index.html.
::  Opens the game in a REAL BROWSER - never in a text
::  editor - with layered fallbacks.
:: =====================================================

if not exist "dist\index.html" (
    echo.
    echo [ERROR] dist\index.html was not found!
    echo The game files are missing or the folder was renamed.
    echo Keep this .bat file together with the "dist" folder.
    echo.
    pause
    exit /b 1
)

set "GAME_URL=file:///%~dp0dist\index.html"
set "GAME_URL=%GAME_URL:\=/%"

echo Starting AIMLABS PRO ULTIMATE...

:: -----------------------------------------------------
:: 1. Embed the helper PowerShell script right here, then
::    run it. It resolves the DEFAULT browser (the https
::    URL handler Windows itself uses) and opens the game
::    in it. PowerShell ships with every Windows 10/11.
:: -----------------------------------------------------
set "HELPER=%TEMP%\aimlabs-launch.ps1"
>"%HELPER%" echo $ErrorActionPreference = 'SilentlyContinue'
>>"%HELPER%" echo $u = $env:GAME_URL
>>"%HELPER%" echo $p = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice').ProgId
>>"%HELPER%" echo if ($p) {
>>"%HELPER%" echo   $c = (Get-ItemProperty ('Registry::HKEY_CLASSES_ROOT\' + $p + '\shell\open\command')).'(default)'
>>"%HELPER%" echo   if ($c) {
>>"%HELPER%" echo     $exe = [regex]::Match($c, '"([^"]+)"').Groups[1].Value
>>"%HELPER%" echo     if (-not $exe) { $exe = ($c -split ' ')[0] }
>>"%HELPER%" echo     if ($exe -and (Test-Path $exe)) {
>>"%HELPER%" echo       Start-Process -FilePath $exe -ArgumentList ('"' + $u + '"')
>>"%HELPER%" echo       exit 0
>>"%HELPER%" echo     }
>>"%HELPER%" echo   }
>>"%HELPER%" echo }
>>"%HELPER%" echo foreach ($exe in @(
>>"%HELPER%" echo   "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
>>"%HELPER%" echo   "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
>>"%HELPER%" echo   "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
>>"%HELPER%" echo   "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
>>"%HELPER%" echo   "$env:ProgramFiles\Mozilla Firefox\firefox.exe",
>>"%HELPER%" echo   "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
>>"%HELPER%" echo )) {
>>"%HELPER%" echo   if (Test-Path $exe) {
>>"%HELPER%" echo     Start-Process -FilePath $exe -ArgumentList ('"' + $u + '"')
>>"%HELPER%" echo     exit 0
>>"%HELPER%" echo   }
>>"%HELPER%" echo }
>>"%HELPER%" echo exit 1

powershell -NoProfile -ExecutionPolicy Bypass -File "%HELPER%" >nul 2>&1
if not errorlevel 1 exit /b 0

:: -----------------------------------------------------
:: 2. Fallback: known browsers via cmd (no PowerShell).
:: -----------------------------------------------------
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%GAME_URL%"
    exit /b 0
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%GAME_URL%"
    exit /b 0
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%GAME_URL%"
    exit /b 0
)
if exist "%ProgramFiles%\Mozilla Firefox\firefox.exe" (
    start "" "%ProgramFiles%\Mozilla Firefox\firefox.exe" "%GAME_URL%"
    exit /b 0
)
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
    start "" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%GAME_URL%"
    exit /b 0
)

:: -----------------------------------------------------
:: 3. Last resort: let Windows open the file itself.
:: -----------------------------------------------------
start "" "%GAME_URL%"
exit /b 0
