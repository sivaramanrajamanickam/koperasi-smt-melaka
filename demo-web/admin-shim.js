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
  const jadual = (G, n) => (G.sheet_(n) ? G.bacaJadual_(G.sheet_(n)) : []);
  const hajatAktif = G => jadual(G, 'Hajat').filter(h => h.Status === 'MENUNGGU' || h.Status === 'DIMAKLUMKAN');
  const dibacaAdmin = () => (KopDemo.pc().mesejDibaca = KopDemo.pc().mesejDibaca || {});
  const mesejBaruAdmin = (G, emel) => jadual(G, 'Mesej').filter(m => m.Dari === 'PELAJAR' && (!emel || m.Emel === emel) && iso(m.Masa) > (dibacaAdmin()[m.Emel] || '')).length;
  function ambang(G) { const n = Number(G.tetapan_('AMBANG_HABIS')); return isNaN(n) ? 2 : n; }
  function stokPC(G) {
    const a = ambang(G);
    return G.bacaStok_().map((s, i) => ({
      sku: s.SKU, produk_id: s.ProdukID, tingkatan: s.Tingkatan, kategori: s.Kategori, nama: s.Nama, jantina: s.Jantina, saiz: s.Saiz,
      harga: s.Harga, stok: s.Stok, pratempah: s.Pratempah, benar_pratempah: s.BenarPratempah === 'YA' ? 1 : 0, jejak_stok: s.JejakStok === 'YA' ? 1 : 0,
      aktif: s.Aktif === 'YA' ? 1 : 0, susunan: i, boleh: s.JejakStok === 'YA' ? Math.max(0, s.Stok - a) : null,
      habis: s.JejakStok === 'YA' && s.Stok <= a, menunggu: 0, hajat: hajatAktif(G).filter(h => h.SKU === s.SKU && h.Status === 'MENUNGGU').length,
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
            pratempah: G.bacaStok_().reduce((a, s) => a + s.Pratempah, 0), pelajar: KopDemo.pc().pelajar.length,
            hajat: hajatAktif(G).length, mesejBaru: mesejBaruAdmin(G) },
          alert: G.bacaJadual_(G.sheet_('Alert')).filter(a => a.Status === 'BARU').map(a => ({ sku: a.SKU, masa: iso(a.Masa), nama: a.Nama, stok: a.Stok, jenis: a.Jenis })).reverse(),
          sync: { siap: true, folder: '(demo dalam pelayar — dalam sistem sebenar: folder Google Drive Koperasi-Sync)', syncTerakhir: new Date().toISOString(),
            stokDikemaskini: new Date().toISOString(), sheetUrl: 'sheet.html', arahanMenunggu: 0, arahanGagal: [] },
        };
      });
    }],
    ['GET', /^\/api\/orders$/, (m, b, q) => {
      need();
      const st = q.get('status') || '', cari = (q.get('q') || '').toLowerCase(), em = (q.get('emel') || '').toLowerCase();
      return KopDemo.run('', G => ({ pesanan: G.bacaPesanan_().map(o => pesananPC(G, o))
        .filter(o => (!st || o.status === st) && (!em || o.emel === em) && (!cari || [o.id, o.nama, o.emel, o.kelas, o.rujukan_bank,
          o.pelajar && o.pelajar.no_kp, o.pelajar && o.pelajar.pengguna].join(' ').toLowerCase().includes(cari)))
        .sort((a, b2) => (a.masa < b2.masa ? 1 : -1)) }));
    }],
    ['GET', /^\/api\/print-settings$/, () => { need(); return { slipPerHalaman: KopDemo.pc().slipN || 6, pilihan: [1, 2, 3, 4, 6, 8, 9, 10, 12], sekolah: KopDemo.run('', G => G.infoSekolah_()).nama }; }],
    ['POST', /^\/api\/print-settings$/, (m, b) => {
      need(); const n = Number(b.slipPerHalaman);
      if (![1, 2, 3, 4, 6, 8, 9, 10, 12].includes(n)) throw new Ralat('Pilih 1, 2, 3, 4, 6, 8, 9, 10 atau 12 slip setiap halaman');
      KopDemo.run('', () => { KopDemo.pc().slipN = n; }); return { slipPerHalaman: n };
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
          .map(p => ({ ...p, bil_pesanan: P.filter(o => o.Emel === p.emel).length, bil_hajat: hajatAktif(G).filter(h => h.Emel === p.emel).length,
            akaun_di_portal: p.akaun_aktif ? 1 : 0 })), tidakBerdaftar: Object.values(tidak) };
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
    ['GET', /^\/api\/students\/([^/]+)\/history$/, m => {
      need();
      const emel = decodeURIComponent(m[1]).toLowerCase();
      return KopDemo.run('', G => ({
        pelajar: KopDemo.pc().pelajar.find(p => p.emel === emel) || null,
        pesanan: G.bacaPesanan_().filter(o => o.Emel === emel).map(o => pesananPC(G, o)).reverse(),
        hajat: hajatAktif(G).filter(h => h.Emel === emel).map(h => ({ sku: h.SKU, nama: h.Nama, status: h.Status, masa: iso(h.Masa) })),
      }));
    }],
    ['GET', /^\/api\/wishlist$/, () => {
      need();
      return KopDemo.run('', G => {
        const H = hajatAktif(G), stok = {}, ikut = {};
        G.bacaStok_().forEach(s => { stok[s.SKU] = s.Stok; });
        H.forEach(h => { const x = ikut[h.SKU] ||= { sku: h.SKU, nama: h.Nama, bil: 0, dimaklumkan: 0, stok: stok[h.SKU], sejak: iso(h.Masa) }; x.bil++; if (h.Status === 'DIMAKLUMKAN') x.dimaklumkan++; });
        return { hajat: Object.values(ikut).sort((a, b) => b.bil - a.bil), senarai: H.map(h => {
          const p = KopDemo.pc().pelajar.find(x => x.emel === h.Emel) || {};
          return { sku: h.SKU, nama: h.Nama, emel: h.Emel, status: h.Status, masa: iso(h.Masa), pelajar: p.nama, kelas: p.kelas };
        }) };
      });
    }],
    ['GET', /^\/api\/messages$/, () => {
      need();
      return KopDemo.run('', G => {
        const M = jadual(G, 'Mesej'), t = {};
        M.forEach(x => {
          const p = KopDemo.pc().pelajar.find(y => y.emel === x.Emel) || {};
          const r = t[x.Emel] ||= { emel: x.Emel, nama: p.nama, kelas: p.kelas, bil: 0, baru: 0, terakhir: '', petikan: '' };
          r.bil++; r.terakhir = iso(x.Masa); r.petikan = x.Teks;
          if (x.Dari === 'PELAJAR' && iso(x.Masa) > (dibacaAdmin()[x.Emel] || '')) r.baru++;
        });
        return { thread: Object.values(t).sort((a, b) => (b.baru > 0) - (a.baru > 0) || (a.terakhir < b.terakhir ? 1 : -1)) };
      });
    }],
    ['GET', /^\/api\/messages\/([^/]+)$/, m => {
      need();
      const emel = decodeURIComponent(m[1]).toLowerCase();
      return KopDemo.run('', G => {
        dibacaAdmin()[emel] = new Date().toISOString();
        return { pelajar: KopDemo.pc().pelajar.find(p => p.emel === emel) || null, menunggu: [],
          mesej: jadual(G, 'Mesej').filter(x => x.Emel === emel).map(x => ({ id: x.ID, masa: iso(x.Masa), dari: x.Dari, oleh: x.Oleh, teks: x.Teks, lampiran: x.Lampiran, dibaca: iso(x.Dibaca) })) };
      });
    }],
    ['POST', /^\/api\/messages\/clear$/, (m, b) => {
      arahan(b.semua === true ? { jenis: 'PADAM_MESEJ', semua: true } : { jenis: 'PADAM_MESEJ', emel: [String(b.emel).toLowerCase()] });
      return { arahan: 'demo' };
    }],
    ['POST', /^\/api\/messages\/([^/]+)\/reply$/, (m, b) => {
      const teks = String(b.teks || '').trim(); if (!teks) throw new Ralat('Tulis balasan.');
      arahan({ jenis: 'MESEJ', emel: decodeURIComponent(m[1]).toLowerCase(), teks }); return { arahan: 'demo' };
    }],
    ['POST', /^\/api\/accounts\/generate$/, (m, b) => {
      need();
      const satu = typeof b.emel === 'string', emels = satu ? [b.emel] : b.emel || [];
      const HURUF = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', rnd = (set, n) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join('');
      if (satu && b.kataLaluan && (String(b.kataLaluan).length < 8 || !/[a-zA-Z]/.test(b.kataLaluan) || !/\d/.test(b.kataLaluan))) throw new Ralat('Kata laluan mesti 8–64 aksara, ada huruf dan nombor.');
      if (satu && b.pengguna && !/^[a-z0-9._-]{3,40}$/.test(String(b.pengguna).toLowerCase())) throw new Ralat('Nama pengguna: 3–40 aksara, huruf kecil/nombor/titik/sengkang sahaja.');
      return KopDemo.run('', () => {
        const pl = KopDemo.pc().pelajar, kred = [], langkau = [], senarai = [];
        for (const emel of emels) {
          const p = pl.find(x => x.emel === emel);
          if (!p) { langkau.push(emel + ': tiada dalam pangkalan data'); continue; }
          if (p.pengguna && p.akaun_aktif && !b.ganti) { langkau.push(emel + ': sudah ada akaun'); continue; }
          const u = satu && b.pengguna ? String(b.pengguna).toLowerCase() : (String(p.nama).toLowerCase().replace(/[^a-z\s]/g, '').trim().split(/\s+/)[0] || 'pelajar').slice(0, 10) + rnd('23456789', 4);
          if (pl.some(x => x !== p && x.pengguna === u)) throw new Ralat('Nama pengguna sudah digunakan pelajar lain.');
          let kl = satu && b.kataLaluan ? String(b.kataLaluan) : '';
          while (!kl || !/\d/.test(kl) || !/[a-zA-Z]/.test(kl)) kl = rnd(HURUF, 10);
          senarai.push(KopDemo.akaunHash(emel, u, kl));
          p.pengguna = u; p.akaun_aktif = 1;
          kred.push({ emel, nama: p.nama, kelas: p.kelas, pengguna: u, kataLaluan: kl });
        }
        if (senarai.length) KopDemo.arahan({ jenis: 'AKAUN', senarai }, need());
        return { kredensial: kred, langkau };
      });
    }],
    ['GET', /^\/api\/graduate\/candidates$/, () => {
      need();
      return KopDemo.run('', G => {
        const P = G.bacaPesanan_(), M = jadual(G, 'Mesej'), H = hajatAktif(G), pl = KopDemo.pc().pelajar, AKT = ['MENUNGGU_BAYARAN', 'BAYARAN_DIHANTAR', 'DISAHKAN', 'DIBUNGKUS'];
        const semua = pl.map(p => ({ emel: p.emel, nama: p.nama, kelas: p.kelas, tingkatan: p.tingkatan, berdaftar: 1 }));
        P.forEach(o => { if (!semua.some(x => x.emel === o.Emel)) semua.push({ emel: o.Emel, nama: o.NamaPelajar, kelas: o.Kelas, tingkatan: o.Tingkatan, berdaftar: 0 }); });
        return { pelajar: semua.map(x => ({ ...x, pesanan: P.filter(o => o.Emel === x.emel).length, aktif: P.filter(o => o.Emel === x.emel && AKT.includes(o.Status)).length,
          mesej: M.filter(m => m.Emel === x.emel).length, hajat: H.filter(h => h.Emel === x.emel).length })) };
      });
    }],
    ['POST', /^\/api\/graduate$/, (m, b) => {
      need();
      if (b.sah !== 'PADAM') throw new Ralat('Taip PADAM untuk mengesahkan.');
      const emels = (b.emel || []).map(e => String(e).toLowerCase());
      return KopDemo.run('', G => {
        const AKT = ['MENUNGGU_BAYARAN', 'BAYARAN_DIHANTAR', 'DISAHKAN', 'DIBUNGKUS'];
        const sibuk = G.bacaPesanan_().filter(o => emels.includes(o.Emel) && AKT.includes(o.Status));
        if (sibuk.length) throw new Ralat(sibuk.length + ' pesanan masih aktif (selesaikan / batalkan dahulu): ' + sibuk.map(o => o.ID).join(', '));
        const r = KopDemo.arahan({ jenis: 'PADAM_PELAJAR', emel: emels }, need());
        const pc = KopDemo.pc(); const n = pc.pelajar.length;
        pc.pelajar = pc.pelajar.filter(p => !emels.includes(p.emel));
        return { arkib: '(demo) Dalam sistem sebenar: data\\arkib\\graduasi-<tarikh> dalam PC', pelajar: n - pc.pelajar.length, pesanan: r.pesanan, mesej: r.mesej, hajat: r.hajat, fail: r.fail };
      });
    }],
    ['POST', /^\/api\/accounts\/disable$/, (m, b) => {
      need();
      KopDemo.run('', () => {
        const p = KopDemo.pc().pelajar.find(x => x.emel === b.emel);
        if (!p || !p.pengguna) throw new Ralat('Pelajar ini tiada akaun.');
        KopDemo.arahan({ jenis: 'AKAUN', senarai: [{ emel: p.emel, pengguna: p.pengguna, aktif: false }] }, need());
        p.akaun_aktif = 0;
      });
      return {};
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

  /* Lampiran mesej dari "Drive" demo -> URL blob */
  window.KOP_URL_LAMPIRAN = nama => {
    const f = KopDemo.fileB64(nama);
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
      if (name === 'hajat') return hajatAktif(G).map(h => ({ sku: h.SKU, item: h.Nama, status: h.Status, masa: iso(h.Masa), emel: h.Emel }));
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
