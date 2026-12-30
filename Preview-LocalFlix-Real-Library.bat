@echo off
setlocal
cd /d "%~dp0"
set "ELECTRON_RUN_AS_NODE="
echo LocalFlix - Real Library Preview
echo.
echo [1] Launch with my real library and actual videos (Recommended)
echo [2] Refresh isolated database from my current personal library
echo [3] Resume previous real-library testing session
echo [4] Launch synthetic media testing environment
echo [5] Exit
echo.
echo Press Enter for 1. Close the real preview before refreshing.
set "option=1"
set /p "option=Select [1]: "
setlocal EnableDelayedExpansion
set "mode="
if "!option!"=="1" set "mode=launch"
if "!option!"=="2" set "mode=refresh"
if "!option!"=="3" set "mode=resume"
if "!option!"=="4" set "mode=synthetic"
if "!option!"=="5" exit /b 0
if not defined mode (
 echo Choose a number from 1 to 5.
 pause
 exit /b 1
)
node "scripts\preview-real-library.cjs" !mode!
if errorlevel 1 pause
