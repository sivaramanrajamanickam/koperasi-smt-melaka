/**
 * TETAPAN SEKOLAH — satu-satunya fail yang perlu diubah untuk sekolah lain.
 *
 * Nilai di bawah hanya digunakan SEKALI, semasa setup() mencipta tab Tetapan.
 * Selepas itu, ubah terus dalam tab "Tetapan" Google Sheet (tidak perlu sentuh kod).
 *
 * Format TINGKATAN / ALIRAN:  KOD=Label, KOD=Label, ...
 *   KOD mesti sama dengan lajur Tingkatan / Aliran dalam tab Stok (katalog).
 */
const KONFIG_SEKOLAH = {
  NAMA_KOPERASI: 'Koperasi SMTMBP Berhad (SMT Melaka)',     // nama penuh: portal, resit, slip
  NAMA_PENDEK: 'Koperasi SMT Melaka',                       // tajuk portal
  SESI: '2026',
  DOMAIN: 'moe-dl.edu.my',                                  // hanya akaun domain ini boleh membeli
  BANK_NAMA: 'Bank Rakyat',
  BANK_AKAUN: '1101134524',
  BANK_PEMILIK: 'Koperasi Sekolah Menengah Teknik Melaka',
  TINGKATAN: 'T4=Tingkatan 4, T5=Tingkatan 5',
  ALIRAN: 'KEJURUTERAAN=Kejuruteraan, SAINS_PERTANIAN=Sains Pertanian, PERDAGANGAN=Perdagangan, LAIN=Lain-lain',
  // Kosong = folder Koperasi-Sync dicipta dalam My Drive pemilik.
  // Atau tampal ID folder dalam Shared Drive sekolah (bahagian akhir URL folder) supaya data tidak terikat pada seorang guru.
  FOLDER_INDUK_ID: '',
  // Emel DELIMa guru/admin yang boleh buka PORTAL ADMIN MUDAH ALIH (<URL portal>?admin=1). Dipisah koma.
  // Pemilik skrip sentiasa dibenarkan. Contoh: 'cikgu.a@moe-dl.edu.my, cikgu.b@moe-dl.edu.my'
  ADMIN_EMEL: '',
};
