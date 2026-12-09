'use strict';
const { UserError } = require('./sync');

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = n => 'RM ' + Number(n || 0).toFixed(2);

function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'same-origin');
  next();
}

function rateLimit(max, windowMs) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip + '|' + req.path, t = Date.now();
    const arr = (hits.get(key) || []).filter(x => t - x < windowMs);
    arr.push(t);
    hits.set(key, arr);
    if (hits.size > 5000) hits.clear();
    if (arr.length > max) return res.status(429).json({ ok: false, ralat: 'Terlalu banyak cubaan. Cuba lagi sebentar.' });
    next();
  };
}

function wrap(fn) {
  return async (req, res) => {
    try {
      const out = await fn(req, res);
      if (out !== undefined && !res.headersSent) res.json({ ok: true, ...out });
    } catch (e) {
      if (e instanceof UserError || e.userError) return res.status(400).json({ ok: false, ralat: e.message });
      console.error(e);
      res.status(500).json({ ok: false, ralat: 'Ralat pelayan: ' + e.message });
    }
  };
}

const LABEL = {
  MENUNGGU_BAYARAN: 'Menunggu bayaran', BAYARAN_DIHANTAR: 'Bukti bayaran dihantar', DISAHKAN: 'Bayaran disahkan',
  DIBUNGKUS: 'Dibungkus', DIAMBIL: 'Sudah diambil', DITOLAK: 'Ditolak', BATAL: 'Dibatalkan',
};

/** Slip bungkusan / resit untuk dicetak di kaunter */
function slipHtml(o, pelajar, namaKoperasi) {
  const item = JSON.parse(o.item_json || '[]');
  const rows = item.map(i => `<tr><td><input type="checkbox"></td><td>${esc(i.nama)}${i.jantina || i.saiz ? ` <b>(${esc([i.jantina, i.saiz].filter(Boolean).join(', '))})</b>` : ''}${i.pratempah ? ' <small>[pratempah ' + i.pratempah + ']</small>' : ''}</td>
    <td style="text-align:center">${i.qty}</td><td style="text-align:right">${RM(i.harga * i.qty)}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="ms"><head><meta charset="utf-8"><title>Slip ${esc(o.id)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;color:#111}
table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #e5e7eb}th{text-align:left;background:#f9fafb}
.h{display:flex;justify-content:space-between;border-bottom:3px solid #ee5a24;padding-bottom:10px}@media print{button{display:none}}</style></head><body>
<div class="h"><div><h2 style="margin:0">${esc(namaKoperasi)}</h2><div>SLIP BUNGKUSAN / RESIT</div></div>
<div style="text-align:right"><b>${esc(o.id)}</b><br>${esc(new Date(o.masa).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' }))}</div></div>
<p><b>Pelajar:</b> ${esc(o.nama)}${pelajar && pelajar.no_kp ? ' (' + esc(pelajar.no_kp) + ')' : ''}<br><b>Kelas:</b> ${esc((pelajar && pelajar.kelas) || o.kelas)}<br>
<b>Akaun MOE:</b> ${esc(o.emel)}<br><b>Penjaga:</b> ${esc(o.penjaga)} (${esc(o.telefon)})</p>
<table><thead><tr><th>✓</th><th>Item</th><th style="text-align:center">Kuantiti</th><th style="text-align:right">Jumlah</th></tr></thead>
<tbody>${rows}</tbody><tfoot><tr><th colspan="3" style="text-align:right">JUMLAH</th><th style="text-align:right">${RM(o.jumlah)}</th></tr></tfoot></table>
<p><b>Rujukan bank:</b> ${esc(o.rujukan_bank || '-')} &nbsp; <b>Status:</b> ${esc(LABEL[o.status] || o.status)}</p>
<p style="margin-top:40px">Dibungkus oleh: ____________________ &nbsp;&nbsp; Diterima oleh: ____________________</p>
<button onclick="print()">Cetak</button></body></html>`;
}

module.exports = { esc, RM, securityHeaders, rateLimit, wrap, slipHtml, LABEL };
