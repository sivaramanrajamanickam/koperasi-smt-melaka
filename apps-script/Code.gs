/**
 * SISTEM KOPERASI SEKOLAH — v0.4 (hibrid). Tetapan khusus sekolah: Sekolah.gs + tab Tetapan.
 *
 *  DALAM TALIAN (fail ini, Apps Script milik akaun koperasi @moe-dl.edu.my):
 *    - Google Sheet = sumber stok yang sah (tab Stok)
 *    - Portal pelajar (Pelajar.html), log masuk automatik dengan akaun DELIMa
 *    - Pesanan, tempahan stok, slip bayaran, alert "Habis Dijual"
 *
 *  PC KOPERASI (folder local-app/):
 *    - Portal admin, pangkalan data pelajar penuh (No. KP), arkib slip, backup
 *    - Bersambung melalui folder Google Drive "Koperasi-Sync" yang disegerakkan oleh
 *      Google Drive for Desktop. Tiada tunnel, tiada port dibuka.
 *
 *  Folder Koperasi-Sync:
 *    masuk/   <- Apps Script tulis <ID>.json bagi setiap pesanan + slip bayaran (PC baca)
 *    keluar/  <- PC tulis arahan (sahkan/tolak/restock/...) dalam fail .json (Apps Script proses setiap minit)
 *    hasil/   <- keputusan setiap arahan
 *    stok.json <- salinan stok terkini untuk PC
 *
 *  Pasang: lihat PANDUAN.md. Jalankan setup() sekali.
 */

const TZ = 'Asia/Kuala_Lumpur';
const SH = { STOK: 'Stok', PESANAN: 'Pesanan', PELAJAR: 'Pelajar', LOG: 'LogStok', ALERT: 'Alert', TETAPAN: 'Tetapan', HAJAT: 'Hajat', AKAUN: 'Akaun', MESEJ: 'Mesej' };
const HDR = {
  Stok: ['SKU', 'ProdukID', 'Tingkatan', 'Kategori', 'Nama', 'Keterangan', 'Jantina', 'Saiz', 'Harga', 'Stok', 'Pratempah',
         'BenarPratempah', 'JejakStok', 'Wajib', 'Aliran', 'UntukJantina', 'Kediaman', 'Aktif', 'Susunan'],
  Pesanan: ['ID', 'Masa', 'Emel', 'NamaPelajar', 'Kelas', 'Tingkatan', 'Penjaga', 'Telefon', 'Jumlah', 'Status',
            'RujukanBank', 'MasaBayar', 'ResitFail', 'Catatan', 'TamatTempoh', 'Item', 'ItemJSON', 'DikemaskiniOleh', 'DikemaskiniPada'],
  Pelajar: ['Emel', 'Nama', 'Kelas', 'Tingkatan', 'Aliran', 'Jantina', 'Kediaman', 'Disahkan', 'Dikemaskini'],
  LogStok: ['Masa', 'SKU', 'Perubahan', 'StokBaru', 'Sebab', 'Oleh'],
  Alert: ['Masa', 'SKU', 'Nama', 'Stok', 'Jenis', 'Status'],
  Tetapan: ['Kunci', 'Nilai', 'Keterangan'],
  Hajat: ['ID', 'Masa', 'Emel', 'SKU', 'Nama', 'Status', 'DimaklumPada'],
  // Akaun kata laluan (pilihan). HANYA hash PBKDF2 disimpan — kata laluan asal tidak pernah sampai ke Google.
  Akaun: ['Pengguna', 'Emel', 'Hash', 'Garam', 'Iterasi', 'Aktif', 'Dikemaskini'],
  // Mesej pelajar <-> admin. Dari = PELAJAR | ADMIN. Dibaca = penerima sudah baca (untuk balasan admin: pelajar)
  Mesej: ['ID', 'Masa', 'Emel', 'Dari', 'Oleh', 'Teks', 'Lampiran', 'Dibaca'],
};
const HJ = { TUNGGU: 'MENUNGGU', MAKLUM: 'DIMAKLUMKAN', BELI: 'DIBELI', BUANG: 'DIBUANG' };
const ST = {
  TUNGGU: 'MENUNGGU_BAYARAN', HANTAR: 'BAYARAN_DIHANTAR', SAH: 'DISAHKAN', BUNGKUS: 'DIBUNGKUS',
  AMBIL: 'DIAMBIL', TOLAK: 'DITOLAK', BATAL: 'BATAL',
};
const DILEPAS = [ST.TOLAK, ST.BATAL]; // status yang stoknya sudah dipulangkan
const BOLEH_TUKAR = {
  MENUNGGU_BAYARAN: ['BATAL', 'BAYARAN_DIHANTAR', 'DISAHKAN'],
  BAYARAN_DIHANTAR: ['DISAHKAN', 'DITOLAK'],
  DISAHKAN: ['DIBUNGKUS', 'DITOLAK'],
  DIBUNGKUS: ['DIAMBIL', 'DISAHKAN'],
  DIAMBIL: ['DIBUNGKUS'],
  DITOLAK: ['BAYARAN_DIHANTAR'],
  BATAL: ['MENUNGGU_BAYARAN'],
};

class RalatPengguna extends Error {}
class RalatLogin extends RalatPengguna {} // klien perlu papar borang log masuk
let TOKEN_ = null; // token sesi kata laluan untuk panggilan semasa

/* =====================================================================
 * SETUP
 * ===================================================================== */
/** Tetapan lalai (nilai sekolah diambil dari KONFIG_SEKOLAH dalam Sekolah.gs) */
const TETAPAN_ASAS = [
  ['NAMA_KOPERASI', 'Koperasi Sekolah', 'Nama penuh: portal, resit & slip'],
  ['NAMA_PENDEK', 'Koperasi Sekolah', 'Tajuk portal pelajar & admin'],
  ['SESI', String(new Date().getFullYear()), ''],
  ['DOMAIN', 'moe-dl.edu.my', 'Hanya akaun domain ini boleh membeli'],
  ['AMBANG_HABIS', 2, 'Stok <= nilai ini: pelajar nampak "Habis Dijual" + alert admin'],
  ['TEMPOH_TEMPAHAN_JAM', 24, 'Pesanan tanpa bukti bayaran dibatalkan selepas N jam; stok dipulangkan'],
  ['BANK_NAMA', '', ''],
  ['BANK_AKAUN', '', ''],
  ['BANK_PEMILIK', '', ''],
  ['TINGKATAN', 'T1=Tingkatan 1, T2=Tingkatan 2, T3=Tingkatan 3, T4=Tingkatan 4, T5=Tingkatan 5', 'KOD=Label, dipisah koma. KOD = lajur Tingkatan dalam tab Stok'],
  ['ALIRAN', 'UMUM=Umum', 'KOD=Label, dipisah koma. KOD = lajur Aliran dalam tab Stok'],
  ['DUITNOW_PAYLOAD', '', 'Teks penuh QR DuitNow statik koperasi (bermula 0002...)'],
  ['DUITNOW_MOD', 'STATIK', 'STATIK | DINAMIK_UJIKAJI (QR dengan jumlah terisi sendiri — uji dengan QR koperasi dahulu)'],
  ['WAJIB_BERDAFTAR', 'TIDAK', 'YA = hanya pelajar yang disahkan dari PC koperasi boleh membeli'],
  ['ADMIN_EMEL', '', 'Emel DELIMa admin untuk portal admin mudah alih (<URL>?admin=1), dipisah koma. Pemilik skrip sentiasa dibenarkan'],
  ['HAJAT_EMEL', 'YA', 'YA = emel pelajar bila barang dalam senarai hajat ada stok semula'],
  ['PORTAL_URL', '', 'Pautan portal pelajar dalam emel hajat (kosong = URL web app ini)'],
  ['LOGIN_KATA_LALUAN', 'TIDAK', 'YA = pelajar boleh log masuk dengan nama pengguna & kata laluan yang dicipta admin di PC (perlu deployment kedua). Lihat panduan.'],
];

/** "T4=Tingkatan 4, T5=Tingkatan 5" -> [{kod:'T4', label:'Tingkatan 4'}, ...] */
function senarai_(kunci) {
  return String(tetapan_(kunci) || '').split(',').map(function (x) {
    const i = x.indexOf('='), kod = (i < 0 ? x : x.slice(0, i)).trim().toUpperCase();
    return { kod: kod, label: (i < 0 ? kod : x.slice(i + 1)).trim() };
  }).filter(function (x) { return x.kod; });
}
function kodSenarai_(kunci) { return senarai_(kunci).map(function (x) { return x.kod; }); }
function infoSekolah_() {
  return { nama: tetapan_('NAMA_KOPERASI'), namaPendek: tetapan_('NAMA_PENDEK') || tetapan_('NAMA_KOPERASI'), sesi: tetapan_('SESI'),
           bankNama: tetapan_('BANK_NAMA'), tingkatan: senarai_('TINGKATAN'), aliran: senarai_('ALIRAN') };
}

/**
 * KESELAMATAN: google.script.run boleh memanggil MANA-MANA fungsi tanpa "_" di hujung.
 * Fungsi pentadbir (setup, prosesSync, ujiQr) hanya dijalankan oleh pemilik skrip (editor) atau pencetus masa sebenar.
 */
function pentadbir_(e) {
  if (e && e.triggerUid && ScriptApp.getProjectTriggers().some(function (t) { return t.getUniqueId() === String(e.triggerUid); })) return;
  let a = '', p = '';
  try { a = Session.getActiveUser().getEmail(); p = Session.getEffectiveUser().getEmail(); } catch (err) {}
  if (!a || a !== p) throw new Error('Hanya pemilik skrip boleh menjalankan fungsi ini.');
}

/** Jalankan SEKALI dari editor Apps Script (pilih "setup" > Run) */
function setup() { pentadbir_(); return setup_(); }

function setup_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HDR).forEach(function (n) {
    let sh = ss.getSheetByName(n) || ss.insertSheet(n);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HDR[n]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, HDR[n].length).setFontWeight('bold').setBackground('#fde3d7');
    }
  });
  const stok = ss.getSheetByName(SH.STOK);
  if (stok.getLastRow() === 1 && typeof SEED_STOK !== 'undefined') {
    stok.getRange(2, 1, SEED_STOK.length, HDR.Stok.length).setValues(SEED_STOK);
  }
  const tet = ss.getSheetByName(SH.TETAPAN);
  if (tet.getLastRow() === 1) {
    const K = typeof KONFIG_SEKOLAH !== 'undefined' ? KONFIG_SEKOLAH : {};
    const induk = K.FOLDER_INDUK_ID ? DriveApp.getFolderById(K.FOLDER_INDUK_ID) : null;
    const root = induk ? induk.createFolder('Koperasi-Sync') : DriveApp.createFolder('Koperasi-Sync');
    const masuk = root.createFolder('masuk'), keluar = root.createFolder('keluar'), hasil = root.createFolder('hasil');
    keluar.createFolder('selesai');
    const rows = TETAPAN_ASAS.map(function (t) { return [t[0], K[t[0]] !== undefined ? K[t[0]] : t[1], t[2]]; });
    rows.push(['FOLDER_SYNC', root.getId(), 'Jangan ubah. Folder Koperasi-Sync']);
    rows.push(['FOLDER_IDS', JSON.stringify({ masuk: masuk.getId(), keluar: keluar.getId(), hasil: hasil.getId() }), 'Jangan ubah']);
    tet.getRange(2, 1, rows.length, 3).setValues(rows);
  } else {
    // Pemasangan lama: tambah tetapan baharu yang belum ada
    const ada = tet.getRange(1, 1, tet.getLastRow(), 1).getValues().map(function (r) { return String(r[0]); });
    const K = typeof KONFIG_SEKOLAH !== 'undefined' ? KONFIG_SEKOLAH : {};
    TETAPAN_ASAS.forEach(function (t) { if (ada.indexOf(t[0]) < 0) tet.appendRow([t[0], K[t[0]] !== undefined ? K[t[0]] : t[1], t[2]]); });
  }
  // Pencetus: segerak setiap minit
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'prosesSync') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('prosesSync').timeBased().everyMinutes(1).create();
  prosesSync_();
  return 'Setup selesai.';
}

/* =====================================================================
 * PORTAL PELAJAR
 * ===================================================================== */
function doGet(e) {
  if (e && e.parameter && e.parameter.admin) {
    return HtmlService.createTemplateFromFile('Admin').evaluate()
      .setTitle('Admin ' + (tetapan_('NAMA_PENDEK') || tetapan_('NAMA_KOPERASI')))
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  return HtmlService.createTemplateFromFile('Pelajar').evaluate()
    .setTitle(tetapan_('NAMA_KOPERASI') + ' — Portal Pelajar')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // boleh di-embed dalam Google Site
}

/**
 * Emel pelajar yang sedang log masuk.
 *  1. Akaun DELIMa yang disahkan Google (utama)
 *  2. Jika LOGIN_KATA_LALUAN = YA: token sesi daripada logMasuk() — dipetakan ke emel MOE pelajar dalam tab Akaun
 */
function emel_() {
  const dom = String(tetapan_('DOMAIN') || 'moe-dl.edu.my').toLowerCase();
  let s = '';
  try { s = String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) {}
  if (s && s.endsWith('@' + dom)) return s;
  if (kataLaluanAktif_()) {
    const e = TOKEN_ ? emelDariToken_(TOKEN_) : null;
    if (e) return e;
    throw new RalatLogin(TOKEN_ ? 'Sesi tamat. Sila log masuk semula.' : 'Sila log masuk.');
  }
  throw new RalatPengguna('Sila log masuk dengan akaun @' + dom + ' anda.');
}

function bungkus_(fn, tok) {
  TOKEN_ = typeof tok === 'string' && /^[a-f0-9]{64}$/.test(tok) ? tok : null;
  try {
    return { ok: true, ...fn() };
  } catch (e) {
    if (e instanceof RalatLogin) return { ok: false, ralat: e.message, perluLogin: true };
    if (e instanceof RalatPengguna) return { ok: false, ralat: e.message };
    console.error(e && e.stack || e);
    return { ok: false, ralat: 'Ralat sistem. Sila cuba lagi.' };
  }
}

function muatAwal(tok) {
  return bungkus_(function () {
    const e = emel_();
    return {
      emel: e, pelajar: profil_(e), katalog: katalogAwam_(), hajat: hajatSaya_(e), mesejBaru: mesejBaru_(e), caraLogin: TOKEN_ ? 'KATA_LALUAN' : 'DELIMA',
      tetapan: {
        nama: tetapan_('NAMA_KOPERASI'), namaPendek: infoSekolah_().namaPendek, tingkatan: senarai_('TINGKATAN'), aliran: senarai_('ALIRAN'),
        sesi: tetapan_('SESI'), tempohJam: Number(tetapan_('TEMPOH_TEMPAHAN_JAM')) || 24,
        bank: { nama: tetapan_('BANK_NAMA'), akaun: tetapan_('BANK_AKAUN'), pemilik: tetapan_('BANK_PEMILIK') },
      },
    };
  }, tok);
}

function muatKatalog(tok) { return bungkus_(function () { const e = emel_(); return { katalog: katalogAwam_(), hajat: hajatSaya_(e), mesejBaru: mesejBaru_(e) }; }, tok); }

function simpanProfil(p, tok) {
  return bungkus_(function () {
    const e = emel_();
    const sh = sheet_(SH.PELAJAR);
    const ada = cariBaris_(sh, 0, e);
    if (ada && String(ada.nilai[7]).toUpperCase() === 'YA') throw new RalatPengguna('Profil sudah disahkan koperasi. Hubungi koperasi untuk perubahan.');
    const nama = String(p.nama || '').trim().slice(0, 100), kelas = String(p.kelas || '').trim().slice(0, 40);
    if (!nama || !kelas) throw new RalatPengguna('Nama dan kelas wajib diisi.');
    if (kodSenarai_('TINGKATAN').indexOf(p.tingkatan) < 0 || kodSenarai_('ALIRAN').indexOf(p.aliran) < 0 ||
        ['LELAKI', 'PEREMPUAN'].indexOf(p.jantina) < 0 || ['ASRAMA', 'HARIAN'].indexOf(p.kediaman) < 0) {
      throw new RalatPengguna('Maklumat profil tidak lengkap.');
    }
    const row = [e, teksSel_(nama), teksSel_(kelas), p.tingkatan, p.aliran, p.jantina, p.kediaman, 'TIDAK', new Date()];
    if (ada) sh.getRange(ada.baris, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    return { pelajar: profil_(e) };
  }, tok);
}

function buatPesanan(input, tok) {
  return bungkus_(function () {
    const e = emel_();
    const pr = profil_(e);
    if (!pr) throw new RalatPengguna('Sila lengkapkan profil dahulu.');
    if (String(tetapan_('WAJIB_BERDAFTAR')).toUpperCase() === 'YA' && !pr.disahkan) {
      throw new RalatPengguna('Akaun anda belum disahkan koperasi. Sila hubungi guru koperasi.');
    }
    const penjaga = String(input.penjaga || '').trim().slice(0, 100);
    const tel = String(input.telefon || '').trim();
    if (!penjaga || !/^[0-9+\-\s]{9,15}$/.test(tel)) throw new RalatPengguna('Nama dan no. telefon penjaga wajib & sah.');
    const items = input.item || [];
    if (!items.length || items.length > 80) throw new RalatPengguna('Troli kosong.');

    return denganKunci_(function () {
      const tunggu = bacaPesanan_().filter(function (o) { return o.Emel === e && o.Status === ST.TUNGGU; }).length;
      if (tunggu >= 3) throw new RalatPengguna('Anda ada 3 pesanan belum dibayar. Selesaikan atau batalkan dahulu.');

      const ambang = ambang_();
      const stok = bacaStok_();
      const ikut = {};
      stok.forEach(function (s) { ikut[s.SKU] = s; });
      const gabung = {};
      items.forEach(function (it) {
        const q = Math.floor(Number(it.qty));
        if (!(q > 0 && q <= 50)) throw new RalatPengguna('Kuantiti tidak sah.');
        gabung[it.sku] = (gabung[it.sku] || 0) + q;
      });
      let jumlah = 0;
      const baris = [];
      Object.keys(gabung).forEach(function (sku) {
        const s = ikut[sku], q = gabung[sku];
        if (!s || s.Aktif !== 'YA') throw new RalatPengguna('Item tidak wujud: ' + sku);
        let dariStok = s.JejakStok === 'YA' ? q : 0, pra = 0;
        if (s.JejakStok === 'YA') {
          const boleh = Math.max(0, s.Stok - ambang);
          if (q > boleh) {
            if (s.BenarPratempah !== 'YA') throw new RalatPengguna(s.Nama + (s.Saiz ? ' (' + s.Saiz + ')' : '') + ' hanya tinggal ' + boleh + ' unit untuk dijual.');
            dariStok = boleh; pra = q - boleh;
          }
        }
        jumlah += s.Harga * q;
        baris.push({ sku: sku, nama: s.Nama, jantina: s.Jantina, saiz: s.Saiz, qty: q, dariStok: dariStok, pratempah: pra, harga: s.Harga });
      });
      jumlah = Math.round(jumlah * 100) / 100;

      baris.forEach(function (b) {
        const s = ikut[b.sku];
        if (b.dariStok) ubahStok_(s, -b.dariStok, 'Tempahan', e);
        if (b.pratempah) ubahPratempah_(s, b.pratempah);
      });

      const id = idBaru_();
      const jam = Number(tetapan_('TEMPOH_TEMPAHAN_JAM')) || 24;
      const tamat = new Date(Date.now() + jam * 3600e3);
      sheet_(SH.PESANAN).appendRow([id, new Date(), e, teksSel_(pr.nama), teksSel_(pr.kelas), pr.tingkatan, teksSel_(penjaga), "'" + tel, jumlah, ST.TUNGGU,
        '', '', '', '', tamat, teksItem_(baris), JSON.stringify(baris), e, new Date()]);
      tandaStokBerubah_();
      const o = satuPesanan_(id);
      eksportPesanan_(o);
      tandaHajatDibeli_(e, Object.keys(gabung));
      return { pesanan: awamPesanan_(o), bayaran: infoBayaran_(o) };
    });
  }, tok);
}

/** Sejarah penuh pelajar: semua pesanan (termasuk DITOLAK / BATAL) + senarai hajat */
function pesananSaya(tok) {
  return bungkus_(function () {
    const e = emel_();
    return { pesanan: bacaPesanan_().filter(function (o) { return o.Emel === e; }).reverse().map(awamPesanan_), hajat: hajatSaya_(e, true) };
  }, tok);
}

function bukaPesanan(id, tok) {
  return bungkus_(function () {
    const o = milikSaya_(id);
    return { pesanan: awamPesanan_(o), bayaran: infoBayaran_(o) };
  }, tok);
}

function hantarBukti(id, d, tok) {
  return bungkus_(function () {
    const e = emel_();
    const ref = String(d.rujukan || '').trim().toUpperCase();
    if (ref.length < 4 || ref.length > 40) throw new RalatPengguna('No. rujukan transaksi bank tidak sah.');
    if (!d.data) throw new RalatPengguna('Sila muat naik slip / resit bank.');
    const bytes = Utilities.base64Decode(d.data);
    if (bytes.length > 5 * 1024 * 1024) throw new RalatPengguna('Fail melebihi 5 MB.');
    const jenis = jenisFail_(bytes);
    if (!jenis) throw new RalatPengguna('Fail mesti gambar (JPG/PNG/WEBP) atau PDF.');

    return denganKunci_(function () {
      const o = milikSaya_(id);
      if ([ST.TUNGGU, ST.HANTAR].indexOf(o.Status) < 0) throw new RalatPengguna('Pesanan ini tidak lagi menerima bukti bayaran.');
      const dup = bacaPesanan_().some(function (x) { return x.ID !== id && String(x.RujukanBank).toUpperCase() === ref; });
      if (dup) throw new RalatPengguna('No. rujukan bank ini sudah digunakan untuk pesanan lain.');
      const nama = id + '_resit_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss') + '.' + jenis.ext;
      folder_('masuk').createFile(Utilities.newBlob(bytes, jenis.mime, nama));
      const sh = sheet_(SH.PESANAN), c = kol_(HDR.Pesanan);
      sh.getRange(o._baris, c.Status + 1).setValue(ST.HANTAR);
      sh.getRange(o._baris, c.RujukanBank + 1).setValue(teksSel_(ref));
      sh.getRange(o._baris, c.MasaBayar + 1).setValue(String(d.masa || '').slice(0, 30));
      sh.getRange(o._baris, c.ResitFail + 1).setValue(nama);
      sh.getRange(o._baris, c.DikemaskiniOleh + 1).setValue(e);
      sh.getRange(o._baris, c.DikemaskiniPada + 1).setValue(new Date());
      const baru = satuPesanan_(id);
      eksportPesanan_(baru);
      return { pesanan: awamPesanan_(baru) };
    });
  }, tok);
}

function batalPesanan(id, tok) {
  return bungkus_(function () {
    const e = emel_();
    return denganKunci_(function () {
      const o = milikSaya_(id);
      if (o.Status !== ST.TUNGGU) throw new RalatPengguna('Hanya pesanan yang belum dibayar boleh dibatalkan.');
      tukarStatus_(id, ST.BATAL, e, 'Dibatalkan oleh pelajar');
      return { pesanan: awamPesanan_(satuPesanan_(id)) };
    });
  }, tok);
}

/* =====================================================================
 * HAJAT (senarai hajat untuk barang yang habis dijual)
 *  Pelajar tekan "Maklumkan saya" pada barang HABIS. Bila stok ditambah (PC / Sheet), prosesSync
 *  menukar hajat kepada DIMAKLUMKAN, menghantar emel (HAJAT_EMEL) dan portal memaparkan notis.
 *  Hajat bukan tempahan: stok tidak diasingkan — siapa cepat membeli, dia dapat.
 * ===================================================================== */
function tambahHajat(sku, tok) {
  return bungkus_(function () {
    const e = emel_();
    if (!profil_(e)) throw new RalatPengguna('Sila lengkapkan profil dahulu.');
    return denganKunci_(function () {
      const s = bacaStok_().filter(function (x) { return x.SKU === String(sku); })[0];
      if (!s || s.Aktif !== 'YA') throw new RalatPengguna('Item tidak wujud.');
      if (adaStok_(s)) throw new RalatPengguna('Item ini masih ada stok — terus tambah ke troli.');
      const sh = sheetPasti_(SH.HAJAT);
      const aktif = bacaJadual_(sh).filter(function (h) { return h.Emel === e && (h.Status === HJ.TUNGGU || h.Status === HJ.MAKLUM); });
      if (!aktif.some(function (h) { return h.SKU === s.SKU; })) {
        if (aktif.length >= 20) throw new RalatPengguna('Maksimum 20 barang dalam senarai hajat.');
        sh.appendRow(['H' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(), new Date(), e, s.SKU, namaVarian_(s), HJ.TUNGGU, '']);
        tandaStokBerubah_();
      }
      return { hajat: hajatSaya_(e) };
    });
  }, tok);
}

function buangHajat(id, tok) {
  return bungkus_(function () {
    const e = emel_();
    return denganKunci_(function () {
      const sh = sheetPasti_(SH.HAJAT);
      const h = bacaJadual_(sh).filter(function (x) { return x.ID === String(id) && x.Emel === e; })[0];
      if (!h) throw new RalatPengguna('Hajat tidak dijumpai.');
      sh.getRange(h._baris, HDR.Hajat.indexOf('Status') + 1).setValue(HJ.BUANG);
      tandaStokBerubah_();
      return { hajat: hajatSaya_(e) };
    });
  }, tok);
}

/** semua = true: termasuk yang sudah dibeli / dibuang (untuk sejarah) */
function hajatSaya_(e, semua) {
  const sh = sheet_(SH.HAJAT);
  if (!sh) return [];
  const ikut = {};
  bacaStok_().forEach(function (s) { ikut[s.SKU] = s; });
  return bacaJadual_(sh).filter(function (h) { return h.Emel === e && (semua || h.Status === HJ.TUNGGU || h.Status === HJ.MAKLUM); })
    .reverse().slice(0, 50).map(function (h) {
      const s = ikut[h.SKU];
      return { id: h.ID, sku: h.SKU, nama: h.Nama, masa: iso_(h.Masa), status: h.Status, dimaklumPada: iso_(h.DimaklumPada),
               adaStok: !!(s && s.Aktif === 'YA' && adaStok_(s)) };
    });
}

function tandaHajatDibeli_(e, skus) {
  const sh = sheet_(SH.HAJAT);
  if (!sh) return;
  const c = HDR.Hajat.indexOf('Status') + 1;
  bacaJadual_(sh).forEach(function (h) {
    if (h.Emel === e && skus.indexOf(h.SKU) >= 0 && (h.Status === HJ.TUNGGU || h.Status === HJ.MAKLUM)) sh.getRange(h._baris, c).setValue(HJ.BELI);
  });
}

function adaStok_(s) { return s.JejakStok !== 'YA' || s.Stok - ambang_() > 0; }
function namaVarian_(s) { return s.Nama + (s.Jantina || s.Saiz ? ' (' + [s.Jantina, s.Saiz].filter(String).join(' ') + ')' : ''); }

/** Dipanggil oleh prosesSync bila stok berubah: maklumkan pelajar yang hajatnya kini ada stok */
function semakHajat_() {
  const sh = sheet_(SH.HAJAT);
  if (!sh || sh.getLastRow() < 2) return 0;
  const ikut = {};
  bacaStok_().forEach(function (s) { ikut[s.SKU] = s; });
  const cS = HDR.Hajat.indexOf('Status') + 1, cM = HDR.Hajat.indexOf('DimaklumPada') + 1;
  const kepada = {};
  bacaJadual_(sh).forEach(function (h) {
    const s = ikut[h.SKU];
    const ada = !!(s && s.Aktif === 'YA' && adaStok_(s));
    if (h.Status === HJ.TUNGGU && ada) {
      sh.getRange(h._baris, cS, 1, 2).setValues([[HJ.MAKLUM, new Date()]]);
      (kepada[h.Emel] = kepada[h.Emel] || []).push(h.Nama);
    } else if (h.Status === HJ.MAKLUM && !ada) {
      sh.getRange(h._baris, cS).setValue(HJ.TUNGGU); // habis semula sebelum dibeli: tunggu restock seterusnya
    }
  });
  const pelajar = Object.keys(kepada);
  if (!pelajar.length || String(tetapan_('HAJAT_EMEL')).toUpperCase() !== 'YA') return pelajar.length;
  let url = String(tetapan_('PORTAL_URL') || '');
  if (!url) { try { url = ScriptApp.getService().getUrl(); } catch (e) {} }
  const nama = tetapan_('NAMA_KOPERASI');
  pelajar.forEach(function (e) {
    try {
      if (MailApp.getRemainingDailyQuota() < 5) return; // simpan kuota; notis dalam portal tetap dipaparkan
      MailApp.sendEmail({
        to: e, name: nama, subject: nama + ': barang hajat anda ada stok semula',
        body: 'Salam,\n\nBarang dalam senarai hajat anda kini ada stok di ' + nama + ':\n\n- ' + kepada[e].join('\n- ') +
          '\n\nStok terhad dan tidak diasingkan untuk anda. Buat pesanan di portal pelajar secepat mungkin:\n' + url +
          '\n\nEmel automatik — jangan balas.',
      });
    } catch (err) { console.error('Emel hajat: ' + err); }
  });
  return pelajar.length;
}

/* =====================================================================
 * MESEJ PELAJAR <-> ADMIN
 *  Satu thread bagi setiap pelajar. Pelajar hantar teks (+ gambar pilihan) dari portal.
 *  Setiap thread dieksport ke Koperasi-Sync/masuk/MESEJ_<emel>.json (gambar: LAMPIRAN_<id>.<ext>) untuk peti masuk di PC.
 *  Admin balas dari PC (arahan MESEJ) dan boleh padam sejarah seorang pelajar atau semua (arahan PADAM_MESEJ).
 * ===================================================================== */
function mesejSaya(tok) {
  return bungkus_(function () {
    const e = emel_();
    const sh = sheet_(SH.MESEJ);
    if (!sh) return { mesej: [] };
    const c = HDR.Mesej.indexOf('Dibaca') + 1;
    const senarai = bacaJadual_(sh).filter(function (m) { return m.Emel === e; });
    let baca = false;
    senarai.forEach(function (m) { if (m.Dari === 'ADMIN' && !m.Dibaca) { sh.getRange(m._baris, c).setValue(new Date()); baca = true; } });
    if (baca) eksportMesej_(e); // admin nampak "dibaca"
    return { mesej: senarai.map(function (m) {
      return { id: m.ID, masa: iso_(m.Masa), dari: m.Dari, teks: m.Teks, lampiran: !!m.Lampiran };
    }) };
  }, tok);
}

function hantarMesej(d, tok) {
  return bungkus_(function () {
    const e = emel_();
    const teks = String((d && d.teks) || '').trim().slice(0, 1500);
    if (!teks && !(d && d.data)) throw new RalatPengguna('Tulis mesej atau pilih gambar.');
    let bytes = null, jenis = null;
    if (d.data) {
      bytes = Utilities.base64Decode(d.data);
      if (bytes.length > 5 * 1024 * 1024) throw new RalatPengguna('Gambar melebihi 5 MB.');
      jenis = jenisFail_(bytes);
      if (!jenis || jenis.ext === 'pdf') throw new RalatPengguna('Lampiran mesti gambar (JPG/PNG/WEBP).');
    }
    const cache = CacheService.getScriptCache(), kHad = 'mesej_' + e;
    const bil = Number(cache.get(kHad)) || 0;
    if (bil >= 30) throw new RalatPengguna('Had 30 mesej sehari dicapai. Sila datang ke kaunter koperasi.');
    cache.put(kHad, String(bil + 1), 21600);
    return denganKunci_(function () {
      const id = 'M' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Utilities.getUuid().slice(0, 4).toUpperCase();
      let lampiran = '';
      if (bytes) {
        lampiran = 'LAMPIRAN_' + id + '.' + jenis.ext;
        folder_('masuk').createFile(Utilities.newBlob(bytes, jenis.mime, lampiran));
      }
      sheetPasti_(SH.MESEJ).appendRow([id, new Date(), e, 'PELAJAR', e, teksSel_(teks), lampiran, '']);
      eksportMesej_(e);
      return mesejSaya(TOKEN_);
    });
  }, tok);
}

/** Gambar dalam thread sendiri sahaja */
function lampiranMesej(id, tok) {
  return bungkus_(function () {
    const e = emel_();
    const sh = sheet_(SH.MESEJ);
    const m = sh ? bacaJadual_(sh).filter(function (x) { return x.ID === String(id) && x.Emel === e; })[0] : null;
    if (!m || !m.Lampiran) throw new RalatPengguna('Lampiran tidak dijumpai.');
    const it = folder_('masuk').getFilesByName(m.Lampiran);
    if (!it.hasNext()) throw new RalatPengguna('Lampiran tidak dijumpai.');
    const b = it.next().getBlob();
    return { mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
  }, tok);
}

function mesejBaru_(e) {
  const sh = sheet_(SH.MESEJ);
  if (!sh) return 0;
  return bacaJadual_(sh).filter(function (m) { return m.Emel === e && m.Dari === 'ADMIN' && !m.Dibaca; }).length;
}

function failMesej_(e) { return 'MESEJ_' + String(e).replace(/[^a-z0-9._-]/gi, '_') + '.json'; }

function eksportMesej_(e) {
  const sh = sheet_(SH.MESEJ);
  const senarai = sh ? bacaJadual_(sh).filter(function (m) { return m.Emel === e; }) : [];
  const p = profil_(e) || {};
  tulisJson_(folder_('masuk'), failMesej_(e), {
    versi: Date.now(), emel: e, nama: p.nama || '', kelas: p.kelas || '',
    mesej: senarai.map(function (m) {
      return { id: m.ID, masa: iso_(m.Masa), dari: m.Dari, oleh: m.Oleh, teks: m.Teks, lampiran: m.Lampiran, dibaca: iso_(m.Dibaca) };
    }),
  });
}

/** Padam sejarah mesej (dan gambar) bagi senarai emel, atau semua jika emels === null */
function padamMesej_(emels) {
  const sh = sheet_(SH.MESEJ);
  if (!sh) return { bilangan: 0 };
  const masuk = folder_('masuk');
  const semua = bacaJadual_(sh), kena = {};
  let n = 0;
  for (let i = semua.length - 1; i >= 0; i--) {
    const m = semua[i];
    if (emels && emels.indexOf(m.Emel) < 0) continue;
    if (m.Lampiran) { const it = masuk.getFilesByName(m.Lampiran); while (it.hasNext()) it.next().setTrashed(true); }
    sh.deleteRow(m._baris);
    kena[m.Emel] = 1; n++;
  }
  (emels || Object.keys(kena)).forEach(function (e) { const it = masuk.getFilesByName(failMesej_(e)); while (it.hasNext()) it.next().setTrashed(true); });
  return { bilangan: n };
}

/* =====================================================================
 * PORTAL ADMIN MUDAH ALIH (<URL web app>?admin=1)
 *  Hanya untuk emel DELIMa dalam ADMIN_EMEL (dan pemilik skrip). Log masuk kata laluan pelajar TIDAK diterima.
 *  Data yang dipaparkan hanya yang sudah ada dalam Google Sheet — No. KP & pangkalan data pelajar kekal di PC.
 *  Semua perubahan direkod sebagai "WEB:<emel>" dan disegerak ke PC seperti biasa.
 * ===================================================================== */
function adminEmel_() {
  let a = '', p = '';
  try { a = String(Session.getActiveUser().getEmail() || '').toLowerCase(); p = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) {}
  const senarai = String(tetapan_('ADMIN_EMEL') || '').toLowerCase().split(/[,\s;]+/).filter(String);
  if (!a || (a !== p && senarai.indexOf(a) < 0)) throw new RalatPengguna('Akses admin tidak dibenarkan untuk akaun ini. Minta pemilik sistem tambah emel anda dalam ADMIN_EMEL (tab Tetapan).');
  return a;
}

function adminRingkasan_() {
  const P = bacaPesanan_(), c = function (s) { return P.filter(function (o) { return o.Status === s; }).length; };
  const sh = sheet_(SH.MESEJ), M = sh ? bacaJadual_(sh) : [], akhir = {};
  M.forEach(function (m) { akhir[m.Emel] = m; });
  const hj = sheet_(SH.HAJAT) ? bacaJadual_(sheet_(SH.HAJAT)).filter(function (h) { return h.Status === HJ.TUNGGU; }) : [];
  return {
    semak: c(ST.HANTAR), bungkus: c(ST.SAH), ambil: c(ST.BUNGKUS), tunggu: c(ST.TUNGGU),
    jualan: P.filter(function (o) { return [ST.SAH, ST.BUNGKUS, ST.AMBIL].indexOf(o.Status) >= 0; }).reduce(function (a, o) { return a + Number(o.Jumlah); }, 0),
    mesej: Object.keys(akhir).filter(function (e) { return akhir[e].Dari === 'PELAJAR'; }).length,
    alert: bacaJadual_(sheet_(SH.ALERT)).filter(function (a) { return a.Status === 'BARU'; }).length, hajat: hj.length,
  };
}

function adminMuat() {
  return bungkus_(function () {
    const a = adminEmel_();
    return { admin: a, nama: tetapan_('NAMA_PENDEK') || tetapan_('NAMA_KOPERASI'), bank: tetapan_('BANK_NAMA'), ringkasan: adminRingkasan_() };
  });
}

function adminPesanan(status, cari) {
  return bungkus_(function () {
    adminEmel_();
    const q = String(cari || '').toLowerCase().trim();
    const senarai = bacaPesanan_().filter(function (o) {
      return (!status || o.Status === status) &&
        (!q || [o.ID, o.NamaPelajar, o.Emel, o.Kelas, o.RujukanBank].join(' ').toLowerCase().indexOf(q) >= 0);
    }).reverse().slice(0, 200).map(function (o) { const x = awamPesanan_(o); x.resit = !!o.ResitFail; x.oleh = o.DikemaskiniOleh; return x; });
    return { pesanan: senarai, ringkasan: adminRingkasan_() };
  });
}

function adminSlip(id) {
  return bungkus_(function () {
    adminEmel_();
    const o = satuPesanan_(String(id));
    if (!o || !o.ResitFail) throw new RalatPengguna('Tiada slip untuk pesanan ini.');
    const it = folder_('masuk').getFilesByName(o.ResitFail);
    if (!it.hasNext()) throw new RalatPengguna('Fail slip tidak dijumpai dalam Drive.');
    const b = it.next().getBlob();
    return { mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()), nama: o.ResitFail };
  });
}

function adminStatus(id, status, catatan) {
  return bungkus_(function () {
    const a = adminEmel_();
    return denganKunci_(function () {
      tukarStatus_(String(id), String(status), 'WEB:' + a, catatan === undefined ? null : catatan);
      const o = awamPesanan_(satuPesanan_(String(id)));
      return { pesanan: o, ringkasan: adminRingkasan_() };
    });
  });
}

function adminStok() {
  return bungkus_(function () {
    adminEmel_();
    const ambang = ambang_(), hj = {};
    if (sheet_(SH.HAJAT)) bacaJadual_(sheet_(SH.HAJAT)).forEach(function (h) { if (h.Status === HJ.TUNGGU) hj[h.SKU] = (hj[h.SKU] || 0) + 1; });
    const stok = bacaStok_().filter(function (s) { return s.Aktif === 'YA' && s.JejakStok === 'YA'; }).map(function (s) {
      return { sku: s.SKU, nama: namaVarian_(s), tingkatan: s.Tingkatan, stok: s.Stok, pratempah: s.Pratempah, habis: s.Stok <= ambang, hajat: hj[s.SKU] || 0 };
    });
    return { ambang: ambang, stok: stok };
  });
}

function adminTambahStok(sku, delta) {
  return bungkus_(function () {
    const a = adminEmel_();
    const d = Math.floor(Number(delta));
    if (!d || Math.abs(d) > 5000) throw new RalatPengguna('Kuantiti tidak sah.');
    return denganKunci_(function () {
      const s = bacaStok_().filter(function (x) { return x.SKU === String(sku); })[0];
      if (!s) throw new RalatPengguna('SKU tidak dijumpai.');
      if (s.Stok + d < 0) throw new RalatPengguna('Stok tidak boleh negatif.');
      ubahStok_(s, d, d > 0 ? 'Restock (telefon)' : 'Pelarasan (telefon)', 'WEB:' + a);
      tandaStokBerubah_();
      return { sku: s.SKU, stok: s.Stok };
    });
  });
}

function adminThreads() {
  return bungkus_(function () {
    adminEmel_();
    const sh = sheet_(SH.MESEJ), t = {};
    (sh ? bacaJadual_(sh) : []).forEach(function (m) {
      const x = t[m.Emel] = t[m.Emel] || { emel: m.Emel, bil: 0 };
      x.bil++; x.terakhir = iso_(m.Masa); x.petikan = String(m.Teks || (m.Lampiran ? '📎 gambar' : '')).slice(0, 80); x.perluBalas = m.Dari === 'PELAJAR';
    });
    const nama = {};
    bacaJadual_(sheet_(SH.PELAJAR)).forEach(function (p) { nama[String(p.Emel).toLowerCase()] = { nama: p.Nama, kelas: p.Kelas }; });
    return { thread: Object.keys(t).map(function (e) { const x = t[e]; x.nama = (nama[e] || {}).nama || ''; x.kelas = (nama[e] || {}).kelas || ''; return x; })
      .sort(function (a, b) { return (b.perluBalas - a.perluBalas) || (a.terakhir < b.terakhir ? 1 : -1); }) };
  });
}

function adminThread(emel) {
  return bungkus_(function () {
    adminEmel_();
    const e = String(emel || '').toLowerCase(), sh = sheet_(SH.MESEJ);
    return { emel: e, pelajar: profil_(e), mesej: (sh ? bacaJadual_(sh) : []).filter(function (m) { return m.Emel === e; }).map(function (m) {
      return { id: m.ID, masa: iso_(m.Masa), dari: m.Dari, oleh: m.Oleh, teks: m.Teks, lampiran: !!m.Lampiran, dibaca: !!m.Dibaca };
    }) };
  });
}

function adminBalas(emel, teks) {
  return bungkus_(function () {
    const a = adminEmel_();
    const e = String(emel || '').toLowerCase(), t = String(teks || '').trim().slice(0, 3000);
    if (!e || !t) throw new RalatPengguna('Tulis balasan.');
    return denganKunci_(function () {
      jalankanArahan_({ jenis: 'MESEJ', emel: e, teks: t, web: a });
      return adminThread(e);
    });
  });
}

function adminLampiran(id) {
  return bungkus_(function () {
    adminEmel_();
    const sh = sheet_(SH.MESEJ);
    const m = sh ? bacaJadual_(sh).filter(function (x) { return x.ID === String(id); })[0] : null;
    if (!m || !m.Lampiran) throw new RalatPengguna('Lampiran tidak dijumpai.');
    const it = folder_('masuk').getFilesByName(m.Lampiran);
    if (!it.hasNext()) throw new RalatPengguna('Lampiran tidak dijumpai.');
    const b = it.next().getBlob();
    return { mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
  });
}

/* =====================================================================
 * GRADUASI / PADAM PELAJAR (arahan PADAM_PELAJAR dari PC — PC membuat arkib dahulu)
 *  Memadam profil, pesanan, slip, hajat, mesej (+gambar) dan akaun log masuk pelajar dari Sheet & Drive.
 *  Pelajar yang masih ada pesanan aktif (belum diambil / dibatalkan) DILANGKAU supaya stok tidak tersilap.
 *  LogStok dikekalkan untuk audit stok, tetapi emel pelajar diganti "(pelajar dipadam)".
 * ===================================================================== */
function padamPelajar_(emels) {
  const set = {};
  (emels || []).forEach(function (e) { e = String(e).toLowerCase().trim(); if (e) set[e] = 1; });
  const AKTIF = [ST.TUNGGU, ST.HANTAR, ST.SAH, ST.BUNGKUS];
  const dilangkau = {};
  bacaPesanan_().forEach(function (o) {
    const e = String(o.Emel).toLowerCase();
    if (set[e] && AKTIF.indexOf(o.Status) >= 0) dilangkau[e] = 1;
  });
  Object.keys(dilangkau).forEach(function (e) { delete set[e]; });
  const fail = {};
  Object.keys(set).forEach(function (e) { fail[failMesej_(e)] = 1; });
  const n = {
    pelajar: buangBaris_(SH.PELAJAR, 0, set),
    pesanan: buangBaris_(SH.PESANAN, 2, set, function (r) { fail[r[0] + '.json'] = 1; if (r[12]) fail[r[12]] = 1; }),
    hajat: buangBaris_(SH.HAJAT, 2, set),
    mesej: buangBaris_(SH.MESEJ, 2, set, function (r) { if (r[6]) fail[r[6]] = 1; }),
    akaun: buangBaris_(SH.AKAUN, 1, set),
  };
  Object.keys(set).forEach(tamatSesi_);
  // Fail dalam Drive (pesanan JSON, slip, gambar & thread mesej)
  let f = 0;
  const it = folder_('masuk').getFiles();
  while (it.hasNext()) { const x = it.next(); if (fail[x.getName()]) { x.setTrashed(true); f++; } }
  // LogStok: kekalkan pergerakan stok, buang identiti
  const log = sheet_(SH.LOG);
  if (log && log.getLastRow() > 1) {
    const v = log.getRange(2, 6, log.getLastRow() - 1, 1).getValues();
    let ubah = false;
    v.forEach(function (r) { if (set[String(r[0]).toLowerCase()]) { r[0] = '(pelajar dipadam)'; ubah = true; } });
    if (ubah) log.getRange(2, 6, v.length, 1).setValues(v);
  }
  tandaStokBerubah_();
  n.fail = f;
  n.dilangkau = Object.keys(dilangkau);
  return n;
}

/** Buang baris yang lajur `kol`nya ialah emel dalam `set`. Tulis semula sekali gus (laju untuk ratusan pelajar) */
function buangBaris_(nama, kol, set, kumpul) {
  const sh = sheet_(nama);
  if (!sh || sh.getLastRow() < 2) return 0;
  const v = sh.getDataRange().getValues(), h = v.shift();
  const kekal = [];
  let buang = 0;
  v.forEach(function (r) {
    if (r[0] !== '' && set[String(r[kol]).toLowerCase()]) { buang++; if (kumpul) kumpul(r); } else kekal.push(r.map(function (x) { return typeof x === 'string' ? teksSel_(x) : x; }));
  });
  if (!buang) return 0;
  sh.getRange(2, 1, v.length, h.length).clearContent();
  if (kekal.length) sh.getRange(2, 1, kekal.length, h.length).setValues(kekal);
  return buang;
}

/* =====================================================================
 * LOG MASUK KATA LALUAN (PILIHAN — LOGIN_KATA_LALUAN = YA)
 *  - Akaun HANYA dicipta oleh admin di PC koperasi; pelajar tidak boleh mendaftar sendiri.
 *  - Setiap akaun dipautkan kepada emel MOE pelajar, jadi data & sejarah sama seperti log masuk DELIMa.
 *  - PC hantar hash PBKDF2-SHA256 + garam sahaja (arahan AKAUN). Kata laluan asal tidak disimpan di mana-mana.
 *  - Had cubaan: 5 salah bagi satu nama pengguna = kunci 15 minit; had keseluruhan untuk serangan meneka.
 *  - Sesi: token rawak 256-bit dalam CacheService, tamat 6 jam; satu sesi aktif bagi setiap pelajar.
 * ===================================================================== */
function kataLaluanAktif_() { return String(tetapan_('LOGIN_KATA_LALUAN')).toUpperCase() === 'YA'; }

function logMasuk(pengguna, kataLaluan) {
  return bungkus_(function () {
    if (!kataLaluanAktif_()) throw new RalatPengguna('Log masuk kata laluan tidak diaktifkan. Guna akaun DELIMa.');
    const u = String(pengguna || '').trim().toLowerCase().slice(0, 40), p = String(kataLaluan || '').slice(0, 128);
    if (!u || !p) throw new RalatPengguna('Isi nama pengguna dan kata laluan.');
    const cache = CacheService.getScriptCache();
    const kU = 'gagal_' + u, kG = 'gagalG_' + Math.floor(Date.now() / 600000);
    if ((Number(cache.get(kU)) || 0) >= 5) throw new RalatPengguna('Terlalu banyak cubaan salah. Cuba lagi selepas 15 minit atau hubungi guru koperasi.');
    if ((Number(cache.get(kG)) || 0) >= 200) throw new RalatPengguna('Terlalu banyak cubaan log masuk. Cuba lagi sebentar.');
    const sh = sheet_(SH.AKAUN);
    const a = sh ? bacaJadual_(sh).filter(function (x) { return String(x.Pengguna).toLowerCase() === u; })[0] : null;
    let sah = false;
    if (a && String(a.Aktif).toUpperCase() === 'YA' && a.Hash) {
      sah = samaMasa_(pbkdf2_(p, String(a.Garam), Number(a.Iterasi) || 2000), String(a.Hash).toLowerCase());
    } else {
      pbkdf2_(p, '00000000000000000000000000000000', 2000); // masa respons sama: tidak dedahkan sama ada nama pengguna wujud
    }
    if (!sah) {
      cache.put(kU, String((Number(cache.get(kU)) || 0) + 1), 900);
      cache.put(kG, String((Number(cache.get(kG)) || 0) + 1), 600);
      throw new RalatPengguna('Nama pengguna atau kata laluan salah.');
    }
    cache.remove(kU);
    const emel = String(a.Emel).toLowerCase();
    const lama = cache.get('sesiU_' + emel);
    if (lama) cache.remove('sesi_' + lama);
    const tok = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
    cache.put('sesi_' + tok, emel, 21600);
    cache.put('sesiU_' + emel, tok, 21600);
    return { token: tok };
  });
}

function logKeluar(tok) {
  return bungkus_(function () {
    if (TOKEN_) {
      const cache = CacheService.getScriptCache(), e = cache.get('sesi_' + TOKEN_);
      cache.remove('sesi_' + TOKEN_);
      if (e && cache.get('sesiU_' + e) === TOKEN_) cache.remove('sesiU_' + e);
    }
    return {};
  }, tok);
}

function emelDariToken_(tok) {
  const cache = CacheService.getScriptCache();
  const e = cache.get('sesi_' + tok);
  return e && cache.get('sesiU_' + e) === tok ? e : null;
}

function tamatSesi_(emel) {
  const cache = CacheService.getScriptCache(), t = cache.get('sesiU_' + emel);
  if (t) cache.remove('sesi_' + t);
  cache.remove('sesiU_' + emel);
}

/** PBKDF2-HMAC-SHA256, 32 bait. Sama dengan crypto.pbkdf2Sync(kl, Buffer.from(garamHex,'hex'), iter, 32, 'sha256') di PC */
function pbkdf2_(kl, garamHex, iter) {
  const kunci = Utilities.newBlob(String(kl)).getBytes();
  const garam = [];
  for (let i = 0; i + 1 < garamHex.length; i += 2) { const b = parseInt(garamHex.substr(i, 2), 16); garam.push(b > 127 ? b - 256 : b); }
  let u = Utilities.computeHmacSha256Signature(garam.concat([0, 0, 0, 1]), kunci);
  const t = u.slice();
  for (let n = 1; n < iter; n++) {
    u = Utilities.computeHmacSha256Signature(u, kunci);
    for (let j = 0; j < t.length; j++) t[j] ^= u[j];
  }
  return t.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function samaMasa_(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Arahan AKAUN dari PC: cipta / tukar kata laluan / nyahaktif. Tulis sekali gus (pukal) */
function simpanAkaun_(senarai) {
  const sh = sheetPasti_(SH.AKAUN);
  const dom = '@' + String(tetapan_('DOMAIN')).toLowerCase();
  const v = sh.getDataRange().getValues();
  const h = v[0], c = kol_(HDR.Akaun);
  const baris = v.slice(1).filter(function (r) { return r[0] !== ''; });
  const ralat = [];
  let ok = 0;
  (senarai || []).forEach(function (a) {
    const u = String(a.pengguna || '').trim().toLowerCase(), e = String(a.emel || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(u)) return ralat.push(u + ': nama pengguna tidak sah');
    if (!e.endsWith(dom)) return ralat.push(u + ': emel mesti ' + dom);
    const iU = baris.findIndex(function (r) { return String(r[c.Pengguna]).toLowerCase() === u; });
    if (iU >= 0 && String(baris[iU][c.Emel]).toLowerCase() !== e) return ralat.push(u + ': nama pengguna sudah digunakan pelajar lain');
    const iE = baris.findIndex(function (r) { return String(r[c.Emel]).toLowerCase() === e; });
    if (a.aktif === false) {
      if (iE >= 0) { baris[iE][c.Aktif] = 'TIDAK'; baris[iE][c.Hash] = ''; baris[iE][c.Dikemaskini] = new Date(); }
    } else {
      if (!/^[0-9a-f]{64}$/.test(String(a.hash)) || !/^[0-9a-f]{32}$/.test(String(a.garam))) return ralat.push(u + ': hash tidak sah');
      const it = Math.floor(Number(a.iterasi));
      if (!(it >= 1000 && it <= 100000)) return ralat.push(u + ': iterasi tidak sah');
      const row = [u, e, a.hash, a.garam, it, 'YA', new Date()];
      if (iE >= 0) baris[iE] = row; else baris.push(row); // satu akaun bagi setiap pelajar: nama pengguna lama diganti
    }
    tamatSesi_(e);
    ok++;
  });
  if (v.length > 1) sh.getRange(2, 1, v.length - 1, h.length).clearContent();
  if (baris.length) sh.getRange(2, 1, baris.length, h.length).setValues(baris);
  return { bilangan: ok, ralat: ralat };
}

/* =====================================================================
 * SEGERAK DENGAN PC KOPERASI (pencetus setiap minit)
 * ===================================================================== */
/** Pencetus setiap minit */
function prosesSync(e) { pentadbir_(e); prosesSync_(); }

function prosesSync_() {
  denganKunci_(function () {
    // 1. Arahan daripada PC
    const keluar = folder_('keluar'), selesai = keluar.getFoldersByName('selesai').next();
    const fail = [];
    const it = keluar.getFiles();
    while (it.hasNext()) fail.push(it.next());
    fail.sort(function (a, b) { return a.getName() < b.getName() ? -1 : 1; }); // nama bermula dengan masa
    fail.forEach(function (f) {
      if (!/\.json$/i.test(f.getName())) return;
      let cmd, hasil;
      try {
        cmd = JSON.parse(f.getBlob().getDataAsString());
        hasil = { ok: true, ...jalankanArahan_(cmd) };
      } catch (e) {
        hasil = { ok: false, ralat: String(e.message || e) };
      }
      const rahsia = cmd && cmd.jenis === 'AKAUN';
      hasil.arahan = rahsia ? { jenis: 'AKAUN', bilangan: (cmd.senarai || []).length } : (cmd || f.getName());
      hasil.masa = new Date().toISOString();
      folder_('hasil').createFile(f.getName(), JSON.stringify(hasil), 'application/json');
      if (rahsia) f.setTrashed(true); else f.moveTo(selesai); // hash kata laluan tidak disimpan dalam Drive
    });

    // 2. Batalkan tempahan yang tamat tempoh
    const kini = new Date();
    bacaPesanan_().forEach(function (o) {
      if (o.Status === ST.TUNGGU && adaTarikh_(o.TamatTempoh) && new Date(o.TamatTempoh) < kini) {
        tukarStatus_(o.ID, ST.BATAL, 'sistem', 'Tamat tempoh tanpa bukti bayaran');
      }
    });

    // 3. Stok bertambah? Maklumkan pelajar yang ada hajat
    const cache = CacheService.getScriptCache();
    if (cache.get('hajat_semak')) { cache.remove('hajat_semak'); semakHajat_(); }

    // 4. Salinan stok untuk PC (hanya jika berubah)
    eksportStok_(false);
  });
}

function jalankanArahan_(c) {
  const oleh = c.web ? 'WEB:' + String(c.web).slice(0, 60) : 'PC:' + String(c.oleh || 'admin').slice(0, 40);
  switch (c.jenis) {
    case 'STATUS':
      tukarStatus_(c.pesanan, c.status, oleh, c.catatan);
      return { pesanan: c.pesanan, status: c.status };
    case 'STOK': {
      const s = bacaStok_().filter(function (x) { return x.SKU === c.sku; })[0];
      if (!s) throw new Error('SKU tidak dijumpai: ' + c.sku);
      const d = Math.floor(Number(c.delta));
      if (!d) throw new Error('Kuantiti tidak sah');
      ubahStok_(s, d, c.sebab || (d > 0 ? 'Restock' : 'Pelarasan'), oleh);
      tandaStokBerubah_();
      return { sku: c.sku, stok: s.Stok };
    }
    case 'TUNAI_PRATEMPAH': {
      const s = bacaStok_().filter(function (x) { return x.SKU === c.sku; })[0];
      if (!s) throw new Error('SKU tidak dijumpai: ' + c.sku);
      ubahPratempah_(s, -Math.min(s.Pratempah, Math.floor(Number(c.qty)) || s.Pratempah));
      log_(c.sku, 0, s.Stok, 'Pratempah ditunaikan', oleh);
      tandaStokBerubah_();
      return { sku: c.sku, pratempah: s.Pratempah };
    }
    case 'PELAJAR': {
      // Senarai pelajar disahkan dari PC (TANPA No. KP — kekal dalam PC)
      const sh = sheet_(SH.PELAJAR);
      const data = sh.getDataRange().getValues();
      const idx = {};
      for (let i = 1; i < data.length; i++) idx[String(data[i][0]).toLowerCase()] = i + 1;
      const baru = [];
      (c.senarai || []).forEach(function (p) {
        const e = String(p.emel || '').toLowerCase();
        if (!e.endsWith('@' + tetapan_('DOMAIN'))) return;
        const row = [e, p.nama || '', p.kelas || '', p.tingkatan || '', p.aliran || '', p.jantina || '', p.kediaman || '', 'YA', new Date()];
        if (idx[e]) sh.getRange(idx[e], 1, 1, row.length).setValues([row]); else baru.push(row);
      });
      if (baru.length) sh.getRange(sh.getLastRow() + 1, 1, baru.length, baru[0].length).setValues(baru);
      return { bilangan: (c.senarai || []).length };
    }
    case 'AKAUN': {
      const r = simpanAkaun_(c.senarai);
      tandaStokBerubah_(); // stok.json membawa senarai akaun aktif (tanpa hash) untuk tanda ✓ di PC
      return r;
    }
    case 'MESEJ': {
      const e = String(c.emel || '').toLowerCase(), teks = String(c.teks || '').trim().slice(0, 3000);
      if (!e || !teks) throw new Error('Mesej kosong');
      const sh = sheetPasti_(SH.MESEJ);
      const id = 'M' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Utilities.getUuid().slice(0, 4).toUpperCase();
      sh.appendRow([id, new Date(), e, 'ADMIN', oleh, teksSel_(teks), '', '']);
      eksportMesej_(e);
      return { id: id, emel: e };
    }
    case 'PADAM_PELAJAR':
      return padamPelajar_(c.emel || []);
    case 'PADAM_MESEJ':
      return padamMesej_(c.semua === true ? null : (c.emel || []).map(function (x) { return String(x).toLowerCase(); }));
    case 'EKSPORT_SEMULA':
      bacaPesanan_().forEach(eksportPesanan_);
      eksportStok_(true);
      return {};
    default:
      throw new Error('Jenis arahan tidak dikenali: ' + c.jenis);
  }
}

/** Jika admin ubah lajur Stok terus dalam Sheet: rekod log + semak alert */
function onEdit(e) {
  try {
    const sh = e.range.getSheet();
    if (sh.getName() !== SH.STOK || e.range.getRow() < 2) return;
    const c = kol_(HDR.Stok);
    if (e.range.getColumn() <= c.Stok + 1 && e.range.getLastColumn() >= c.Stok + 1) {
      for (let r = e.range.getRow(); r <= e.range.getLastRow(); r++) {
        const v = sh.getRange(r, 1, 1, HDR.Stok.length).getValues()[0];
        log_(v[0], '', v[c.Stok], 'Diubah terus dalam Sheet', (e.user && e.user.getEmail && e.user.getEmail()) || 'Sheet');
        semakAlert_(v[0], v[c.Nama], Number(v[c.Stok]) || 0, v[c.JejakStok]);
      }
    }
    tandaStokBerubah_();
  } catch (err) { console.error(err); }
}

/* =====================================================================
 * LOGIK STOK / PESANAN
 * ===================================================================== */
function tukarStatus_(id, ke, oleh, catatan) {
  const o = satuPesanan_(id);
  if (!o) throw new RalatPengguna('Pesanan tidak dijumpai: ' + id);
  if ((BOLEH_TUKAR[o.Status] || []).indexOf(ke) < 0) throw new RalatPengguna('Tidak boleh tukar ' + o.Status + ' → ' + ke);
  const dilepasDulu = DILEPAS.indexOf(o.Status) >= 0, dilepasKini = DILEPAS.indexOf(ke) >= 0;
  if (!dilepasDulu && dilepasKini) lepasStok_(o, +1, oleh, ke === ST.BATAL ? 'Batal' : 'Ditolak');
  if (dilepasDulu && !dilepasKini) lepasStok_(o, -1, oleh, 'Dibuka semula');
  const sh = sheet_(SH.PESANAN), c = kol_(HDR.Pesanan);
  sh.getRange(o._baris, c.Status + 1).setValue(ke);
  if (catatan !== undefined && catatan !== null) sh.getRange(o._baris, c.Catatan + 1).setValue(teksSel_(String(catatan).slice(0, 300)));
  sh.getRange(o._baris, c.DikemaskiniOleh + 1).setValue(oleh);
  sh.getRange(o._baris, c.DikemaskiniPada + 1).setValue(new Date());
  eksportPesanan_(satuPesanan_(id));
}

function lepasStok_(o, arah, oleh, sebab) {
  let item = [];
  try { item = JSON.parse(o.ItemJSON || '[]'); } catch (e) { return; }
  const ikut = {};
  bacaStok_().forEach(function (s) { ikut[s.SKU] = s; });
  item.forEach(function (b) {
    const s = ikut[b.sku];
    if (!s) return;
    if (b.dariStok) ubahStok_(s, arah * b.dariStok, sebab + ' ' + o.ID, oleh);
    if (b.pratempah) ubahPratempah_(s, -arah * b.pratempah);
  });
  tandaStokBerubah_();
}

function ubahStok_(s, delta, sebab, oleh) {
  s.Stok = s.Stok + delta;
  sheet_(SH.STOK).getRange(s._baris, kol_(HDR.Stok).Stok + 1).setValue(s.Stok);
  log_(s.SKU, delta, s.Stok, sebab, oleh);
  semakAlert_(s.SKU, s.Nama + (s.Saiz ? ' (' + [s.Jantina, s.Saiz].filter(String).join(' ') + ')' : ''), s.Stok, s.JejakStok);
}

function ubahPratempah_(s, delta) {
  s.Pratempah = Math.max(0, s.Pratempah + delta);
  sheet_(SH.STOK).getRange(s._baris, kol_(HDR.Stok).Pratempah + 1).setValue(s.Pratempah);
}

function semakAlert_(sku, nama, stok, jejak) {
  if (String(jejak).toUpperCase() === 'TIDAK') return;
  const sh = sheet_(SH.ALERT);
  const v = sh.getDataRange().getValues();
  let terbuka = 0;
  for (let i = 1; i < v.length; i++) if (v[i][1] === sku && v[i][5] === 'BARU') terbuka = i + 1;
  if (stok > ambang_()) {
    if (terbuka) sh.getRange(terbuka, 6).setValue('SELESAI');
    return;
  }
  if (terbuka) { sh.getRange(terbuka, 4).setValue(stok); return; }
  sh.appendRow([new Date(), sku, nama, stok, stok <= 0 ? 'STOK HABIS' : 'STOK RENDAH', 'BARU']);
}

function katalogAwam_() {
  const ambang = ambang_();
  const ikutProduk = {}, susunan = [];
  bacaStok_().filter(function (s) { return s.Aktif === 'YA'; }).forEach(function (s) {
    let p = ikutProduk[s.ProdukID];
    if (!p) {
      p = ikutProduk[s.ProdukID] = {
        id: s.ProdukID, tingkatan: s.Tingkatan, kategori: s.Kategori, nama: s.Nama, keterangan: s.Keterangan,
        wajib: s.Wajib === 'YA', aliran: String(s.Aliran || 'ALL').split(',').map(function (x) { return x.trim(); }),
        untukJantina: s.UntukJantina || 'ALL', kediaman: s.Kediaman || 'ALL', susunan: Number(s.Susunan) || 0, varian: [],
      };
      susunan.push(p);
    }
    const boleh = s.JejakStok === 'YA' ? Math.max(0, s.Stok - ambang) : null;
    let status = 'ADA';
    if (boleh !== null && boleh <= 0) status = s.BenarPratempah === 'YA' ? 'PRATEMPAH' : 'HABIS';
    p.varian.push({ sku: s.SKU, jantina: s.Jantina, saiz: s.Saiz, harga: s.Harga, boleh: boleh, status: status });
  });
  return susunan.sort(function (a, b) { return a.susunan - b.susunan; });
}

function infoBayaran_(o) {
  const payload = String(tetapan_('DUITNOW_PAYLOAD') || '').trim();
  let qr = null, mod = null;
  if (payload) {
    try {
      qr = tetapan_('DUITNOW_MOD') === 'DINAMIK_UJIKAJI' ? qrDenganJumlah_(payload, o.Jumlah, o.ID) : payload;
      mod = tetapan_('DUITNOW_MOD');
    } catch (e) { console.error('QR: ' + e.message); }
  }
  return { bankNama: tetapan_('BANK_NAMA'), bankAkaun: String(tetapan_('BANK_AKAUN')), bankPemilik: tetapan_('BANK_PEMILIK'),
           jumlah: o.Jumlah, rujukan: o.ID, qr: qr, qrMod: mod };
}

/* =====================================================================
 * EKSPORT KE FOLDER SYNC (untuk PC)
 * ===================================================================== */
function eksportPesanan_(o) {
  let item = [];
  try { item = JSON.parse(o.ItemJSON || '[]'); } catch (e) {}
  const data = {
    versi: Date.now(), id: o.ID, masa: iso_(o.Masa), emel: o.Emel, nama: o.NamaPelajar, kelas: o.Kelas, tingkatan: o.Tingkatan,
    penjaga: o.Penjaga, telefon: String(o.Telefon).replace(/^'/, ''), jumlah: o.Jumlah, status: o.Status, rujukanBank: o.RujukanBank,
    masaBayar: String(o.MasaBayar || ''), resitFail: o.ResitFail, catatan: o.Catatan, tamatTempoh: iso_(o.TamatTempoh),
    dikemaskiniOleh: o.DikemaskiniOleh, dikemaskiniPada: iso_(o.DikemaskiniPada), item: item,
  };
  tulisJson_(folder_('masuk'), o.ID + '.json', data);
}

function tandaStokBerubah_() { CacheService.getScriptCache().putAll({ stok_berubah: '1', hajat_semak: '1' }, 21600); }

function eksportStok_(paksa) {
  const cache = CacheService.getScriptCache();
  if (!paksa && !cache.get('stok_berubah') && cache.get('stok_ada')) return;
  const alert = bacaJadual_(sheet_(SH.ALERT)).filter(function (a) { return a.Status === 'BARU'; })
    .map(function (a) { return { masa: iso_(a.Masa), sku: a.SKU, nama: a.Nama, stok: a.Stok, jenis: a.Jenis }; });
  const data = {
    dikemaskini: new Date().toISOString(), ambang: ambang_(), sekolah: infoSekolah_(), sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    stok: bacaStok_().map(function (s) {
      return { sku: s.SKU, produkId: s.ProdukID, tingkatan: s.Tingkatan, kategori: s.Kategori, nama: s.Nama, jantina: s.Jantina,
               saiz: s.Saiz, harga: s.Harga, stok: s.Stok, pratempah: s.Pratempah, benarPratempah: s.BenarPratempah === 'YA',
               jejakStok: s.JejakStok === 'YA', aktif: s.Aktif === 'YA' };
    }),
    alert: alert,
    // Hajat aktif (untuk admin PC: permintaan barang yang habis)
    hajat: (sheet_(SH.HAJAT) ? bacaJadual_(sheet_(SH.HAJAT)) : []).filter(function (h) { return h.Status === HJ.TUNGGU || h.Status === HJ.MAKLUM; })
      .map(function (h) { return { id: h.ID, masa: iso_(h.Masa), emel: h.Emel, sku: h.SKU, nama: h.Nama, status: h.Status }; }),
    akaun: (sheet_(SH.AKAUN) ? bacaJadual_(sheet_(SH.AKAUN)) : []).filter(function (a) { return String(a.Aktif).toUpperCase() === 'YA'; })
      .map(function (a) { return { pengguna: a.Pengguna, emel: a.Emel }; }),
  };
  tulisJson_(DriveApp.getFolderById(tetapan_('FOLDER_SYNC')), 'stok.json', data);
  cache.remove('stok_berubah');
  cache.put('stok_ada', '1', 21600);
}

function tulisJson_(folder, nama, obj) {
  const teks = JSON.stringify(obj, null, 1);
  const it = folder.getFilesByName(nama);
  if (it.hasNext()) it.next().setContent(teks); else folder.createFile(nama, teks, 'application/json');
}

/* =====================================================================
 * QR DuitNow (EMVCo) — mod DINAMIK_UJIKAJI
 * Bukan QR dinamik rasmi bank. Uji dengan beberapa aplikasi bank dahulu.
 * ===================================================================== */
function tlv_(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const tag = s.substr(i, 2), len = parseInt(s.substr(i + 2, 2), 10);
    if (!/^\d{2}$/.test(tag) || isNaN(len)) throw new Error('Format QR tidak sah');
    out.push({ tag: tag, value: s.substr(i + 4, len) });
    i += 4 + len;
  }
  return out;
}
function bina_(items) {
  return items.map(function (x) { return x.tag + ('0' + x.value.length).slice(-2) + x.value; }).join('');
}
function crc16_(str) {
  let crc = 0xffff;
  const b = Utilities.newBlob(str).getBytes();
  for (let i = 0; i < b.length; i++) {
    crc ^= (b[i] & 0xff) << 8;
    for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return ('000' + crc.toString(16).toUpperCase()).slice(-4);
}
function qrDenganJumlah_(payload, jumlah, ref) {
  // Ujian 9/12/2026: app bank menolak QR bila rujukan dimasukkan dalam tag 62/05, dan rujukan dalam 62/08
  // tidak sampai ke penyata penerima. Jadi QR hanya isi JUMLAH; pelajar taip no. pesanan sendiri.
  // (parameter ref dikekalkan untuk keserasian, tidak digunakan)
  if (crc16_(payload.slice(0, -4)) !== payload.slice(-4).toUpperCase()) throw new Error('CRC QR asal tidak sah');
  let items = tlv_(payload).filter(function (x) { return x.tag !== '63' && x.tag !== '54'; });
  items = items.map(function (x) { return x.tag === '01' ? { tag: '01', value: '12' } : x; });
  items.push({ tag: '54', value: Number(jumlah).toFixed(2) });
  items.sort(function (a, b) { return Number(a.tag) - Number(b.tag); });
  const badan = bina_(items) + '6304';
  return badan + crc16_(badan);
}

/** Uji dari editor: tukar nilai di bawah dan jalankan */
function ujiQr() {
  pentadbir_();
  const p = String(tetapan_('DUITNOW_PAYLOAD') || '');
  console.log('Statik : ' + p);
  console.log('Dinamik: ' + qrDenganJumlah_(p, 1, 'KOPUJIAN0001'));
}

/* =====================================================================
 * PEMBANTU
 * ===================================================================== */
function sheet_(n) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); }
/** Teks daripada pengguna: elak ditafsir sebagai formula / nombor oleh Sheets (cth "=..." atau "0123") */
function teksSel_(x) { const t = String(x == null ? '' : x); return /^[=+\-@]/.test(t) || /^0\d/.test(t) ? "'" + t : t; }
/** Tab baharu (Hajat/Akaun) dicipta sendiri pada pemasangan lama */
function sheetPasti_(n) {
  let sh = sheet_(n);
  if (!sh) { sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet(n); sh.appendRow(HDR[n]); sh.setFrozenRows(1); }
  return sh;
}
function kol_(h) { const o = {}; h.forEach(function (k, i) { o[k] = i; }); return o; }
function adaTarikh_(d) { return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d.getTime()); }
function iso_(d) { return adaTarikh_(d) ? d.toISOString() : (d || ''); }

function bacaJadual_(sh) {
  const v = sh.getDataRange().getValues();
  const h = v.shift();
  const out = [];
  v.forEach(function (r, i) {
    if (r[0] === '') return;
    const o = { _baris: i + 2 };
    h.forEach(function (k, j) { o[k] = r[j]; });
    out.push(o);
  });
  return out;
}

function bacaStok_() {
  return bacaJadual_(sheet_(SH.STOK)).map(function (s) {
    s.SKU = String(s.SKU).trim();
    s.ProdukID = String(s.ProdukID).trim();
    s.Harga = Number(s.Harga) || 0;
    s.Stok = Number(s.Stok) || 0;
    s.Pratempah = Number(s.Pratempah) || 0;
    ['BenarPratempah', 'JejakStok', 'Wajib', 'Aktif'].forEach(function (k) {
      s[k] = String(s[k]).toUpperCase() === 'YA' ? 'YA' : (k === 'JejakStok' || k === 'Aktif') && s[k] === '' ? 'YA' : 'TIDAK';
    });
    s.Jantina = String(s.Jantina || ''); s.Saiz = String(s.Saiz || '');
    return s;
  });
}

function bacaPesanan_() { return bacaJadual_(sheet_(SH.PESANAN)); }
function satuPesanan_(id) { return bacaPesanan_().filter(function (o) { return o.ID === id; })[0] || null; }

function milikSaya_(id) {
  const e = emel_();
  const o = satuPesanan_(String(id));
  if (!o || o.Emel !== e) throw new RalatPengguna('Pesanan tidak dijumpai.');
  return o;
}

function awamPesanan_(o) {
  let item = [];
  try { item = JSON.parse(o.ItemJSON || '[]'); } catch (e) {}
  return { id: o.ID, masa: iso_(o.Masa), nama: o.NamaPelajar, kelas: o.Kelas, emel: o.Emel, penjaga: o.Penjaga, telefon: String(o.Telefon).replace(/^'/, ''),
           jumlah: o.Jumlah, status: o.Status, rujukanBank: o.RujukanBank, masaBayar: String(o.MasaBayar || ''), catatan: o.Catatan,
           tamatTempoh: iso_(o.TamatTempoh), item: item };
}

function profil_(e) {
  const r = cariBaris_(sheet_(SH.PELAJAR), 0, e);
  if (!r) return null;
  const v = r.nilai;
  return { emel: v[0], nama: v[1], kelas: v[2], tingkatan: v[3], aliran: v[4], jantina: v[5], kediaman: v[6],
           disahkan: String(v[7]).toUpperCase() === 'YA' };
}

function cariBaris_(sh, kolum, nilai) {
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (String(v[i][kolum]).toLowerCase() === String(nilai).toLowerCase()) return { baris: i + 1, nilai: v[i] };
  return null;
}

function teksItem_(b) {
  return b.map(function (x) {
    return x.qty + 'x ' + x.nama + (x.jantina || x.saiz ? ' (' + [x.jantina, x.saiz].filter(String).join(' ') + ')' : '') +
      (x.pratempah ? ' [PRATEMPAH ' + x.pratempah + ']' : '');
  }).join('\n');
}

function log_(sku, d, baru, sebab, oleh) { sheet_(SH.LOG).appendRow([new Date(), sku, d, baru, sebab, oleh]); }

let TETAPAN_CACHE = null;
function tetapan_(k) {
  if (!TETAPAN_CACHE) {
    TETAPAN_CACHE = {};
    sheet_(SH.TETAPAN).getDataRange().getValues().slice(1).forEach(function (r) { TETAPAN_CACHE[r[0]] = r[1]; });
  }
  if (TETAPAN_CACHE[k] !== undefined) return TETAPAN_CACHE[k];
  // Belum ada dalam tab Tetapan (pemasangan lama): guna Sekolah.gs, kemudian nilai lalai
  if (typeof KONFIG_SEKOLAH !== 'undefined' && KONFIG_SEKOLAH[k] !== undefined) return KONFIG_SEKOLAH[k];
  const lalai = TETAPAN_ASAS.filter(function (t) { return t[0] === k; })[0];
  return lalai ? lalai[1] : undefined;
}
function ambang_() { const n = Number(tetapan_('AMBANG_HABIS')); return isNaN(n) ? 2 : n; }
function folder_(n) { return DriveApp.getFolderById(JSON.parse(tetapan_('FOLDER_IDS'))[n]); }

function idBaru_() {
  const huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let r = '';
  for (let i = 0; i < 4; i++) r += huruf.charAt(Math.floor(Math.random() * huruf.length));
  const id = 'KOP' + Utilities.formatDate(new Date(), TZ, 'yyMMdd') + r;
  return satuPesanan_(id) ? idBaru_() : id;
}

function jenisFail_(b) {
  const u = function (i) { return b[i] & 0xff; };
  if (u(0) === 0xff && u(1) === 0xd8 && u(2) === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (u(0) === 0x89 && u(1) === 0x50 && u(2) === 0x4e && u(3) === 0x47) return { mime: 'image/png', ext: 'png' };
  if (u(0) === 0x25 && u(1) === 0x50 && u(2) === 0x44 && u(3) === 0x46) return { mime: 'application/pdf', ext: 'pdf' };
  if (u(0) === 0x52 && u(1) === 0x49 && u(8) === 0x57 && u(9) === 0x45) return { mime: 'image/webp', ext: 'webp' };
  return null;
}

function denganKunci_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new RalatPengguna('Sistem sibuk. Sila cuba lagi sebentar.');
  try { TETAPAN_CACHE = null; return fn(); } finally { lock.releaseLock(); }
}
