# Bat BIE bang mot cu bam (start.bat goi file nay).
# - Neu BIE cua THU MUC NAY da chay o mot cong nao do (6688..6710) -> chi mo trinh duyet.
# - Neu chua -> kiem tra Node.js, cai thu vien neu thieu, bat server (cua so thu nho, dong cua so = tat BIE), doi san sang roi mo trinh duyet.
# Cong: mac dinh 6688; neu ban thi BIE tu chon cong ke tiep. Doi cong: dat bien moi truong PORT truoc khi chay.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root
$want = ($root.TrimEnd('\')).ToLowerInvariant()

function Find-Bie {
  foreach ($p in 6688..6710) {
    try {
      $h = Invoke-RestMethod -Uri "http://localhost:$p/api/health" -TimeoutSec 2
      if ($h.root -and ($h.root.TrimEnd('\')).ToLowerInvariant() -eq $want) { return $p }
    } catch {}
  }
  return $null
}

Write-Host ''
Write-Host '=== BIE - Business Intelligence Engine ===' -ForegroundColor Yellow

$port = Find-Bie
if ($port) {
  Write-Host "BIE dang chay san o http://localhost:$port - mo trinh duyet." -ForegroundColor Green
  Start-Process "http://localhost:$port"
  exit 0
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Khong tim thay Node.js. Hay cai Node.js 18 tro len tai https://nodejs.org roi chay lai.' -ForegroundColor Red
  Read-Host 'Nhan Enter de dong'
  exit 1
}
if (-not (Test-Path (Join-Path $root 'node_modules'))) {
  Write-Host 'Lan dau chay: dang cai thu vien (npm install), doi mot chut...' -ForegroundColor Cyan
  npm install
  if ($LASTEXITCODE -ne 0) { Write-Host 'npm install bi loi.' -ForegroundColor Red; Read-Host 'Nhan Enter de dong'; exit 1 }
}

Write-Host 'Dang bat BIE...' -ForegroundColor Cyan
$p = Start-Process -FilePath 'node' -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Minimized -PassThru
$port = $null
for ($i = 0; $i -lt 40 -and -not $port; $i++) {
  Start-Sleep -Milliseconds 750
  if ($p.HasExited) { break }
  $port = Find-Bie
}
if (-not $port) {
  Write-Host 'BIE khong len duoc. Chay "npm start" trong thu muc nay de xem loi chi tiet.' -ForegroundColor Red
  Read-Host 'Nhan Enter de dong'
  exit 1
}
Write-Host "Xong! BIE chay o http://localhost:$port" -ForegroundColor Green
Write-Host 'Cua so BIE dang thu nho o thanh taskbar: dong cua so do hoac chay stop.bat de tat.' -ForegroundColor DarkGray
Start-Process "http://localhost:$port"
Start-Sleep -Seconds 3
