const jwt = require('jsonwebtoken');
const db = require('../db');
const { secret } = require('../config');

// Vérifie le cookie de session puis recharge l'utilisateur depuis la base (le rôle n'est jamais lu dans le jeton).
function requireAuth(req, res, next) {
  const token = req.cookies && req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Non connecté.' });
  try {
    const p = jwt.verify(token, secret);
    const u = db.prepare('SELECT id, email, nom, role, region_id AS regionId, participant_id AS participantId, statut, doit_changer_mdp AS doitChangerMdp FROM users WHERE id = ?').get(p.sub);
    if (!u || u.statut !== 'actif') throw new Error('inconnu');
    // Mot de passe temporaire : tant qu'il n'est pas changé, seules les routes /api/auth sont accessibles
    if (u.doitChangerMdp && !req.baseUrl.startsWith('/api/auth')) return res.status(403).json({ error: 'Vous devez d’abord changer votre mot de passe.', code: 'MDP' });
    req.user = u; next();
  } catch (e) { res.status(401).json({ error: 'Session invalide ou expirée.' }); }
}
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Accès refusé pour ce profil.' });

module.exports = { requireAuth, requireRole };
