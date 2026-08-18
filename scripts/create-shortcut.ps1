$ScriptDir = Split-Path -Parent $PSScriptRoot
$WshShell = New-Object -ComObject WScript.Shell
$desktopPath = [System.Environment]::GetFolderPath('Desktop')
$Shortcut = $WshShell.CreateShortcut("$desktopPath\LocalFlix.lnk")
$Shortcut.TargetPath = Join-Path $ScriptDir "start.bat"
$Shortcut.WorkingDirectory = $ScriptDir
$Shortcut.IconLocation = Join-Path $ScriptDir "build\icon.ico"
$Shortcut.Description = "Launch LocalFlix Desktop Application"
$Shortcut.Save()
Write-Host "Shortcut successfully created on your Desktop!"
