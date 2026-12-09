'use strict';
// Hajat (wishlist) + notifikasi restock, dan log masuk kata laluan pilihan
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { load } = require('../demo/gas-sim');

const GAS = process.env.GAS_DIR || path.join(__dirname, '..', '..', 'apps-script');
const syncDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kophajat-'));
const g = load([path.join(GAS, 'Sekolah.gs'), path.join(GAS, 'Seed.gs'), path.join(GAS, 'Code.gs')], { syncRoot: syncDir, userEmail: 'ali@moe-dl.edu.my' });
const c = g.ctx;
const ALI = 'ali@moe-dl.edu.my';
const hajatRows = () => g.sheets.Hajat.rows.slice(1);
const arahan = cmd => c.denganKunci_(() => c.jalankanArahan_({ ...cmd, oleh: 'ujian' }));
const tetap = (k, v) => { g.sheets.Tetapan.rows.find(r => r[0] === k)[1] = v; c.prosesSync_(); }; // prosesSync = muat semula tetapan

test('setup cipta tab Hajat & Akaun', () => {
  c.setup_();
  assert.deepEqual(g.sheets.Hajat.rows[0], ['ID', 'Masa', 'Emel', 'SKU', 'Nama', 'Status', 'DimaklumPada']);
  assert.ok(g.sheets.Akaun);
  assert.ok(c.simpanProfil({ nama: 'Ali', kelas: '4 KEJ 1', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' }).ok);
});

test('hajat: hanya untuk barang habis, notifikasi bila restock, ditanda DIBELI', () => {
  const ada = c.tambahHajat('T4-A3');
  assert.equal(ada.ok, false);
  assert.match(ada.ralat, /masih ada stok/);
  assert.ok(c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-A3', qty: 18 }] }).ok); // stok 2 = habis
  const r = c.tambahHajat('T4-A3');
  assert.ok(r.ok, r.ralat);
  assert.equal(r.hajat.length, 1);
  assert.equal(r.hajat[0].status, 'MENUNGGU');
  assert.equal(c.tambahHajat('T4-A3').hajat.length, 1); // tiada pendua
  c.prosesSync_();
  const stok = JSON.parse(fs.readFileSync(path.join(syncDir, 'Koperasi-Sync', 'stok.json'), 'utf8'));
  assert.equal(stok.hajat.length, 1);
  assert.equal(stok.hajat[0].sku, 'T4-A3');
  assert.equal(g.emel.length, 0);

  arahan({ jenis: 'STOK', sku: 'T4-A3', delta: 10 });
  c.prosesSync_();
  assert.equal(hajatRows()[0][5], 'DIMAKLUMKAN');
  assert.equal(g.emel.length, 1);
  assert.equal(g.emel[0].to, ALI);
  assert.match(g.emel[0].body, /Buku|T4|\(/);
  const m = c.muatAwal();
  assert.equal(m.hajat[0].status, 'DIMAKLUMKAN');
  assert.equal(m.hajat[0].adaStok, true);
  c.prosesSync_();
  assert.equal(g.emel.length, 1); // tidak dihantar semula

  assert.ok(c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-A3', qty: 1 }] }).ok);
  assert.equal(hajatRows()[0][5], 'DIBELI');
  assert.equal(c.muatAwal().hajat.length, 0);
  assert.equal(c.pesananSaya().hajat.length, 1); // masih dalam sejarah
});

test('sejarah pesanan termasuk BATAL / DITOLAK', () => {
  const p = c.pesananSaya().pesanan;
  assert.ok(c.batalPesanan(p[0].id).ok);
  arahan({ jenis: 'STATUS', pesanan: p[1].id, status: 'DISAHKAN' });
  arahan({ jenis: 'STATUS', pesanan: p[1].id, status: 'DITOLAK', catatan: 'Slip tidak sah' });
  const s = c.pesananSaya().pesanan.map(o => o.status).sort();
  assert.deepEqual(s, ['BATAL', 'DITOLAK']);
});

test('buang hajat', () => {
  arahan({ jenis: 'STOK', sku: 'T4-A4', delta: -18 });
  const h = c.tambahHajat('T4-A4').hajat[0];
  const r = c.buangHajat(h.id);
  assert.ok(r.ok);
  assert.equal(r.hajat.length, 0);
});

// ---- Log masuk kata laluan (sama seperti PC: src/akaun.js) ----
const akaunPc = require('../src/akaun');
function akaun(emel, pengguna, kl) { return { emel, pengguna, ...akaunPc.hash(kl, 2000) }; }

test('kata laluan OFF secara lalai', () => {
  g.setUser('');
  const r = c.muatAwal();
  assert.equal(r.ok, false);
  assert.ok(!r.perluLogin);
  assert.equal(c.logMasuk('x', 'y').ok, false);
});

let token;
test('akaun dicipta admin (hash sahaja), log masuk dipetakan ke emel MOE', () => {
  tetap('LOGIN_KATA_LALUAN', 'YA');
  const r0 = c.muatAwal();
  assert.equal(r0.ok, false);
  assert.equal(r0.perluLogin, true);
  const h = arahan({ jenis: 'AKAUN', senarai: [akaun(ALI, 'ali4821', 'Rahsia123x'), akaun('orang@gmail.com', 'luar1', 'Rahsia123x')] });
  assert.equal(h.bilangan, 1);
  assert.match(h.ralat[0], /emel mesti/);
  const row = g.sheets.Akaun.rows[1];
  assert.equal(row[0], 'ali4821');
  assert.ok(!row.join(',').includes('Rahsia123x'));
  assert.equal(c.logMasuk('ali4821', 'salah123').ok, false);
  const ok = c.logMasuk('ALI4821 ', 'Rahsia123x');
  assert.ok(ok.ok, ok.ralat);
  token = ok.token;
  assert.match(token, /^[a-f0-9]{64}$/);
  const m = c.muatAwal(token);
  assert.ok(m.ok, m.ralat);
  assert.equal(m.emel, ALI);
  assert.equal(m.caraLogin, 'KATA_LALUAN');
  assert.equal(m.pelajar.nama, 'Ali');
  assert.equal(c.pesananSaya(token).pesanan.length, 2); // data sama seperti log masuk DELIMa
  assert.equal(c.muatAwal('f'.repeat(64)).perluLogin, true);
});

test('DELIMa masih diutamakan walaupun ada token', () => {
  g.setUser('siti@moe-dl.edu.my');
  assert.equal(c.muatAwal(token).emel, 'siti@moe-dl.edu.my');
  g.setUser('');
});

test('had cubaan: 5 salah = dikunci', () => {
  arahan({ jenis: 'AKAUN', senarai: [akaun('abu@moe-dl.edu.my', 'abu1234', 'Abu12345')] });
  for (let i = 0; i < 5; i++) assert.match(c.logMasuk('abu1234', 'salah' + i).ralat, /salah/);
  assert.match(c.logMasuk('abu1234', 'Abu12345').ralat, /Terlalu banyak/);
  g.cache.delete('gagal_abu1234');
  assert.ok(c.logMasuk('abu1234', 'Abu12345').ok);
});

test('nama pengguna milik pelajar lain ditolak; tukar kata laluan tamatkan sesi; nyahaktif', () => {
  const h = arahan({ jenis: 'AKAUN', senarai: [akaun('abu@moe-dl.edu.my', 'ali4821', 'Abu99999x')] });
  assert.equal(h.bilangan, 0);
  assert.match(h.ralat[0], /sudah digunakan/);
  arahan({ jenis: 'AKAUN', senarai: [akaun(ALI, 'ali4821', 'Baharu123')] });
  assert.equal(c.muatAwal(token).perluLogin, true); // sesi lama tamat
  assert.equal(c.logMasuk('ali4821', 'Rahsia123x').ok, false);
  const t2 = c.logMasuk('ali4821', 'Baharu123').token;
  assert.ok(c.muatAwal(t2).ok);
  arahan({ jenis: 'AKAUN', senarai: [{ emel: ALI, pengguna: 'ali4821', aktif: false }] });
  assert.equal(c.muatAwal(t2).perluLogin, true);
  assert.equal(c.logMasuk('ali4821', 'Baharu123').ok, false);
  const t3 = c.logMasuk('abu1234', 'Abu12345').token;
  assert.ok(c.logKeluar(t3).ok);
  assert.equal(c.muatAwal(t3).perluLogin, true);
});

test('arahan AKAUN dipadam dari Drive (hash tidak disimpan)', () => {
  const keluar = path.join(syncDir, 'Koperasi-Sync', 'keluar');
  fs.writeFileSync(path.join(keluar, '1-akaun.json'), JSON.stringify({ jenis: 'AKAUN', oleh: 'x', senarai: [akaun(ALI, 'ali4821', 'Lagi12345')] }));
  c.prosesSync_();
  assert.ok(!fs.existsSync(path.join(keluar, '1-akaun.json')));
  assert.ok(!fs.existsSync(path.join(keluar, 'selesai', '1-akaun.json')));
  const hasil = fs.readFileSync(path.join(syncDir, 'Koperasi-Sync', 'hasil', '1-akaun.json'), 'utf8');
  assert.ok(!/hash|garam/.test(hasil));
  assert.ok(c.logMasuk('ali4821', 'Lagi12345').ok);
});

test('PC: jana kata laluan & nama pengguna', () => {
  const p = akaunPc.janaKataLaluan();
  assert.equal(p.length, 10);
  assert.equal(akaunPc.semakKataLaluan(p), null);
  assert.ok(akaunPc.semakKataLaluan('abcdefgh'));
  assert.match(akaunPc.janaPengguna('Ahmad Ali Bin Abu', 'x@y', () => false), /^ahmad\d{4}$/);
  assert.ok(akaunPc.semakPengguna('A B').ralat);
});

test('mesej: pelajar hantar teks + gambar, admin balas, padam sejarah', () => {
  g.setUser(ALI);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
  assert.equal(c.hantarMesej({ teks: '' }).ok, false);
  assert.match(c.hantarMesej({ teks: 'x', data: Buffer.from('%PDF-1.4').toString('base64') }).ralat, /gambar/);
  const r = c.hantarMesej({ teks: 'Saiz baju L ada lagi?', data: png });
  assert.ok(r.ok, r.ralat);
  assert.equal(r.mesej.length, 1);
  assert.ok(r.mesej[0].lampiran);
  const masuk = path.join(syncDir, 'Koperasi-Sync', 'masuk');
  const thread = JSON.parse(fs.readFileSync(path.join(masuk, 'MESEJ_ali_moe-dl.edu.my.json'), 'utf8'));
  assert.equal(thread.mesej[0].teks, 'Saiz baju L ada lagi?');
  assert.ok(fs.existsSync(path.join(masuk, thread.mesej[0].lampiran)));
  assert.equal(c.lampiranMesej(r.mesej[0].id).data, png);
  g.setUser('siti@moe-dl.edu.my');
  assert.equal(c.lampiranMesej(r.mesej[0].id).ok, false); // bukan milik sendiri
  assert.ok(c.hantarMesej({ teks: 'Bila boleh ambil?' }).ok);
  g.setUser(ALI);

  arahan({ jenis: 'MESEJ', emel: ALI, teks: 'Ada, stok baru minggu depan.' });
  assert.equal(c.muatAwal().mesejBaru, 1);
  const m = c.mesejSaya();
  assert.equal(m.mesej.length, 2);
  assert.equal(m.mesej[1].dari, 'ADMIN');
  assert.equal(c.muatAwal().mesejBaru, 0);

  const h = arahan({ jenis: 'PADAM_MESEJ', emel: [ALI] });
  assert.equal(h.bilangan, 2);
  assert.equal(c.mesejSaya().mesej.length, 0);
  assert.ok(!fs.existsSync(path.join(masuk, 'MESEJ_ali_moe-dl.edu.my.json')));
  assert.ok(!fs.existsSync(path.join(masuk, thread.mesej[0].lampiran)));
  assert.equal(g.sheets.Mesej.rows.length, 2); // mesej Siti kekal
  assert.equal(arahan({ jenis: 'PADAM_MESEJ', semua: true }).bilangan, 1);
});

test('fungsi pentadbir tidak boleh dipanggil oleh pelajar / pelawat melalui google.script.run', () => {
  for (const u of [ALI, '']) {
    g.setUser(u);
    assert.throws(() => c.setup(), /pemilik/);
    assert.throws(() => c.prosesSync(), /pemilik/);
    assert.throws(() => c.prosesSync({ triggerUid: 'palsu' }), /pemilik/);
    assert.throws(() => c.ujiQr(), /pemilik/);
  }
  g.setUser('pemilik@moe-dl.edu.my');
  assert.doesNotThrow(() => c.prosesSync());
  g.setUser(ALI);
});

test('portal admin telefon: hanya ADMIN_EMEL / pemilik; sahkan, balas, stok', () => {
  g.setUser(ALI);
  assert.match(c.adminMuat().ralat, /Akses admin tidak dibenarkan/);
  g.setUser('');
  const tok = c.logMasuk('abu1234', 'Abu12345').token;
  assert.equal(c.adminMuat(tok).ok, false); // akaun kata laluan pelajar tidak boleh jadi admin
  tetap('ADMIN_EMEL', 'cikgu@moe-dl.edu.my, lain@moe-dl.edu.my');
  g.setUser('cikgu@moe-dl.edu.my');
  const m = c.adminMuat();
  assert.ok(m.ok, m.ralat);
  g.setUser(ALI);
  const o = c.buatPesanan({ penjaga: 'Abu', telefon: '012-3456789', item: [{ sku: 'T4-A2', qty: 1 }] }).pesanan;
  assert.ok(c.hantarBukti(o.id, { rujukan: 'FPX999', masa: '', data: Buffer.from('89504e470d0a1a0a0000', 'hex').toString('base64') }).ok);
  assert.ok(c.hantarMesej({ teks: 'Tolong semak' }).ok);
  g.setUser('cikgu@moe-dl.edu.my');
  const p = c.adminPesanan('BAYARAN_DIHANTAR', '');
  assert.ok(p.pesanan.some(x => x.id === o.id && x.resit));
  assert.ok(!JSON.stringify(p).includes('no_kp'));
  assert.ok(c.adminSlip(o.id).data);
  const s = c.adminStatus(o.id, 'DISAHKAN');
  assert.ok(s.ok, s.ralat);
  assert.equal(s.pesanan.status, 'DISAHKAN');
  assert.equal(g.sheets.Pesanan.rows.find(r => r[0] === o.id)[17], 'WEB:cikgu@moe-dl.edu.my');
  assert.equal(c.adminStatus(o.id, 'BATAL').ok, false); // peralihan tidak sah
  const t = c.adminThreads().thread.find(x => x.emel === ALI);
  assert.ok(t.perluBalas);
  const b = c.adminBalas(ALI, 'Sudah disahkan');
  assert.ok(b.ok, b.ralat);
  assert.equal(b.mesej.at(-1).oleh, 'WEB:cikgu@moe-dl.edu.my');
  const st = c.adminStok();
  assert.ok(st.stok.length > 10);
  const sku = st.stok.find(x => x.stok > 5).sku;
  const r = c.adminTambahStok(sku, 3);
  assert.ok(r.ok, r.ralat);
  assert.equal(c.adminTambahStok(sku, -99999).ok, false);
  g.setUser(ALI);
});
