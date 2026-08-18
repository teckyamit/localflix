@echo off
title LocalFlix — Desktop Launcher
cd /d "%~dp0"

echo.
echo ====================================================
echo  LocalFlix — Starting Desktop Application
echo ====================================================
echo.

:: Terminate any lingering background Electron instances
taskkill /F /IM electron.exe >nul 2>&1

:: Launch Vite Dev Server & Electron Application
cmd /c "npx vite --port 5175"

pause
