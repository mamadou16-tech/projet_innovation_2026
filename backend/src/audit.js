const db = require('./db');
// Journal d'audit : qui a fait quoi, et quand
module.exports = (userId, action, cible, detail) =>
  db.prepare('INSERT INTO audit (date, user_id, action, cible, detail) VALUES (?,?,?,?,?)')
    .run(new Date().toISOString(), userId || null, action, cible || null, detail ? String(detail).slice(0, 500) : null);
