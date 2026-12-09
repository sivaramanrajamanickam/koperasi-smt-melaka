/**
 * DEMO: portal admin PC tanpa pelayan. Permintaan fetch('/api/...') dijawab dalam pelayar
 * menggunakan enjin demo (kod Code.gs sebenar). Dalam sistem sebenar, jawapan datang dari pc-koperasi/src/admin-server.js
 * dan arahan sampai ke Google Sheet melalui folder Drive dalam ±1 minit; dalam demo ia serta-merta.
 */
(function () {
  const realFetch = window.fetch.bind(window);
  const SES = 'kopdemo-admin';
  const iso = d => (Object.prototype.toString.call(d) === '[object Date]' ? d.toISOString() : d || '');
  const tel = t => String(t || '').replace(/^'/, '');

  class Ralat extends Error {}
  const admin = () => sessionStorage.getItem(SES);
  const need = () => { const a = admin(); if (!a) throw new Ralat('Sesi tamat. Sila log masuk.'); return a; };

  function pesananPC(G, o) {
    let item = [];
    try { item = JSON.parse(o.ItemJSON || '[]'); } catch (e) { /* abaikan */ }
    return {
      id: o.ID, masa: iso(o.Masa), emel: o.Emel, nama: o.NamaPelajar, kelas: o.Kelas, tingkatan: o.Tingkatan, penjaga: o.Penjaga,
      telefon: tel(o.Telefon), jumlah: Number(o.Jumlah) || 0, status: o.Status, rujukan_bank: o.RujukanBank || '', masa_bayar: String(o.MasaBayar || ''),
      resit_fail: o.ResitFail || '', catatan: o.Catatan || '', dikemaskini_oleh: o.DikemaskiniOleh || '', dikemaskini_pada: iso(o.DikemaskiniPada),
      item, pelajar: KopDemo.pc().pelajar.find(p => p.emel === o.Emel) || null, statusMenunggu: [],
    };
  }
  function ambang(G) { const n = Number(G.tetapan_('AMBANG_HABIS')); return isNaN(n) ? 2 : n; }
  function stokPC(G) {
    const a = ambang(G);
    return G.bacaStok_().map((s, i) => ({
      sku: s.SKU, produk_id: s.ProdukID, tingkatan: s.Tingkatan, kategori: s.Kategori, nama: s.Nama, jantina: s.Jantina, saiz: s.Saiz,
      harga: s.Harga, stok: s.Stok, pratempah: s.Pratempah, benar_pratempah: s.BenarPratempah === 'YA' ? 1 : 0, jejak_stok: s.JejakStok === 'YA' ? 1 : 0,
      aktif: s.Aktif === 'YA' ? 1 : 0, susunan: i, boleh: s.JejakStok === 'YA' ? Math.max(0, s.Stok - a) : null,
      habis: s.JejakStok === 'YA' && s.Stok <= a, menunggu: 0,
    }));
  }
  function parseCsv(text) {
    return String(text).replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()).map(l => {
      const out = []; let cell = '', q = false;
      for (let i = 0; i < l.length; i++) {
        const c = l[i];
        if (q) { if (c === '"' && l[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
        else if (c === '"') q = true; else if (c === ',') { out.push(cell); cell = ''; } else cell += c;
      }
      out.push(cell); return out;
    });
  }
  function ralatArahan(r) { if (r && r.ok === false) throw new Ralat(r.ralat); }

  function arahan(cmd) {
    try { return KopDemo.run('', () => KopDemo.arahan(cmd, need())); }
    catch (e) { throw new Ralat(e.message); }
  }

  const routes = [
    ['GET', /^\/api\/me$/, () => ({ admin: admin(), perluSetup: false, sekolah: KopDemo.run('', G => G.infoSekolah_()) })],
    ['POST', /^\/api\/login$/, (m, b) => {
      const a = KopDemo.pc().admins.find(x => x.active && x.username === String(b.username || '').toLowerCase() && x.password === b.password);
      if (!a) throw new Ralat('Nama pengguna atau kata laluan salah. (Demo: demo / demo1234)');
      sessionStorage.setItem(SES, a.username); return { admin: a.username };
    }],
    ['POST', /^\/api\/logout$/, () => { sessionStorage.removeItem(SES); return {}; }],
    ['GET', /^\/api\/dashboard$/, () => {
      need();
      return KopDemo.run('', G => {
        const P = G.bacaPesanan_(), c = s => P.filter(o => o.Status === s).length;
        return {
          kiraan: { menungguBayaran: c('MENUNGGU_BAYARAN'), perluSemak: c('BAYARAN_DIHANTAR'), perluBungkus: c('DISAHKAN'), sediaAmbil: c('DIBUNGKUS'),
            jualanDisahkan: P.filter(o => ['DISAHKAN', 'DIBUNGKUS', 'DIAMBIL'].includes(o.Status)).reduce((a, o) => a + Number(o.Jumlah), 0),
            pratempah: G.bacaStok_().reduce((a, s) => a + s.Pratempah, 0), pelajar: KopDemo.pc().pelajar.length },
          alert: G.bacaJadual_(G.sheet_('Alert')).filter(a => a.Status === 'BARU').map(a => ({ sku: a.SKU, masa: iso(a.Masa), nama: a.Nama, stok: a.Stok, jenis: a.Jenis })).reverse(),
          sync: { siap: true, folder: '(demo dalam pelayar — dalam sistem sebenar: folder Google Drive Koperasi-Sync)', syncTerakhir: new Date().toISOString(),
            stokDikemaskini: new Date().toISOString(), sheetUrl: 'sheet.html', arahanMenunggu: 0, arahanGagal: [] },
        };
      });
    }],
    ['GET', /^\/api\/orders$/, (m, b, q) => {
      need();
      const st = q.get('status') || '', cari = (q.get('q') || '').toLowerCase();
      return KopDemo.run('', G => ({ pesanan: G.bacaPesanan_().map(o => pesananPC(G, o))
        .filter(o => (!st || o.status === st) && (!cari || [o.id, o.nama, o.emel, o.kelas, o.rujukan_bank].join(' ').toLowerCase().includes(cari)))
        .sort((a, b2) => (a.masa < b2.masa ? 1 : -1)) }));
    }],
    ['POST', /^\/api\/orders\/([^/]+)\/status$/, (m, b) => ralatArahan(arahan({ jenis: 'STATUS', pesanan: decodeURIComponent(m[1]), status: b.status, catatan: b.note ?? null })) || { arahan: 'demo' }],
    ['GET', /^\/api\/stock$/, () => { need(); return KopDemo.run('', G => ({ stok: stokPC(G), ambang: ambang(G), sheetUrl: 'sheet.html' })); }],
    ['POST', /^\/api\/stock\/([^/]+)\/add$/, (m, b) => {
      const d = Math.floor(Number(b.qty)); if (!d) throw new Ralat('Kuantiti tidak sah');
      arahan({ jenis: 'STOK', sku: decodeURIComponent(m[1]), delta: d, sebab: d > 0 ? 'Restock' : 'Pelarasan' }); return { arahan: 'demo' };
    }],
    ['POST', /^\/api\/stock\/([^/]+)\/preorder$/, (m, b) => { arahan({ jenis: 'TUNAI_PRATEMPAH', sku: decodeURIComponent(m[1]), qty: Number(b.qty) || 0 }); return { arahan: 'demo' }; }],
    ['POST', /^\/api\/sync\/(now|resend)$/, () => { need(); return { hasil: { demo: 'Dalam demo semuanya serta-merta' } }; }],
    ['GET', /^\/api\/students$/, (m, b, q) => {
      need();
      const cari = (q.get('q') || '').toLowerCase();
      return KopDemo.run('', G => {
        const P = G.bacaPesanan_(), pl = KopDemo.pc().pelajar;
        const daftar = new Set(pl.map(p => p.emel));
        const tidak = {};
        P.filter(o => !daftar.has(o.Emel)).forEach(o => { (tidak[o.Emel] ||= { emel: o.Emel, nama: o.NamaPelajar, kelas: o.Kelas, tingkatan: o.Tingkatan, bil: 0 }).bil++; });
        return { pelajar: pl.filter(p => !cari || [p.emel, p.nama, p.kelas, p.no_kp].join(' ').toLowerCase().includes(cari))
          .map(p => ({ ...p, bil_pesanan: P.filter(o => o.Emel === p.emel).length })), tidakBerdaftar: Object.values(tidak) };
      });
    }],
    ['PUT', /^\/api\/students\/([^/]+)$/, (m, b) => {
      const a = need(), emel = decodeURIComponent(m[1]).toLowerCase();
      if (!emel.endsWith('@' + KopDemo.DOMAIN)) throw new Ralat('Emel mesti @' + KopDemo.DOMAIN);
      KopDemo.run('', () => {
        const pl = KopDemo.pc().pelajar, i = pl.findIndex(p => p.emel === emel);
        const rec = { emel, nama: b.nama || '', no_kp: String(b.no_kp || '').replace(/\D/g, ''), kelas: b.kelas || '', tingkatan: b.tingkatan || '',
          aliran: b.aliran || '', jantina: b.jantina || '', kediaman: b.kediaman || '', dicipta: new Date().toISOString() };
        if (i >= 0) pl[i] = rec; else pl.push(rec);
        KopDemo.hantarPelajar(a, [emel]);
      });
      return {};
    }],
    ['POST', /^\/api\/students\/import$/, (m, b) => {
      const a = need(), rows = parseCsv(b.csv || '');
      const h = (rows[0] || []).map(x => x.trim().toLowerCase()), idx = k => h.indexOf(k);
      if (idx('emel') < 0) throw new Ralat('Lajur "emel" wajib ada dalam baris pertama.');
      const ralat = [], emels = [];
      KopDemo.run('', () => {
        const pl = KopDemo.pc().pelajar;
        rows.slice(1).forEach((r, n) => {
          const g = k => (idx(k) >= 0 ? String(r[idx(k)] || '').trim() : '');
          const emel = g('emel').toLowerCase();
          if (!emel.endsWith('@' + KopDemo.DOMAIN)) { ralat.push(`Baris ${n + 2}: emel tidak sah (${emel})`); return; }
          const rec = { emel, nama: g('nama'), no_kp: g('no_kp').replace(/\D/g, ''), kelas: g('kelas'), tingkatan: g('tingkatan').toUpperCase(),
            aliran: g('aliran').toUpperCase().replace(/\s+/g, '_'), jantina: g('jantina').toUpperCase(), kediaman: g('kediaman').toUpperCase(), dicipta: new Date().toISOString() };
          const i = pl.findIndex(p => p.emel === emel); if (i >= 0) pl[i] = rec; else pl.push(rec);
          emels.push(emel);
        });
        if (emels.length) KopDemo.hantarPelajar(a, emels);
      });
      return { diimport: emels.length, ralat, dihantar: emels.length > 0 };
    }],
    ['POST', /^\/api\/test-qr$/, (m, b) => {
      need();
      return KopDemo.run('', G => {
        const p = String(b.payload || '').trim();
        if (!/^0002\d\d/.test(p)) throw new Ralat('Bukan QR EMVCo (mesti bermula 0002...)');
        if (G.crc16_(p.slice(0, -4)) !== p.slice(-4).toUpperCase()) throw new Ralat('CRC tidak sepadan — salin semula teks QR');
        const items = G.tlv_(p);
        const img = t => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return q.createDataURL(5, 2); };
        return { semakan: { ok: true, merchantName: (items.find(x => x.tag === '59') || {}).value || '', isDuitNow: /DUITNOW|PAYNET/i.test(p) },
          qrStatik: img(p), qrDinamik: img(G.qrDenganJumlah_(p, Number(b.amount) || 1, 'KOPUJIAN0001')) };
      });
    }],
    ['GET', /^\/api\/admins$/, () => { need(); return { admin: KopDemo.pc().admins.map(a => ({ username: a.username, name: a.name, active: a.active, created_at: '' })) }; }],
    ['POST', /^\/api\/admins$/, (m, b) => {
      need();
      const u = String(b.username || '').toLowerCase().trim();
      if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Ralat('Nama pengguna: 3-30 aksara (huruf kecil, nombor, . _ -).');
      if (String(b.password || '').length < 8) throw new Ralat('Kata laluan mesti sekurang-kurangnya 8 aksara.');
      KopDemo.run('', () => {
        const list = KopDemo.pc().admins, i = list.findIndex(a => a.username === u);
        const rec = { username: u, name: b.name || u, password: b.password, active: 1 };
        if (i >= 0) list[i] = rec; else list.push(rec);
      });
      return {};
    }],
    ['POST', /^\/api\/admins\/([^/]+)\/disable$/, m => {
      const a = need(), u = decodeURIComponent(m[1]);
      if (u === a) throw new Ralat('Tidak boleh nyahaktif akaun sendiri.');
      KopDemo.run('', () => { const x = KopDemo.pc().admins.find(y => y.username === u); if (x) x.active = 0; });
      return {};
    }],
    ['POST', /^\/api\/backup$/, () => { need(); return { fail: '(demo) Dalam sistem sebenar: data/backup/koperasi-<tarikh>.db dalam PC' }; }],
  ];

  window.fetch = async function (input, opt = {}) {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.startsWith('/api/')) return realFetch(input, opt);
    await KopDemo.init();
    const u = new URL(url, location.origin), method = (opt.method || 'GET').toUpperCase();
    const body = opt.body ? JSON.parse(opt.body) : {};
    let out;
    try {
      const r = routes.find(([mm, re]) => mm === method && re.test(u.pathname));
      if (!r) throw new Ralat('Tidak disokong dalam demo: ' + u.pathname);
      out = { ok: true, ...(r[2](u.pathname.match(r[1]), body, u.searchParams) || {}) };
    } catch (e) {
      if (!(e instanceof Ralat)) console.error(e);
      out = { ok: false, ralat: e.message };
    }
    await new Promise(res => setTimeout(res, 80));
    return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
  };

  /* Bukti bayaran: fail dari "Drive" demo -> URL blob */
  window.KOP_URL_BUKTI = id => {
    const o = KopDemo.run('', G => G.bacaPesanan_().find(x => x.ID === id));
    const f = o && KopDemo.fileB64(o.ResitFail);
    if (!f || !f.b64) return '';
    const bin = atob(f.b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: f.mime }));
  };

  /* Pautan /slip/ID dan /eksport/x.csv */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = n => 'RM ' + Number(n || 0).toFixed(2);
  function slip(id) {
    const o = KopDemo.run('', G => { const x = G.bacaPesanan_().find(y => y.ID === id); return x && pesananPC(G, x); });
    if (!o) return;
    const w = window.open('', '_blank');
    w.document.write(`<!DOCTYPE html><html lang="ms"><head><meta charset="utf-8"><title>Slip ${esc(o.id)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px}table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #e5e7eb;text-align:left}
.h{display:flex;justify-content:space-between;border-bottom:3px solid #ee5a24;padding-bottom:10px}@media print{button{display:none}}</style></head><body>
<div class="h"><div><h2 style="margin:0">${esc(KopDemo.run("", G => G.infoSekolah_()).nama)}</h2><div>SLIP BUNGKUSAN / RESIT (DEMO)</div></div><div style="text-align:right"><b>${esc(o.id)}</b><br>${new Date(o.masa).toLocaleString('ms-MY')}</div></div>
<p><b>Pelajar:</b> ${esc(o.nama)}${o.pelajar ? ' (' + esc(o.pelajar.no_kp) + ')' : ''}<br><b>Kelas:</b> ${esc(o.kelas)}<br><b>Akaun MOE:</b> ${esc(o.emel)}<br><b>Penjaga:</b> ${esc(o.penjaga)} (${esc(o.telefon)})</p>
<table><tr><th>✓</th><th>Item</th><th>Kuantiti</th><th style="text-align:right">Jumlah</th></tr>
${o.item.map(i => `<tr><td><input type="checkbox"></td><td>${esc(i.nama)} <b>${esc([i.jantina, i.saiz].filter(Boolean).join(', '))}</b>${i.pratempah ? ' [pratempah ' + i.pratempah + ']' : ''}</td><td>${i.qty}</td><td style="text-align:right">${RM(i.qty * i.harga)}</td></tr>`).join('')}
<tr><th colspan="3" style="text-align:right">JUMLAH</th><th style="text-align:right">${RM(o.jumlah)}</th></tr></table>
<p><b>Rujukan bank:</b> ${esc(o.rujukan_bank || '-')} &nbsp; <b>Status:</b> ${esc(o.status)}</p>
<p style="margin-top:40px">Dibungkus oleh: ________________ &nbsp; Diterima oleh: ________________</p><button onclick="print()">Cetak</button></body></html>`);
    w.document.close();
  }
  function csv(name) {
    const rows = KopDemo.run('', G => {
      if (name === 'stok') return stokPC(G).map(({ sku, nama, tingkatan, kategori, jantina, saiz, harga, stok, pratempah }) => ({ sku, nama, tingkatan, kategori, jantina, saiz, harga, stok, pratempah }));
      if (name === 'pelajar') return KopDemo.pc().pelajar;
      if (name === 'item_pesanan') return G.bacaPesanan_().flatMap(o => JSON.parse(o.ItemJSON || '[]').map(i => ({ id: o.ID, status: o.Status, nama: o.NamaPelajar, kelas: o.Kelas, sku: i.sku, item: i.nama, jantina: i.jantina, saiz: i.saiz, qty: i.qty, pratempah: i.pratempah, harga: i.harga })));
      if (name === 'arahan') return KopDemo.pc().arahan;
      return G.bacaPesanan_().map(o => { const p = pesananPC(G, o); delete p.item; delete p.pelajar; delete p.statusMenunggu; return p; });
    });
    if (!rows.length) return alert('Tiada data');
    const cols = Object.keys(rows[0]);
    const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const blob = new Blob(['﻿' + [cols.join(','), ...rows.map(r => cols.map(c => q(r[c])).join(','))].join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `demo-${name}.csv`; a.click();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const h = a.getAttribute('href');
    let m;
    if ((m = h.match(/^\/slip\/(.+)$/))) { e.preventDefault(); slip(decodeURIComponent(m[1])); }
    else if ((m = h.match(/^\/eksport\/(.+)\.csv$/))) { e.preventDefault(); csv(m[1]); }
  }, true);

  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.style.cssText = 'background:#ee5a24;color:#fff;padding:7px 14px;font:13px system-ui;display:flex;gap:12px;flex-wrap:wrap';
    bar.innerHTML = '<b>MOD DEMO</b><span>Log masuk: <b>demo</b> / <b>demo1234</b>. Dalam sistem sebenar portal ini berjalan dalam PC koperasi sahaja, dan arahan sampai ke Google Sheet dalam ±1 minit (dalam demo: serta-merta).</span>' +
      '<a href="index.html" style="color:#fff">Utama</a><a href="student.html" target="kop-pelajar" style="color:#fff">Portal pelajar →</a><a href="sheet.html" target="kop-sheet" style="color:#fff">Google Sheet →</a>';
    document.body.prepend(bar);
    // isi borang log masuk untuk demo
    const u = document.getElementById('mUser'), p = document.getElementById('mPass');
    if (u && !u.value) { u.value = 'demo'; p.value = 'demo1234'; }
  });
})();
