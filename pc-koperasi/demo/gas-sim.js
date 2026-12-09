'use strict';
// Simulasi ringkas perkhidmatan Google Apps Script untuk menguji Code.gs dalam Node.
// Folder Drive dipetakan ke folder sebenar pada cakera (untuk menguji segerak dengan local-app).
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const sb = buf => Array.from(buf).map(b => (b > 127 ? b - 256 : b));
const toBuf = x => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(b => b & 0xff)));

function makeSheet(name) {
  const rows = [];
  const sh = {
    name, rows,
    getName: () => name,
    getLastRow: () => rows.length,
    appendRow: r => { rows.push(r.slice()); },
    deleteRow: i => { rows.splice(i - 1, 1); },
    setFrozenRows() {},
    getDataRange: () => sh.getRange(1, 1, Math.max(rows.length, 1), Math.max(1, ...rows.map(r => r.length))),
    getRange(r, c, nr = 1, nc = 1) {
      const rg = {
        getRow: () => r, getLastRow: () => r + nr - 1, getColumn: () => c, getLastColumn: () => c + nc - 1, getSheet: () => sh,
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
          const v = (rows[r - 1 + i] || [])[c - 1 + j]; return v === undefined ? '' : v; })),
        setValues: vals => { vals.forEach((row, i) => { rows[r - 1 + i] ||= []; row.forEach((v, j) => { rows[r - 1 + i][c - 1 + j] = v; }); }); return rg; },
        setValue: v => rg.setValues([[v]]),
        clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (rows[r - 1 + i]) rows[r - 1 + i][c - 1 + j] = ''; return rg; },
        setFontWeight: () => rg, setBackground: () => rg,
      };
      return rg;
    },
  };
  return sh;
}

function makeDrive(rootDir) {
  const byId = {};
  let n = 0;
  function folderObj(dir) {
    const id = 'F' + (++n);
    fs.mkdirSync(dir, { recursive: true });
    const f = {
      _dir: dir, getId: () => id,
      createFolder: nm => folderObj(path.join(dir, nm)),
      getFoldersByName: nm => iter(fs.existsSync(path.join(dir, nm)) ? [findOrMake(path.join(dir, nm))] : []),
      createFile: (a, b) => {
        let nm, data;
        if (typeof a === 'string') { nm = a; data = Buffer.from(b); } else { nm = a.getName(); data = Buffer.from(a.getBytes()); }
        fs.writeFileSync(path.join(dir, nm), data);
        return fileObj(path.join(dir, nm));
      },
      getFilesByName: nm => iter(fs.existsSync(path.join(dir, nm)) ? [fileObj(path.join(dir, nm))] : []),
      getFiles: () => iter(fs.readdirSync(dir).filter(x => fs.statSync(path.join(dir, x)).isFile()).map(x => fileObj(path.join(dir, x)))),
    };
    byId[id] = f;
    return f;
  }
  const known = {};
  function findOrMake(dir) { return known[dir] ||= folderObj(dir); }
  function fileObj(p) {
    return {
      getName: () => path.basename(p),
      setContent: t => fs.writeFileSync(p, t),
      getBlob: () => ({ getDataAsString: () => fs.readFileSync(p, 'utf8'), getBytes: () => sb(fs.readFileSync(p)), getContentType: () => 'image/png' }),
      setTrashed: () => fs.unlinkSync(p),
      moveTo: folder => { fs.renameSync(p, path.join(folder._dir, path.basename(p))); },
    };
  }
  function iter(arr) { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; }
  return {
    createFolder: nm => { const f = folderObj(path.join(rootDir, nm)); known[f._dir] = f; return f; },
    getFolderById: id => byId[id],
  };
}

function load(files, { syncRoot, userEmail }) {
  const sheets = {};
  const cache = new Map();
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: n => sheets[n] || null,
      insertSheet: n => (sheets[n] = makeSheet(n)),
      getUrl: () => ctx.__sheetUrl || 'https://docs.google.com/spreadsheets/d/UJIAN',
    }) },
    DriveApp: makeDrive(syncRoot),
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) || null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k),
      putAll: (o) => { for (const k in o) cache.set(k, o[k]); } }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: m => ctx.__emel.push(m) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => ctx.__user }), getEffectiveUser: () => ({ getEmail: () => 'pemilik@moe-dl.edu.my' }) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/UJIAN/exec' }), getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
    HtmlService: {},
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeHmacSha256Signature: (v, k) => sb(crypto.createHmac('sha256', toBuf(k)).update(toBuf(v)).digest()),
      base64Encode: b => toBuf(b).toString('base64'),
      base64Decode: s => Array.from(Buffer.from(s, 'base64')).map(b => (b > 127 ? b - 256 : b)),
      formatDate: (d, tz, f) => {
        const t = new Date(d.getTime() + 8 * 3600e3), p = x => String(x).padStart(2, '0');
        return f.replace('yyyy', t.getUTCFullYear()).replace('yy', String(t.getUTCFullYear()).slice(2)).replace('MM', p(t.getUTCMonth() + 1))
          .replace('dd', p(t.getUTCDate())).replace('HH', p(t.getUTCHours())).replace('mm', p(t.getUTCMinutes())).replace('ss', p(t.getUTCSeconds()));
      },
      newBlob: (bytes, mime, name) => {
        const buf = typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : Buffer.from(bytes.map(b => b & 0xff));
        return { getBytes: () => Array.from(buf).map(b => (b > 127 ? b - 256 : b)), getName: () => name };
      },
    },
    __user: userEmail,
    __emel: [],
  };
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  return { ctx, sheets, cache, emel: ctx.__emel, setUser: e => { ctx.__user = e; } };
}

module.exports = { load };
