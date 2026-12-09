'use strict';
// Kecemasan: tetapkan semula / cipta akaun admin terus dari PC koperasi.
//   npm run reset-admin -- <nama_pengguna> <kata_laluan_baru>
const auth = require('../src/auth');
const { audit } = require('../src/db');
const [u, pw] = process.argv.slice(2);
if (!u || !pw) { console.log('Guna: npm run reset-admin -- <nama_pengguna> <kata_laluan_baru>'); process.exit(1); }
try {
  const name = auth.setAdmin(u, u, pw);
  audit('konsol-PC', 'RESET_ADMIN', name);
  console.log(`Admin "${name}" kini aktif dengan kata laluan baru.`);
} catch (e) { console.error(e.message); process.exit(1); }
