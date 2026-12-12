# Installs the built Kaleido installer silently (per-user, %LOCALAPPDATA%\Kaleido)
# and makes sure there is a Kaleido shortcut on the desktop.
$setup = Join-Path $PSScriptRoot '..\release\Kaleido_0.3.0_x64-setup.exe'
Start-Process -FilePath $setup -ArgumentList '/S' -Wait

$exe = Join-Path $env:LOCALAPPDATA 'Kaleido\kaleido.exe'
if (-not (Test-Path $exe)) { throw "Kaleido not found at $exe after install" }
"Installed: $exe"

$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Kaleido.lnk'
if (Test-Path $lnk) {
    "Desktop shortcut already there: $lnk"
} else {
    $sh = New-Object -ComObject WScript.Shell
    $s = $sh.CreateShortcut($lnk)
    $s.TargetPath = $exe
    $s.WorkingDirectory = Split-Path $exe
    $s.IconLocation = "$exe,0"
    $s.Description = 'A fast, good-looking YouTube Music player for Windows'
    $s.Save()
    "Created desktop shortcut: $lnk"
}
$t = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk).TargetPath
"Shortcut points to: $t"
