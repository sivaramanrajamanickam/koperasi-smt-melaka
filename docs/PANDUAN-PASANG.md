# Panduan pasang (sistem sebenar)

Panduan penuh langkah demi langkah (termasuk serah tugas): lihat dokumen panduan yang dikongsi oleh pentadbir projek.
Ringkasan di bawah.

## Sekolah / guru baharu — fail yang perlu diubah

| Fail | Ubah apa |
| --- | --- |
| `apps-script/Sekolah.gs` | Nama koperasi, sesi, bank, senarai tingkatan & aliran, (pilihan) ID folder Shared Drive |
| `apps-script/Seed.gs` | Katalog awal. Sekolah baharu: guna `templat/Seed-kosong.gs`, kemudian import `templat/katalog-templat.csv` ke tab Stok (lihat `templat/PANDUAN-KATALOG.md`) |
| `pc-koperasi/.env` | Dicipta automatik oleh `pasang-windows.bat` (laluan folder Koperasi-Sync) |

Kod lain (`Code.gs`, `Pelajar.html`, `QRLib.html`, `pc-koperasi/src`) tidak perlu diubah. Selepas `setup()`, semua tetapan boleh diubah terus dalam tab **Tetapan**.

## A — Google (akaun DELIMa pemilik)
1. Cipta Google Sheet → **Extensions → Apps Script**. Cipta 5 fail dari folder `apps-script/`: `Code.gs`, `Sekolah.gs`, `Seed.gs`, `Pelajar` (HTML), `QRLib` (HTML).
2. Jalankan `setup` → benarkan akses. Tab Sheet, folder **Koperasi-Sync** dan pencetus setiap minit dicipta.
3. **Deploy → New deployment → Web app** · Execute as: **Me** · Access: **Anyone within moe-dl.edu.my** → salin URL `/exec`.

### Folder Koperasi-Sync
- Lalai: dalam **My Drive** pemilik. Struktur: `masuk/` (pesanan + slip), `keluar/` (arahan dari PC), `keluar/selesai/`, `hasil/`, `stok.json`.
- Disyorkan jika sekolah benarkan: **Shared Drive** koperasi. Cipta folder dalam Shared Drive, salin ID-nya (hujung URL) ke `FOLDER_INDUK_ID` dalam `Sekolah.gs` **sebelum** `setup()`. Data tidak terikat pada seorang guru.
- Jangan ubah nama, pindah atau padam subfolder; jangan edit fail di dalamnya.

## B — PC koperasi (Windows)
1. Pasang **Node.js LTS** (nodejs.org) dan **Google Drive for Desktop** (log masuk akaun pemilik; *My Drive → Mirror files*).
2. Salin folder `pc-koperasi` ke PC, klik dua kali **`pasang-windows.bat`**. Ia memasang pakej, mencari folder Koperasi-Sync, menulis `.env` dan (pilihan) memasang auto-mula.
3. Buka http://localhost:3001 → cipta admin pertama → import senarai pelajar (CSV).
4. Seterusnya, guna **`mula-koperasi.bat`** untuk memulakan portal admin. macOS: `pasang-mac.command`.

Hanya **satu PC** menjalankan `pc-koperasi` pada satu masa (pangkalan data pelajar & arkib slip ada dalam PC itu). PC/laptop lain boleh membuka portal admin melalui rangkaian jika dipilih semasa pemasangan (`ADMIN_HOST=0.0.0.0`).

## Serah tugas
- **Google:** pindah pemilikan Sheet + folder Koperasi-Sync (dan semua fail di dalamnya) kepada guru baharu → guru baharu jalankan `setup` (pencetus) + **New deployment** (URL baharu, kemas kini Google Site) → guru lama padam pencetus & arkibkan deployment lama. Jika guna Shared Drive: tambah guru baharu sebagai *Manager*; pemilikan fail tidak perlu dipindah.
- **PC:** admin lama tambah admin baharu (tab *Admin & Backup*) → nyahaktif akaun lama. Drive for Desktop log masuk akaun guru baharu → jalankan semula `pasang-windows.bat` jika laluan folder berubah. Kata laluan hilang: `npm run reset-admin -- namapengguna katalaluanbaru`.

## Backup
- Automatik setiap hari: `pc-koperasi/data/backup/` (30 hari). Salin folder `data/` ke pemacu luaran setiap minggu.
- Google Sheet: *File → Version history*; *File → Make a copy* sebelum sesi baharu.
