const router = require('express').Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');
const audit = require('../audit');
const { requireRole } = require('../middleware/auth');

// Comptes à approuver : administrateurs régional et central
router.get('/en-attente', requireRole('regional', 'central'), (req, res) => res.json(db.prepare(`SELECT u.id, u.nom, u.email, p.matricule FROM users u LEFT JOIN participants p ON p.id = u.participant_id WHERE u.statut = 'en_attente' ORDER BY u.id`).all()));
const decider = (statut) => (req, res) => {
  const r = db.prepare("UPDATE users SET statut = ? WHERE id = ? AND statut = 'en_attente' AND role = 'participant'").run(statut, req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Compte introuvable ou déjà traité.' });
  audit(req.user.id, statut === 'actif' ? 'compte_approuve' : 'compte_refuse', `utilisateur ${req.params.id}`); res.json({ ok: true });
};
router.post('/:id/approuver', requireRole('regional', 'central'), decider('actif'));
router.post('/:id/refuser', requireRole('regional', 'central'), decider('refuse'));
// Gestion des comptes : administrateur central
router.get('/', requireRole('central'), (req, res) => res.json(db.prepare('SELECT id, nom, email, role, region_id AS regionId, statut FROM users ORDER BY role, nom').all()));
router.post('/:id/reinitialiser-mdp', requireRole('central'), (req, res) => {
  const temp = crypto.randomBytes(9).toString('base64url');
  const r = db.prepare('UPDATE users SET password_hash = ?, doit_changer_mdp = 1 WHERE id = ?').run(bcrypt.hashSync(temp, 10), req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Compte introuvable.' });
  audit(req.user.id, 'mot_de_passe_reinitialise', `utilisateur ${req.params.id}`); res.json({ motDePasseTemporaire: temp });
});
module.exports = router;
