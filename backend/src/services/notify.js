const db = require('../db');
// Notifications dans l'application (pas d'e-mail pour l'instant)
const notifier = (userIds, texte) => {
  const st = db.prepare('INSERT INTO notifications (user_id, texte, date) VALUES (?,?,?)');
  [...new Set(userIds.filter(Boolean))].forEach((id) => st.run(id, String(texte).slice(0, 300), new Date().toISOString()));
};
const parRole = (role, regionId) => db.prepare(`SELECT id FROM users WHERE role = ?${regionId ? ' AND region_id = ?' : ''}`).all(...(regionId ? [role, regionId] : [role])).map((r) => r.id);
const inscrits = (sessionId) => db.prepare('SELECT u.id FROM inscriptions i JOIN users u ON u.participant_id = i.participant_id WHERE i.session_id = ?').all(sessionId).map((r) => r.id);
module.exports = { notifier, parRole, inscrits };
