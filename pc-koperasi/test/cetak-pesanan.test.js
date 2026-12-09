'use strict';
// Portal admin PC: cari pesanan ikut nama pengguna / No. KP / emel, dan tetapan cetakan kelompok
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kopcetak-'));
process.env.DATA_DIR = path.join(tmp, 'pc');
process.env.SYNC_DIR = path.join(tmp, 'Koperasi-Sync');
fs.mkdirSync(process.env.SYNC_DIR, { recursive: true });
const { db } = require('../src/db');
const { createAdminApp } = require('../src/admin-server');

test('cari pesanan ikut akaun pelajar & simpan bilangan slip setiap halaman', async () => {
  const tambah = (id, emel, nama, masa) => db.prepare(`INSERT INTO pesanan(id, versi, masa, emel, nama, kelas, jumlah, status, item_json)
    VALUES (?, 1, ?, ?, ?, '5 KEJ 1', 10, 'DISAHKAN', '[{"nama":"Buku","qty":1,"harga":10}]')`).run(id, masa, emel, nama);
  tambah('KOP1', 'ali@moe-dl.edu.my', 'Ali', '2026-12-01T01:00:00Z');
  tambah('KOP2', 'ali@moe-dl.edu.my', 'Ali', '2026-12-02T01:00:00Z');
  tambah('KOP3', 'siti@moe-dl.edu.my', 'Siti', '2026-12-03T01:00:00Z');
  db.prepare("INSERT INTO pelajar(emel, nama, no_kp, kelas, pengguna) VALUES ('ali@moe-dl.edu.my', 'Ali', '090101040001', '5 KEJ 1', 'ali1234')").run();

  const srv = createAdminApp().listen(0); await new Promise(r => srv.once('listening', r));
  const url = 'http://127.0.0.1:' + srv.address().port;
  try {
    const s = await fetch(url + '/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'cikgu', name: 'Cikgu', password: 'rahsia12345' }) });
    const cookie = s.headers.get('set-cookie').split(';')[0];
    const api = async (p, body) => (await fetch(url + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: body && JSON.stringify(body) })).json();

    const ids = r => r.pesanan.map(o => o.id).sort().join(',');
    assert.equal(ids(await api('/api/orders?q=ali1234')), 'KOP1,KOP2');
    assert.equal(ids(await api('/api/orders?q=040001')), 'KOP1,KOP2');
    assert.equal(ids(await api('/api/orders?emel=siti@moe-dl.edu.my')), 'KOP3');
    assert.equal((await api('/api/orders?q=ali1234')).pesanan[0].pelajar.pengguna, 'ali1234');

    assert.equal((await api('/api/print-settings')).slipPerHalaman, 6);
    assert.equal((await api('/api/print-settings', { slipPerHalaman: 7 })).ok, false);
    assert.equal((await api('/api/print-settings', { slipPerHalaman: 8 })).slipPerHalaman, 8);
    assert.equal((await api('/api/print-settings')).slipPerHalaman, 8);
    assert.equal((await (await fetch(url + '/api/print-settings')).json()).ok, false); // tanpa log masuk
  } finally { srv.close(); }
});
