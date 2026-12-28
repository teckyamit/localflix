@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo  LocalFlix 1.2.0-RC1 - Isolated Windows Preview Launcher
echo  Live database, backups, prior builds, and media untouched.
echo ============================================================
echo.
echo  [1] Clean application      (empty isolated database & cache)
echo  [2] Existing library       (verified disposable copy of baseline DB)
echo  [3] Resume previous session (reopen latest isolated RC1 preview)
echo.
echo  Tip: Options 1 and 2 also create a Reopen.bat inside the
echo       session folder under %%TEMP%% for restarting later.
echo.
set /p choice="Select option [1, 2, or 3]: "
if "%choice%"=="2" (
  node scripts\preview-1.2.0-rc1.cjs --mode=library
) else if "%choice%"=="3" (
  node scripts\preview-1.2.0-rc1.cjs --mode=resume
) else (
  node scripts\preview-1.2.0-rc1.cjs --mode=clean
)
pause
