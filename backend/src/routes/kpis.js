const router = require('express').Router();
const db = require('../db');
const { heuresJour, effectifMoyen } = require('../config');

// Indicateurs de performance (mêmes définitions que la feuille « recap KPI PDC PM »), calculés selon le périmètre du profil
router.get('/', (req, res) => {
  const u = req.user;
  const w = u.role === 'central' ? '1=1' : u.role === 'regional' ? 's.region_id = @r' : 's.formateur_id = @f';
  const rows = db.prepare(`SELECT s.statut, s.inscrits, s.presents, s.nb_reports, f.duree FROM sessions s JOIN formations f ON f.id = s.formation_id WHERE ${w}`)
    .all({ r: u.regionId, f: u.id });
  const k = { sessionsPrevues: rows.length, realisees: 0, annulees: 0, nonPlanifiees: 0, reportees: 0, participantsPrevus: 0, participantsRealises: 0, jpPrevus: 0, jpRealises: 0 };
  rows.forEach((s) => {
    k.participantsPrevus += s.inscrits; k.jpPrevus += s.inscrits * s.duree;
    if (s.statut === 'realisee') { k.realisees++; k.participantsRealises += s.presents || 0; k.jpRealises += (s.presents || 0) * s.duree; }
    if (s.statut === 'annulee' || s.statut === 'non_realisee') k.annulees++;
    if (s.statut === 'non_planifiee') k.nonPlanifiees++;
    if (s.nb_reports > 0) k.reportees++;
  });
  const hP = k.jpPrevus * heuresJour, hR = k.jpRealises * heuresJour, r = (a, b) => (b ? a / b : null);
  res.json({ ...k, tauxRealisation: r(k.realisees, k.sessionsPrevues), heuresPrevues: hP, heuresRealisees: hR,
    heuresMoyennesParAgentPrevu: hP / effectifMoyen, heuresMoyennesParAgentRealise: hR / effectifMoyen,
    tauxHeures: r(hR, hP), tauxParticipants: r(k.participantsRealises, k.participantsPrevus), tauxJP: r(k.jpRealises, k.jpPrevus) });
});
module.exports = router;
