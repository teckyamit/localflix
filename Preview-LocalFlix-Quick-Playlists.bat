@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo  LocalFlix v1.1.1 - Collapsed Sidebar Quick Playlists Preview
echo  Live database, backups, prior builds, and media untouched.
echo ============================================================
echo.
echo  [1] Clean Preview   (empty isolated database)
echo  [2] Library Preview (disposable copy of accepted 639-item DB)
echo.
echo  Tip: Each launch prints a Reopen.bat path so you can restart
echo       the exact same session and verify sidebar persistence.
echo.
set /p choice="Select mode [1 or 2]: "
if "%choice%"=="2" (
  node scripts\preview-quick-playlists.cjs --mode=library
) else (
  node scripts\preview-quick-playlists.cjs --mode=clean
)
pause
