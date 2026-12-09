# Sistem Koperasi Sekolah — Pakej Pasang (SMT Melaka)

Folder ini mengandungi **semua** yang diperlukan: kod portal pelajar (Google), portal admin PC, panduan, templat dan data stok 2025.
Ikut bahagian **A → B → C** mengikut urutan. Anggaran masa: 1–1.5 jam. Lakukan sekurang-kurangnya **2 minggu sebelum pendaftaran**.

## Isi folder

| Folder | Isi | Digunakan di |
| --- | --- | --- |
| `01-Google-Apps-Script` | `Code.gs`, `Sekolah.gs`, `Seed.gs` (stok sebenar 2025), `Pelajar.html`, `QRLib.html`, `Admin.html` | Bahagian A |
| `02-PC-Koperasi\pc-koperasi` | Portal admin PC (pakej sudah lengkap — tidak perlu internet untuk pasang) | Bahagian B |
| `03-Panduan` | Panduan penuh, pilihan hosting, demo bergambar | Rujukan |
| `04-Templat` | Templat katalog kosong (sekolah lain), contoh CSV senarai pelajar | Sekolah lain / Bahagian B |
| `05-Data-Stok-2025` | STOK 2026.xlsx yang ditukar ke CSV + padanan dengan katalog | Rujukan Cikgu |
| `00-PASANG-NODEJS-DAN-GOOGLE-DRIVE.bat` | Pasang Node.js LTS + Google Drive for Desktop secara automatik (winget) | Bahagian B langkah 1 |
| `06-Muat-Turun.txt` | Pautan Node.js & Google Drive for Desktop (jika perlu pasang manual) | Bahagian B |
| `Koperasi-Sistem-dengan-pakej-offline.zip` | Salinan penuh folder ini **berserta pakej Node** (`node_modules`) — hanya untuk PC tanpa internet | Bahagian B (pilihan) |

## Gambaran sistem

- **Portal pelajar** = Google Apps Script Web App, dihoskan oleh Google (percuma, 24 jam, log masuk DELIMa). Tiada Cloudflare atau pelayan diperlukan — lihat `03-Panduan\HOSTING-PORTAL-PELAJAR.md`.
- **Google Sheet** = stok, pesanan, tetapan. Guru boleh ubah stok & harga terus di sini.
- **PC koperasi** = portal admin (semak slip, bungkus, cetak, data pelajar & no. KP). Berhubung dengan Google melalui folder Drive **Koperasi-Sync**.
- Semua bahagian Google dalam **satu akaun DELIMa pemilik** (guru pengurus), atau dalam Shared Drive sekolah (lebih baik untuk serah tugas — lihat Bahagian E).

## Bahagian A — Google Sheet, Drive & portal pelajar (±30 minit, mana-mana komputer)

1. Log masuk Google dengan akaun DELIMa pemilik. Buka [sheets.new](https://sheets.new) → namakan **Koperasi SMT Melaka**.
2. *(Pilihan, disyorkan)* Jika sekolah ada **Shared Drive** koperasi: cipta folder di dalamnya, salin ID folder (teks selepas `/folders/` dalam URL). Pindahkan Sheet ke Shared Drive itu.
3. Dalam Sheet: **Extensions → Apps Script**. Namakan projek **Koperasi SMT Melaka**.
4. Cipta 6 fail dan salin isi dari `01-Google-Apps-Script` (buka fail dengan Notepad → Ctrl+A → Ctrl+C):
    - `Code.gs` — ganti isi fail sedia ada
    - `Sekolah.gs` — **+ → Script**. Semak nama, bank, sesi. Jika guna Shared Drive, tampal ID folder ke `FOLDER_INDUK_ID`.
    - `Seed.gs` — **+ → Script** (katalog + stok sebenar 2025)
    - `Pelajar` — **+ → HTML** (tulis nama tanpa `.html`)
    - `QRLib` — **+ → HTML** (tulis nama tanpa `.html`)
    - `Admin` — **+ → HTML** (tulis nama tanpa `.html`; portal admin telefon, Bahagian H)
5. **Save** (ikon disket). Pilih fungsi **`setup`** di bar atas → **Run**.
6. Benarkan akses: **Review permissions** → pilih akaun → jika keluar "Google hasn't verified this app": **Advanced → Go to Koperasi SMT Melaka** → **Allow**. (Biasa untuk skrip sendiri. Kebenaran "Send email as you" diperlukan untuk emel notifikasi hajat.)
7. Log "Setup selesai" → semak: Sheet ada tab **Stok, Pesanan, Pelajar, LogStok, Alert, Tetapan, Hajat, Akaun, Mesej**; Google Drive ada folder **Koperasi-Sync** (dengan `masuk`, `keluar`, `hasil`).
8. Tab **Tetapan**: semak `BANK_AKAUN`, `BANK_PEMILIK`, `SESI`, `AMBANG_HABIS` (2), `TEMPOH_TEMPAHAN_JAM` (24/72). `DUITNOW_PAYLOAD` = teks QR koperasi; `DUITNOW_MOD` = `STATIK` sehingga ujian RM1.00 berjaya. **Jangan ubah** `FOLDER_SYNC` / `FOLDER_IDS`.
9. Tab **Stok**: semak harga dan item bertanda "PERLU ISI" dalam `05-Data-Stok-2025\padanan-katalog.csv`.
10. **Hosting portal pelajar:** Apps Script → **Deploy → New deployment → ⚙ → Web app**
    - Description: `Portal pelajar`
    - Execute as: **Me**
    - Who has access: **Anyone within moe-dl.edu.my**
    - **Deploy** → salin URL yang berakhir `/exec`. Inilah alamat portal pelajar — sudah boleh dibuka oleh semua pelajar DELIMa, 24 jam.
11. **Google Site** (selepas Cikgu setuju): *Insert → Embed → By URL* → tampal URL `/exec`, atau tambah butang **Beli sekarang** yang memaut ke URL itu (lebih baik pada telefon). Buang embed Gemini lama.

Kemas kini kod kemudian: tampal kod baharu → **Run `setup` sekali lagi** (menambah tab & tetapan baharu, data sedia ada tidak diusik) → **Deploy → Manage deployments → ✎ → Version: New version → Deploy**. URL kekal sama.

**Keselamatan Sheet:** kongsi Google Sheet dengan guru/admin koperasi sahaja, jangan dengan pelajar. Tab **Akaun** hanya menyimpan hash kata laluan, tetapan dan pesanan tetap data sulit.

## Bahagian B — PC koperasi (±20 minit)

1. Pada pendrive, klik dua kali **`00-PASANG-NODEJS-DAN-GOOGLE-DRIVE.bat`** → tekan **Yes** jika Windows minta kebenaran. Ia memasang **Node.js LTS** dan **Google Drive for Desktop** (perlu internet, ±5 minit). Jika PC tiada `winget`, ia membuka halaman muat turun rasmi untuk dipasang secara manual. **Mulakan semula PC** selepas itu.
2. Buka **Google Drive** (menu Start) → log masuk akaun DELIMa pemilik (sama seperti Bahagian A).
3. Tetapan Drive for Desktop (ikon roda gigi → Preferences): **My Drive → Mirror files**. Tunggu sehingga folder **Koperasi-Sync** kelihatan dalam File Explorer (biasanya `G:\My Drive\Koperasi-Sync`).
4. Salin folder `02-PC-Koperasi\pc-koperasi` dari pendrive ke `C:\Koperasi\pc-koperasi`. (Jangan jalankan terus dari pendrive.)
5. Dalam `C:\Koperasi\pc-koperasi`, klik dua kali **`pasang-windows.bat`**:
    - Folder Koperasi-Sync dicari secara automatik → tekan **Enter** untuk terima.
    - "Admin buka portal dari PC lain?" → **Enter** (Tidak) kecuali perlu.
    - "Hidupkan automatik bila PC dihidupkan?" → **Enter** (Ya).
    - Tekan sebarang kekunci → portal admin bermula. **Jangan tutup tetingkap hitam.**
6. Buka pelayar: **http://localhost:3001** → cipta akaun admin pertama (nama pengguna sendiri, kata laluan ≥ 8 aksara).
7. Tab **Segerak & QR** → mesti "● Disegerak" dengan masa terkini. Tab **Stok** → item dari Google Sheet kelihatan.
8. Tab **Pelajar → Import CSV** → senarai pelajar (format: `04-Templat\senarai-pelajar-contoh.csv`).
9. Settings → Power → **Sleep: Never** semasa musim pendaftaran. Selepas ini, mulakan portal dengan **`mula-koperasi.bat`** jika perlu.

### Pilihan: pasang tanpa internet (zip offline)

Biasanya **tidak perlu** — PC koperasi ada internet, jadi `pasang-windows.bat` memuat turun pakej sendiri (±1 minit).
Gunakan zip offline hanya jika PC tiada internet semasa memasang:

1. Pada pendrive, klik kanan **`Koperasi-Sistem-dengan-pakej-offline.zip`** → **Extract All…** → pilih `C:\Koperasi` → **Extract**.
2. Buka `C:\Koperasi\Koperasi-Sistem\02-PC-Koperasi\` → salin folder **`pc-koperasi`** (yang ini ada subfolder `node_modules`) ke `C:\Koperasi\pc-koperasi`.
3. Teruskan dari langkah 5 di atas (`pasang-windows.bat`). Ia akan memaparkan "Pakej sudah ada - tidak perlu internet" dan terus ke tetapan.

Nota: Node.js dan Google Drive for Desktop tetap perlu dipasang dahulu (`00-PASANG-NODEJS-DAN-GOOGLE-DRIVE.bat` memerlukan internet; tanpa internet, muat turun installer di PC lain), dan Google Drive memerlukan internet untuk segerak semasa sistem digunakan.

## Bahagian C — Ujian akhir (seminggu sebelum pendaftaran)

- [ ] Akaun pelajar ujian buka URL `/exec` → isi profil → **Auto-pilih semua item wajib** → item betul ikut aliran, jantina, asrama.
- [ ] Buat pesanan → stok dalam Sheet berkurang.
- [ ] Imbas QR → bayar RM1.00 → muat naik slip.
- [ ] Dalam 1–2 minit pesanan muncul di portal admin PC → **Sahkan → Dibungkus → cetak slip → Diambil**.
- [ ] Status di portal pelajar ikut berubah.
- [ ] Tukar satu stok kepada 2 dalam Sheet → pelajar nampak "Habis Dijual", admin dapat alert.
- [ ] Tekan **🔔 Maklumkan saya** pada barang habis → tambah stok di PC → dalam ±1 minit pelajar nampak notis hijau dan menerima emel.
- [ ] **💬 Tanya koperasi** → hantar mesej + gambar → admin balas dari tab **Mesej** → balasan muncul di portal pelajar.
- [ ] *(Jika F3 diaktifkan)* Jana akaun untuk pelajar ujian → buka URL kedua dalam tetingkap Incognito → log masuk → data sama seperti DELIMa.
- [ ] Batalkan pesanan ujian. Edarkan URL portal kepada pelajar (Google Site / kumpulan kelas). Cadangan: buka pembelian ikut tingkatan/kelas mengikut jadual.

## Bahagian D — Serah tugas kepada guru lain

**Google** (jika fail dalam My Drive guru lama):
1. Guru lama: Sheet → **Share** → tambah guru baharu → **Transfer ownership**. Ulang untuk folder **Koperasi-Sync** dan setiap subfolder (Ctrl+A dalam setiap folder — pemilikan folder tidak membawa fail di dalamnya).
2. Guru baharu: pastikan Koperasi-Sync dalam **My Drive** sendiri (seret dari "Shared with me" jika perlu).
3. Guru baharu: Apps Script → jalankan **`setup`** (pencetus baharu; data tidak disentuh) → **Deploy → New deployment → Web app** → URL `/exec` baharu → kemas kini Google Site.
4. Guru lama: Apps Script → **Triggers (ikon jam)** → padam pencetus `prosesSync` → **Manage deployments** → arkibkan deployment lama.

*(Jika guna Shared Drive: cukup tambah guru baharu sebagai Manager, kemudian langkah 3–4.)*

**PC koperasi:**
1. Guru lama: portal admin → **Admin & Backup → Tambah admin baru** untuk guru baharu. Guru baharu log masuk → nyahaktif akaun lama.
2. Drive for Desktop: guru lama **Sign out** → guru baharu log masuk (Mirror files).
3. Klik dua kali **`pasang-windows.bat`** sekali lagi supaya laluan folder baharu dikesan.
4. Kata laluan admin hilang: Command Prompt → `cd C:\Koperasi\pc-koperasi` → `npm run reset-admin -- namapengguna katalaluanbaru`.

**Tukar PC:** salin folder `C:\Koperasi\pc-koperasi\data` dari PC lama ke PC baharu (lokasi sama) sebelum `pasang-windows.bat`. Hanya **satu PC** menjalankan portal admin pada satu masa.

## Bahagian E — Sekolah lain / guru lain

Hanya dua fail berbeza antara sekolah:
- `Sekolah.gs` — nama koperasi, bank, sesi, `TINGKATAN` (cth `T1=Tingkatan 1, T2=Tingkatan 2`), `ALIRAN` (cth `UMUM=Umum`), `FOLDER_INDUK_ID`.
- `Seed.gs` — guna `04-Templat\Seed-kosong.gs`, kemudian import katalog sendiri ke tab Stok (`04-Templat\katalog-templat.csv`, panduan lajur dalam `04-Templat\PANDUAN-KATALOG.md`).

Selepas `setup()`, semua tetapan boleh diubah terus dalam tab **Tetapan** tanpa menyentuh kod.

## Bahagian F — Hajat, mesej & log masuk kata laluan

### F1. Hajat (senarai hajat barang habis) — aktif secara lalai
- Barang **Habis Dijual** ada butang **🔔 Maklumkan saya bila ada stok**. Pelajar boleh lihat & batal hajat dalam **Pesanan & Hajat**.
- Bila stok ditambah (portal admin atau terus dalam Sheet), dalam ±1 minit: portal pelajar memaparkan notis hijau, dan emel dihantar ke emel MOE pelajar (dari akaun pemilik skrip).
- Hajat **bukan tempahan** — stok tidak diasingkan; siapa cepat membeli dia dapat. Hajat ditanda "Sudah dibeli" bila pelajar membeli barang itu.
- Portal admin → tab **Hajat**: berapa pelajar menunggu setiap barang (panduan restock) + butang **Tambah stok**. Juga lajur 🔔 dalam tab **Stok**.
- Tetapan: `HAJAT_EMEL` = `YA`/`TIDAK`; `PORTAL_URL` = pautan dalam emel (cth URL Google Site). Kuota emel Google dipantau; jika habis, notis dalam portal tetap dipaparkan.

### F2. Mesej pelajar ↔ koperasi — aktif secara lalai
- Portal pelajar → **💬 Tanya koperasi**: teks + gambar (pilihan). Satu thread bagi setiap pelajar; semua soalan dalam thread yang sama. Had 30 mesej sehari setiap pelajar.
- Portal admin → tab **Mesej**: peti masuk (belum dibaca di atas), balas, lihat gambar, **Padam sejarah pelajar ini** atau **Padam semua sejarah** (memadam mesej & gambar di PC dan Google).
- Pelajar nampak balasan dalam ±1 minit (lencana merah pada butang). Admin nampak "✓ dibaca".

### F3. Log masuk nama pengguna & kata laluan — PILIHAN, mati secara lalai
Untuk pelajar yang tidak dapat guna akaun DELIMa. **Akaun hanya dicipta oleh admin** dan setiap akaun dipautkan kepada emel MOE pelajar — sejarah pesanan, hajat & mesej sama seperti log masuk DELIMa. Pelajar yang log masuk DELIMa dikenali secara automatik.

**Pertimbangan keselamatan (baca dahulu):** pelajar tanpa sesi DELIMa tidak boleh membuka URL "Anyone within moe-dl.edu.my". Jadi ciri ini memerlukan **deployment kedua** yang dibuka kepada **Anyone** (internet). Sesiapa boleh membuka halaman log masuk itu, tetapi semua data memerlukan kata laluan yang sah. Perlindungan yang dibina:
- PC hanya menghantar **hash PBKDF2-SHA256 + garam rawak**; kata laluan asal dipaparkan **sekali** kepada admin untuk dicetak dan tidak disimpan di PC, Drive atau Sheet. Fail arahan akaun dipadam dari Drive selepas diproses.
- Kata laluan jana: 10 aksara huruf + nombor (rawak). Kata laluan sendiri: min 8 aksara, mesti ada huruf dan nombor.
- 5 cubaan salah bagi satu nama pengguna = dikunci 15 minit; had keseluruhan 200 cubaan salah / 10 minit.
- Sesi 6 jam, satu sesi aktif bagi setiap pelajar; tukar kata laluan atau nyahaktif = sesi lama tamat serta-merta.
- Fungsi pentadbir (`setup`, `prosesSync`) hanya boleh dijalankan oleh pemilik skrip.

**Cara aktifkan:**
1. Tab **Tetapan** dalam Sheet: `LOGIN_KATA_LALUAN` = `YA`.
2. Apps Script → **Deploy → New deployment → Web app** → Description `Portal pelajar (kata laluan)` → Execute as **Me** → Who has access **Anyone** → **Deploy**. Salin URL `/exec` kedua ini.
3. Kekalkan URL pertama (DELIMa) untuk semua pelajar. Berikan URL kedua hanya kepada pelajar yang perlu (atau letak butang kedua "Log masuk tanpa DELIMa" dalam Google Site).
4. PC koperasi → tab **Pelajar & akaun**: butang **Akaun** pada setiap pelajar (nama pengguna & kata laluan sendiri, atau kosongkan untuk dijana), atau **Jana akaun untuk semua pelajar dalam senarai ini**. Cetak slip / muat turun CSV **sebelum menutup** tetingkap. ✓ hijau = akaun sudah aktif di portal (±1 minit).
5. Lupa kata laluan: butang **Akaun** → Simpan (kata laluan baharu). Pelajar tamat sekolah: **Nyahaktif akaun**.

Untuk mematikan: `LOGIN_KATA_LALUAN` = `TIDAK` dan **Archive** deployment kedua (Manage deployments).
Pilihan lanjutan: `KATA_LALUAN_ITERASI` dalam `.env` PC (lalai 2000; lebih tinggi = lebih kuat tetapi log masuk lebih perlahan).

## Bahagian G — Graduasi / padam data pelajar

Untuk pelajar tamat sekolah, berpindah, atau permintaan padam data. PC koperasi → tab **Pelajar & akaun** → **🎓 Graduasi / padam pelajar…**
1. Tapis ikut **Tingkatan** / **Kelas** atau cari nama → tanda pelajar (atau **Pilih semua yang dipapar**). Pelajar yang masih ada pesanan aktif (belum *Diambil* / *Batal* / *Ditolak*) tidak boleh dipilih.
2. Taip **PADAM** → **Arkib & padam pelajar dipilih** → sahkan.
3. Sistem membuat **arkib dahulu** dalam `C:\Koperasi\pc-koperasi\data\arkib\graduasi-<tarikh>\` (`data.json` semua rekod termasuk No. KP, `pesanan.csv` untuk Excel, folder `fail` dengan slip & gambar). Kemudian data dipadam dari PC serta-merta, dan dari Google Sheet & Drive dalam ±1 minit.
4. Setiap graduasi direkod dalam **Log audit** (Admin & Backup → Eksport → Log audit).

Simpan folder arkib di tempat selamat (ia mengandungi No. KP) dan padam apabila tempoh simpanan rekod kewangan sekolah tamat.

## Bahagian H — Portal admin telefon

Untuk guru menyemak slip dan membalas mesej dari telefon tanpa PC. Portal ini berada dalam web app Google yang sama, jadi tiada pemasangan baharu.

1. Sheet → tab **Tetapan** → `ADMIN_EMEL`: tulis emel DELIMa guru admin, dipisah koma (contoh `guru1@moe-dl.edu.my, guru2@moe-dl.edu.my`). Pemilik Sheet sentiasa dibenarkan. (Atau isi `ADMIN_EMEL` dalam `Sekolah.gs` sebelum `setup`.)
2. Buka URL portal pelajar (deployment DELIMa, berakhir `/exec`) dan tambah **`?admin=1`** di hujung, contoh `https://script.google.com/macros/s/…/exec?admin=1`.
3. Pada telefon: menu pelayar → **Add to Home screen** supaya ia dibuka seperti aplikasi.

Boleh dibuat dari telefon:
- **Semak**: lihat slip (gambar/PDF), no. rujukan bank & jumlah → **Sahkan bayaran** atau **Tolak** (dengan sebab).
- **Pesanan**: cari & tapis ikut status, tukar status (Dibungkus → Sedia diambil → Diambil, Batal).
- **Mesej**: baca dan balas mesej pelajar.
- **Stok**: lihat baki, alert & bilangan hajat, tambah/tolak stok.

Kekal di PC sahaja (sengaja, untuk keselamatan): No. KP & pangkalan data pelajar penuh, eksport, backup, akaun kata laluan, graduasi dan padam mesej.

Keselamatan:
- Hanya emel dalam `ADMIN_EMEL` (atau pemilik) boleh buka; orang lain melihat "Akses ditolak".
- Berfungsi hanya melalui deployment **DELIMa**. Log masuk kata laluan pelajar tidak pernah diberi akses admin.
- Setiap perubahan direkod sebagai `WEB:emel guru` dan sampai ke PC dalam ±1 minit.
- Buang emel dari `ADMIN_EMEL` apabila guru bertukar.

## Cetak pesanan berkelompok (jimat kertas)

PC koperasi → tab **Pesanan**:
1. Cari pelajar dengan no. pesanan, nama, emel MOE, **nama pengguna** atau **No. KP**, atau tapis status/kelas. Tekan **nama pelajar** untuk papar semua pesanannya sahaja (dengan jumlah dibayar).
2. Tanda pesanan (☑) atau **Pilih semua yang dipapar**.
3. Pilih **Satu slip setiap pesanan** atau **Satu slip setiap pelajar (gabung)**, dan bilangan **slip / halaman A4** (1–12, lalai 6; disimpan sebagai tetapan, juga dalam tab Admin & Backup).
4. **🖨 Cetak** → dalam tetingkap cetak pilih A4, skala 100%. Gunting ikut garisan putus-putus.

Setiap slip: pelajar, kelas, emel/nama pengguna, No. KP (4 digit terakhir sahaja), barang dengan kotak tanda, jumlah, jumlah dibayar & disahkan, status, no. rujukan bank dan ruang tandatangan.

## Panduan bergambar

Folder `03-Panduan` mengandungi tiga PDF dengan gambar skrin bertanda nombor untuk setiap butang:
- `Panduan-1-Portal-Pelajar.pdf`
- `Panduan-2-Portal-Admin-PC.pdf`
- `Panduan-3-Portal-Admin-Telefon.pdf`

## Di mana data disimpan

| Data | Google Sheet (akaun pemilik) | Google Drive `Koperasi-Sync` | PC koperasi (`C:\Koperasi\pc-koperasi\data`) |
| --- | --- | --- | --- |
| Stok, harga, katalog | tab **Stok**, **LogStok**, **Alert** | `stok.json` (salinan) | salinan untuk paparan |
| Profil pelajar (nama, kelas, aliran) | tab **Pelajar** | — | `koperasi.db` (+ **No. KP**, hanya di PC) |
| Pesanan & status | tab **Pesanan** | `masuk\KOP….json` | `koperasi.db` |
| Slip bayaran | — | `masuk\KOP…_resit_…` | `resit\` (arkib) |
| Hajat | tab **Hajat** | dalam `stok.json` | `koperasi.db` |
| Mesej & gambar | tab **Mesej** | `masuk\MESEJ_….json`, `masuk\LAMPIRAN_…` | `koperasi.db`, `lampiran\` |
| Akaun log masuk pelajar | tab **Akaun** (hash sahaja) | — | nama pengguna sahaja (tiada kata laluan) |
| Admin PC, log audit, backup | — | — | `koperasi.db`, `backup\`, `arkib\` |
| Tetapan sekolah | tab **Tetapan** | `stok.json` | — |

Padam data seorang/sekumpulan pelajar: gunakan Bahagian G (jangan padam baris secara manual). Padam mesej sahaja: tab **Mesej**.

## Folder Koperasi-Sync (Google Drive)

Dicipta sendiri oleh `setup()`. Jangan tukar nama, pindah, padam atau edit fail di dalamnya.

| Subfolder / fail | Isi |
| --- | --- |
| `masuk\` | Pesanan & slip bayaran pelajar |
| `keluar\` | Arahan dari PC (sahkan, bungkus, tambah stok) |
| `keluar\selesai\` | Arahan yang sudah diproses |
| `hasil\` | Keputusan setiap arahan |
| `masuk\MESEJ_*.json`, `masuk\LAMPIRAN_*` | Thread mesej pelajar & gambar |
| `stok.json` | Salinan stok, alert, hajat & tetapan sekolah |

## Backup & masalah biasa

- Backup automatik setiap hari: `C:\Koperasi\pc-koperasi\data\backup` (30 hari). **Setiap minggu salin folder `data` ke pendrive ini** (folder berasingan, simpan di tempat selamat — ia mengandungi no. KP pelajar).
- Google Sheet: *File → Version history*. Sebelum sesi baharu: *File → Make a copy*.

| Tanda | Tindakan |
| --- | --- |
| Portal admin "● Tiada segerak" | Semak Drive for Desktop log masuk; klik `pasang-windows.bat` semula |
| Pesanan baharu tidak muncul di PC | Jalankan `setup` sekali lagi dalam Apps Script (akaun pemilik) |
| Pelajar "Sila log masuk dengan akaun @moe-dl.edu.my" | Pelajar mesti guna akaun DELIMa; semak deployment "Anyone within moe-dl.edu.my" |
| Pelajar "Sistem sibuk" | Terlalu ramai serentak — cuba sebentar lagi; jadualkan pembelian ikut kelas |
| Pelajar tidak nampak perubahan kod | **Manage deployments → New version** |
| Bank tolak QR / jumlah tidak terisi | `DUITNOW_MOD` = `STATIK` |
| `node` / `npm` tidak dikenali | Pasang Node.js LTS, mulakan semula PC |
| Emel hajat tidak sampai | Jalankan `setup` sekali (beri kebenaran emel); semak `HAJAT_EMEL` = `YA`; pelajar semak folder Spam |
| Pelajar "Sila log masuk" pada URL kata laluan | `LOGIN_KATA_LALUAN` = `YA`; akaun ✓ di tab Pelajar & akaun; deployment kedua = **Anyone** |
| Pelajar "Terlalu banyak cubaan salah" | Tunggu 15 minit, atau set semula kata laluan di PC |

Demo dalam talian (data rekaan): https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/ · Kod: https://github.com/sivaramanrajamanickam/koperasi-smt-melaka
