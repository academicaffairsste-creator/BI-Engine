@echo off
rem Tat BIE cua thu muc nay (chi dung dung tien trinh BIE nay, khong dung toi cac ung dung khac).
title BIE - Stop
powershell -NoProfile -ExecutionPolicy Bypass -Command "$root=(Resolve-Path '%~dp0').Path.TrimEnd('\').ToLowerInvariant(); $n=0; foreach($p in 6688..6710){ try{ $h=Invoke-RestMethod -Uri \"http://localhost:$p/api/health\" -TimeoutSec 2; if($h.root -and $h.root.TrimEnd('\').ToLowerInvariant() -eq $root){ $c=Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if($c){ Stop-Process -Id $c.OwningProcess -Force; $n++; Write-Host \"Da tat BIE o cong $p\" } } }catch{} }; if(-not $n){ Write-Host 'BIE chua chay.' }; Start-Sleep -Seconds 2"
