const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const F = require('../services/feries');

router.get('/', (req, res) => res.json(db.prepare('SELECT date, libelle, source, actif FROM jours_feries ORDER BY date').all()));
// Correction manuelle (jour exceptionnel annoncé, date religieuse confirmée) : réservée à l'administrateur central
router.post('/', requireRole('central'), validate(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), libelle: z.string().max(120).optional() })), (req, res) => {
  db.prepare("INSERT OR REPLACE INTO jours_feries (date, libelle, source, actif) VALUES (?,?,'manuel',1)").run(req.body.date, req.body.libelle || 'Jour férié exceptionnel');
  F.invalider(); audit(req.user.id, 'ferie_ajoute', req.body.date, req.body.libelle); res.status(201).json({ ok: true });
});
router.delete('/:date', requireRole('central'), (req, res) => {
  const r = db.prepare('SELECT source FROM jours_feries WHERE date = ?').get(req.params.date);
  if (!r) return res.status(404).json({ error: 'Date introuvable.' });
  if (r.source === 'manuel') db.prepare('DELETE FROM jours_feries WHERE date = ?').run(req.params.date); else db.prepare('UPDATE jours_feries SET actif = 0 WHERE date = ?').run(req.params.date);
  F.invalider(); audit(req.user.id, 'ferie_retire', req.params.date); res.json({ ok: true });
});
router.post('/synchroniser', requireRole('central'), async (req, res) => {
  try { res.json(await F.synchroniser()); } catch (e) { res.status(502).json({ error: e.message }); }
});
module.exports = router;
