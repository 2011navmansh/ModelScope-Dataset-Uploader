# Builds the portable release folder and its ZIP after every installer build.
# Tauri embeds the frontend assets into the exe; the only system requirement is
# the WebView2 Runtime (preinstalled on modern Windows 10/11).

$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root "src-tauri\target\release\modelscope-dataset-uploader.exe"
$bundleDir = Join-Path $root "src-tauri\target\release\bundle"
$portableDir = Join-Path $bundleDir "Portable"
$zipPath = Join-Path $bundleDir "Portable.zip"

if (-not (Test-Path $exe)) {
    throw "Release executable not found: $exe"
}

New-Item -ItemType Directory -Force -Path $portableDir | Out-Null
Get-ChildItem -Path $portableDir -Force | Remove-Item -Recurse -Force
Copy-Item -Path $exe -Destination (Join-Path $portableDir "modelscope-dataset-uploader.exe") -Force

$readme = @"
ModelScope Dataset Uploader v26.12.07.01 - Portable
Developed by Navmansh sen

HOW TO RUN
1. Extract this ZIP anywhere.
2. Open the Portable folder.
3. Run modelscope-dataset-uploader.exe. No installation is required.

REQUIREMENTS
- Windows 10 / 11 (x64)
- Microsoft WebView2 Runtime (already included with Windows 11 and most Windows 10 installs).
  If it is missing, install the Evergreen Runtime from:
  https://developer.microsoft.com/microsoft-edge/webview2/

OTHER FILES
The app data (token, settings, history) is created automatically in your user
AppData folder. No other files are needed to run the portable version.

Site: https://www.modelscope.ai
"@
Set-Content -Path (Join-Path $portableDir "README.txt") -Value $readme -Force

if (Test-Path $zipPath) {
    Remove-Item -Path $zipPath -Force
}
Compress-Archive -Path $portableDir -DestinationPath $zipPath -CompressionLevel Optimal

Write-Host "Portable folder: $portableDir"
Write-Host "Portable ZIP:    $zipPath"
