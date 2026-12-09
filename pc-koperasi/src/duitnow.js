'use strict';
/**
 * QR DuitNow (format EMVCo Merchant-Presented).
 *
 * STATIK: paparkan QR koperasi seperti asal. Pelajar taip jumlah & ID pesanan sendiri sebagai rujukan.
 * DINAMIK_UJIKAJI: ambil QR statik koperasi, masukkan jumlah (tag 54) dan ID pesanan
 *   (tag 62: 01 = No. Bil, 05 = Label Rujukan), tukar tag 01 kepada "12" (dinamik), kira semula CRC.
 *   Ini BUKAN QR dinamik rasmi dari bank/acquirer. Sesetengah aplikasi bank mungkin abaikan jumlah/rujukan
 *   atau menolak QR ini. Mesti diuji dengan beberapa aplikasi bank sebelum digunakan.
 */

function parseTLV(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const tag = s.slice(i, i + 2);
    const len = parseInt(s.slice(i + 2, i + 4), 10);
    if (!/^\d{2}$/.test(tag) || isNaN(len) || i + 4 + len > s.length) throw new Error('Format QR tidak sah pada kedudukan ' + i);
    out.push({ tag, value: s.slice(i + 4, i + 4 + len) });
    i += 4 + len;
  }
  return out;
}

function buildTLV(items) {
  return items.map(({ tag, value }) => {
    if (value.length > 99) throw new Error('Nilai tag ' + tag + ' terlalu panjang');
    return tag + String(value.length).padStart(2, '0') + value;
  }).join('');
}

// CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) seperti dalam spesifikasi EMVCo
function crc16(str) {
  let crc = 0xffff;
  for (const b of Buffer.from(str, 'utf8')) {
    crc ^= b << 8;
    for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function validate(payload) {
  const p = String(payload || '').trim();
  if (!p) return { ok: false, ralat: 'Tiada payload QR' };
  if (!p.startsWith('000201')) return { ok: false, ralat: 'Bukan QR EMVCo (mesti bermula 000201)' };
  const body = p.slice(0, -4);
  if (crc16(body) !== p.slice(-4).toUpperCase()) return { ok: false, ralat: 'CRC tidak sepadan — salin semula teks QR' };
  const items = parseTLV(p);
  const merchantName = (items.find(x => x.tag === '59') || {}).value || '';
  const isDuitNow = items.some(x => Number(x.tag) >= 26 && Number(x.tag) <= 51 && /DUITNOW|PAYNET|MY\./i.test(x.value));
  return { ok: true, merchantName, isDuitNow };
}

/** Hasilkan payload dengan jumlah + rujukan pesanan */
function withAmountAndRef(staticPayload, amount, orderId) {
  const v = validate(staticPayload);
  if (!v.ok) throw new Error(v.ralat);
  let items = parseTLV(String(staticPayload).trim()).filter(x => x.tag !== '63' && x.tag !== '54');
  const ref = String(orderId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 25);
  items = items.map(x => (x.tag === '01' ? { tag: '01', value: '12' } : x));
  if (!items.some(x => x.tag === '01')) items.splice(1, 0, { tag: '01', value: '12' });

  // Tag 62: kekalkan sub-tag lain, tetapkan 01 (No. Bil) & 05 (Label Rujukan)
  const old62 = items.find(x => x.tag === '62');
  let sub = old62 ? parseTLV(old62.value).filter(x => x.tag !== '01' && x.tag !== '05') : [];
  sub = [{ tag: '01', value: ref }, { tag: '05', value: ref }, ...sub];
  items = items.filter(x => x.tag !== '62');

  // Susun mengikut nombor tag supaya 54 berada selepas 53, 62 selepas 61
  items.push({ tag: '54', value: Number(amount).toFixed(2) });
  items.push({ tag: '62', value: buildTLV(sub) });
  items.sort((a, b) => Number(a.tag) - Number(b.tag));

  const body = buildTLV(items) + '6304';
  return body + crc16(body);
}

module.exports = { parseTLV, buildTLV, crc16, validate, withAmountAndRef };
