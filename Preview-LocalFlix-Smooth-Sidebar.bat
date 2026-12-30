@echo off
setlocal
cd /d "%~dp0"
echo LocalFlix - Smooth Sidebar preview
echo 1. Start an empty isolated library
echo 2. Start a copy of the 639-item catalog with sample media
echo 3. Reopen the last sidebar preview session
echo 4. Exit
choice /c 1234 /n /m "Choose a session: "
if errorlevel 4 exit /b
if errorlevel 3 (set "mode=reopen") else if errorlevel 2 (set "mode=library") else (set "mode=empty")
node "scripts\preview-smooth-sidebar.cjs" %mode%
if errorlevel 1 pause
