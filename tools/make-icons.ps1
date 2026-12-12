# Generates the Kaleido app icons (PNG sizes + multi-resolution icon.ico) into src-tauri/icons.
#  1. Renders tools/icon.html to a 1024x1024 PNG with headless Microsoft Edge
#     (part of Windows), once as it is and once with a bigger mark for the small sizes.
#  2. Scales it down with System.Drawing and packs the .ico.
# To use your own artwork instead: `cargo tauri icon path\to\1024x1024.png`
# -Beta makes the purple icons for test builds, in src-tauri/icons/beta.
param(
    [switch]$Beta,
    [string]$OutDir = (Join-Path $PSScriptRoot $(if ($Beta) { '..\src-tauri\icons\beta' } else { '..\src-tauri\icons' })),
    [string]$Source = (Join-Path $PSScriptRoot 'icon.html')
)

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge not found' }

$profileDir = Join-Path ([IO.Path]::GetTempPath()) "kaleido-icon-$PID"
$url = ([Uri](Resolve-Path $Source).Path).AbsoluteUri
function Get-Master([string]$Name, [string]$Variant) {
$master = Join-Path ([IO.Path]::GetTempPath()) "kaleido-$Name-$PID.png"
& $edge --headless=new --disable-gpu --hide-scrollbars --no-first-run "--user-data-dir=$profileDir" `
    --default-background-color=00000000 --window-size=1024,1024 "--screenshot=$master" "$url$Variant" | Out-Null
for ($i = 0; $i -lt 40 -and -not (Test-Path $master); $i++) { Start-Sleep -Milliseconds 250 }
Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue
if (-not (Test-Path $master)) { throw 'Edge did not produce a screenshot' }
return [System.Drawing.Image]::FromFile($master)
}

$large = Get-Master 'icon' $(if ($Beta) { '#beta' } else { '' })
$small = Get-Master 'icon-small' $(if ($Beta) { '#small-beta' } else { '#small' })

function Get-PngBytes([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.SmoothingMode = 'HighQuality'
    $g.PixelOffsetMode = 'HighQuality'
    $g.CompositingQuality = 'HighQuality'
    $g.Clear([System.Drawing.Color]::Transparent)
    $src = if ($size -le 48) { $small } else { $large }
    $g.DrawImage($src, 0, 0, $size, $size)
    $g.Dispose()
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    return , $ms.ToArray()
}

# PNG files referenced by tauri.conf.json
@{ '32x32.png' = 32; '128x128.png' = 128; '128x128@2x.png' = 256; 'icon.png' = 512 }.GetEnumerator() | ForEach-Object {
    [System.IO.File]::WriteAllBytes((Join-Path $OutDir $_.Key), (Get-PngBytes $_.Value))
}

# Multi-resolution .ico with PNG-compressed entries (supported since Vista)
$sizes = 16, 20, 24, 32, 40, 48, 64, 256
$images = foreach ($s in $sizes) { , (Get-PngBytes $s) }
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter $ms
$bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $s = $sizes[$i]; $len = $images[$i].Length
    $dim = if ($s -ge 256) { 0 } else { $s }
    $bw.Write([byte]$dim); $bw.Write([byte]$dim); $bw.Write([byte]0); $bw.Write([byte]0)
    $bw.Write([UInt16]1); $bw.Write([UInt16]32); $bw.Write([UInt32]$len); $bw.Write([UInt32]$offset)
    $offset += $len
}
foreach ($img in $images) { $bw.Write($img) }
$bw.Flush()
[System.IO.File]::WriteAllBytes((Join-Path $OutDir 'icon.ico'), $ms.ToArray())
$bw.Dispose()
$large.Dispose(); $small.Dispose()
Remove-Item (Join-Path ([IO.Path]::GetTempPath()) "kaleido-icon*-$PID.png") -ErrorAction SilentlyContinue

Get-ChildItem $OutDir | Select-Object Name, Length
