# Renders the README artwork in tools/banner.html with headless Microsoft Edge:
# docs/banner.png and docs/themes.png, both at 2x.
Add-Type -AssemblyName System.Drawing
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge not found' }
$docs = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\docs'))
$work = Join-Path ([IO.Path]::GetTempPath()) "kaleido-banner-$PID"
New-Item -ItemType Directory -Force $work | Out-Null

# Edge won't load fonts from file:// pages, so inline them in a temporary copy
# (next to the original, so the relative picture paths still work).
$html = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'banner.html'))
$html = [regex]::Replace($html, "url\('(\.\./node_modules/[^']+\.woff2)'\)", {
    param($m)
    $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $m.Groups[1].Value))
    "url('data:font/woff2;base64," + [Convert]::ToBase64String($bytes) + "')"
})
$page = Join-Path $PSScriptRoot '.banner.tmp.html'
[IO.File]::WriteAllText($page, $html, (New-Object Text.UTF8Encoding $false))

foreach ($art in @(@{ Name = 'banner'; Size = '1280,620' }, @{ Name = 'themes'; Size = '1280,800' })) {
    $out = Join-Path $docs "$($art.Name).png"
    Remove-Item $out -ErrorAction SilentlyContinue
    $url = ([Uri]$page).AbsoluteUri + "#$($art.Name)"
    $p = Start-Process $edge -PassThru -ArgumentList @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
        "--user-data-dir=`"$work\$($art.Name)`"", '--allow-file-access-from-files', '--default-background-color=00000000',
        '--force-device-scale-factor=2', "--window-size=$($art.Size)", "--screenshot=`"$out`"", "`"$url`"")
    if (-not $p.WaitForExit(60000)) { $p.Kill(); throw "Edge got stuck on $($art.Name)" }
    for ($i = 0; $i -lt 40 -and -not (Test-Path $out); $i++) { Start-Sleep -Milliseconds 250 }
}
Remove-Item -Recurse -Force $work, $page -ErrorAction SilentlyContinue
Get-Item (Join-Path $docs 'banner.png'), (Join-Path $docs 'themes.png') | Select-Object Name, Length
