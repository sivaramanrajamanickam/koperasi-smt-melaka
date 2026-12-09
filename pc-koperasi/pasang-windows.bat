@echo off
title Pasang Portal Admin Koperasi
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum dipasang. Muat turun versi LTS dari https://nodejs.org , pasang, mulakan semula PC, kemudian klik fail ini sekali lagi.
  pause
  exit /b 1
)
if exist node_modules\express\package.json (
  echo Pakej sudah ada - tidak perlu internet.
) else (
  echo Memasang pakej... perlu internet, 1-2 minit
  call npm install --omit=dev
  if errorlevel 1 ( echo npm install gagal. Semak sambungan internet. & pause & exit /b 1 )
)
node scripts\sediakan.js
echo.
echo Mulakan portal admin sekarang? Tutup tetingkap ini untuk berhenti.
pause
call npm start
