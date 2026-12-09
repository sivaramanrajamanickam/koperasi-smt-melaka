/**
 * DEMO DALAM PELAYAR — enjin "Google" palsu.
 * Menjalankan kod SEBENAR apps-script/Code.gs dalam pelayar, dengan Google Sheet, Drive, Cache dan Session
 * disimulasikan. Semua data disimpan dalam localStorage pelayar ini sahaja (data rekaan).
 * Portal pelajar, portal admin dan paparan Sheet berkongsi data yang sama (tab berlainan pun boleh).
 */
(function () {
  'use strict';
  const KEY = 'kopdemo-v3';
  const USER_KEY = 'kopdemo-user';
  const DOMAIN = 'moe-dl.edu.my';

  /* ---------------- Simpan / muat keadaan ---------------- */
  let S = null;
  const reviver = (k, v) => (v && typeof v === 'object' && v.$d ? new Date(v.$d) : v);
  function toPlain(v) {
    if (Object.prototype.toString.call(v) === '[object Date]') return { $d: v.toISOString() };
    if (Array.isArray(v)) return v.map(toPlain);
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = toPlain(v[k]); return o; }
    return v;
  }
  function load() { const t = localStorage.getItem(KEY); S = t ? JSON.parse(t, reviver) : null; return S; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(toPlain(S))); }
    catch (e) { alert('Storan pelayar penuh. Tekan "Set semula demo" di halaman utama.'); throw e; }
  }

  /* ---------------- Mock perkhidmatan Google ---------------- */
  let currentUser = '';
  let nid = () => 'F' + Math.random().toString(36).slice(2, 10);

  function sheetObj(name) {
    const rows = () => S.sheets[name];
    const sh = {
      getName: () => name,
      getLastRow: () => rows().length,
      appendRow: r => { rows().push(r.slice()); },
      setFrozenRows() {},
      getDataRange: () => sh.getRange(1, 1, Math.max(rows().length, 1), Math.max(1, ...rows().map(r => r.length))),
      getRange(r, c, nr = 1, nc = 1) {
        const rg = {
          getRow: () => r, getLastRow: () => r + nr - 1, getColumn: () => c, getLastColumn: () => c + nc - 1, getSheet: () => sh,
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
            const v = (rows()[r - 1 + i] || [])[c - 1 + j]; return v === undefined || v === null ? '' : v; })),
          setValues: vals => { vals.forEach((row, i) => { rows()[r - 1 + i] = rows()[r - 1 + i] || []; row.forEach((v, j) => { rows()[r - 1 + i][c - 1 + j] = v; }); }); return rg; },
          setValue: v => rg.setValues([[v]]),
          setFontWeight: () => rg, setBackground: () => rg,
        };
        return rg;
      },
    };
    return sh;
  }
  const SpreadsheetApp = { getActiveSpreadsheet: () => ({
    getSheetByName: n => (S.sheets[n] ? sheetObj(n) : null),
    insertSheet: n => { S.sheets[n] = []; return sheetObj(n); },
    getUrl: () => 'sheet.html',
  }) };

  function iter(a) { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; }
  function fileObj(id) {
    const f = S.files[id];
    return {
      getName: () => f.name,
      setContent: t => { f.text = t; f.b64 = null; },
      getBlob: () => ({ getDataAsString: () => f.text }),
      moveTo: folder => { f.folder = folder.getId(); },
    };
  }
  function folderObj(id) {
    return {
      getId: () => id,
      createFolder: nm => { const fid = nid(); S.folders[fid] = { name: nm, parent: id }; return folderObj(fid); },
      getFoldersByName: nm => iter(Object.keys(S.folders).filter(k => S.folders[k].parent === id && S.folders[k].name === nm).map(folderObj)),
      createFile: (a, content, mime) => {
        const fid = nid();
        if (typeof a === 'string') S.files[fid] = { name: a, folder: id, mime: mime || 'text/plain', text: content };
        else S.files[fid] = { name: a.getName(), folder: id, mime: a.getContentType(), b64: a._b64 };
        return fileObj(fid);
      },
      getFilesByName: nm => iter(Object.keys(S.files).filter(k => S.files[k].folder === id && S.files[k].name === nm).map(fileObj)),
      getFiles: () => iter(Object.keys(S.files).filter(k => S.files[k].folder === id).map(fileObj)),
    };
  }
  const DriveApp = {
    createFolder: nm => { const id = nid(); S.folders[id] = { name: nm, parent: null }; return folderObj(id); },
    getFolderById: id => folderObj(id),
  };
  const b64ToBytes = b64 => Array.from(atob(b64), ch => { const c = ch.charCodeAt(0); return c > 127 ? c - 256 : c; });
  const bytesToB64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b & 0xff); return btoa(s); };
  const Utilities = {
    base64Decode: b64ToBytes,
    newBlob: (bytes, mime, name) => {
      const arr = typeof bytes === 'string' ? Array.from(new TextEncoder().encode(bytes)) : bytes;
      return { getBytes: () => arr, getName: () => name, getContentType: () => mime, _b64: typeof bytes === 'string' ? null : bytesToB64(bytes) };
    },
    formatDate: (d, tz, f) => {
      const t = new Date(d.getTime() + 8 * 3600e3), p = x => String(x).padStart(2, '0');
      return f.replace('yyyy', t.getUTCFullYear()).replace('yy', String(t.getUTCFullYear()).slice(2)).replace('MM', p(t.getUTCMonth() + 1))
        .replace('dd', p(t.getUTCDate())).replace('HH', p(t.getUTCHours())).replace('mm', p(t.getUTCMinutes())).replace('ss', p(t.getUTCSeconds()));
    },
  };
  const CacheService = { getScriptCache: () => ({ get: k => S.cache[k] || null, put: (k, v) => { S.cache[k] = v; }, remove: k => { delete S.cache[k]; } }) };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) };
  const Session = { getActiveUser: () => ({ getEmail: () => currentUser }) };
  const ScriptApp = { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) };
  const HtmlService = {};

  /* ---------------- Muat kod Apps Script sebenar ---------------- */
  const EKSPORT = ['setup', 'muatAwal', 'muatKatalog', 'simpanProfil', 'buatPesanan', 'pesananSaya', 'bukaPesanan', 'hantarBukti',
    'batalPesanan', 'prosesSync', 'jalankanArahan_', 'bacaPesanan_', 'bacaStok_', 'bacaJadual_', 'tetapan_', 'bina_', 'crc16_', 'tlv_',
    'qrDenganJumlah_', 'denganKunci_', 'sheet_', 'infoSekolah_'];
  let G = null;
  async function init() {
    if (G) return G;
    const [sekolah, seed, code] = await Promise.all(['gas/Sekolah.gs', 'gas/Seed.gs', 'gas/Code.gs'].map(u => fetch(u).then(r => r.text())));
    const names = ['SpreadsheetApp', 'DriveApp', 'Utilities', 'CacheService', 'LockService', 'Session', 'ScriptApp', 'HtmlService'];
    // eslint-disable-next-line no-new-func
    G = new Function(...names, sekolah + '\n' + seed + '\n' + code + '\nreturn {' + EKSPORT.join(',') + '};')(
      SpreadsheetApp, DriveApp, Utilities, CacheService, LockService, Session, ScriptApp, HtmlService);
    if (!load()) seedDemo();
    return G;
  }

  /** Jalankan fungsi dengan keadaan terkini & simpan selepas itu */
  function run(user, fn) {
    load();
    currentUser = user || '';
    try { const r = fn(G); save(); return r; } finally { currentUser = ''; }
  }

  /* ---------------- Data PC koperasi (dalam pelayar) ---------------- */
  function pc() { return S.pc; }
  function arahan(cmd, oleh) {
    // Dalam sistem sebenar arahan melalui folder Drive (±1 minit). Dalam demo ia dijalankan serta-merta.
    const r = G.denganKunci_(() => G.jalankanArahan_({ ...cmd, oleh }));
    S.pc.arahan.push({ masa: new Date().toISOString(), oleh, jenis: cmd.jenis, butiran: JSON.stringify(cmd) });
    return r;
  }
  function hantarPelajar(oleh, emels) {
    const list = S.pc.pelajar.filter(p => !emels || emels.includes(p.emel));
    if (list.length) arahan({ jenis: 'PELAJAR', senarai: list.map(p => ({ emel: p.emel, nama: p.nama, kelas: p.kelas, tingkatan: p.tingkatan, aliran: p.aliran, jantina: p.jantina, kediaman: p.kediaman })) }, oleh);
  }

  /* ---------------- Senario demo ---------------- */
  const PELAJAR_DEMO = [
    { emel: 'ali.demo@moe-dl.edu.my', nama: 'Ahmad Ali Bin Demo', no_kp: '090101040001', kelas: '4 KEJ 1', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' },
    { emel: 'siti.demo@moe-dl.edu.my', nama: 'Siti Aminah Binti Demo', no_kp: '090202040002', kelas: '4 PERD 2', tingkatan: 'T4', aliran: 'PERDAGANGAN', jantina: 'PEREMPUAN', kediaman: 'HARIAN' },
    { emel: 'rajesh.demo@moe-dl.edu.my', nama: 'Rajesh A/L Demo', no_kp: '080303040003', kelas: '5 KEJ 1', tingkatan: 'T5', aliran: 'KEJURUTERAAN', jantina: 'LELAKI', kediaman: 'ASRAMA' },
    { emel: 'meiling.demo@moe-dl.edu.my', nama: 'Tan Mei Ling (Demo)', no_kp: '090404040004', kelas: '4 SP 1', tingkatan: 'T4', aliran: 'SAINS_PERTANIAN', jantina: 'PEREMPUAN', kediaman: 'ASRAMA' },
  ];
  const AKAUN = [...PELAJAR_DEMO.map(p => ({ emel: p.emel, nama: p.nama })),
    { emel: 'pelajar.baru@moe-dl.edu.my', nama: 'Pelajar baru (belum berdaftar)' },
    { emel: 'cuba.sendiri@moe-dl.edu.my', nama: 'Akaun kosong — cuba dari mula' }];

  function slipPdf(baris) {
    const teks = baris.map((t, i) => `BT /F1 ${i ? 12 : 16} Tf 50 ${780 - i * 22} Td (${t.replace(/[()\\]/g, '')}) Tj ET`).join('\n');
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${teks.length} >>\nstream\n${teks}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
    let out = '%PDF-1.4\n';
    const off = [];
    objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    return btoa(out);
  }

  function seedDemo() {
    S = { sheets: {}, files: {}, folders: {}, cache: {}, pc: { pelajar: [], arahan: [], admins: [{ username: 'demo', name: 'Cikgu Koperasi (Demo)', password: 'demo1234', active: 1 }] } };
    const as = (u, fn) => { currentUser = u; try { const r = fn(); if (r && r.ok === false) throw new Error(r.ralat); return r; } finally { currentUser = ''; } };
    G.setup();
    // QR DuitNow REKAAN (tidak boleh dibayar), mod dinamik supaya jumlah & no. pesanan dimasukkan
    const mai = G.bina_([{ tag: '00', value: 'MY.COM.PAYNET.DUITNOW' }, { tag: '01', value: '000000' }, { tag: '02', value: 'DEMO0000000' }]);
    const body = G.bina_([{ tag: '00', value: '01' }, { tag: '01', value: '11' }, { tag: '26', value: mai }, { tag: '52', value: '0000' },
      { tag: '53', value: '458' }, { tag: '58', value: 'MY' }, { tag: '59', value: 'KOPERASI DEMO' }, { tag: '60', value: 'MELAKA' }]) + '6304';
    const t = S.sheets.Tetapan;
    t.find(r => r[0] === 'DUITNOW_PAYLOAD')[1] = body + G.crc16_(body);
    t.find(r => r[0] === 'DUITNOW_MOD')[1] = 'DINAMIK_UJIKAJI';

    S.pc.pelajar = PELAJAR_DEMO.map(p => ({ ...p, dicipta: new Date().toISOString() }));
    hantarPelajar('demo');
    arahan({ jenis: 'STOK', sku: 'T4-C3', delta: -17, sebab: 'Demo: stok awal sebenar' }, 'demo');
    arahan({ jenis: 'STOK', sku: 'T4-D1-PEREMPUAN-M', delta: -18, sebab: 'Demo: stok awal sebenar' }, 'demo');

    const pesan = (u, item, penjaga) => as(u, () => G.buatPesanan({ penjaga, telefon: '012-3456789', item })).pesanan;
    const bayar = (u, o, ref) => as(u, () => G.hantarBukti(o.id, { rujukan: ref, masa: '2026-12-09T09:30', data: slipPdf(['SLIP DEMO - BUKAN TRANSAKSI SEBENAR',
      'Bank Rakyat - Pindahan Berjaya', 'Ke: Koperasi SMT Melaka 1101134524', 'Jumlah: RM ' + o.jumlah.toFixed(2), 'Rujukan: ' + o.id,
      'No. Transaksi: ' + ref, 'Tarikh: 09/12/2026 09:30']) }));

    const kat = as('ali.demo@moe-dl.edu.my', () => G.muatAwal()).katalog;
    const wajib = kat.filter(p => p.tingkatan === 'T4' && p.wajib && (p.aliran.includes('ALL') || p.aliran.includes('KEJURUTERAAN'))
      && (p.untukJantina === 'ALL' || p.untukJantina === 'LELAKI'))
      .map(p => ({ sku: (p.varian.find(v => (v.jantina === 'LELAKI' || !v.jantina) && (!v.saiz || v.saiz === 'L')) || p.varian[0]).sku, qty: 1 }));
    const oAli = pesan('ali.demo@moe-dl.edu.my', wajib, 'Encik Demo Bin Abu');
    bayar('ali.demo@moe-dl.edu.my', oAli, 'FPX20261209000111');
    const oSiti = pesan('siti.demo@moe-dl.edu.my', [{ sku: 'T4-D1-PEREMPUAN-M', qty: 1 }, { sku: 'T4-B10', qty: 1 }, { sku: 'T4-B8', qty: 1 }], 'Puan Demo Binti Ahmad');
    bayar('siti.demo@moe-dl.edu.my', oSiti, 'FPX20261209000222');
    const oMei = pesan('meiling.demo@moe-dl.edu.my', [{ sku: 'T4-D7', qty: 1 }, { sku: 'T4-D8', qty: 1 }, { sku: 'T4-D3-S', qty: 1 }], 'Encik Tan Demo');
    bayar('meiling.demo@moe-dl.edu.my', oMei, 'FPX20261209000333');
    pesan('rajesh.demo@moe-dl.edu.my', [{ sku: 'T5-A6', qty: 1 }, { sku: 'T5-A7', qty: 1 }, { sku: 'T5-B2-XL', qty: 1 }], 'Encik Demo A/L Kumar');
    as('pelajar.baru@moe-dl.edu.my', () => G.simpanProfil({ nama: 'Nur Pelajar Baru (Demo)', kelas: '4 KEJ 2', tingkatan: 'T4', aliran: 'KEJURUTERAAN', jantina: 'PEREMPUAN', kediaman: 'HARIAN' }));
    const oBaru = pesan('pelajar.baru@moe-dl.edu.my', [{ sku: 'T4-A2', qty: 1 }, { sku: 'T4-C2', qty: 1 }], 'Puan Demo');
    bayar('pelajar.baru@moe-dl.edu.my', oBaru, 'FPX20261209000555');
    arahan({ jenis: 'STATUS', pesanan: oSiti.id, status: 'DISAHKAN' }, 'demo');
    arahan({ jenis: 'STATUS', pesanan: oMei.id, status: 'DISAHKAN' }, 'demo');
    arahan({ jenis: 'STATUS', pesanan: oMei.id, status: 'DIBUNGKUS' }, 'demo');
    save();
  }

  async function reset() { localStorage.removeItem(KEY); localStorage.removeItem('kop_troli'); await init(); S = null; seedDemo(); }

  /* ---------------- Pembantu untuk halaman ---------------- */
  function user() { return localStorage.getItem(USER_KEY) || AKAUN[0].emel; }
  function setUser(e) { localStorage.setItem(USER_KEY, e); }
  function fileB64(name) { const f = Object.values(S.files).find(x => x.name === name); return f ? { b64: f.b64, mime: f.mime } : null; }

  // "Pencetus setiap minit" — batalkan tempahan tamat tempoh dsb.
  setInterval(() => { if (G) { try { run('', g => g.prosesSync()); } catch (e) { console.warn(e); } } }, 15000);

  window.KopDemo = { init, run, load, save, reset, arahan, hantarPelajar, pc, user, setUser, fileB64, AKAUN, DOMAIN, get S() { return S; }, get G() { return G; } };
})();
