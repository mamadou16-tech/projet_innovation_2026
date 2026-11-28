const db = require('../db');
// L'objectif annuel d'une formation = nombre de sessions du plan. On crée des sessions non planifiées (réparties entre les lieux, hors « externe »)
// ou on retire des sessions non planifiées sans demande en cours.
function synchroniserSessions(formationId, objectif) {
  if (objectif === undefined || objectif === null) return 0;
  const lieux = db.prepare("SELECT id FROM regions WHERE id <> 'EXT' ORDER BY id").all().map((r) => r.id);
  const n = db.prepare('SELECT COUNT(*) n FROM sessions WHERE formation_id = ?').get(formationId).n;
  if (objectif > n) { const st = db.prepare('INSERT INTO sessions (formation_id, region_id) VALUES (?,?)'); for (let i = 0; i < objectif - n; i++) st.run(formationId, lieux[(n + i) % lieux.length]); return objectif - n; }
  if (objectif < n) { const r = db.prepare("DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE formation_id = ? AND statut = 'non_planifiee' AND id NOT IN (SELECT session_id FROM demandes) ORDER BY id DESC LIMIT ?)").run(formationId, n - objectif); return -r.changes; }
  return 0;
}
module.exports = { synchroniserSessions };