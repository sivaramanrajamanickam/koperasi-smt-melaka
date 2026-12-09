'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);

module.exports = {
  ROOT,
  DATA_DIR: env('DATA_DIR', path.join(ROOT, 'data')),
  SYNC_DIR: env('SYNC_DIR', ''),
  ADMIN_HOST: env('ADMIN_HOST', '127.0.0.1'),
  ADMIN_PORT: Number(env('ADMIN_PORT', 3001)),
  ALLOWED_DOMAIN: env('ALLOWED_DOMAIN', 'moe-dl.edu.my').toLowerCase(),
  SYNC_INTERVAL_MS: Number(env('SYNC_INTERVAL_MS', 10000)),
};
