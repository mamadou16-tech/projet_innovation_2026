const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { check, parcours, toFormation } = require('../services/prerequis');
const P = require('../services/participants');

// Aucun justificatif n'est demandé : les participants sont des techniciens, leurs prérequis de base sont présumés acquis.
router.use(requireRole('regional', 'central'));
router.get('/', (req, res) => res.json(P.all()));
router.get('/:id', (req, res) => { const p = P.one(req.params.id); p ? res.json(p) : res.status(404).json({ error: 'Participant introuvable.' }); });
router.put('/:id', validate(z.object({ niveau: z.number().int().min(0).max(8), filiere: z.string().max(80).optional(), experienceMois: z.number().int().min(0).max(600), habilitation: z.boolean(), acuiteVisuelle: z.boolean() })), (req, res) => {
  const b = req.body;
  const r = db.prepare('UPDATE participants SET diplome_niveau=?, diplome_filiere=?, experience_mois=?, habilitation=?, acuite_visuelle=? WHERE id=?')
    .run(b.niveau, b.filiere || null, b.experienceMois, b.habilitation ? 1 : 0, b.acuiteVisuelle ? 1 : 0, req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Participant introuvable.' });
  audit(req.user.id, 'dossier_modifie', `participant ${req.params.id}`); res.json({ ok: true });
});
router.get('/:id/eligibilite/:formationId', (req, res) => {
  const p = P.one(req.params.id); const f = db.prepare('SELECT * FROM formations WHERE id = ?').get(req.params.formationId);
  if (!p || !f) return res.status(404).json({ error: 'Introuvable.' });
  res.json(check(p, toFormation(f)));
});
router.get('/:id/parcours', (req, res) => {
  const p = P.one(req.params.id); if (!p) return res.status(404).json({ error: 'Participant introuvable.' });
  res.json(parcours(p, db.prepare('SELECT * FROM formations WHERE actif = 1').all().map(toFormation)));
});
router.get('/:id/historique', (req, res) => res.json(db.prepare('SELECT formation_code AS code, date, resultat, source FROM historique WHERE participant_id = ? ORDER BY date').all(req.params.id)));
router.post('/:id/historique', validate(z.object({ code: z.string().min(2).max(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), resultat: z.enum(['admis', 'non_admis']) })), (req, res) => {
  if (!db.prepare('SELECT id FROM participants WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'Participant introuvable.' });
  if (!db.prepare('SELECT id FROM formations WHERE code = ?').get(req.body.code)) return res.status(404).json({ error: 'Code de formation inconnu.' });
  db.prepare("INSERT INTO historique (participant_id, formation_code, date, resultat, source) VALUES (?,?,?,?,'saisie')").run(req.params.id, req.body.code, req.body.date, req.body.resultat);
  audit(req.user.id, 'historique_ajoute', `participant ${req.params.id}`, req.body.code); res.status(201).json({ ok: true });
});
module.exports = router;
