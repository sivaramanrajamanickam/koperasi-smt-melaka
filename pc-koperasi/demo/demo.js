'use strict';
/**
 * MOD DEMO — seluruh sistem dalam satu PC, tanpa akaun Google.
 *
 *   http://localhost:3000        Portal pelajar (kod sebenar apps-script/Pelajar.html)
 *   http://localhost:3000/sheet  "Google Sheet" (simulasi: tab Stok, Pesanan, Pelajar, Alert, LogStok, Tetapan)
 *   http://localhost:3001        Portal admin PC koperasi (kod sebenar), log masuk: demo / demo1234
 *
 * Apps Script sebenar (apps-script/Code.gs) dijalankan dalam simulator. Folder demo-data/Koperasi-Sync
 * menggantikan Google Drive. Semua nama, emel dan No. KP ialah DATA REKAAN.
 * Data demo dipadam dan dicipta semula setiap kali demo dimulakan.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const GAS_DIR = path.join(ROOT, '..', 'apps-script');
const DEMO = path.join(ROOT, 'demo-data');
fs.rmSync(DEMO, { recursive: true, force: true });
fs.mkdirSync(DEMO, { recursive: true });

// Tetapan untuk bahagian PC (mesti sebelum require src/*)
process.env.DATA_DIR = path.join(DEMO, 'pc');
process.env.SYNC_DIR = path.join(DEMO, 'Koperasi-Sync');
process.env.ADMIN_HOST = '127.0.0.1';
process.env.ADMIN_PORT = process.env.DEMO_ADMIN_PORT || '3001';
process.env.SYNC_INTERVAL_MS = '3000';
const STUDENT_PORT = Number(process.env.DEMO_STUDENT_PORT || 3000);

const express = require('express');
const { load } = require('./gas-sim');

/* ---------------- "Google" (Apps Script dalam simulator) ---------------- */
const gas = load([path.join(GAS_DIR, 'Sekolah.gs'), path.join(GAS_DIR, 'Seed.gs'), path.join(GAS_DIR, 'Code.gs')], { syncRoot: DEMO, userEmail: '' });
gas.ctx.__sheetUrl = `http://localhost:${STUDENT_PORT}/sheet`;
gas.ctx.setup_();
// QR DuitNow REKAAN untuk demo (bukan akaun sebenar) — mod dinamik supaya jumlah & no. pesanan dimasukkan
(function () {
  const c = gas.ctx;
  const mai = c.bina_([{ tag: '00', value: 'MY.COM.PAYNET.DUITNOW' }, { tag: '01', value: '000000' }, { tag: '02', value: 'DEMO0000000' }]);
  const body = c.bina_([{ tag: '00', value: '01' }, { tag: '01', value: '11' }, { tag: '26', value: mai }, { tag: '52', value: '0000' },
    { tag: '53', value: '458' }, { tag: '58', value: 'MY' }, { tag: '59', value: 'KOPERASI DEMO' }, { tag: '60', value: 'MELAKA' }]) + '6304';
  const t = gas.sheets.Tetapan.rows;
  t.find(r => r[0] === 'DUITNOW_PAYLOAD')[1] = body + c.crc16_(body);
  t.find(r => r[0] === 'DUITNOW_MOD')[1] = 'DINAMIK_UJIKAJI';
})();

const PELAJAR_DEMO = [
  { emel: 'ali.demo@moe-dl.edu.my', nama: 'Ahmad Ali Bin Demo', no_kp: '090101040001', kelas: '4 KEJ 1', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' },
  { emel: 'siti.demo@moe-dl.edu.my', nama: 'Siti Aminah Binti Demo', no_kp: '090202040002', kelas: '4 PERD 2', tingkatan: 'T4', aliran: 'PERDAGANGAN', jantina: 'PEREMPUAN', kediaman: 'HARIAN' },
  { emel: 'rajesh.demo@moe-dl.edu.my', nama: 'Rajesh A/L Demo', no_kp: '080303040003', kelas: '5 KEJ 1', tingkatan: 'T5', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' },
  { emel: 'meiling.demo@moe-dl.edu.my', nama: 'Tan Mei Ling (Demo)', no_kp: '090404040004', kelas: '4 SP 1', tingkatan: 'T4', aliran: 'SAINS_PERTANIAN', jantina: 'PEREMPUAN', kediaman: 'ASRAMA' },
];
const AKAUN_DEMO = [...PELAJAR_DEMO.map(p => ({ emel: p.emel, nama: p.nama })),
  { emel: 'pelajar.baru@moe-dl.edu.my', nama: 'Pelajar baru (belum berdaftar)' },
  { emel: '-', nama: 'Tiada DELIMa — log masuk kata laluan (ali.demo / Demo1234)' }];

/** PDF ringkas sebagai "slip bank" rekaan */
function slipPdf(baris) {
  const teks = baris.map((t, i) => `BT /F1 ${i ? 12 : 16} Tf 50 ${780 - i * 22} Td (${t.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${teks.length} >>\nstream\n${teks}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out).toString('base64');
}

function sebagai(emel, fn) { gas.setUser(emel); try { return fn(gas.ctx); } finally { gas.setUser(''); } }
function pastikan(r) { if (!r.ok) throw new Error(r.ralat); return r; }

/* ---------------- PC koperasi (kod sebenar) ---------------- */
const auth = require('../src/auth');
const sync = require('../src/sync');
const { db, now } = require('../src/db');
const { createAdminApp } = require('../src/admin-server');
const akaun = require('../src/akaun');

function senario() {
  sync.runOnce(); // tarik stok.json pertama
  // Admin PC: cipta akaun & import pelajar (dengan No. KP — kekal dalam PC)
  auth.setAdmin('demo', 'Cikgu Koperasi (Demo)', 'demo1234');
  const ins = db.prepare('INSERT INTO pelajar(emel, nama, no_kp, kelas, tingkatan, aliran, jantina, kediaman, disahkan, dicipta) VALUES (?,?,?,?,?,?,?,?,1,?)');
  for (const p of PELAJAR_DEMO) ins.run(p.emel, p.nama, p.no_kp, p.kelas, p.tingkatan, p.aliran, p.jantina, p.kediaman, now());
  sync.hantarPelajar('demo', null);
  // Stok rendah untuk tunjuk alert & pratempah
  sync.ubahStok('demo', 'T4-C3', -17, 'Demo: stok awal sebenar');
  sync.ubahStok('demo', 'T4-D1-PEREMPUAN-M', -18, 'Demo: stok awal sebenar');
  gas.ctx.prosesSync_();

  const pesan = (emel, item, penjaga) => sebagai(emel, c => pastikan(c.buatPesanan({ penjaga, telefon: '012-3456789', item })).pesanan);
  const bayar = (emel, o, ref) => sebagai(emel, c => pastikan(c.hantarBukti(o.id, { rujukan: ref, masa: '2026-12-09T09:30',
    data: slipPdf(['SLIP DEMO - BUKAN TRANSAKSI SEBENAR', 'Bank Rakyat - Pindahan Berjaya', 'Ke: Koperasi SMT Melaka 1101134524',
      'Jumlah: RM ' + o.jumlah.toFixed(2), 'Rujukan: ' + o.id, 'No. Transaksi: ' + ref, 'Tarikh: 09/12/2026 09:30']) })));

  // Ali: semua item wajib T4 (aliran kejuruteraan, asrama) + bukti bayaran -> perlu disemak admin
  const ali = sebagai('ali.demo@moe-dl.edu.my', c => c.muatAwal());
  const wajib = ali.katalog.filter(p => p.tingkatan === 'T4' && p.wajib && (p.aliran.includes('ALL') || p.aliran.includes('KEJURUTERAAN'))
    && (p.untukJantina === 'ALL' || p.untukJantina === 'LELAKI'))
    .map(p => ({ sku: (p.varian.find(v => (v.jantina === 'LELAKI' || !v.jantina) && (!v.saiz || v.saiz === 'L')) || p.varian[0]).sku, qty: 1 }));
  const oAli = pesan('ali.demo@moe-dl.edu.my', wajib, 'Encik Demo Bin Abu');
  bayar('ali.demo@moe-dl.edu.my', oAli, 'FPX20261209000111');

  // Siti: baju perempuan M (habis -> pratempah) + buku; dibayar & sudah disahkan admin
  const oSiti = pesan('siti.demo@moe-dl.edu.my', [{ sku: 'T4-D1-PEREMPUAN-M', qty: 1 }, { sku: 'T4-B10', qty: 1 }, { sku: 'T4-B8', qty: 1 }], 'Puan Demo Binti Ahmad');
  bayar('siti.demo@moe-dl.edu.my', oSiti, 'FPX20261209000222');
  // Mei Ling: dibayar, disahkan, sudah dibungkus
  const oMei = pesan('meiling.demo@moe-dl.edu.my', [{ sku: 'T4-D7', qty: 1 }, { sku: 'T4-D8', qty: 1 }, { sku: 'T4-D3-S', qty: 1 }], 'Encik Tan Demo');
  bayar('meiling.demo@moe-dl.edu.my', oMei, 'FPX20261209000333');
  // Rajesh: pesanan belum dibayar (stok ditempah sementara)
  pesan('rajesh.demo@moe-dl.edu.my', [{ sku: 'T5-A6', qty: 1 }, { sku: 'T5-A7', qty: 1 }, { sku: 'T5-B2-XL', qty: 1 }], 'Encik Demo A/L Kumar');
  // Pelajar baru (tiada dalam pangkalan data PC) isi profil sendiri & bayar
  sebagai('pelajar.baru@moe-dl.edu.my', c => pastikan(c.simpanProfil({ nama: 'Nur Pelajar Baru (Demo)', kelas: '4 KEJ 2', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'PEREMPUAN', kediaman: 'HARIAN' })));
  const oBaru = pesan('pelajar.baru@moe-dl.edu.my', [{ sku: 'T4-A2', qty: 1 }, { sku: 'T4-C2', qty: 1 }], 'Puan Demo');
  bayar('pelajar.baru@moe-dl.edu.my', oBaru, 'FPX20261209000555');

  // Admin sahkan Siti & Mei Ling, bungkus Mei Ling
  sync.runOnce();
  sync.tukarStatus('demo', oSiti.id, 'DISAHKAN');
  sync.tukarStatus('demo', oMei.id, 'DISAHKAN');
  gas.ctx.prosesSync_();
  sync.tukarStatus('demo', oMei.id, 'DIBUNGKUS');
  gas.ctx.prosesSync_();
  sync.runOnce();

  // Hajat: set papan lukis T4 habis dijual; Siti & Ali minta dimaklumkan
  sync.ubahStok('demo', 'T4-C3', -1, 'Demo: habis');
  gas.ctx.prosesSync_();
  sebagai('siti.demo@moe-dl.edu.my', c => pastikan(c.tambahHajat('T4-C3')));
  sebagai('ali.demo@moe-dl.edu.my', c => pastikan(c.tambahHajat('T4-C3')));
  // Mesej pelajar <-> admin
  sebagai('ali.demo@moe-dl.edu.my', c => pastikan(c.hantarMesej({ teks: 'Cikgu, baju korporat saiz L lelaki bila ada stok baru? Saya nak tukar saiz.' })));
  sync.balasMesej('demo', 'ali.demo@moe-dl.edu.my', 'Stok baru dijangka minggu depan. Datang ke kaunter koperasi waktu rehat untuk tukar saiz ya.');
  sebagai('siti.demo@moe-dl.edu.my', c => pastikan(c.hantarMesej({ teks: 'Saya sudah bayar tapi status masih menunggu semakan. Boleh semak?' })));
  // Log masuk kata laluan (pilihan) diaktifkan dalam demo; akaun dicipta seperti butang "Akaun" di portal admin
  gas.sheets.Tetapan.rows.find(r => r[0] === 'LOGIN_KATA_LALUAN')[1] = 'YA';
  gas.sheets.Tetapan.rows.find(r => r[0] === 'ADMIN_EMEL')[1] = 'cikgu.demo@moe-dl.edu.my';
  sync.hantarAkaun('demo', [{ emel: 'ali.demo@moe-dl.edu.my', pengguna: 'ali.demo', ...akaun.hash('Demo1234') }]);
  db.prepare("UPDATE pelajar SET pengguna = 'ali.demo', akaun_aktif = 1 WHERE emel = 'ali.demo@moe-dl.edu.my'").run();
  gas.ctx.prosesSync_();
  sync.runOnce();
}
senario();

/* ---------------- Pelayan portal pelajar + paparan Sheet ---------------- */
const app = express();
app.use(express.json({ limit: '12mb' }));
const kuki = req => decodeURIComponent(((req.headers.cookie || '').match(/demo_user=([^;]+)/) || [])[1] || '');

const SHIM = `<script>
/* DEMO: ganti google.script.run dengan panggilan ke simulator */
(function () {
  function mk(ok, no) {
    return new Proxy({}, { get(_, k) {
      if (k === 'withSuccessHandler') return h => mk(h, no);
      if (k === 'withFailureHandler') return h => mk(ok, h);
      return (...a) => fetch('/gs/' + k, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })
        .then(r => r.json()).then(r => ok && ok(r)).catch(e => no && no(e));
    } });
  }
  window.google = { script: { run: mk() } };
})();
</script>`;

function bannerDemo(emel) {
  return `<div style="background:#111827;color:#fff;padding:8px 14px;font:13px system-ui;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
  <b>MOD DEMO</b> — Dalam sistem sebenar, pelajar log masuk automatik dengan akaun DELIMa (atau kata laluan daripada koperasi, jika diaktifkan). Log masuk sebagai:
  <select onchange="document.cookie='demo_user='+encodeURIComponent(this.value)+';path=/';localStorage.clear();location.reload()" style="padding:4px">
    ${AKAUN_DEMO.map(a => `<option value="${a.emel}" ${a.emel === emel ? 'selected' : ''}>${a.nama} — ${a.emel}</option>`).join('')}
  </select>
  <a href="/sheet" target="_blank" style="color:#fdba74">Buka "Google Sheet" →</a>
  <a href="http://localhost:${process.env.ADMIN_PORT}" target="_blank" style="color:#fdba74">Buka portal admin →</a></div>`;
}

// Portal admin telefon (sebenar: <URL web app>?admin=1)
app.get('/admin', (req, res) => {
  res.append('Set-Cookie', 'demo_admin=1; Path=/');
  res.type('html').send(fs.readFileSync(path.join(GAS_DIR, 'Admin.html'), 'utf8').replace('<head>', '<head>' + SHIM));
});

app.get('/', (req, res) => {
  res.append('Set-Cookie', 'demo_admin=0; Path=/');
  const emel = kuki(req) || AKAUN_DEMO[0].emel;
  if (!kuki(req)) res.append('Set-Cookie', `demo_user=${encodeURIComponent(emel)}; Path=/`);
  let html = fs.readFileSync(path.join(GAS_DIR, 'Pelajar.html'), 'utf8');
  html = html.replace(/<\?!= HtmlService\.createHtmlOutputFromFile\('QRLib'\)\.getContent\(\); \?>/, () => fs.readFileSync(path.join(GAS_DIR, 'QRLib.html'), 'utf8'));
  html = html.replace('<head>', '<head>' + SHIM).replace(/<body>/, '<body>' + bannerDemo(emel));
  res.type('html').send(html);
});

const DIBENAR = ['muatAwal', 'muatKatalog', 'simpanProfil', 'buatPesanan', 'pesananSaya', 'bukaPesanan', 'hantarBukti', 'batalPesanan',
  'tambahHajat', 'buangHajat', 'mesejSaya', 'hantarMesej', 'lampiranMesej', 'logMasuk', 'logKeluar',
  'adminMuat', 'adminPesanan', 'adminSlip', 'adminStatus', 'adminStok', 'adminTambahStok', 'adminThreads', 'adminThread', 'adminBalas', 'adminLampiran'];
app.post('/gs/:fn', (req, res) => {
  if (!DIBENAR.includes(req.params.fn)) return res.status(404).json({ ok: false, ralat: 'Fungsi tidak wujud' });
  const admin = /demo_admin=1/.test(req.headers.cookie || '') && req.params.fn.startsWith('admin');
  const u = admin ? 'cikgu.demo@moe-dl.edu.my' : kuki(req) === '-' ? '' : kuki(req) || AKAUN_DEMO[0].emel; // '-' = tiada sesi DELIMa
  try { res.json(sebagai(u, c => c[req.params.fn](...(req.body || [])))); }
  catch (e) { console.error(e); res.json({ ok: false, ralat: String(e.message) }); }
});

app.get('/sheet', (req, res) => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = v => (Object.prototype.toString.call(v) === '[object Date]' ? v.toLocaleString('ms-MY') : v);
  const tab = String(req.query.tab || 'Stok');
  const sh = gas.sheets[tab];
  if (!sh) return res.status(404).send('Tiada tab');
  const [h, ...rows] = sh.rows;
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Google Sheet (demo) — ${esc(tab)}</title>
<meta http-equiv="refresh" content="10"><style>body{font:13px system-ui;margin:0}nav{background:#0f9d58;padding:8px 12px;color:#fff}
nav a{color:#fff;margin-right:14px;text-decoration:none;padding:4px 8px;border-radius:6px}nav a.on{background:rgba(255,255,255,.25)}
table{border-collapse:collapse;font-size:12px}td,th{border:1px solid #e0e0e0;padding:3px 6px;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
th{background:#f1f3f4;position:sticky;top:0}.wrap{overflow:auto;height:calc(100vh - 80px)}p{margin:6px 12px;color:#555}</style></head><body>
<nav><b>📗 Koperasi SMT Melaka (Google Sheet — simulasi demo)</b> &nbsp; ${Object.keys(gas.sheets).map(n => `<a class="${n === tab ? 'on' : ''}" href="?tab=${n}">${n}</a>`).join('')}</nav>
<p>Dalam sistem sebenar ini ialah Google Sheet milik akaun koperasi. Halaman dimuat semula setiap 10 saat.</p>
<div class="wrap"><table><tr><th>#</th>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr>
${rows.map((r, i) => `<tr><th>${i + 2}</th>${h.map((_, j) => `<td title="${esc(fmt(r[j]))}">${esc(fmt(r[j]))}</td>`).join('')}</tr>`).join('')}</table></div></body></html>`);
});

app.listen(STUDENT_PORT, '127.0.0.1', () => {
  console.log(`
==========================================================
  DEMO SISTEM KOPERASI SMT MELAKA (data rekaan sahaja)
==========================================================
  Portal pelajar : http://localhost:${STUDENT_PORT}
  Google Sheet   : http://localhost:${STUDENT_PORT}/sheet
  Admin telefon  : http://localhost:${STUDENT_PORT}/admin
  Portal admin   : http://localhost:${process.env.ADMIN_PORT}   (demo / demo1234)

  "Pencetus" Apps Script berjalan setiap 5 saat (sebenar: setiap minit).
  Tekan Ctrl+C untuk berhenti.
==========================================================`);
});

createAdminApp().listen(Number(process.env.ADMIN_PORT), '127.0.0.1');
setInterval(() => { try { gas.ctx.prosesSync_(); } catch (e) { console.error('prosesSync:', e.message); } }, 5000);
setInterval(() => { try { sync.runOnce(); } catch (e) { console.error('segerak PC:', e.message); } }, 3000);
