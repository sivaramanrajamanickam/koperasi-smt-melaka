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
const SH = { STOK: 'Stok', PESANAN: 'Pesanan', PELAJAR: 'Pelajar', LOG: 'LogStok', ALERT: 'Alert', TETAPAN: 'Tetapan' };
const HDR = {
  Stok: ['SKU', 'ProdukID', 'Tingkatan', 'Kategori', 'Nama', 'Keterangan', 'Jantina', 'Saiz', 'Harga', 'Stok', 'Pratempah',
         'BenarPratempah', 'JejakStok', 'Wajib', 'Aliran', 'UntukJantina', 'Kediaman', 'Aktif', 'Susunan'],
  Pesanan: ['ID', 'Masa', 'Emel', 'NamaPelajar', 'Kelas', 'Tingkatan', 'Penjaga', 'Telefon', 'Jumlah', 'Status',
            'RujukanBank', 'MasaBayar', 'ResitFail', 'Catatan', 'TamatTempoh', 'Item', 'ItemJSON', 'DikemaskiniOleh', 'DikemaskiniPada'],
  Pelajar: ['Emel', 'Nama', 'Kelas', 'Tingkatan', 'Aliran', 'Jantina', 'Kediaman', 'Disahkan', 'Dikemaskini'],
  LogStok: ['Masa', 'SKU', 'Perubahan', 'StokBaru', 'Sebab', 'Oleh'],
  Alert: ['Masa', 'SKU', 'Nama', 'Stok', 'Jenis', 'Status'],
  Tetapan: ['Kunci', 'Nilai', 'Keterangan'],
};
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

function setup() {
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
  prosesSync();
  return 'Setup selesai.';
}

/* =====================================================================
 * PORTAL PELAJAR
 * ===================================================================== */
function doGet() {
  return HtmlService.createTemplateFromFile('Pelajar').evaluate()
    .setTitle(tetapan_('NAMA_KOPERASI') + ' — Portal Pelajar')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // boleh di-embed dalam Google Site
}

/** Emel pelajar yang sedang log masuk (disahkan oleh Google) */
function emel_() {
  const e = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  const dom = String(tetapan_('DOMAIN') || 'moe-dl.edu.my').toLowerCase();
  if (!e || !e.endsWith('@' + dom)) throw new RalatPengguna('Sila log masuk dengan akaun @' + dom + ' anda.');
  return e;
}

function bungkus_(fn) {
  try {
    return { ok: true, ...fn() };
  } catch (e) {
    if (e instanceof RalatPengguna) return { ok: false, ralat: e.message };
    console.error(e && e.stack || e);
    return { ok: false, ralat: 'Ralat sistem. Sila cuba lagi.' };
  }
}

function muatAwal() {
  return bungkus_(function () {
    const e = emel_();
    return {
      emel: e, pelajar: profil_(e), katalog: katalogAwam_(),
      tetapan: {
        nama: tetapan_('NAMA_KOPERASI'), namaPendek: infoSekolah_().namaPendek, tingkatan: senarai_('TINGKATAN'), aliran: senarai_('ALIRAN'),
        sesi: tetapan_('SESI'), tempohJam: Number(tetapan_('TEMPOH_TEMPAHAN_JAM')) || 24,
        bank: { nama: tetapan_('BANK_NAMA'), akaun: tetapan_('BANK_AKAUN'), pemilik: tetapan_('BANK_PEMILIK') },
      },
    };
  });
}

function muatKatalog() { return bungkus_(function () { emel_(); return { katalog: katalogAwam_() }; }); }

function simpanProfil(p) {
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
    const row = [e, nama, kelas, p.tingkatan, p.aliran, p.jantina, p.kediaman, 'TIDAK', new Date()];
    if (ada) sh.getRange(ada.baris, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    return { pelajar: profil_(e) };
  });
}

function buatPesanan(input) {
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
      sheet_(SH.PESANAN).appendRow([id, new Date(), e, pr.nama, pr.kelas, pr.tingkatan, penjaga, "'" + tel, jumlah, ST.TUNGGU,
        '', '', '', '', tamat, teksItem_(baris), JSON.stringify(baris), e, new Date()]);
      tandaStokBerubah_();
      const o = satuPesanan_(id);
      eksportPesanan_(o);
      return { pesanan: awamPesanan_(o), bayaran: infoBayaran_(o) };
    });
  });
}

function pesananSaya() {
  return bungkus_(function () {
    const e = emel_();
    return { pesanan: bacaPesanan_().filter(function (o) { return o.Emel === e; }).reverse().map(awamPesanan_) };
  });
}

function bukaPesanan(id) {
  return bungkus_(function () {
    const o = milikSaya_(id);
    return { pesanan: awamPesanan_(o), bayaran: infoBayaran_(o) };
  });
}

function hantarBukti(id, d) {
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
      sh.getRange(o._baris, c.RujukanBank + 1).setValue(ref);
      sh.getRange(o._baris, c.MasaBayar + 1).setValue(String(d.masa || '').slice(0, 30));
      sh.getRange(o._baris, c.ResitFail + 1).setValue(nama);
      sh.getRange(o._baris, c.DikemaskiniOleh + 1).setValue(e);
      sh.getRange(o._baris, c.DikemaskiniPada + 1).setValue(new Date());
      const baru = satuPesanan_(id);
      eksportPesanan_(baru);
      return { pesanan: awamPesanan_(baru) };
    });
  });
}

function batalPesanan(id) {
  return bungkus_(function () {
    const e = emel_();
    return denganKunci_(function () {
      const o = milikSaya_(id);
      if (o.Status !== ST.TUNGGU) throw new RalatPengguna('Hanya pesanan yang belum dibayar boleh dibatalkan.');
      tukarStatus_(id, ST.BATAL, e, 'Dibatalkan oleh pelajar');
      return { pesanan: awamPesanan_(satuPesanan_(id)) };
    });
  });
}

/* =====================================================================
 * SEGERAK DENGAN PC KOPERASI (pencetus setiap minit)
 * ===================================================================== */
function prosesSync() {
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
      hasil.arahan = cmd || f.getName();
      hasil.masa = new Date().toISOString();
      folder_('hasil').createFile(f.getName(), JSON.stringify(hasil), 'application/json');
      f.moveTo(selesai);
    });

    // 2. Batalkan tempahan yang tamat tempoh
    const kini = new Date();
    bacaPesanan_().forEach(function (o) {
      if (o.Status === ST.TUNGGU && adaTarikh_(o.TamatTempoh) && new Date(o.TamatTempoh) < kini) {
        tukarStatus_(o.ID, ST.BATAL, 'sistem', 'Tamat tempoh tanpa bukti bayaran');
      }
    });

    // 3. Salinan stok untuk PC (hanya jika berubah)
    eksportStok_(false);
  });
}

function jalankanArahan_(c) {
  const oleh = 'PC:' + String(c.oleh || 'admin').slice(0, 40);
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
  if (catatan !== undefined && catatan !== null) sh.getRange(o._baris, c.Catatan + 1).setValue(String(catatan).slice(0, 300));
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

function tandaStokBerubah_() { CacheService.getScriptCache().put('stok_berubah', '1', 21600); }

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
  const p = String(tetapan_('DUITNOW_PAYLOAD') || '');
  console.log('Statik : ' + p);
  console.log('Dinamik: ' + qrDenganJumlah_(p, 1, 'KOPUJIAN0001'));
}

/* =====================================================================
 * PEMBANTU
 * ===================================================================== */
function sheet_(n) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n); }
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
