'use strict';
/**
 * Wizard pemasangan PC koperasi: cari folder Koperasi-Sync (Google Drive for Desktop), tulis .env,
 * dan (Windows) pasang pintasan supaya portal admin hidup sendiri bila PC dihidupkan.
 *   node scripts/sediakan.js
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline/promises');

const ROOT = path.join(__dirname, '..');
const ENV = path.join(ROOT, '.env');

function calon() {
  const out = new Set();
  const cuba = p => { try { if (fs.existsSync(path.join(p, 'masuk')) && fs.existsSync(path.join(p, 'keluar'))) out.add(p); } catch { /* abaikan */ } };
  const bawah = base => {
    cuba(path.join(base, 'My Drive', 'Koperasi-Sync'));
    cuba(path.join(base, 'Drive Saya', 'Koperasi-Sync'));
    for (const sd of ['Shared drives', 'Drive kongsi']) {
      const d = path.join(base, sd);
      try { for (const n of fs.readdirSync(d)) { cuba(path.join(d, n, 'Koperasi-Sync')); try { for (const m of fs.readdirSync(path.join(d, n))) cuba(path.join(d, n, m, 'Koperasi-Sync')); } catch { /* */ } } } catch { /* */ }
    }
  };
  if (process.platform === 'win32') for (const h of 'DEFGHIJKLMNOPQRSTUVWXYZ') bawah(h + ':\\');
  const cs = path.join(os.homedir(), 'Library', 'CloudStorage');
  try { for (const n of fs.readdirSync(cs)) if (n.startsWith('GoogleDrive')) bawah(path.join(cs, n)); } catch { /* */ }
  bawah(path.join(os.homedir(), 'Google Drive'));
  return [...out];
}

function bacaEnv() {
  const o = {};
  const src = fs.existsSync(ENV) ? ENV : path.join(ROOT, '.env.example');
  for (const l of fs.readFileSync(src, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m) o[m[1]] = m[2]; }
  return o;
}
function tulisEnv(nilai) {
  let t = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  for (const [k, v] of Object.entries(nilai)) {
    const re = new RegExp('^' + k + '=.*$', 'm');
    t = re.test(t) ? t.replace(re, () => k + '=' + v) : t + '\n' + k + '=' + v + '\n';
  }
  fs.writeFileSync(ENV, t);
}

(async () => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('\n=== Sediakan PC koperasi ===\n');
  const env = bacaEnv();
  const jumpa = calon();
  let sync = '';
  if (jumpa.length) {
    console.log('Folder Koperasi-Sync dijumpai:');
    jumpa.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
    const j = (await rl.question(`Pilih nombor [1], atau tampal laluan lain: `)).trim();
    sync = !j ? jumpa[0] : /^\d+$/.test(j) ? jumpa[Number(j) - 1] : j;
  } else {
    console.log('Folder Koperasi-Sync TIDAK dijumpai secara automatik.');
    console.log('Pastikan Google Drive for Desktop sudah log masuk (akaun yang menjalankan setup() dalam Apps Script)');
    console.log('dan folder Koperasi-Sync kelihatan dalam File Explorer.');
    sync = (await rl.question('Tampal laluan penuh folder Koperasi-Sync (cth G:\\My Drive\\Koperasi-Sync): ')).trim().replace(/^"|"$/g, '');
  }
  if (!sync || !fs.existsSync(path.join(sync, 'masuk'))) {
    console.log(`\n⚠ "${sync}" bukan folder Koperasi-Sync yang sah (tiada subfolder "masuk"). Jalankan setup() dalam Apps Script dahulu, tunggu Drive siap segerak, kemudian cuba lagi.`);
  }
  const lan = (await rl.question('Admin buka portal dari PC/laptop LAIN dalam rangkaian yang sama? (y/T): ')).trim().toLowerCase() === 'y';
  tulisEnv({ SYNC_DIR: sync, ADMIN_HOST: lan ? '0.0.0.0' : '127.0.0.1', ADMIN_PORT: env.ADMIN_PORT || '3001', ALLOWED_DOMAIN: env.ALLOWED_DOMAIN || 'moe-dl.edu.my' });
  console.log('\n✓ .env disimpan.');

  if (process.platform === 'win32') {
    const auto = (await rl.question('Hidupkan portal admin secara automatik bila PC dihidupkan? (Y/t): ')).trim().toLowerCase() !== 't';
    if (auto) {
      const startup = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Koperasi-Portal-Admin.bat');
      fs.writeFileSync(startup, `@echo off\r\ntitle Portal Admin Koperasi (jangan tutup)\r\ncd /d "${ROOT}"\r\nnpm start\r\n`);
      console.log('✓ Pintasan dipasang: ' + startup);
    }
  }
  rl.close();
  console.log(`\nSiap. Mulakan dengan "npm start" (atau mula-koperasi.bat), kemudian buka http://localhost:${env.ADMIN_PORT || 3001}`);
  if (lan) console.log(`Dari PC lain: http://<IP PC ini>:${env.ADMIN_PORT || 3001}  (semak IP dengan arahan "ipconfig")`);
})();
