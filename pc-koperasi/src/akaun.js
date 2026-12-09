'use strict';
/**
 * Akaun log masuk pelajar (pilihan) — DICIPTA OLEH ADMIN SAHAJA.
 * Setiap akaun dipautkan kepada emel MOE pelajar dalam pangkalan data PC.
 * Kata laluan di-hash di sini (PBKDF2-HMAC-SHA256 + garam rawak); hanya hash dihantar ke Google Sheet (arahan AKAUN).
 * Kata laluan asal dipaparkan SEKALI kepada admin untuk dicetak/diberi kepada pelajar, dan tidak disimpan di mana-mana.
 */
const crypto = require('node:crypto');
const cfg = require('./config');

const HURUF = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'; // tiada i, l, o, I, O (mudah keliru)
const NOMBOR = '23456789';

function rawak(set, n) { let s = ''; for (let i = 0; i < n; i++) s += set[crypto.randomInt(set.length)]; return s; }

/** 10 aksara huruf+nombor (~58 bit) */
function janaKataLaluan(n = 10) {
  for (;;) {
    const p = rawak(HURUF + NOMBOR, n);
    if (/[a-zA-Z]/.test(p) && /\d/.test(p)) return p;
  }
}

/** cth "ahmad4821" — huruf daripada nama pertama + 4 nombor */
function janaPengguna(nama, emel, wujud) {
  const asas = (String(nama || '').toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g, '').trim().split(/\s+/)[0]
    || String(emel || '').split('@')[0].replace(/[^a-z]/g, '') || 'pelajar').slice(0, 10);
  for (let i = 0; i < 50; i++) {
    const u = asas + rawak(NOMBOR, 4);
    if (!wujud(u)) return u;
  }
  throw new Error('Tidak dapat menjana nama pengguna unik');
}

function semakPengguna(u) {
  u = String(u || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) return { ralat: 'Nama pengguna: 3–40 aksara, huruf kecil/nombor/titik/sengkang sahaja.' };
  return { u };
}

function semakKataLaluan(p) {
  p = String(p || '');
  if (p.length < 8 || p.length > 64) return 'Kata laluan mesti 8–64 aksara.';
  if (!/[a-zA-Z]/.test(p) || !/\d/.test(p)) return 'Kata laluan mesti ada huruf dan nombor.';
  return null;
}

function hash(kataLaluan, iterasi = cfg.KATA_LALUAN_ITERASI) {
  const garam = crypto.randomBytes(16);
  return { garam: garam.toString('hex'), iterasi, hash: crypto.pbkdf2Sync(kataLaluan, garam, iterasi, 32, 'sha256').toString('hex') };
}

module.exports = { janaKataLaluan, janaPengguna, semakPengguna, semakKataLaluan, hash };
