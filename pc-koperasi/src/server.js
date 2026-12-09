'use strict';
const cfg = require('./config');
const sync = require('./sync');
const auth = require('./auth');
const { createAdminApp, autoBackup } = require('./admin-server');

if (!sync.syncReady()) {
  console.warn(`\nAMARAN: folder Koperasi-Sync tidak dijumpai (SYNC_DIR="${cfg.SYNC_DIR}").` +
    '\nPasang Google Drive for Desktop, log masuk akaun koperasi, dan tetapkan SYNC_DIR dalam fail .env.\n');
}
const server = createAdminApp().listen(cfg.ADMIN_PORT, cfg.ADMIN_HOST, () =>
  console.log(`Portal ADMIN koperasi: http://${cfg.ADMIN_HOST === '0.0.0.0' ? 'localhost' : cfg.ADMIN_HOST}:${cfg.ADMIN_PORT}`));

function tick() {
  try {
    const r = sync.runOnce();
    if (r.siap && (r.pesanan || r.stok || r.hasil)) console.log(new Date().toLocaleTimeString('ms-MY'), 'segerak:', r);
  } catch (e) { console.error('Segerak gagal:', e.message); }
}
tick();
const t1 = setInterval(tick, cfg.SYNC_INTERVAL_MS);
const t2 = setInterval(() => { try { auth.purgeSessions(); autoBackup(); } catch (e) { console.error(e); } }, 60 * 60e3);
try { autoBackup(); } catch (e) { console.error(e); }

function stop() { clearInterval(t1); clearInterval(t2); server.close(); process.exit(0); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
