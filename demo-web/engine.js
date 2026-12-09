/**
 * DEMO DALAM PELAYAR — enjin "Google" palsu.
 * Menjalankan kod SEBENAR apps-script/Code.gs dalam pelayar, dengan Google Sheet, Drive, Cache dan Session
 * disimulasikan. Semua data disimpan dalam localStorage pelayar ini sahaja (data rekaan).
 * Portal pelajar, portal admin dan paparan Sheet berkongsi data yang sama (tab berlainan pun boleh).
 */
(function () {
  'use strict';
  const KEY = 'kopdemo-v4';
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
      deleteRow: i => { rows().splice(i - 1, 1); },
      setFrozenRows() {},
      getDataRange: () => sh.getRange(1, 1, Math.max(rows().length, 1), Math.max(1, ...rows().map(r => r.length))),
      getRange(r, c, nr = 1, nc = 1) {
        const rg = {
          getRow: () => r, getLastRow: () => r + nr - 1, getColumn: () => c, getLastColumn: () => c + nc - 1, getSheet: () => sh,
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
            const v = (rows()[r - 1 + i] || [])[c - 1 + j]; return v === undefined || v === null ? '' : v; })),
          setValues: vals => { vals.forEach((row, i) => { rows()[r - 1 + i] = rows()[r - 1 + i] || []; row.forEach((v, j) => { rows()[r - 1 + i][c - 1 + j] = v; }); }); return rg; },
          setValue: v => rg.setValues([[v]]),
          clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (rows()[r - 1 + i]) rows()[r - 1 + i][c - 1 + j] = ''; return rg; },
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
      getBlob: () => ({ getDataAsString: () => f.text, getBytes: () => (f.b64 ? b64ToBytes(f.b64) : []), getContentType: () => f.mime }),
      moveTo: folder => { f.folder = folder.getId(); },
      setTrashed: () => { delete S.files[id]; },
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
  /* SHA-256 / HMAC segerak (Apps Script: Utilities.computeHmacSha256Signature) */
  const K256 = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,
    0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,
    0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,
    0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  function sha256(bytes) {
    const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n);
    m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
    const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), w = new Uint32Array(64);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) w[i] = (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) >>> 0;
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    const out = new Uint8Array(32), dv2 = new DataView(out.buffer);
    H.forEach((x, i) => dv2.setUint32(i * 4, x));
    return out;
  }
  const keU8 = x => (typeof x === 'string' ? new TextEncoder().encode(x) : Uint8Array.from(x, b => b & 0xff));
  function hmac256(value, key) {
    let k = keU8(key); if (k.length > 64) k = sha256(k);
    const ip = new Uint8Array(64 + 0), op = new Uint8Array(64);
    for (let i = 0; i < 64; i++) { ip[i] = (k[i] || 0) ^ 0x36; op[i] = (k[i] || 0) ^ 0x5c; }
    const v = keU8(value), a = new Uint8Array(64 + v.length); a.set(ip); a.set(v, 64);
    const ih = sha256(a), b = new Uint8Array(96); b.set(op); b.set(ih, 64);
    return Array.from(sha256(b), x => (x > 127 ? x - 256 : x));
  }
  const Utilities = {
    computeHmacSha256Signature: hmac256,
    getUuid: () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => ((Math.random() * 16) | 0).toString(16))),
    base64Decode: b64ToBytes,
    base64Encode: bytesToB64,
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
  const CacheService = { getScriptCache: () => ({ get: k => S.cache[k] || null, put: (k, v) => { S.cache[k] = v; }, remove: k => { delete S.cache[k]; },
    putAll: o => { Object.assign(S.cache, o); } }) };
  const MailApp = { getRemainingDailyQuota: () => 100, sendEmail: m => { (S.pc.emel = S.pc.emel || []).push({ masa: new Date().toISOString(), ...m }); console.info('[demo] emel ke ' + m.to + ': ' + m.subject); } };
  const LockService = { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) };
  const Session = { getActiveUser: () => ({ getEmail: () => currentUser }), getEffectiveUser: () => ({ getEmail: () => 'pemilik.demo@moe-dl.edu.my' }) };
  const ScriptApp = { getService: () => ({ getUrl: () => location.href.replace(/[^/]*$/, 'student.html') }), getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) };
  const HtmlService = {};

  /* ---------------- Muat kod Apps Script sebenar ---------------- */
  const EKSPORT = ['setup_', 'prosesSync_', 'muatAwal', 'muatKatalog', 'simpanProfil', 'buatPesanan', 'pesananSaya', 'bukaPesanan', 'hantarBukti',
    'batalPesanan', 'prosesSync', 'jalankanArahan_', 'bacaPesanan_', 'bacaStok_', 'bacaJadual_', 'tetapan_', 'bina_', 'crc16_', 'tlv_',
    'qrDenganJumlah_', 'denganKunci_', 'sheet_', 'infoSekolah_', 'tambahHajat', 'buangHajat', 'mesejSaya', 'hantarMesej', 'lampiranMesej',
    'logMasuk', 'logKeluar', 'pbkdf2_', 'adminMuat', 'adminPesanan', 'adminSlip', 'adminStatus', 'adminStok', 'adminTambahStok',
    'adminThreads', 'adminThread', 'adminBalas', 'adminLampiran'];
  let G = null;
  async function init() {
    if (G) return G;
    const [sekolah, seed, code] = await Promise.all(['gas/Sekolah.gs', 'gas/Seed.gs', 'gas/Code.gs'].map(u => fetch(u).then(r => r.text())));
    const names = ['SpreadsheetApp', 'DriveApp', 'Utilities', 'CacheService', 'LockService', 'Session', 'ScriptApp', 'HtmlService', 'MailApp'];
    // eslint-disable-next-line no-new-func
    G = new Function(...names, sekolah + '\n' + seed + '\n' + code + '\nreturn {' + EKSPORT.join(',') + '};')(
      SpreadsheetApp, DriveApp, Utilities, CacheService, LockService, Session, ScriptApp, HtmlService, MailApp);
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
    { emel: 'cuba.sendiri@moe-dl.edu.my', nama: 'Akaun kosong — cuba dari mula' },
    { emel: '', nama: 'Tiada DELIMa — log masuk kata laluan (ali.demo / Demo1234)' }];

  /** Akaun kata laluan seperti dijana PC: hash PBKDF2 sahaja */
  function akaunHash(emel, pengguna, kl) {
    const garam = Array.from({ length: 16 }, () => ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2)).join('');
    return { emel, pengguna, garam, iterasi: 2000, hash: G.pbkdf2_(kl, garam, 2000) };
  }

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
    G.setup_();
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
    // Hajat: set papan lukis T4 habis; Siti & Ali mahu
    arahan({ jenis: 'STOK', sku: 'T4-C3', delta: -1, sebab: 'Demo: habis' }, 'demo');
    as('siti.demo@moe-dl.edu.my', () => G.tambahHajat('T4-C3'));
    as('ali.demo@moe-dl.edu.my', () => G.tambahHajat('T4-C3'));
    // Mesej
    as('ali.demo@moe-dl.edu.my', () => G.hantarMesej({ teks: 'Cikgu, baju korporat saiz L lelaki bila ada stok baru? Saya nak tukar saiz.' }));
    arahan({ jenis: 'MESEJ', emel: 'ali.demo@moe-dl.edu.my', teks: 'Stok baru dijangka minggu depan. Datang ke kaunter koperasi waktu rehat untuk tukar saiz ya.' }, 'demo');
    as('siti.demo@moe-dl.edu.my', () => G.hantarMesej({ teks: 'Saya sudah bayar tapi status masih menunggu semakan. Boleh semak?' }));
    // Log masuk kata laluan (pilihan) diaktifkan dalam demo
    t.find(r => r[0] === 'LOGIN_KATA_LALUAN')[1] = 'YA';
    t.find(r => r[0] === 'ADMIN_EMEL')[1] = 'cikgu.demo@moe-dl.edu.my';
    arahan({ jenis: 'AKAUN', senarai: [akaunHash('ali.demo@moe-dl.edu.my', 'ali.demo', 'Demo1234')] }, 'demo');
    S.pc.pelajar.find(p => p.emel === 'ali.demo@moe-dl.edu.my').pengguna = 'ali.demo';
    S.pc.pelajar.find(p => p.emel === 'ali.demo@moe-dl.edu.my').akaun_aktif = 1;
    save();
  }

  async function reset() { localStorage.removeItem(KEY); localStorage.removeItem('kop_troli'); await init(); S = null; seedDemo(); }

  /* ---------------- Pembantu untuk halaman ---------------- */
  function user() { const u = localStorage.getItem(USER_KEY); return u !== null ? u : AKAUN[0].emel; }
  function setUser(e) { localStorage.setItem(USER_KEY, e); }
  function fileB64(name) { const f = Object.values(S.files).find(x => x.name === name); return f ? { b64: f.b64, mime: f.mime } : null; }

  // "Pencetus setiap minit" — batalkan tempahan tamat tempoh dsb.
  setInterval(() => { if (G) { try { run('', g => g.prosesSync_()); } catch (e) { console.warn(e); } } }, 15000);

  window.KopDemo = { init, run, load, save, reset, arahan, hantarPelajar, pc, user, setUser, fileB64, akaunHash, AKAUN, DOMAIN, get S() { return S; }, get G() { return G; } };
})();
