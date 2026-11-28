const router = require('express').Router();
const db = require('../db');
router.get('/', (req, res) => res.json(db.prepare('SELECT id, texte, date, lu FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id)));
router.post('/lues', (req, res) => { db.prepare('UPDATE notifications SET lu = 1 WHERE user_id = ?').run(req.user.id); res.json({ ok: true }); });
module.exports = router;
