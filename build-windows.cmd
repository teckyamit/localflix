@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where npm.cmd >nul 2>&1 || (echo Install Node.js 22.14 or newer first. & exit /b 1)
if not exist "node_modules\.bin\electron-builder.cmd" (
  call npm.cmd ci
  if errorlevel 1 exit /b 1
)
call npm.cmd run build:win
if errorlevel 1 exit /b 1
echo Installer ready at "%CD%\release\LocalFlix Setup.exe"
exit /b 0
