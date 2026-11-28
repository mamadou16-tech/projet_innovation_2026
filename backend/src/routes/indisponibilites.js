const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// Le formateur déclare ses périodes d'indisponibilité connues (congés, missions...) ; le reste est considéré libre.
router.get('/', requireRole('formateur', 'regional', 'central'), (req, res) => {
  const u = req.user; const base = 'SELECT i.id, i.debut, i.fin, i.motif, u.nom AS formateur, u.id AS formateurId FROM indisponibilites i JOIN users u ON u.id = i.user_id';
  res.json(u.role === 'formateur' ? db.prepare(`${base} WHERE i.user_id = ? ORDER BY i.debut`).all(u.id)
    : u.role === 'regional' ? db.prepare(`${base} WHERE u.region_id = ? ORDER BY i.debut`).all(u.regionId) : db.prepare(`${base} ORDER BY i.debut`).all());
});
router.post('/', requireRole('formateur'), validate(z.object({ debut: iso, fin: iso, motif: z.string().max(200).optional() })), (req, res) => {
  if (req.body.fin < req.body.debut) return res.status(400).json({ error: 'La fin doit suivre le début.' });
  const r = db.prepare('INSERT INTO indisponibilites (user_id, debut, fin, motif) VALUES (?,?,?,?)').run(req.user.id, req.body.debut, req.body.fin, req.body.motif || null);
  audit(req.user.id, 'indisponibilite_declaree', null, `${req.body.debut} au ${req.body.fin}`); res.status(201).json({ id: r.lastInsertRowid });
});
router.delete('/:id', requireRole('formateur'), (req, res) => {
  const r = db.prepare('DELETE FROM indisponibilites WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  r.changes ? res.json({ ok: true }) : res.status(404).json({ error: 'Indisponibilité introuvable.' });
});
module.exports = router;
