const router = require('express').Router();
const db = require('../db');
const { requireRole } = require('../middleware/auth');
// Journal d'audit : administrateur central uniquement
router.get('/', requireRole('central'), (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
  res.json(db.prepare('SELECT a.id, a.date, u.nom AS utilisateur, a.action, a.cible, a.detail FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ?').all(limit));
});
module.exports = router;
