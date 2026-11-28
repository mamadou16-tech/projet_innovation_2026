const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { planifier, formateursPlan, existantes, feries, planner } = require('../services/planning');
const { notifier } = require('../services/notify');
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
router.use(requireRole('central'));

// Proposition automatique : rien n'est enregistré tant que le central n'a pas validé
router.post('/proposer', validate(z.object({ regionId: z.string().max(10).optional(), debut: iso.optional(), fin: iso.optional() })), (req, res) => {
  const auj = new Date().toISOString().slice(0, 10);
  const debut = req.body.debut || planner.addDays(auj, 7), fin = req.body.fin || `${auj.slice(0, 4)}-12-31`;
  const aPlacer = db.prepare(`SELECT s.id, s.region_id AS regionId, f.duree, f.domaine, f.code, f.intitule FROM sessions s JOIN formations f ON f.id = s.formation_id
    WHERE s.statut = 'non_planifiee' AND f.actif = 1${req.body.regionId ? ' AND s.region_id = ?' : ''}`).all(...(req.body.regionId ? [req.body.regionId] : []));
  const fms = formateursPlan(); const nom = new Map(fms.map((f) => [f.id, f.nom])); const info = new Map(aPlacer.map((s) => [s.id, s]));
  const r = planner.planifierAuto({ aPlacer, existantes: existantes(), formateurs: fms, debut, fin, feries: feries() });
  audit(req.user.id, 'planning_propose', null, `${r.propositions.length} proposée(s), ${r.nonPlacees.length} non placée(s)`);
  res.json({ debut, fin, aPlacer: aPlacer.length,
    propositions: r.propositions.map((p) => ({ ...p, code: info.get(p.sessionId).code, intitule: info.get(p.sessionId).intitule, regionId: info.get(p.sessionId).regionId, formateurNom: nom.get(p.formateurId) })),
    nonPlacees: r.nonPlacees.map((n) => ({ ...n, code: info.get(n.sessionId).code, regionId: info.get(n.sessionId).regionId })), charge: r.charge });
});
// Application des propositions retenues : chaque ligne est revérifiée, puis le formateur est invité à confirmer
router.post('/appliquer', validate(z.object({ propositions: z.array(z.object({ sessionId: z.number().int(), dateDebut: iso, formateurId: z.number().int() })).min(1).max(200) })), (req, res) => {
  const appliquees = []; const erreurs = [];
  req.body.propositions.forEach((p) => {
    const s = db.prepare("SELECT * FROM sessions WHERE id = ? AND statut = 'non_planifiee'").get(p.sessionId);
    if (!s) return erreurs.push({ sessionId: p.sessionId, erreur: 'Session introuvable ou déjà planifiée.' });
    const out = planifier(s, p.dateDebut, p.formateurId, null, req.user.id);
    if (!out.ok) return erreurs.push({ sessionId: p.sessionId, erreur: out.error });
    notifier([p.formateurId], `Vous êtes proposé(e) pour la session S${s.id} du ${p.dateDebut}. Merci de confirmer votre disponibilité.`);
    appliquees.push(p.sessionId);
  });
  audit(req.user.id, 'planning_applique', null, `${appliquees.length} session(s) planifiée(s)`);
  res.json({ appliquees, erreurs });
});
module.exports = router;
