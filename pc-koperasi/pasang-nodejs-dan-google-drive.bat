@echo off
title Pasang Node.js LTS dan Google Drive for Desktop
echo ============================================================
echo  Pasang Node.js LTS dan Google Drive for Desktop
echo  (perlu internet; Windows mungkin minta kebenaran - tekan Yes)
echo ============================================================
echo.
where winget >nul 2>nul
if errorlevel 1 goto manual

where node >nul 2>nul
if errorlevel 1 (
  echo [1/2] Memasang Node.js LTS...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
) else (
  echo [1/2] Node.js sudah dipasang - langkau.
)
echo.
echo [2/2] Memasang Google Drive for Desktop...
winget install -e --id Google.GoogleDrive --accept-package-agreements --accept-source-agreements
echo.
echo ------------------------------------------------------------
echo  Siap. Langkah seterusnya:
echo   1. MULAKAN SEMULA PC (wajib supaya Node.js dikenali).
echo   2. Buka Google Drive, log masuk akaun DELIMa pemilik,
echo      pilih My Drive - Mirror files.
echo   3. Sambung panduan 00-MULA-DI-SINI.html, Bahagian B langkah 4.
echo ------------------------------------------------------------
echo  Jika ada ralat di atas, tekan sebarang kekunci untuk buka
echo  halaman muat turun rasmi dan pasang secara manual.
pause
goto habis_tanya

:manual
echo winget tiada pada PC ini (Windows lama). Halaman muat turun rasmi akan dibuka:
echo  - Node.js: pilih "Windows Installer (.msi)" versi LTS
echo  - Google Drive for Desktop: tekan "Download Drive for desktop"
echo Pasang kedua-duanya dengan tetapan asal, kemudian mulakan semula PC.
pause
start "" https://nodejs.org/en/download
start "" https://www.google.com/drive/download/
goto akhir

:habis_tanya
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum kelihatan - ini biasa sebelum PC dimulakan semula.
)
:akhir
echo.
pause
