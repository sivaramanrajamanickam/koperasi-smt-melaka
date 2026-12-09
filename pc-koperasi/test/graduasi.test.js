'use strict';
// Graduasi / padam pelajar: arkib di PC, kemudian padam di Google (Sheet + Drive) dan PC
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kopgrad-'));
process.env.DATA_DIR = path.join(tmp, 'pc');
process.env.SYNC_DIR = path.join(tmp, 'Koperasi-Sync');
const { load } = require('../demo/gas-sim');
const GAS = process.env.GAS_DIR || path.join(__dirname, '..', '..', 'apps-script');
const g = load([path.join(GAS, 'Sekolah.gs'), path.join(GAS, 'Seed.gs'), path.join(GAS, 'Code.gs')], { syncRoot: tmp, userEmail: '' });
const c = g.ctx;
c.setup_();
const sync = require('../src/sync');
const { db } = require('../src/db');

const ALI = 'ali@moe-dl.edu.my', SITI = 'siti@moe-dl.edu.my';
const as = (u, fn) => { g.setUser(u); try { const r = fn(); assert.ok(r.ok, r.ralat); return r; } finally { g.setUser(''); } };
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
const masuk = path.join(tmp, 'Koperasi-Sync', 'masuk');

test('graduasi memadam semua data pelajar di Google & PC selepas arkib', () => {
  sync.runOnce();
  db.prepare("INSERT INTO pelajar(emel, nama, no_kp, kelas, tingkatan, aliran, jantina, kediaman, disahkan, dicipta) VALUES (?,?,?,?,?,?,?,?,1,'')")
    .run(ALI, 'Ali', '090101040001', '5 KEJ 1', 'T5', 'KEJURUTERAAN', 'LELAKI', 'ASRAMA');
  for (const [u, n] of [[ALI, 'Ali'], [SITI, '=Siti']]) {
    as(u, () => c.simpanProfil({ nama: n, kelas: '5 KEJ 1', tingkatan: 'T5', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' }));
  }
  const o = as(ALI, () => c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T5-A6', qty: 1 }] })).pesanan;
  as(ALI, () => c.hantarBukti(o.id, { rujukan: '0123ABC', masa: '', data: PNG }));
  as(ALI, () => c.hantarMesej({ teks: 'Hai', data: PNG }));
  const oS = as(SITI, () => c.buatPesanan({ penjaga: 'Ah', telefon: '012-3456789', item: [{ sku: 'T5-A6', qty: 1 }] })).pesanan;
  c.prosesSync_(); sync.runOnce();
  assert.ok(db.prepare('SELECT 1 FROM pesanan WHERE id = ?').get(o.id));

  // pesanan aktif: ditolak
  assert.throws(() => sync.padamPelajar('admin', [ALI]), /masih aktif/);
  c.denganKunci_(() => c.jalankanArahan_({ jenis: 'STATUS', pesanan: o.id, status: 'DISAHKAN', oleh: 'x' }));
  c.denganKunci_(() => c.jalankanArahan_({ jenis: 'STATUS', pesanan: o.id, status: 'DIBUNGKUS', oleh: 'x' }));
  c.denganKunci_(() => c.jalankanArahan_({ jenis: 'STATUS', pesanan: o.id, status: 'DIAMBIL', oleh: 'x' }));
  c.prosesSync_(); sync.runOnce();
  const failSlip = fs.readdirSync(masuk).filter(f => f.startsWith(o.id + '_resit_'));
  assert.equal(failSlip.length, 1);

  const r = sync.padamPelajar('admin', [ALI]);
  assert.equal(r.pesanan, 1);
  assert.equal(r.pelajar, 1);
  // arkib
  const arkib = JSON.parse(fs.readFileSync(path.join(r.arkib, 'data.json'), 'utf8'));
  assert.equal(arkib.pelajar[0].no_kp, '090101040001');
  assert.equal(arkib.pesanan[0].id, o.id);
  assert.ok(fs.existsSync(path.join(r.arkib, 'pesanan.csv')));
  assert.ok(fs.readdirSync(path.join(r.arkib, 'fail')).length >= 1);
  // PC
  for (const t of ['pelajar', 'pesanan', 'mesej', 'hajat']) assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE emel = ?`).get(ALI).n, 0, t);
  assert.ok(db.prepare("SELECT 1 FROM audit WHERE action = 'GRADUASI_PADAM_PELAJAR'").get());
  // Google (arahan diproses oleh pencetus)
  c.prosesSync_();
  const emelDalam = n => g.sheets[n].rows.slice(1).some(row => row.some(x => String(x).toLowerCase() === ALI));
  for (const n of ['Pelajar', 'Pesanan', 'Mesej', 'Hajat', 'Akaun', 'LogStok']) assert.ok(!emelDalam(n), n);
  assert.ok(g.sheets.LogStok.rows.some(row => row[5] === '(pelajar dipadam)'));
  assert.ok(!fs.readdirSync(masuk).some(f => f.startsWith(o.id) || f.includes('ali_moe') || f.startsWith('LAMPIRAN_')));
  // pelajar lain kekal, teks selamat
  assert.ok(g.sheets.Pesanan.rows.some(row => row[0] === oS.id));
  assert.equal(g.sheets.Pelajar.rows.find(row => row[0] === SITI)[1], "'=Siti");
});
