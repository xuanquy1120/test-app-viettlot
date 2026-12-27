# Chạy trọn gói tạo video TikTok mới sau khi sửa tiktok-studio/script.json
$ErrorActionPreference = "Stop"
Write-Host "[1/2] Dang tao giong doc AI, phu de & nhac nen..." -ForegroundColor Cyan
python "$PSScriptRoot\generate_audio.py"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[2/2] Dang render video 1080x1920 30fps & ghep am thanh..." -ForegroundColor Cyan
node "$PSScriptRoot\render_video.mjs"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$outFile = Join-Path $PSScriptRoot "output\tiktok_vietlott_dev_demo.mp4"
Write-Host "HOAN TAT! Video da luu tai: $outFile" -ForegroundColor Green
Start-Process $outFile
