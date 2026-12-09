'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { load } = require('../demo/gas-sim');

const GAS = process.env.GAS_DIR || path.join(__dirname, '..', '..', 'apps-script');
const sync = fs.mkdtempSync(path.join(os.tmpdir(), 'kopsync-'));
const g = load([path.join(GAS, 'Sekolah.gs'), path.join(GAS, 'Seed.gs'), path.join(GAS, 'Code.gs')], { syncRoot: sync, userEmail: 'ali@moe-dl.edu.my' });
const c = g.ctx;
const stokOf = sku => g.sheets.Stok.rows.find(r => r[0] === sku)[9];
const pra = sku => g.sheets.Stok.rows.find(r => r[0] === sku)[10];

test('setup & katalog', () => {
  assert.match(c.setup_(), /selesai/);
  assert.ok(fs.existsSync(path.join(sync, 'Koperasi-Sync', 'stok.json')));
  const r = c.muatAwal();
  assert.ok(r.ok, r.ralat);
  assert.equal(r.pelajar, null);
  assert.equal(r.katalog.length, 53);
});

test('bukan domain MOE ditolak', () => {
  g.setUser('orang@gmail.com');
  assert.equal(c.muatAwal().ok, false);
  g.setUser('ali@moe-dl.edu.my');
});

let id;
test('profil, pesanan, stok berkurang, pratempah', () => {
  assert.ok(c.simpanProfil({ nama: 'Ali', kelas: '4 KEJ 1', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' }).ok);
  const r = c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-A2', qty: 1 }, { sku: 'T4-D1-LELAKI-M', qty: 18 }, { sku: 'T4-A3', qty: 1 }] });
  assert.ok(r.ok, r.ralat);
  id = r.pesanan.id;
  assert.equal(r.pesanan.jumlah, 11 + 540 + 8);
  assert.equal(stokOf('T4-D1-LELAKI-M'), 2);
  assert.equal(stokOf('T4-A2'), 0); // perkhidmatan: tidak dijejak
  // stok 2 = ambang -> Habis Dijual + alert
  assert.ok(g.sheets.Alert.rows.some(a => a[1] === 'T4-D1-LELAKI-M' && a[5] === 'BARU'));
  // baju ada pratempah -> pesanan seterusnya jadi pratempah
  const r2 = c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-D1-LELAKI-M', qty: 1 }] });
  assert.ok(r2.ok, r2.ralat);
  assert.equal(pra('T4-D1-LELAKI-M'), 1);
  // item tanpa pratempah: tolak bila melebihi
  const r3 = c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-A3', qty: 50 }] });
  assert.equal(r3.ok, false);
  assert.match(r3.ralat, /hanya tinggal 17/);
  assert.ok(fs.existsSync(path.join(sync, 'Koperasi-Sync', 'masuk', id + '.json')));
});

test('bukti bayaran', () => {
  g.setUser('lain@moe-dl.edu.my');
  assert.equal(c.hantarBukti(id, { rujukan: 'FPX1', data: Buffer.from('%PDF-1.4').toString('base64') }).ok, false); // bukan pemilik
  g.setUser('ali@moe-dl.edu.my');
  assert.equal(c.hantarBukti(id, { rujukan: 'FPX12345', data: Buffer.from('bukan fail').toString('base64') }).ok, false);
  const r = c.hantarBukti(id, { rujukan: 'fpx12345', masa: '2026-12-09T10:00', data: Buffer.from('%PDF-1.4 x').toString('base64') });
  assert.ok(r.ok, r.ralat);
  assert.equal(r.pesanan.status, 'BAYARAN_DIHANTAR');
  const files = fs.readdirSync(path.join(sync, 'Koperasi-Sync', 'masuk'));
  assert.ok(files.some(f => f.startsWith(id + '_resit_') && f.endsWith('.pdf')));
});

test('arahan dari PC: tolak (stok pulang), restock, pelajar', () => {
  const keluar = path.join(sync, 'Koperasi-Sync', 'keluar');
  fs.writeFileSync(path.join(keluar, '001-a.json'), JSON.stringify({ jenis: 'STATUS', pesanan: id, status: 'DITOLAK', catatan: 'Jumlah tak sepadan', oleh: 'cikgu' }));
  fs.writeFileSync(path.join(keluar, '002-b.json'), JSON.stringify({ jenis: 'STOK', sku: 'T4-A3', delta: 10, oleh: 'cikgu' }));
  fs.writeFileSync(path.join(keluar, '003-c.json'), JSON.stringify({ jenis: 'STATUS', pesanan: id, status: 'DIAMBIL', oleh: 'cikgu' }));
  fs.writeFileSync(path.join(keluar, '004-d.json'), JSON.stringify({ jenis: 'PELAJAR', senarai: [{ emel: 'ali@moe-dl.edu.my', nama: 'Ali Bin Abu', kelas: '4 KEJ 1', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' }] }));
  c.prosesSync_();
  assert.equal(stokOf('T4-D1-LELAKI-M'), 20);
  assert.equal(stokOf('T4-A3'), 30); // 19 + 1 dipulangkan (ditolak) + 10 restock
  const hasil = d => JSON.parse(fs.readFileSync(path.join(sync, 'Koperasi-Sync', 'hasil', d), 'utf8'));
  assert.equal(hasil('001-a.json').ok, true);
  assert.equal(hasil('003-c.json').ok, false); // DITOLAK -> DIAMBIL tidak dibenarkan
  assert.equal(fs.readdirSync(keluar).filter(f => f.endsWith('.json')).length, 0);
  const o = JSON.parse(fs.readFileSync(path.join(sync, 'Koperasi-Sync', 'masuk', id + '.json'), 'utf8'));
  assert.equal(o.status, 'DITOLAK');
  assert.equal(c.muatAwal().pelajar.disahkan, true);
  assert.equal(c.simpanProfil({ nama: 'X', kelas: 'Y', tingkatan: 'T4', aliran: 'LAIN', jantina: 'LELAKI', kediaman: 'HARIAN' }).ok, false);
  const stok = JSON.parse(fs.readFileSync(path.join(sync, 'Koperasi-Sync', 'stok.json'), 'utf8'));
  assert.equal(stok.stok.find(s => s.sku === 'T4-A3').stok, 30);
});

test('tamat tempoh membatalkan dan memulangkan stok', () => {
  const r = c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-A4', qty: 3 }] });
  assert.equal(stokOf('T4-A4'), 17);
  const row = g.sheets.Pesanan.rows.find(x => x[0] === r.pesanan.id);
  row[14] = new Date(Date.now() - 1000);
  c.prosesSync_();
  assert.equal(stokOf('T4-A4'), 20);
  assert.equal(g.sheets.Pesanan.rows.find(x => x[0] === r.pesanan.id)[9], 'BATAL');
});

test('QR dinamik: CRC sah', () => {
  // QR contoh rekaan berformat EMVCo
  const mai = c.bina_([{ tag: '00', value: 'MY.COM.PAYNET.DUITNOW' }, { tag: '01', value: '890053' }, { tag: '02', value: 'TEST12345' }]);
  const body = c.bina_([{ tag: '00', value: '01' }, { tag: '01', value: '11' }, { tag: '26', value: mai }, { tag: '52', value: '0000' },
    { tag: '53', value: '458' }, { tag: '58', value: 'MY' }, { tag: '59', value: 'KOPERASI' }, { tag: '60', value: 'MELAKA' }]) + '6304';
  const crc = c.crc16_(body);
  const q = c.qrDenganJumlah_(body + crc, 12.5, 'KOP261209ABCD');
  assert.match(q, /010212/);
  assert.match(q, /540512\.50/);
  assert.doesNotMatch(q, /KOP261209ABCD/);
  assert.equal(c.crc16_(q.slice(0, -4)), q.slice(-4));
  console.log('SYNC_DIR=' + path.join(sync, 'Koperasi-Sync'));
});
