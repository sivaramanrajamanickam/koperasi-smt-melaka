# Hosting portal pelajar — pilihan & cadangan

**Cadangan: Google Apps Script Web App** (yang sudah dibina dalam sistem ini), dipautkan dari Google Site sekolah.
Tiada pelayan, tiada domain, tiada Cloudflare, dan PC koperasi tidak perlu hidup 24 jam untuk pelajar membeli.

| Pilihan | Kos | PC perlu hidup 24 jam? | Log masuk DELIMa | Kerja penyelenggaraan | Sesuai? |
| --- | --- | --- | --- | --- | --- |
| **Apps Script Web App + Google Site** (cadangan) | Percuma | Tidak | Automatik (Google) | Tiada — Google uruskan pelayan & HTTPS | ✅ |
| Cloudflare Tunnel ke PC koperasi | Percuma (perlu domain sendiri ~RM50/tahun untuk URL tetap) | **Ya** | Perlu bina sendiri (Google OAuth) | Tinggi — PC sekolah terdedah ke internet, kemas kini keselamatan, elektrik/internet sekolah | ❌ tidak perlu lagi |
| ngrok / Tailscale Funnel | Percuma terhad / berbayar | Ya | Perlu bina sendiri | Sederhana–tinggi | ❌ |
| Pelayan awan (VPS, Render, dll.) | ~RM20–60/bulan | Tidak | Perlu bina sendiri | Sederhana; data pelajar di luar Google sekolah | ❌ |

## Kenapa bukan Cloudflare?
Cloudflare Tunnel diperlukan hanya jika portal pelajar berjalan **dalam PC koperasi** (reka bentuk v0.2).
Sejak Cikgu memilih stok dalam Google Sheet (v0.3), portal pelajar berjalan di pelayan Google:
- Sentiasa hidup, walaupun PC koperasi dimatikan atau internet sekolah terputus.
- Hanya akaun `@moe-dl.edu.my` boleh masuk; identiti pelajar disahkan oleh Google, bukan kata laluan buatan kita.
- PC koperasi tidak menerima sambungan dari internet langsung — lebih selamat untuk data no. KP pelajar.

## Had yang perlu tahu (Apps Script)
Sumber: [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) (disemak 9 Dis 2026; Google boleh ubah tanpa notis).
- **~30 pelaksanaan serentak** bagi setiap pemilik skrip (web app "Execute as: Me"). Setiap klik pelajar mengambil ~1–2 saat, jadi ratusan pelajar sehari tiada masalah. Jika seluruh sekolah membuka portal pada minit yang sama, sesetengah klik ditolak seketika — portal mencuba semula secara automatik dan memaparkan "Sistem sibuk" jika masih gagal.
- **Cadangan musim pendaftaran:** buka pembelian ikut tingkatan/kelas mengikut jadual (cth T4 hari Isnin, T5 hari Selasa).
- Pencetus segerak (setiap minit) menggunakan jauh di bawah had 6 jam/hari bagi akaun Workspace.

## Cara pelajar sampai ke portal
1. **Google Site sekolah:** *Insert → Embed → By URL* (URL `/exec`), atau butang **"Beli sekarang"** yang memaut ke URL `/exec` (lebih baik pada telefon).
2. Pautan pendek / kod QR ke URL `/exec` untuk ditampal di papan kenyataan atau kumpulan WhatsApp kelas.
3. URL `/exec` tidak berubah selagi deployment yang sama dikemas kini (*Manage deployments → New version*). URL hanya berubah apabila guru baharu membuat deployment baharu semasa serah tugas.

## Portal admin (PC koperasi)
Tidak perlu hosting. Ia berjalan dalam PC koperasi (http://localhost:3001) dan hanya boleh dibuka dari PC itu
(atau rangkaian sekolah jika dipilih semasa pemasangan).
