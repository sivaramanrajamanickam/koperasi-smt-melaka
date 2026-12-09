'use strict';
/**
 * Segerak PC <-> Google Sheet melalui folder Google Drive "Koperasi-Sync".
 *   masuk/<ID>.json        pesanan (ditulis Apps Script)     -> diimport ke jadual pesanan
 *   masuk/<ID>_resit_*.ext slip bayaran                     -> disalin ke data/resit (arkib tempatan)
 *   stok.json              salinan stok + alert             -> jadual stok & alert
 *   keluar/<masa>-<x>.json arahan daripada PC               <- ditulis di sini, diproses Apps Script setiap minit
 *   hasil/<nama sama>.json keputusan arahan                 -> status arahan dikemas kini
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cfg = require('./config');
const { db, tx, now, audit, getMeta, setMeta } = require('./db');

class UserError extends Error {}

const dir = sub => path.join(cfg.SYNC_DIR, sub);
const STATUS_SAH = ['MENUNGGU_BAYARAN', 'BAYARAN_DIHANTAR', 'DISAHKAN', 'DIBUNGKUS', 'DIAMBIL', 'DITOLAK', 'BATAL'];

function syncReady() {
  return !!cfg.SYNC_DIR && fs.existsSync(dir('masuk')) && fs.existsSync(dir('keluar'));
}

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } // fail mungkin separa-segerak; cuba lagi kemudian
}

function importPesanan() {
  let n = 0;
  const masuk = dir('masuk');
  const up = db.prepare(`INSERT INTO pesanan(id, versi, masa, emel, nama, kelas, tingkatan, penjaga, telefon, jumlah, status, rujukan_bank,
      masa_bayar, resit_fail, catatan, tamat_tempoh, dikemaskini_oleh, dikemaskini_pada, item_json, diimport_pada)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET versi=excluded.versi, status=excluded.status, rujukan_bank=excluded.rujukan_bank, masa_bayar=excluded.masa_bayar,
      resit_fail=excluded.resit_fail, catatan=excluded.catatan, dikemaskini_oleh=excluded.dikemaskini_oleh,
      dikemaskini_pada=excluded.dikemaskini_pada, item_json=excluded.item_json, diimport_pada=excluded.diimport_pada
    WHERE excluded.versi > pesanan.versi`);
  for (const f of fs.readdirSync(masuk)) {
    const p = path.join(masuk, f);
    if (/^LAMPIRAN_M[A-Z0-9]+\.(jpg|png|webp)$/.test(f)) {
      const dest = path.join(cfg.DATA_DIR, 'lampiran', f);
      if (!fs.existsSync(dest)) { try { fs.copyFileSync(p, dest); } catch { /* belum siap */ } }
      continue;
    }
    if (/^MESEJ_.+\.json$/.test(f)) { importMesej(p, f); continue; }
    if (/_resit_/.test(f)) {
      const dest = path.join(cfg.DATA_DIR, 'resit', path.basename(f));
      if (!fs.existsSync(dest)) { try { fs.copyFileSync(p, dest); } catch { /* belum dimuat turun sepenuhnya */ } }
      continue;
    }
    if (!/^KOP[A-Z0-9]+\.json$/.test(f)) continue;
    const st = fs.statSync(p);
    const key = 'mtime:' + f;
    if (getMeta(key) === String(st.mtimeMs)) continue;
    const o = readJson(p);
    if (!o || !o.id || !STATUS_SAH.includes(o.status)) continue;
    const r = up.run(o.id, Number(o.versi) || 0, o.masa, String(o.emel || '').toLowerCase(), o.nama, o.kelas, o.tingkatan, o.penjaga,
      String(o.telefon || ''), Number(o.jumlah) || 0, o.status, o.rujukanBank || '', o.masaBayar || '', o.resitFail || '', o.catatan || '',
      o.tamatTempoh || '', o.dikemaskiniOleh || '', o.dikemaskiniPada || '', JSON.stringify(o.item || []), now());
    if (r.changes) n++;
    setMeta(key, st.mtimeMs);
  }
  return n;
}

/** Satu thread mesej pelajar (ditulis Apps Script) -> jadual mesej */
function importMesej(p, f) {
  const st = fs.statSync(p), key = 'mtime:' + f;
  if (getMeta(key) === String(st.mtimeMs)) return;
  const t = readJson(p);
  if (!t || !t.emel || !Array.isArray(t.mesej)) return;
  const emel = String(t.emel).toLowerCase();
  tx(() => {
    db.prepare('DELETE FROM mesej WHERE emel = ?').run(emel);
    const ins = db.prepare('INSERT OR REPLACE INTO mesej VALUES (?,?,?,?,?,?,?,?)');
    for (const m of t.mesej) ins.run(String(m.id), emel, m.masa, m.dari, m.oleh || '', m.teks || '', m.lampiran || '', m.dibaca || '');
    db.prepare(`INSERT INTO mesej_thread(emel, nama, kelas) VALUES (?,?,?)
      ON CONFLICT(emel) DO UPDATE SET nama = excluded.nama, kelas = excluded.kelas`).run(emel, t.nama || '', t.kelas || '');
  });
  setMeta(key, st.mtimeMs);
}

/** Admin balas mesej pelajar */
function balasMesej(oleh, emel, teks) {
  emel = String(emel || '').toLowerCase(); teks = String(teks || '').trim();
  if (!emel || !teks) throw new UserError('Tulis balasan.');
  if (teks.length > 3000) throw new UserError('Balasan terlalu panjang (maks 3000 aksara).');
  return hantarArahan(oleh, { jenis: 'MESEJ', emel, teks });
}

/** Padam sejarah mesej: emels = [..] atau null (semua). Dipadam di PC serta-merta, dan di Google dalam ±1 minit */
function padamMesej(oleh, emels) {
  const rows = emels ? db.prepare(`SELECT * FROM mesej WHERE emel IN (${emels.map(() => '?').join(',')})`).all(...emels) : db.prepare('SELECT * FROM mesej').all();
  const fail = hantarArahan(oleh, emels ? { jenis: 'PADAM_MESEJ', emel: emels } : { jenis: 'PADAM_MESEJ', semua: true });
  tx(() => {
    if (emels) for (const e of emels) { db.prepare('DELETE FROM mesej WHERE emel = ?').run(e); db.prepare('DELETE FROM mesej_thread WHERE emel = ?').run(e); }
    else db.exec('DELETE FROM mesej; DELETE FROM mesej_thread;');
  });
  for (const m of rows) if (m.lampiran) { try { fs.unlinkSync(path.join(cfg.DATA_DIR, 'lampiran', path.basename(m.lampiran))); } catch { /* tiada */ } }
  return fail;
}

/**
 * Graduasi / padam pelajar: (1) arkib dahulu ke data/arkib/<masa>/ (data.json, pesanan.csv, slip & gambar),
 * (2) arahan PADAM_PELAJAR ke Google, (3) padam di PC. Pelajar yang masih ada pesanan aktif ditolak.
 */
const AKTIF = ['MENUNGGU_BAYARAN', 'BAYARAN_DIHANTAR', 'DISAHKAN', 'DIBUNGKUS'];
function padamPelajar(oleh, emels) {
  emels = [...new Set((emels || []).map(e => String(e).toLowerCase().trim()).filter(Boolean))];
  if (!emels.length) throw new UserError('Tiada pelajar dipilih.');
  const q = sql => db.prepare(sql.replace('(?)', '(' + emels.map(() => '?').join(',') + ')'));
  const sibuk = q('SELECT id, emel, nama, status FROM pesanan WHERE emel IN (?)').all(...emels).filter(o => AKTIF.includes(o.status));
  if (sibuk.length) {
    throw new UserError(`${sibuk.length} pesanan masih aktif (selesaikan / batalkan dahulu): ` +
      sibuk.slice(0, 8).map(o => `${o.id} ${o.nama} (${o.status})`).join(', ') + (sibuk.length > 8 ? '…' : ''));
  }
  const data = {
    dibuat: now(), oleh, bilangan: emels.length,
    pelajar: q('SELECT * FROM pelajar WHERE emel IN (?)').all(...emels),
    pesanan: q('SELECT * FROM pesanan WHERE emel IN (?)').all(...emels),
    hajat: q('SELECT * FROM hajat WHERE emel IN (?)').all(...emels),
    mesej: q('SELECT * FROM mesej WHERE emel IN (?)').all(...emels),
  };
  // 1. Arkib (mesti berjaya sebelum apa-apa dipadam)
  const nama = 'graduasi-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dir = path.join(cfg.DATA_DIR, 'arkib', nama);
  fs.mkdirSync(path.join(dir, 'fail'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(data, null, 1));
  const cols = ['id', 'masa', 'status', 'emel', 'nama', 'kelas', 'tingkatan', 'penjaga', 'telefon', 'jumlah', 'rujukan_bank', 'masa_bayar', 'catatan', 'item_json'];
  const sel = v => { const s = v == null ? '' : String(v); const t = /^[=+\-@]/.test(s) ? "'" + s : s; return /[",\n\r']/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  fs.writeFileSync(path.join(dir, 'pesanan.csv'), '\ufeff' + [cols.join(','), ...data.pesanan.map(o => cols.map(c => sel(o[c])).join(','))].join('\r\n'));
  const failTempatan = [
    ...data.pesanan.filter(o => o.resit_fail).map(o => path.join(cfg.DATA_DIR, 'resit', path.basename(o.resit_fail))),
    ...data.mesej.filter(m => m.lampiran).map(m => path.join(cfg.DATA_DIR, 'lampiran', path.basename(m.lampiran))),
  ];
  for (const f of failTempatan) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(dir, 'fail', path.basename(f)));
  // 2. Google (±1 minit)
  const arahan = hantarArahan(oleh, { jenis: 'PADAM_PELAJAR', emel: emels });
  // 3. PC
  tx(() => {
    for (const t of ['pelajar', 'pesanan', 'hajat', 'mesej', 'mesej_thread']) q(`DELETE FROM ${t} WHERE emel IN (?)`).run(...emels);
  });
  for (const f of failTempatan) { try { fs.unlinkSync(f); } catch { /* tiada */ } }
  const ringkasan = { pelajar: data.pelajar.length, pesanan: data.pesanan.length, hajat: data.hajat.length, mesej: data.mesej.length, fail: failTempatan.length };
  audit(oleh, 'GRADUASI_PADAM_PELAJAR', { ...ringkasan, emel: emels, arkib: dir });
  return { arkib: dir, arahan, ...ringkasan };
}

function importStok() {
  const p = path.join(cfg.SYNC_DIR, 'stok.json');
  if (!fs.existsSync(p)) return false;
  const st = fs.statSync(p);
  if (getMeta('mtime:stok.json') === String(st.mtimeMs)) return false;
  const s = readJson(p);
  if (!s || !Array.isArray(s.stok)) return false;
  tx(() => {
    db.exec('DELETE FROM stok; DELETE FROM alert; DELETE FROM hajat;');
    const ins = db.prepare('INSERT INTO stok VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    s.stok.forEach((x, i) => ins.run(x.sku, x.produkId, x.tingkatan, x.kategori, x.nama, x.jantina || '', x.saiz || '', Number(x.harga) || 0,
      Number(x.stok) || 0, Number(x.pratempah) || 0, x.benarPratempah ? 1 : 0, x.jejakStok ? 1 : 0, x.aktif ? 1 : 0, i));
    const insA = db.prepare('INSERT INTO alert VALUES (?,?,?,?,?)');
    for (const a of s.alert || []) insA.run(a.sku, a.masa, a.nama, Number(a.stok) || 0, a.jenis);
    const insH = db.prepare('INSERT OR REPLACE INTO hajat VALUES (?,?,?,?,?,?)');
    for (const h of s.hajat || []) insH.run(String(h.id), h.masa, String(h.emel || '').toLowerCase(), h.sku, h.nama, h.status);
    if (Array.isArray(s.akaun)) {
      db.exec('UPDATE pelajar SET akaun_di_portal = 0');
      const up = db.prepare('UPDATE pelajar SET akaun_di_portal = 1 WHERE emel = ? AND pengguna = ?');
      for (const a of s.akaun) up.run(String(a.emel || '').toLowerCase(), String(a.pengguna || '').toLowerCase());
    }
  });
  setMeta('ambang', s.ambang);
  setMeta('sheetUrl', s.sheetUrl || '');
  if (s.sekolah) setMeta('sekolah', JSON.stringify(s.sekolah));
  setMeta('stokDikemaskini', s.dikemaskini || '');
  setMeta('mtime:stok.json', st.mtimeMs);
  return true;
}

function importHasil() {
  const h = dir('hasil');
  if (!fs.existsSync(h)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(h)) {
    const row = db.prepare("SELECT * FROM arahan WHERE fail = ? AND status = 'MENUNGGU'").get(f);
    if (!row) continue;
    const r = readJson(path.join(h, f));
    if (!r) continue;
    db.prepare('UPDATE arahan SET status = ?, ralat = ?, selesai_pada = ? WHERE fail = ?')
      .run(r.ok ? 'SELESAI' : 'GAGAL', r.ok ? (Array.isArray(r.ralat) && r.ralat.length ? r.ralat.join('; ') : null) : String(r.ralat), now(), f);
    try { fs.unlinkSync(path.join(h, f)); } catch { /* abaikan */ }
    n++;
  }
  return n;
}

/** Hash kata laluan tidak disimpan dalam log PC */
const ringkas = a => (a.jenis === 'AKAUN' ? { jenis: 'AKAUN', senarai: a.senarai.map(x => ({ emel: x.emel, pengguna: x.pengguna, aktif: x.aktif !== false })) } : a);

/** Tulis arahan untuk Apps Script. Diproses dalam ~1 minit selepas Drive menyegerak. */
function hantarArahan(oleh, arahan) {
  if (!syncReady()) throw new UserError('Folder Koperasi-Sync tidak dijumpai. Semak Google Drive for Desktop & SYNC_DIR.');
  const fail = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}.json`;
  const data = { ...arahan, oleh };
  const tmp = path.join(dir('keluar'), '.' + fail + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, path.join(dir('keluar'), fail)); // tulis atomik supaya Drive tidak naikkan fail separa
  db.prepare('INSERT INTO arahan(fail, masa, oleh, jenis, butiran) VALUES (?,?,?,?,?)')
    .run(fail, now(), oleh, arahan.jenis, JSON.stringify(ringkas(arahan)));
  audit(oleh, 'ARAHAN_' + arahan.jenis, ringkas(arahan));
  return fail;
}

function tukarStatus(oleh, id, status, catatan) {
  if (!STATUS_SAH.includes(status)) throw new UserError('Status tidak sah');
  const o = db.prepare('SELECT id FROM pesanan WHERE id = ?').get(id);
  if (!o) throw new UserError('Pesanan tidak dijumpai');
  return hantarArahan(oleh, { jenis: 'STATUS', pesanan: id, status, catatan: catatan ?? null });
}

function ubahStok(oleh, sku, delta, sebab) {
  const d = Math.floor(Number(delta));
  if (!d) throw new UserError('Kuantiti tidak sah');
  if (!db.prepare('SELECT 1 FROM stok WHERE sku = ?').get(sku)) throw new UserError('SKU tidak dijumpai');
  return hantarArahan(oleh, { jenis: 'STOK', sku, delta: d, sebab: sebab || (d > 0 ? 'Restock' : 'Pelarasan') });
}

/** Hantar senarai pelajar disahkan ke portal (TANPA No. KP) */
function hantarPelajar(oleh, emels) {
  const rows = emels
    ? emels.map(e => db.prepare('SELECT * FROM pelajar WHERE emel = ? AND disahkan = 1').get(e)).filter(Boolean)
    : db.prepare('SELECT * FROM pelajar WHERE disahkan = 1').all();
  if (!rows.length) return null;
  const fail = hantarArahan(oleh, { jenis: 'PELAJAR', senarai: rows.map(p => ({
    emel: p.emel, nama: p.nama, kelas: p.kelas, tingkatan: p.tingkatan, aliran: p.aliran, jantina: p.jantina, kediaman: p.kediaman })) });
  const stmt = db.prepare('UPDATE pelajar SET dihantar_ke_portal = ? WHERE emel = ?');
  for (const p of rows) stmt.run(now(), p.emel);
  return fail;
}

/** Cipta / tukar kata laluan / nyahaktif akaun log masuk pelajar. senarai: [{emel, pengguna, hash, garam, iterasi} | {emel, pengguna, aktif:false}] */
function hantarAkaun(oleh, senarai) {
  return hantarArahan(oleh, { jenis: 'AKAUN', senarai });
}

function runOnce() {
  if (!syncReady()) return { siap: false };
  const pesanan = importPesanan();
  const stok = importStok();
  const hasil = importHasil();
  setMeta('syncTerakhir', now());
  return { siap: true, pesanan, stok, hasil };
}

function status() {
  return {
    siap: syncReady(), folder: cfg.SYNC_DIR || '(SYNC_DIR belum ditetapkan)',
    syncTerakhir: getMeta('syncTerakhir'), stokDikemaskini: getMeta('stokDikemaskini'), sheetUrl: getMeta('sheetUrl'),
    arahanMenunggu: db.prepare("SELECT COUNT(*) AS n FROM arahan WHERE status = 'MENUNGGU'").get().n,
    arahanGagal: db.prepare("SELECT * FROM arahan WHERE status = 'GAGAL' ORDER BY masa DESC LIMIT 10").all(),
  };
}

module.exports = { UserError, syncReady, runOnce, status, hantarArahan, hantarAkaun, padamPelajar, balasMesej, padamMesej, importMesej, tukarStatus, ubahStok, hantarPelajar, importPesanan, importStok, importHasil };
