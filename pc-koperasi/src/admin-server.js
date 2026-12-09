'use strict';
// PORTAL ADMIN (PC koperasi) — didengar pada ADMIN_HOST (lalai 127.0.0.1) sahaja.
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const QRCode = require('qrcode');
const cfg = require('./config');
const { db, now, audit, getMeta } = require('./db');
const sync = require('./sync');
const auth = require('./auth');
const duitnow = require('./duitnow');
const { securityHeaders, rateLimit, wrap, slipHtml } = require('./common');

const COOKIE = 'kop_admin';
const UserError = sync.UserError;

function toCsv(rows) {
  if (!rows.length) return '﻿';
  const cols = Object.keys(rows[0]);
  const q = v => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => q(r[c])).join(','))].join('\r\n');
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', inQ = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') inQ = false; else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

function pesananLengkap(o) {
  const p = db.prepare('SELECT * FROM pelajar WHERE emel = ?').get(o.emel);
  const menunggu = db.prepare("SELECT jenis, butiran, masa FROM arahan WHERE status = 'MENUNGGU' AND jenis = 'STATUS' AND butiran LIKE ?")
    .all('%"' + o.id + '"%').map(a => JSON.parse(a.butiran).status);
  return { ...o, item: JSON.parse(o.item_json || '[]'), item_json: undefined, pelajar: p || null, statusMenunggu: menunggu };
}

function createAdminApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '10mb' }));
  app.use(express.static(path.join(cfg.ROOT, 'public-admin'), { index: 'index.html' }));

  const admin = req => { const s = auth.getSession('admin', auth.readCookie(req, COOKIE)); return s ? s.subject : null; };
  const need = req => { const a = admin(req); if (!a) throw new UserError('Sesi tamat. Sila log masuk.'); return a; };
  const page = (req, res) => { try { return need(req); } catch { res.status(401).send('Sesi tamat. Log masuk semula.'); return null; } };

  /* ---------- Log masuk ---------- */
  const sekolah = () => { try { return JSON.parse(getMeta('sekolah') || '{}'); } catch { return {}; } };
  app.get('/api/me', wrap(req => ({ admin: admin(req), perluSetup: auth.adminCount() === 0, sekolah: sekolah() })));
  app.post('/api/setup', wrap((req, res) => {
    if (auth.adminCount() > 0) throw new UserError('Admin sudah wujud.');
    const u = auth.setAdmin(req.body.username, req.body.name, req.body.password);
    audit(u, 'ADMIN_PERTAMA', '');
    auth.setCookie(res, COOKIE, auth.createSession('admin', u, 10), { maxAgeSec: 10 * 3600 });
    return { admin: u };
  }));
  app.post('/api/login', rateLimit(10, 5 * 60e3), wrap((req, res) => {
    const a = auth.checkAdmin(req.body.username, req.body.password);
    if (!a) { audit(String(req.body.username || ''), 'LOG_MASUK_GAGAL', req.ip); throw new UserError('Nama pengguna atau kata laluan salah.'); }
    audit(a.username, 'LOG_MASUK_ADMIN', req.ip);
    auth.setCookie(res, COOKIE, auth.createSession('admin', a.username, 10), { maxAgeSec: 10 * 3600 });
    return { admin: a.username };
  }));
  app.post('/api/logout', wrap((req, res) => {
    const t = auth.readCookie(req, COOKIE);
    if (t) auth.destroySession(t);
    auth.setCookie(res, COOKIE, '', { maxAgeSec: 0 });
    return {};
  }));

  /* ---------- Papan pemuka ---------- */
  app.get('/api/dashboard', wrap(req => {
    need(req);
    const c = s => db.prepare('SELECT COUNT(*) AS n FROM pesanan WHERE status = ?').get(s).n;
    return {
      kiraan: {
        menungguBayaran: c('MENUNGGU_BAYARAN'), perluSemak: c('BAYARAN_DIHANTAR'), perluBungkus: c('DISAHKAN'), sediaAmbil: c('DIBUNGKUS'),
        jualanDisahkan: db.prepare("SELECT COALESCE(SUM(jumlah),0) AS t FROM pesanan WHERE status IN ('DISAHKAN','DIBUNGKUS','DIAMBIL')").get().t,
        pratempah: db.prepare('SELECT COALESCE(SUM(pratempah),0) AS n FROM stok').get().n,
        pelajar: db.prepare('SELECT COUNT(*) AS n FROM pelajar').get().n,
      },
      alert: db.prepare('SELECT * FROM alert ORDER BY masa DESC').all(),
      sync: sync.status(),
    };
  }));

  /* ---------- Pesanan ---------- */
  app.get('/api/orders', wrap(req => {
    need(req);
    const status = String(req.query.status || ''), like = '%' + String(req.query.q || '').trim() + '%';
    const rows = db.prepare(`SELECT * FROM pesanan WHERE (? = '' OR status = ?)
      AND (? = '%%' OR id LIKE ? OR nama LIKE ? OR emel LIKE ? OR kelas LIKE ? OR rujukan_bank LIKE ?)
      ORDER BY masa DESC LIMIT 500`).all(status, status, like, like, like, like, like, like);
    return { pesanan: rows.map(pesananLengkap) };
  }));

  app.get('/api/orders/:id/proof', (req, res) => {
    if (!page(req, res)) return;
    const o = db.prepare('SELECT resit_fail FROM pesanan WHERE id = ?').get(req.params.id);
    if (!o || !o.resit_fail) return res.status(404).send('Tiada bukti bayaran');
    const f = path.join(cfg.DATA_DIR, 'resit', path.basename(o.resit_fail));
    if (!fs.existsSync(f)) return res.status(404).send('Slip belum dimuat turun dari Google Drive. Cuba lagi sebentar.');
    res.sendFile(f);
  });

  app.get('/slip/:id', (req, res) => {
    if (!page(req, res)) return;
    const o = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(req.params.id);
    if (!o) return res.status(404).send('Tiada');
    res.type('html').send(slipHtml(o, db.prepare('SELECT * FROM pelajar WHERE emel = ?').get(o.emel), sekolah().nama || 'Koperasi Sekolah'));
  });

  app.post('/api/orders/:id/status', wrap(req => {
    const a = need(req);
    return { arahan: sync.tukarStatus(a, req.params.id, String(req.body.status), req.body.note) };
  }));

  /* ---------- Stok (salinan dari Sheet) ---------- */
  app.get('/api/stock', wrap(req => {
    need(req);
    const ambang = Number(getMeta('ambang') ?? 2);
    const menunggu = {};
    for (const a of db.prepare("SELECT butiran FROM arahan WHERE status = 'MENUNGGU' AND jenis = 'STOK'").all()) {
      const b = JSON.parse(a.butiran); menunggu[b.sku] = (menunggu[b.sku] || 0) + b.delta;
    }
    return { stok: db.prepare('SELECT * FROM stok ORDER BY susunan').all().map(s => ({
      ...s, boleh: s.jejak_stok ? Math.max(0, s.stok - ambang) : null, habis: !!s.jejak_stok && s.stok <= ambang, menunggu: menunggu[s.sku] || 0 })),
      ambang, sheetUrl: getMeta('sheetUrl') };
  }));

  app.post('/api/stock/:sku/add', wrap(req => ({ arahan: sync.ubahStok(need(req), req.params.sku, req.body.qty, req.body.reason) })));

  app.post('/api/stock/:sku/preorder', wrap(req => ({
    arahan: sync.hantarArahan(need(req), { jenis: 'TUNAI_PRATEMPAH', sku: req.params.sku, qty: Math.floor(Number(req.body.qty)) || 0 }) })));

  app.post('/api/sync/resend', wrap(req => ({ arahan: sync.hantarArahan(need(req), { jenis: 'EKSPORT_SEMULA' }) })));
  app.post('/api/sync/now', wrap(req => { need(req); return { hasil: sync.runOnce() }; }));

  /* ---------- Pangkalan data pelajar (KEKAL DI PC) ---------- */
  app.get('/api/students', wrap(req => {
    need(req);
    const like = '%' + String(req.query.q || '').trim() + '%';
    return { pelajar: db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM pesanan o WHERE o.emel = p.emel) AS bil_pesanan FROM pelajar p
      WHERE emel LIKE ? OR nama LIKE ? OR kelas LIKE ? OR no_kp LIKE ? ORDER BY tingkatan, kelas, nama LIMIT 2000`).all(like, like, like, like),
      // pelajar yang membeli tetapi belum ada dalam pangkalan data PC
      tidakBerdaftar: db.prepare(`SELECT emel, MAX(nama) AS nama, MAX(kelas) AS kelas, MAX(tingkatan) AS tingkatan, COUNT(*) AS bil
        FROM pesanan WHERE emel NOT IN (SELECT emel FROM pelajar) GROUP BY emel ORDER BY kelas, nama`).all() };
  }));

  app.put('/api/students/:email', wrap(req => {
    const a = need(req), b = req.body || {};
    const emel = String(req.params.email).toLowerCase();
    if (!emel.endsWith('@' + cfg.ALLOWED_DOMAIN)) throw new UserError('Emel mesti @' + cfg.ALLOWED_DOMAIN);
    db.prepare(`INSERT INTO pelajar(emel, nama, no_kp, kelas, tingkatan, aliran, jantina, kediaman, disahkan, dicipta) VALUES (?,?,?,?,?,?,?,?,1,?)
      ON CONFLICT(emel) DO UPDATE SET nama=excluded.nama, no_kp=excluded.no_kp, kelas=excluded.kelas, tingkatan=excluded.tingkatan,
        aliran=excluded.aliran, jantina=excluded.jantina, kediaman=excluded.kediaman, disahkan=1`)
      .run(emel, b.nama || '', String(b.no_kp || '').replace(/\D/g, ''), b.kelas || '', b.tingkatan || '', b.aliran || '', b.jantina || '', b.kediaman || '', now());
    audit(a, 'UBAH_PELAJAR', { emel });
    if (b.hantar !== false) sync.syncReady() && sync.hantarPelajar(a, [emel]);
    return {};
  }));

  // CSV: emel,nama,no_kp,kelas,tingkatan,aliran,jantina,kediaman
  app.post('/api/students/import', wrap(req => {
    const a = need(req);
    const rows = parseCsv(req.body.csv || '');
    if (!rows.length) throw new UserError('CSV kosong.');
    const head = rows[0].map(h => h.trim().toLowerCase());
    const idx = k => head.indexOf(k);
    if (idx('emel') < 0) throw new UserError('Lajur "emel" wajib ada dalam baris pertama.');
    let ok = 0; const ralat = [], emels = [];
    const up = db.prepare(`INSERT INTO pelajar(emel, nama, no_kp, kelas, tingkatan, aliran, jantina, kediaman, disahkan, dicipta) VALUES (?,?,?,?,?,?,?,?,1,?)
      ON CONFLICT(emel) DO UPDATE SET nama=excluded.nama, no_kp=excluded.no_kp, kelas=excluded.kelas, tingkatan=excluded.tingkatan,
        aliran=excluded.aliran, jantina=excluded.jantina, kediaman=excluded.kediaman, disahkan=1`);
    rows.slice(1).forEach((r, n) => {
      const g = k => (idx(k) >= 0 ? String(r[idx(k)] || '').trim() : '');
      const emel = g('emel').toLowerCase();
      if (!emel.endsWith('@' + cfg.ALLOWED_DOMAIN)) { ralat.push(`Baris ${n + 2}: emel tidak sah (${emel})`); return; }
      up.run(emel, g('nama'), g('no_kp').replace(/\D/g, ''), g('kelas'), g('tingkatan').toUpperCase(),
        g('aliran').toUpperCase().replace(/\s+/g, '_'), g('jantina').toUpperCase(), g('kediaman').toUpperCase(), now());
      emels.push(emel); ok++;
    });
    audit(a, 'IMPORT_PELAJAR', { ok, ralat: ralat.length });
    const dihantar = emels.length && sync.syncReady() ? !!sync.hantarPelajar(a, emels) : false;
    return { diimport: ok, ralat, dihantar };
  }));

  /* ---------- Uji QR DuitNow sebelum ditampal dalam Sheet ---------- */
  app.post('/api/test-qr', wrap(async req => {
    need(req);
    const v = duitnow.validate(req.body.payload);
    if (!v.ok) throw new UserError(v.ralat);
    const dyn = duitnow.withAmountAndRef(req.body.payload, Number(req.body.amount) || 1, 'KOPUJIAN0001');
    return { semakan: v, qrStatik: await QRCode.toDataURL(req.body.payload.trim(), { width: 260 }), qrDinamik: await QRCode.toDataURL(dyn, { width: 260 }) };
  }));

  /* ---------- Admin (serah tugas) ---------- */
  app.get('/api/admins', wrap(req => { need(req); return { admin: db.prepare('SELECT username, name, active, created_at FROM admins ORDER BY created_at').all() }; }));
  app.post('/api/admins', wrap(req => { const a = need(req); const u = auth.setAdmin(req.body.username, req.body.name, req.body.password); audit(a, 'TAMBAH_ADMIN', u); return {}; }));
  app.post('/api/admins/:u/disable', wrap(req => {
    const a = need(req);
    if (req.params.u === a) throw new UserError('Tidak boleh nyahaktif akaun sendiri.');
    db.prepare('UPDATE admins SET active = 0 WHERE username = ?').run(req.params.u);
    db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND subject = ?").run(req.params.u);
    audit(a, 'NYAHAKTIF_ADMIN', req.params.u);
    return {};
  }));

  /* ---------- Eksport & backup ---------- */
  const EXPORTS = {
    pesanan: 'SELECT id, masa, status, emel, nama, kelas, penjaga, telefon, jumlah, rujukan_bank, masa_bayar, resit_fail, catatan, dikemaskini_oleh, dikemaskini_pada FROM pesanan ORDER BY masa',
    item_pesanan: `SELECT p.id, p.status, p.nama, p.kelas, j.value ->> 'sku' AS sku, j.value ->> 'nama' AS item, j.value ->> 'jantina' AS jantina,
      j.value ->> 'saiz' AS saiz, j.value ->> 'qty' AS qty, j.value ->> 'pratempah' AS pratempah, j.value ->> 'harga' AS harga
      FROM pesanan p, json_each(p.item_json) j ORDER BY p.id`,
    stok: 'SELECT sku, nama, tingkatan, kategori, jantina, saiz, harga, stok, pratempah FROM stok ORDER BY susunan',
    pelajar: 'SELECT emel, nama, no_kp, kelas, tingkatan, aliran, jantina, kediaman, dicipta FROM pelajar ORDER BY tingkatan, kelas, nama',
    arahan: 'SELECT * FROM arahan ORDER BY masa',
    audit: 'SELECT * FROM audit ORDER BY id',
  };
  app.get('/eksport/:name.csv', (req, res) => {
    if (!page(req, res)) return;
    const sql = EXPORTS[req.params.name];
    if (!sql) return res.status(404).send('Tiada');
    res.attachment(`koperasi-${req.params.name}-${new Date().toISOString().slice(0, 10)}.csv`);
    res.type('text/csv').send(toCsv(db.prepare(sql).all()));
  });
  app.post('/api/backup', wrap(req => {
    const a = need(req);
    const file = path.join(cfg.DATA_DIR, 'backup', `koperasi-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    audit(a, 'BACKUP', file);
    return { fail: file };
  }));

  app.use((req, res) => res.status(404).json({ ok: false, ralat: 'Tidak dijumpai' }));
  return app;
}

function autoBackup() {
  const dir = path.join(cfg.DATA_DIR, 'backup');
  const file = path.join(dir, `auto-${new Date().toISOString().slice(0, 10)}.db`);
  if (!fs.existsSync(file)) db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const autos = fs.readdirSync(dir).filter(f => f.startsWith('auto-')).sort();
  for (const f of autos.slice(0, Math.max(0, autos.length - 30))) fs.unlinkSync(path.join(dir, f));
}

module.exports = { createAdminApp, autoBackup, parseCsv, toCsv };
