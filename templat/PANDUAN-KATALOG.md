# Templat katalog (tab Stok)

Satu baris = satu SKU (satu saiz/jantina bagi satu barang). Import ke tab **Stok**:
Google Sheet → **File → Import → Upload** `katalog-templat.csv` → *Import location: Append to current sheet*.
(Atau salin-tampal dari Excel. Baris pertama tab Stok ialah tajuk — jangan ubah.)

| Lajur | Isi | Contoh |
| --- | --- | --- |
| SKU | Kod unik setiap baris | `T1-BAJU-L-M` |
| ProdukID | Sama bagi semua saiz satu barang (dikumpul jadi satu kad) | `T1-BAJU` |
| Tingkatan | Kod dalam tetapan `TINGKATAN` | `T1` |
| Kategori | Tab kategori dalam portal | `Pakaian` |
| Nama / Keterangan | Dipaparkan kepada pelajar | |
| Jantina, Saiz | Kosong jika tiada pilihan | `LELAKI`, `M` |
| Harga | RM | `30` |
| Stok | Kuantiti sedia ada (dalam pakej jika barang dijual berpakej) | `40` |
| Pratempah | Biarkan 0 (diisi sistem) | `0` |
| BenarPratempah | `YA` = boleh tempah walaupun habis | `YA` |
| JejakStok | `TIDAK` untuk yuran/perkhidmatan | `YA` |
| Wajib | `YA` = dimasukkan oleh butang *Auto-pilih item wajib* | `YA` |
| Aliran | `ALL` atau kod aliran, dipisah koma | `ALL` |
| UntukJantina | `ALL`, `LELAKI` atau `PEREMPUAN` | `ALL` |
| Kediaman | `ALL`, `ASRAMA` atau `HARIAN` | `ASRAMA` |
| Aktif | `TIDAK` = disembunyikan | `YA` |
| Susunan | Nombor susunan paparan | `1` |
