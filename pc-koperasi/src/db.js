'use strict';
// Pangkalan data tempatan PC koperasi (SQLite terbina dalam Node.js 22+). Semua dalam folder data/.
// Stok yang sah berada dalam Google Sheet; jadual "stok" dan "pesanan" di sini ialah salinan untuk paparan & arkib.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR } = require('./config');

fs.mkdirSync(path.join(DATA_DIR, 'resit'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'backup'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'lampiran'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'arkib'), { recursive: true });

const DB_FILE = path.join(DATA_DIR, 'koperasi.db');
const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS pesanan (
  id TEXT PRIMARY KEY, versi INTEGER, masa TEXT, emel TEXT, nama TEXT, kelas TEXT, tingkatan TEXT,
  penjaga TEXT, telefon TEXT, jumlah REAL, status TEXT, rujukan_bank TEXT, masa_bayar TEXT,
  resit_fail TEXT, catatan TEXT, tamat_tempoh TEXT, dikemaskini_oleh TEXT, dikemaskini_pada TEXT,
  item_json TEXT, diimport_pada TEXT
);
CREATE INDEX IF NOT EXISTS idx_pesanan_status ON pesanan(status);
CREATE INDEX IF NOT EXISTS idx_pesanan_emel ON pesanan(emel);
CREATE TABLE IF NOT EXISTS stok (
  sku TEXT PRIMARY KEY, produk_id TEXT, tingkatan TEXT, kategori TEXT, nama TEXT, jantina TEXT, saiz TEXT,
  harga REAL, stok INTEGER, pratempah INTEGER, benar_pratempah INTEGER, jejak_stok INTEGER, aktif INTEGER, susunan INTEGER
);
CREATE TABLE IF NOT EXISTS alert (
  sku TEXT, masa TEXT, nama TEXT, stok INTEGER, jenis TEXT
);
CREATE TABLE IF NOT EXISTS pelajar (
  emel TEXT PRIMARY KEY, nama TEXT, no_kp TEXT, kelas TEXT, tingkatan TEXT, aliran TEXT, jantina TEXT, kediaman TEXT,
  disahkan INTEGER DEFAULT 1, dihantar_ke_portal TEXT, dicipta TEXT
);
CREATE TABLE IF NOT EXISTS arahan (
  fail TEXT PRIMARY KEY, masa TEXT, oleh TEXT, jenis TEXT, butiran TEXT, status TEXT DEFAULT 'MENUNGGU', ralat TEXT, selesai_pada TEXT
);
CREATE TABLE IF NOT EXISTS admins (
  username TEXT PRIMARY KEY, name TEXT, pass_hash TEXT, salt TEXT, active INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions ( token TEXT PRIMARY KEY, kind TEXT, subject TEXT, expires_at INTEGER );
CREATE TABLE IF NOT EXISTS hajat ( id TEXT PRIMARY KEY, masa TEXT, emel TEXT, sku TEXT, nama TEXT, status TEXT );
CREATE TABLE IF NOT EXISTS mesej ( id TEXT PRIMARY KEY, emel TEXT, masa TEXT, dari TEXT, oleh TEXT, teks TEXT, lampiran TEXT, dibaca TEXT );
CREATE INDEX IF NOT EXISTS idx_mesej_emel ON mesej(emel);
CREATE TABLE IF NOT EXISTS mesej_thread ( emel TEXT PRIMARY KEY, nama TEXT, kelas TEXT, dibaca_admin TEXT );
CREATE TABLE IF NOT EXISTS meta ( key TEXT PRIMARY KEY, value TEXT );
CREATE TABLE IF NOT EXISTS audit ( id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, actor TEXT, action TEXT, detail TEXT );
`);

// Lajur baharu untuk pangkalan data lama (v0.5: akaun log masuk pelajar)
for (const k of ['pengguna TEXT', 'akaun_aktif INTEGER DEFAULT 0', 'akaun_dikemaskini TEXT', 'akaun_di_portal INTEGER DEFAULT 0']) {
  try { db.exec('ALTER TABLE pelajar ADD COLUMN ' + k); } catch { /* sudah ada */ }
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_pelajar_pengguna ON pelajar(pengguna)');

let depth = 0;
function tx(fn) {
  if (depth > 0) return fn();
  depth++;
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { depth--; }
}
const now = () => new Date().toISOString();
function audit(actor, action, detail) {
  db.prepare('INSERT INTO audit(at, actor, action, detail) VALUES (?,?,?,?)')
    .run(now(), actor, action, typeof detail === 'string' ? detail : JSON.stringify(detail));
}
function getMeta(k) { const r = db.prepare('SELECT value FROM meta WHERE key = ?').get(k); return r ? r.value : null; }
function setMeta(k, v) {
  db.prepare('INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));
}

module.exports = { db, DB_FILE, tx, now, audit, getMeta, setMeta };
