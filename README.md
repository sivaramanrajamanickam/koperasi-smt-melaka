# Sistem Koperasi SM Teknik Melaka

Sistem jualan keperluan sekolah & asrama untuk Koperasi SMT Melaka (Sesi 2026).

> **English summary:** Students order online through a Google Apps Script portal (signed in with their DELIMa `@moe-dl.edu.my` account), pay by bank transfer and upload the slip. Stock lives in Google Sheets and drops automatically. The co-op admin works on a local PC portal that keeps the full student database and a slip archive, and syncs with the Sheet through a Google Drive for Desktop folder, so no server or tunnel is exposed. Run `npm run demo` in `pc-koperasi/` to try everything on one computer with made-up data.

## Cara sistem berfungsi

```
   PELAJAR (telefon / komputer)                       GOOGLE (akaun koperasi @moe-dl.edu.my)
 ┌──────────────────────────────┐   log masuk DELIMa  ┌───────────────────────────────────────┐
 │ Google Site → Portal Pelajar │ ──────────────────▶ │ Apps Script (apps-script/)             │
 │  • katalog + stok langsung    │                     │ Google Sheet: Stok, Pesanan, Pelajar,  │
 │  • troli, auto-pilih wajib    │ ◀────────────────── │   Alert, LogStok, Tetapan              │
 │  • QR / akaun bank + no. pesanan                    │ Folder Drive "Koperasi-Sync"           │
 │  • muat naik slip bayaran     │                     └───────────────┬───────────────────────┘
 └──────────────────────────────┘                                     │ Google Drive for Desktop
                                                                       ▼ (segerak ±1 minit)
                                                     ┌───────────────────────────────────────┐
                                                     │ PC KOPERASI (pc-koperasi/)             │
                                                     │ Portal admin: semak slip, sahkan,      │
                                                     │ bungkus, restock, alert, cetak slip    │
                                                     │ Pangkalan data pelajar (No. KP) + arkib │
                                                     │ slip + backup harian — kekal dalam PC   │
                                                     └───────────────────────────────────────┘
```

| Keperluan | Bagaimana |
|---|---|
| Pelajar lihat stok semasa | Katalog membaca tab **Stok** dalam Sheet; dimuat semula setiap minit |
| Stok berkurang automatik | Stok ditempah sebaik pelajar sahkan pesanan; dipulangkan jika batal, ditolak atau tiada bayaran dalam 24 jam |
| Tinggal 2 → "Habis Dijual" + alert | `AMBANG_HABIS = 2` (tab Tetapan). Alert dalam Sheet & portal admin |
| Stok bayangan (pratempah) | Lajur `BenarPratempah`. Jika YA, pelajar boleh pesan barang habis; dikira dalam lajur `Pratempah` |
| Bayaran manual + resit | Pindahan bank / QR DuitNow, pelajar muat naik slip & no. rujukan. Satu no. rujukan hanya sekali |
| Rekod terikat akaun MOE | Web app dihadkan kepada domain `moe-dl.edu.my`; setiap pesanan direkod dengan emel pelajar |
| Data dalam PC | Pangkalan data pelajar penuh (No. KP), arkib slip, log audit, backup — dalam `pc-koperasi/data/` |
| Admin bertukar | Akaun admin PC boleh ditambah/dinyahaktif; Sheet dikongsi dari akaun koperasi (bukan akaun peribadi) |

## Ciri pelajar (v0.5)

- **Carian & susunan katalog**: cari nama barang, susun ikut nama atau harga.
- **Hajat**: "🔔 Maklumkan saya" pada barang habis; notis dalam portal + emel bila stok ditambah. Admin nampak permintaan setiap barang.
- **Sejarah penuh**: semua pesanan termasuk yang ditolak/batal (dengan sebab), dan senarai hajat.
- **Mesej**: satu thread pelajar ↔ koperasi (teks + gambar); admin balas dan boleh padam sejarah seorang pelajar atau semua.
- **Graduasi / padam pelajar** (portal admin): pilih kelas/tingkatan/pelajar → arkib di PC dahulu → padam profil, pesanan, slip, hajat, mesej & akaun dari Google dan PC; dilog dalam audit.
- **Cetak pesanan berkelompok** (portal admin PC): cari ikut nama pengguna / No. KP / emel, tanda pesanan, cetak 1–12 slip setiap A4 (lalai 6), satu slip setiap pesanan atau gabung setiap pelajar.
- **Panduan bergambar**: [pelajar](docs/panduan-bergambar/Panduan-1-Portal-Pelajar.pdf), [admin PC](docs/panduan-bergambar/Panduan-2-Portal-Admin-PC.pdf), [admin telefon](docs/panduan-bergambar/Panduan-3-Portal-Admin-Telefon.pdf).
- **Portal admin telefon** (`<URL portal>?admin=1`, hanya emel dalam `ADMIN_EMEL`): semak slip & sahkan/tolak, tukar status pesanan, balas mesej, tambah stok. No. KP, eksport & backup kekal di PC.
- **Log masuk kata laluan (pilihan, mati secara lalai)**: akaun dicipta admin sahaja, dipautkan kepada emel MOE; hash PBKDF2-SHA256, had cubaan, sesi 6 jam. Perlu deployment kedua "Anyone" — lihat `docs/PANDUAN-LENGKAP.md` Bahagian F3.

## Kandungan repo

| Folder | Isi |
|---|---|
| `apps-script/` | `Code.gs` (backend), `Sekolah.gs` (**tetapan sekolah — satu-satunya fail untuk diubah oleh sekolah lain**), `Pelajar.html` (portal pelajar), `Seed.gs` (katalog contoh SMT Melaka, 157 SKU), `QRLib.html` (penjana QR, MIT), `Admin.html` (portal admin telefon) |
| `templat/` | Katalog kosong untuk sekolah baharu: `katalog-templat.csv`, `PANDUAN-KATALOG.md`, `Seed-kosong.gs` |
| `pc-koperasi/` | Portal admin PC (Node.js 22+, SQLite terbina dalam). `npm start` untuk sebenar, `npm run demo` untuk demo, `npm test` untuk ujian. Pemasangan Windows: klik `pasang-windows.bat`. |
| `docs/` | [Panduan lengkap](docs/PANDUAN-LENGKAP.md), [Panduan pasang ringkas](docs/PANDUAN-PASANG.md), [Hosting portal pelajar](docs/HOSTING.md), [Demo langkah demi langkah](docs/DEMO.md), gambar skrin, contoh CSV pelajar |

## Demo dalam talian (tanpa pasang apa-apa)

Buka dalam pelayar. Data rekaan sahaja, disimpan dalam pelayar anda, dan dikongsi antara semua tab:

- Halaman utama: https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/
- Portal pelajar: https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/student.html
- Portal admin (log masuk `demo` / `demo1234`): https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/admin.html
- Portal admin telefon: https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/admin-telefon.html
- Google Sheet (paparan): https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/sheet.html

Demo ini menjalankan kod `apps-script/Code.gs` yang sebenar dalam pelayar (folder `demo-web/`), dan dibina semula setiap kali `main` dikemas kini.

## Cuba demo (5 minit)

```bash
cd pc-koperasi
npm install
npm run demo
```
Kemudian buka http://localhost:3000 (pelajar), http://localhost:3000/sheet ("Google Sheet") dan http://localhost:3001 (admin, `demo` / `demo1234`). Lihat [docs/DEMO.md](docs/DEMO.md).

Semua nama, emel, No. KP dan slip dalam demo ialah **data rekaan**.

## Perkara yang belum disahkan

- **QR DuitNow dengan jumlah & no. pesanan** (mod `DINAMIK_UJIKAJI`) dibina dengan mengubah QR statik koperasi. Ini bukan QR dinamik rasmi bank. Mesti diuji dengan beberapa aplikasi bank sebelum digunakan. QR dinamik rasmi (dengan pengesahan bayaran automatik) memerlukan akaun merchant melalui payment gateway. Mod lalai `STATIK` selamat digunakan.
- **Tetapan domain DELIMa**: web app perlu di-deploy sebagai *Anyone within moe-dl.edu.my*. Jika pentadbir domain menyekat, perlu bantuan pentadbir DELIMa sekolah.
- **Tafsiran "tinggal 2"**: 2 unit terakhir tidak dijual (penampan). Tukar `AMBANG_HABIS` kepada 0 untuk jual sehingga habis.
- Stok awal 20 setiap SKU ialah nilai contoh.
