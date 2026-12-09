# Demo langkah demi langkah

Demo menjalankan **kod sebenar** sistem (portal pelajar Apps Script, portal admin PC dan logik segerak) dalam satu komputer.
"Google" disimulasikan: tiada akaun Google diperlukan. Semua data ialah **rekaan**.

## Demo dalam talian (tanpa pasang apa-apa)

Buka dalam pelayar. Data rekaan sahaja, disimpan dalam pelayar anda, dan dikongsi antara tiga tab:

- Halaman utama: https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/
- Portal pelajar: https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/student.html
- Portal admin (log masuk `demo` / `demo1234`): https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/admin.html
- Google Sheet (paparan): https://sivaramanrajamanickam.github.io/koperasi-smt-melaka/sheet.html

Demo ini menjalankan kod `apps-script/Code.gs` yang sebenar dalam pelayar (folder `demo-web/`), dan dibina semula setiap kali `main` dikemas kini.

## Mula

Perlu [Node.js 22 atau lebih baharu](https://nodejs.org).

```bash
cd pc-koperasi
npm install
npm run demo
```

| Apa | Alamat | Nota |
|---|---|---|
| Portal pelajar | http://localhost:3000 | Pilih akaun pelajar demo di bar hitam atas |
| "Google Sheet" | http://localhost:3000/sheet | Paparan tab Sheet, dimuat semula setiap 10 saat |
| Portal admin | http://localhost:3001 | `demo` / `demo1234` |

Dalam demo, "pencetus" Apps Script berjalan setiap 5 saat (sebenar: setiap minit), jadi kesan tindakan admin muncul dalam beberapa saat.

Data sedia ada ketika demo bermula:

| Pelajar (rekaan) | Keadaan pesanan |
|---|---|
| Ahmad Ali Bin Demo (4 KEJ 1) | Semua item wajib, bukti bayaran dihantar → **perlu disemak** |
| Siti Aminah Binti Demo (4 PERD 2) | Baju perempuan M sudah habis → **pratempah**; bayaran **disahkan** |
| Tan Mei Ling (Demo) (4 SP 1) | **Dibungkus**, sedia untuk diambil |
| Rajesh A/L Demo (5 KEJ 1) | **Belum bayar** (stok ditempah 24 jam) |
| Nur Pelajar Baru (Demo) | Isi profil sendiri, **belum ada** dalam pangkalan data PC |

---

## 1. Pelajar: katalog & stok langsung

![Katalog pelajar](gambar/01-pelajar-katalog.png)

- Pelajar log masuk automatik dengan akaun DELIMa (dalam demo: pilih di bar atas).
- Profil (tingkatan, aliran, jantina, asrama) menapis item wajib. **Auto-pilih semua item wajib** mengisi troli.
- Setiap kad menunjukkan stok yang boleh dibeli. Bila stok ≤ 2: **HABIS DIJUAL** (atau *boleh pratempah* jika dibenarkan).

## 2. Troli & pesanan

![Troli](gambar/02-pelajar-troli.png)

Pelajar isi nama & telefon penjaga, kemudian **Sahkan pesanan**. Stok terus ditolak dalam Google Sheet dan ditempah selama 24 jam.

## 3. Bayaran & muat naik slip

![Bayaran](gambar/03-pelajar-bayaran.png)

- Akaun Bank Rakyat koperasi + **no. pesanan** sebagai rujukan.
- QR DuitNow (dalam demo: QR rekaan, tidak boleh dibayar).
- Pelajar muat naik slip bank dan no. rujukan transaksi.
- **Cuba:** pilih fail gambar/PDF dan tekan *Hantar bukti bayaran*. Pesanan muncul di portal admin dalam beberapa saat.

## 4. Pesanan saya

![Pesanan saya](gambar/04-pelajar-pesanan-saya.png)

Pelajar boleh lihat status, batalkan pesanan yang belum dibayar, dan cetak resit (rasmi selepas koperasi sahkan).

## 5. Google Sheet

![Sheet Stok](gambar/05-sheet-stok.png)
![Sheet Pesanan](gambar/06-sheet-pesanan.png)

- Tab **Stok** ialah sumber stok sebenar. Admin boleh ubah harga, tambah produk atau betulkan stok terus di sini.
- Tab **Pesanan**, **Alert**, **LogStok** (setiap perubahan stok), **Pelajar** (nama & kelas sahaja, tanpa No. KP), **Tetapan**.

## 6. Portal admin PC: pesanan

![Admin pesanan](gambar/07-admin-pesanan.png)

Kad di atas: bukti perlu disemak, perlu dibungkus, sedia diambil, menunggu bayaran, pratempah, jualan. Bar merah = item perlu restock.

## 7. Semak slip & sahkan

![Semak bukti](gambar/08-admin-semak-bukti.png)

- Slip bayaran dipaparkan dari **arkib dalam PC**.
- *Rekod PC* menunjukkan sama ada pembeli ada dalam pangkalan data pelajar (dengan No. KP).
- **Sahkan** atau **Tolak** (dengan sebab). Tolak = stok dipulangkan automatik.
- **Cuba:** sahkan pesanan Ahmad Ali. Status bertukar dalam beberapa saat, dan pelajar nampak "Bayaran disahkan" + resit rasmi.
- Butang **🖨 Slip** mencetak senarai bungkus dengan kotak semak.

## 8. Stok, alert & pratempah

![Stok](gambar/09-admin-stok.png)
![Alert](gambar/10-admin-alert.png)

- Tambah/tolak stok dari PC → dihantar ke Sheet. **Cuba:** tambah 10 unit *Set Papan Lukis* dan lihat alert hilang.
- Pratempah: bila barang tiba, tekan **Tunai**.

## 9. Pangkalan data pelajar (dalam PC sahaja)

![Pelajar](gambar/11-admin-pelajar.png)

- Import CSV senarai kelas (contoh: `docs/contoh/senarai-pelajar-contoh.csv`).
- No. MyKad kekal dalam PC. Hanya nama, kelas, tingkatan dihantar ke Sheet supaya profil pelajar dikunci.
- Pembeli yang belum berdaftar dipaparkan dalam kotak kuning untuk disahkan.

## 10. Segerak, QR, admin & backup

![Segerak](gambar/12-admin-segerak.png)

- Status folder segerak, arahan yang menunggu atau gagal.
- Uji teks QR DuitNow koperasi sebelum dimasukkan ke Sheet.
- Tab *Admin & Backup*: tambah admin baru bila admin bertukar, backup harian automatik, eksport CSV (Excel).
