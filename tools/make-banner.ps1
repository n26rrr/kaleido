# Renders tools/banner.html to docs/banner.png (2x) with headless Microsoft Edge.
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge not found' }
$out = Join-Path $PSScriptRoot '..\docs\banner.png'
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
$out = [IO.Path]::GetFullPath($out)
Remove-Item $out -ErrorAction SilentlyContinue
$profileDir = Join-Path ([IO.Path]::GetTempPath()) "kaleido-banner-$PID"
# Edge won't load fonts from file:// pages, so inline them as data URLs in a temp copy.
$html = Get-Content (Join-Path $PSScriptRoot 'banner.html') -Raw
$html = [regex]::Replace($html, "url\('(\.\./node_modules/[^']+\.woff2)'\)", {
    param($m)
    $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $m.Groups[1].Value))
    "url('data:font/woff2;base64," + [Convert]::ToBase64String($bytes) + "')"
})
$tmp = Join-Path ([IO.Path]::GetTempPath()) "kaleido-banner-$PID.html"
[IO.File]::WriteAllText($tmp, $html, (New-Object Text.UTF8Encoding $false))
$url = ([Uri]$tmp).AbsoluteUri
& $edge --headless=new --disable-gpu --hide-scrollbars --no-first-run "--user-data-dir=$profileDir" --allow-file-access-from-files `
    --default-background-color=00000000 --force-device-scale-factor=2 --window-size=1280,400 --virtual-time-budget=3000 "--screenshot=$out" $url | Out-Null
for ($i = 0; $i -lt 40 -and -not (Test-Path $out); $i++) { Start-Sleep -Milliseconds 250 }
Remove-Item -Recurse -Force $profileDir, $tmp -ErrorAction SilentlyContinue
Get-Item $out | Select-Object Name, Length
