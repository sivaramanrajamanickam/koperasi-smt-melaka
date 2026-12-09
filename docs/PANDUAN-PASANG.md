# Panduan pasang (sistem sebenar)

Anggaran masa: 45–60 minit. Perlu: akaun Google **koperasi** `@moe-dl.edu.my` (bukan akaun peribadi), PC koperasi (Windows/macOS) dengan internet.

## Bahagian A — Google Sheet & portal pelajar (akaun koperasi)

1. Log masuk akaun Google koperasi. Cipta Google Sheet baharu bernama **Koperasi SMT Melaka**.
2. **Extensions → Apps Script.** Padam kod contoh, kemudian cipta 4 fail dan tampal isi dari folder `apps-script/`:
   - `Code.gs` (ganti fail sedia ada), `Seed.gs` (Script baru)
   - `Pelajar` dan `QRLib` (HTML baru — tanpa `.html` pada nama)
3. Pilih fungsi `setup` → **Run** → benarkan akses. Ini mencipta tab Sheet, 157 SKU katalog, folder Drive **Koperasi-Sync**, dan pencetus setiap minit.
4. **Deploy → New deployment → Web app**
   - Execute as: **Me (akaun koperasi)**
   - Who has access: **Anyone within moe-dl.edu.my**
   - Salin URL `.../exec`.
5. Isi stok sebenar dalam tab **Stok** (lajur `Stok`). Semak tab **Tetapan** (akaun bank, ambang, tempoh tempahan).
6. Uji: buka URL `/exec` dengan akaun pelajar DELIMa ujian. Buat satu pesanan, muat naik slip, kemudian batalkan.
7. **Google Site** (selepas Cikgu setuju): *Insert → Embed → By URL*, tampal URL `/exec`. Kod embed Gemini lama boleh dibuang. Jika embed bermasalah pada telefon, letak butang "Beli sekarang" yang memaut ke URL `/exec`.

### QR DuitNow (pilihan)
1. Imbas QR DuitNow koperasi dengan apl pengimbas QR, salin teks penuh (bermula `000201`).
2. Uji di portal admin PC (tab *Segerak & QR*), kemudian tampal ke `DUITNOW_PAYLOAD` dalam tab Tetapan.
3. Kekalkan `DUITNOW_MOD = STATIK` sehingga mod `DINAMIK_UJIKAJI` diuji dengan aplikasi bank yang biasa digunakan ibu bapa (MyRakyat, MAE, CIMB, TnG, dll).

## Bahagian B — PC koperasi

1. Pasang **Google Drive for Desktop** dan log masuk akaun **koperasi** yang sama. Pastikan folder `My Drive/Koperasi-Sync` kelihatan (pilih *Mirror files* supaya fail sentiasa ada dalam PC).
2. Pasang **Node.js 22 LTS** atau lebih baharu.
3. Salin folder `pc-koperasi` ke PC (cth `C:\Koperasi\pc-koperasi`), kemudian dalam Command Prompt:
   ```
   cd C:\Koperasi\pc-koperasi
   npm install
   copy .env.example .env
   ```
4. Edit `.env`: `SYNC_DIR=G:\My Drive\Koperasi-Sync` (ikut huruf pemacu Google Drive pada PC).
5. `npm start`, buka http://localhost:3001, cipta akaun admin pertama.
6. Tab **Pelajar** → import CSV senarai pelajar (format: `docs/contoh/senarai-pelajar-contoh.csv`).
7. (Pilihan) Jadikan `npm start` berjalan automatik bila PC dihidupkan (Task Scheduler pada Windows).

## Serah tugas admin
- **PC:** admin lama tambah admin baru (tab *Admin & Backup*), kemudian nyahaktifkan akaun lama. Jika kata laluan hilang: `npm run reset-admin -- namapengguna katalaluanbaru` pada PC.
- **Google:** semua fail milik akaun koperasi, jadi hanya kata laluan akaun koperasi perlu diserahkan melalui pentadbir DELIMa sekolah.

## Backup
- Automatik setiap hari: `pc-koperasi/data/backup/` (30 hari). Salin folder `data/` ke pemacu luaran setiap minggu.
- Google Sheet ada sejarah versi sendiri (*File → Version history*).
