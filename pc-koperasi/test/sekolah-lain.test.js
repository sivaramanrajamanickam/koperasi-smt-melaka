'use strict';
// Sistem boleh digunakan sekolah lain hanya dengan mengubah Sekolah.gs + katalog
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { load } = require('../demo/gas-sim');

const GAS = process.env.GAS_DIR || path.join(__dirname, '..', '..', 'apps-script');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koplain-'));
fs.writeFileSync(path.join(tmp, 'Sekolah.gs'), `const KONFIG_SEKOLAH = { NAMA_KOPERASI: 'Koperasi SMK Contoh Berhad', NAMA_PENDEK: 'Koperasi SMK Contoh',
  SESI: '2027', DOMAIN: 'moe-dl.edu.my', BANK_NAMA: 'Bank Islam', BANK_AKAUN: '000', BANK_PEMILIK: 'Koperasi SMK Contoh',
  TINGKATAN: 'T1=Tingkatan 1, T2=Tingkatan 2', ALIRAN: 'UMUM=Umum', FOLDER_INDUK_ID: '' };`);
fs.writeFileSync(path.join(tmp, 'Seed.gs'), 'const SEED_STOK = [];');
const sync = fs.mkdtempSync(path.join(os.tmpdir(), 'koplainsync-'));
const g = load([path.join(tmp, 'Sekolah.gs'), path.join(tmp, 'Seed.gs'), path.join(GAS, 'Code.gs')], { syncRoot: sync, userEmail: 'aina@moe-dl.edu.my' });
const c = g.ctx;

test('sekolah lain: tetapan, profil & katalog kosong', () => {
  c.setup_();
  g.sheets.Stok.rows.push(['T1-1', 'T1-1', 'T1', 'Buku', 'Buku Latihan', '', '', '', 5, 50, 0, 'TIDAK', 'YA', 'YA', 'ALL', 'ALL', 'ALL', 'YA', 1]);
  const r = c.muatAwal();
  assert.ok(r.ok, r.ralat);
  assert.equal(r.tetapan.namaPendek, 'Koperasi SMK Contoh');
  assert.deepEqual(r.tetapan.tingkatan.map(x => x.kod), ['T1', 'T2']);
  assert.equal(c.simpanProfil({ nama: 'Aina', kelas: '1 Bestari', tingkatan: 'T4', aliran: 'UMUM', jantina: 'PEREMPUAN', kediaman: 'HARIAN' }).ok, false);
  assert.ok(c.simpanProfil({ nama: 'Aina', kelas: '1 Bestari', tingkatan: 'T1', aliran: 'UMUM', jantina: 'PEREMPUAN', kediaman: 'HARIAN' }).ok);
  const p = c.buatPesanan({ penjaga: 'Ibu', telefon: '0123456789', item: [{ sku: 'T1-1', qty: 2 }] });
  assert.ok(p.ok, p.ralat);
  c.prosesSync_();
  const stok = JSON.parse(fs.readFileSync(path.join(sync, 'Koperasi-Sync', 'stok.json'), 'utf8'));
  assert.equal(stok.sekolah.nama, 'Koperasi SMK Contoh Berhad');
  assert.equal(stok.stok[0].stok, 48);
});
