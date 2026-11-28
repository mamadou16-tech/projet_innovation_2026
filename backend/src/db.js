// Base SQLite intégrée à Node.js (module « node:sqlite », Node 22.13 ou plus) : aucune compilation, aucune dépendance native.
// Ce petit adaptateur garde l'API habituelle : prepare().get/all/run, exec, pragma, transaction.
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const file = path.resolve(__dirname, '..', process.env.DB_PATH || 'data/pilotform.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
const raw = new DatabaseSync(file);
raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// Paramètres nommés : on ne garde que ceux que la requête utilise (node:sqlite refuse les clés en trop)
const noms = (sql) => new Set([...sql.matchAll(/[@:$]([A-Za-z_]\w*)/g)].map((m) => m[1]));
const nul = (v) => (v === undefined ? null : v); // une valeur absente devient NULL
function args(sql, a) {
  if (a.length && a[0] !== null && typeof a[0] === 'object' && !Array.isArray(a[0]) && !Buffer.isBuffer(a[0])) {
    const ok = noms(sql); const o = {}; Object.keys(a[0]).forEach((k) => { if (ok.has(k)) o[k] = nul(a[0][k]); });
    return [o, ...a.slice(1).map(nul)];
  }
  return a.map(nul);
}
const db = {
  prepare(sql) {
    const st = raw.prepare(sql);
    return {
      get: (...a) => st.get(...args(sql, a)),
      all: (...a) => st.all(...args(sql, a)),
      run: (...a) => { const r = st.run(...args(sql, a)); return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) }; }
    };
  },
  exec: (sql) => raw.exec(sql),
  pragma: (p) => raw.exec('PRAGMA ' + p),
  transaction: (fn) => (...a) => {
    raw.exec('BEGIN');
    try { const r = fn(...a); raw.exec('COMMIT'); return r; } catch (e) { try { raw.exec('ROLLBACK'); } catch (x) { /* déjà annulée */ } throw e; }
  }
};
require('./schema')(db);
module.exports = db;
