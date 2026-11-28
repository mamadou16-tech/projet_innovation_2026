const router = require('express').Router();
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { parcours, toFormation } = require('../services/prerequis');
const P = require('../services/participants');

// Espace du participant
router.use(requireRole('participant'));
router.get('/sessions', (req, res) => res.json(db.prepare(`SELECT s.id, s.date_debut, s.date_fin, s.lieu, s.statut, f.code, f.intitule, f.duree, i.resultat, i.remarque_formateur AS remarque,
  (SELECT COUNT(*) FROM supports x WHERE x.session_id = s.id) AS supports, EXISTS(SELECT 1 FROM avis a WHERE a.session_id = s.id AND a.participant_id = i.participant_id) AS avisDepose
  FROM inscriptions i JOIN sessions s ON s.id = i.session_id JOIN formations f ON f.id = s.formation_id WHERE i.participant_id = ? ORDER BY COALESCE(s.date_debut,'9999')`).all(req.user.participantId)));
// Parcours : cours suivis, cours ouverts (« aptes ») et cours verrouillés avec la raison
router.get('/parcours', (req, res) => res.json(parcours(P.one(req.user.participantId), db.prepare('SELECT * FROM formations WHERE actif = 1').all().map(toFormation))));
router.get('/historique', (req, res) => res.json(db.prepare('SELECT formation_code AS code, date, resultat FROM historique WHERE participant_id = ? ORDER BY date').all(req.user.participantId)));
// Confirmations de disponibilité demandées au participant (reports envisagés sur ses sessions)
router.get('/confirmations', (req, res) => res.json(db.prepare(`SELECT d.id AS demandeId, d.nouvelle_date AS nouvelleDate, d.motif, s.id AS sessionId, s.date_debut AS dateActuelle, f.code, f.intitule,
  (SELECT reponse FROM confirmations c WHERE c.demande_id = d.id AND c.user_id = ?) AS maReponse
  FROM demandes d JOIN sessions s ON s.id = d.session_id JOIN formations f ON f.id = s.formation_id
  WHERE d.type = 'report' AND d.statut = 'transmise_central' AND d.nouvelle_date IS NOT NULL AND s.id IN (SELECT session_id FROM inscriptions WHERE participant_id = ?) ORDER BY d.id DESC`).all(req.user.id, req.user.participantId)));
module.exports = router;
