'use strict';
const crypto = require('node:crypto');
const { db, now } = require('./db');

/* ---------------- Sesi (disimpan dalam DB) ---------------- */
function createSession(kind, subject, hours) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions(token, kind, subject, expires_at) VALUES (?,?,?,?)')
    .run(token, kind, subject, Date.now() + hours * 3600e3);
  return token;
}
function getSession(kind, token) {
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token = ? AND kind = ?').get(token, kind);
  if (!s) return null;
  if (s.expires_at < Date.now()) { db.prepare('DELETE FROM sessions WHERE token = ?').run(token); return null; }
  return s;
}
function destroySession(token) { db.prepare('DELETE FROM sessions WHERE token = ?').run(token); }
function purgeSessions() { db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()); }

function readCookie(req, name) {
  const h = req.headers.cookie || '';
  for (const part of h.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}
function setCookie(res, name, value, { maxAgeSec, secure }) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

/* ---------------- Admin (kata laluan, scrypt) ---------------- */
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') };
}
function checkAdmin(username, pw) {
  const a = db.prepare('SELECT * FROM admins WHERE username = ? AND active = 1').get(String(username || '').toLowerCase());
  if (!a) return null;
  const { hash } = hashPassword(pw, a.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(a.pass_hash, 'hex')) ? a : null;
}
function setAdmin(username, name, pw) {
  if (String(pw).length < 8) throw new Error('Kata laluan mesti sekurang-kurangnya 8 aksara.');
  const u = String(username).toLowerCase().trim();
  if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Error('Nama pengguna: 3-30 aksara (huruf kecil, nombor, . _ -).');
  const { salt, hash } = hashPassword(pw);
  db.prepare(`INSERT INTO admins(username, name, pass_hash, salt, active, created_at) VALUES (?,?,?,?,1,?)
              ON CONFLICT(username) DO UPDATE SET name = excluded.name, pass_hash = excluded.pass_hash, salt = excluded.salt, active = 1`)
    .run(u, name || u, hash, salt, now());
  db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND subject = ?").run(u); // log keluar sesi lama
  return u;
}
function adminCount() { return db.prepare('SELECT COUNT(*) AS n FROM admins WHERE active = 1').get().n; }

module.exports = {
  createSession, getSession, destroySession, purgeSessions, readCookie, setCookie,
  checkAdmin, setAdmin, adminCount,
};
