const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { planifier, conflit, indisponible, formateursPlan, existantes, feries, planner } = require('../services/planning');
const { notifier, parRole, inscrits } = require('../services/notify');
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const now = () => new Date().toISOString();
const auj = () => now().slice(0, 10);

// Circuit : demande d'un PARTICIPANT -> administrateur régional (la traite et propose la date) -> administrateur central (décision finale)
//          demande d'un FORMATEUR (ou du régional) -> directement l'administrateur central, qui planifie les sessions
function visible(u) {
  if (u.role === 'central') return { w: '1=1', p: [] };
  if (u.role === 'regional') return { w: 's.region_id = ?', p: [u.regionId] };
  return { w: 'd.user_id = ?', p: [u.id] };
}
const SQL = `SELECT d.*, f.code, f.intitule, s.region_id, s.date_debut, u.nom AS demandeur FROM demandes d JOIN sessions s ON s.id = d.session_id JOIN formations f ON f.id = s.formation_id JOIN users u ON u.id = d.user_id`;

// Une fois la demande chez le central : les participants inscrits (et le formateur) sont invités à confirmer la date proposée
function solliciter(d) {
  const s = db.prepare('SELECT * FROM sessions WHERE id = ?').get(d.session_id);
  if (d.type !== 'report') return;
  if (d.origine === 'formateur' && d.nouvelle_date) // le formateur qui propose la date la confirme d'office
    db.prepare("INSERT OR REPLACE INTO confirmations (demande_id, user_id, reponse, date) VALUES (?,?,'disponible',?)").run(d.id, d.user_id, auj());
  const qui = inscrits(s.id).filter((id) => id !== d.user_id);
  if (d.origine !== 'formateur' && s.formateur_id) qui.push(s.formateur_id);
  notifier(qui, `Report de la session S${s.id} envisagé${d.nouvelle_date ? ' au ' + d.nouvelle_date : ''} : merci de confirmer votre disponibilité.`);
}

router.get('/', (req, res) => {
  const { w, p } = visible(req.user);
  res.json(db.prepare(`${SQL} WHERE ${w} ${req.query.statut ? 'AND d.statut = ?' : ''} ORDER BY d.id DESC`).all(...p, ...(req.query.statut ? [String(req.query.statut)] : [])));
});
router.post('/', requireRole('participant', 'formateur', 'regional'), validate(z.object({
  sessionId: z.number().int(), type: z.enum(['report', 'annulation']), motif: z.string().min(2).max(200), precisions: z.string().max(1000).optional(), nouvelleDate: iso.optional()
})), (req, res) => {
  const u = req.user; const b = req.body;
  const scope = u.role === 'participant' ? 's.id IN (SELECT session_id FROM inscriptions WHERE participant_id = ?)' : u.role === 'formateur' ? 's.formateur_id = ?' : 's.region_id = ?';
  const arg = u.role === 'participant' ? u.participantId : u.role === 'formateur' ? u.id : u.regionId;
  const s = db.prepare(`SELECT s.* FROM sessions s WHERE s.id = ? AND ${scope}`).get(b.sessionId, arg);
  if (!s) return res.status(404).json({ error: 'Session introuvable.' });
  if (['realisee', 'annulee', 'non_realisee'].includes(s.statut)) return res.status(409).json({ error: 'Session clôturée.' });
  if (db.prepare("SELECT id FROM demandes WHERE session_id = ? AND user_id = ? AND statut IN ('en_attente_regional','transmise_central')").get(s.id, u.id))
    return res.status(409).json({ error: 'Une demande est déjà en cours pour cette session.' });
  const statut = u.role === 'participant' ? 'en_attente_regional' : 'transmise_central';
  const r = db.prepare('INSERT INTO demandes (session_id, participant_id, origine, user_id, type, motif, precisions, nouvelle_date, statut, date_creation) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(s.id, u.participantId || null, u.role, u.id, b.type, b.motif, b.precisions || null, b.nouvelleDate || null, statut, now());
  const d = db.prepare('SELECT * FROM demandes WHERE id = ?').get(r.lastInsertRowid);
  notifier(statut === 'en_attente_regional' ? parRole('regional', s.region_id) : parRole('central'), `${u.nom} demande ${b.type === 'report' ? 'le report' : 'l’annulation'} de la session S${s.id} (${b.motif}).`);
  if (statut === 'transmise_central') solliciter(d);
  audit(u.id, 'demande_creee', `S${s.id}`, `${b.type} : ${b.motif}`); res.status(201).json({ id: r.lastInsertRowid, statut });
});
// Étape 1 (demandes de participants seulement) : le régional valide en proposant une date, ou refuse
router.post('/:id/avis-regional', requireRole('regional'), validate(z.object({ decision: z.enum(['valider', 'refuser']), commentaire: z.string().max(500).optional(), nouvelleDate: iso.optional() })), (req, res) => {
  const d = db.prepare(`${SQL} WHERE d.id = ? AND s.region_id = ?`).get(req.params.id, req.user.regionId);
  if (!d) return res.status(404).json({ error: 'Demande introuvable.' });
  if (d.statut !== 'en_attente_regional') return res.status(409).json({ error: 'Cette demande n’attend pas d’avis régional.' });
  const date = req.body.nouvelleDate || d.nouvelle_date;
  if (req.body.decision === 'valider' && d.type === 'report' && !date) return res.status(422).json({ error: 'Proposez une date : le report est soumis à la date proposée.' });
  db.prepare('UPDATE demandes SET statut=?, commentaire_regional=?, date_regional=?, nouvelle_date=? WHERE id=?')
    .run(req.body.decision === 'valider' ? 'transmise_central' : 'refusee_regional', req.body.commentaire || null, now(), req.body.decision === 'valider' ? date || null : d.nouvelle_date, d.id);
  if (req.body.decision === 'valider') { notifier(parRole('central'), `Demande D${d.id} (S${d.session_id}) validée par le régional, à décider.`); solliciter(db.prepare('SELECT * FROM demandes WHERE id = ?').get(d.id)); }
  else notifier([d.user_id], `Votre demande pour la session S${d.session_id} a été refusée par l’administrateur régional.`);
  audit(req.user.id, `demande_${req.body.decision}_regional`, `D${d.id}`); res.json({ ok: true });
});
// Étape 2 : confirmation de disponibilité pour la date proposée (participants inscrits et formateur)
router.post('/:id/confirmation', requireRole('participant', 'formateur'), validate(z.object({ reponse: z.enum(['disponible', 'indisponible']) })), (req, res) => {
  const d = db.prepare('SELECT * FROM demandes WHERE id = ?').get(req.params.id);
  if (!d || d.type !== 'report' || d.statut !== 'transmise_central') return res.status(409).json({ error: 'Aucune confirmation attendue pour cette demande.' });
  const u = req.user;
  const ok = u.role === 'participant' ? db.prepare('SELECT 1 FROM inscriptions WHERE session_id = ? AND participant_id = ?').get(d.session_id, u.participantId)
    : db.prepare('SELECT 1 FROM sessions WHERE id = ? AND formateur_id = ?').get(d.session_id, u.id);
  if (!ok) return res.status(404).json({ error: 'Demande introuvable.' });
  db.prepare('INSERT OR REPLACE INTO confirmations (demande_id, user_id, reponse, date) VALUES (?,?,?,?)').run(d.id, u.id, req.body.reponse, auj());
  audit(u.id, `confirmation_${req.body.reponse}`, `D${d.id}`); res.json({ ok: true });
});

// Aide à la décision : confirmations, conflits, recommandation, remplaçants et trois dates alternatives
function aide(d) {
  const s = db.prepare('SELECT s.*, f.duree, f.capacite FROM sessions s JOIN formations f ON f.id = s.formation_id WHERE s.id = ?').get(d.session_id);
  const part = db.prepare('SELECT participant_id FROM inscriptions WHERE session_id = ?').all(s.id).map((r) => r.participant_id);
  const conf = db.prepare('SELECT c.reponse, u.role FROM confirmations c JOIN users u ON u.id = c.user_id WHERE c.demande_id = ?').all(d.id);
  const dispo = conf.filter((c) => c.role === 'participant' && c.reponse === 'disponible').length, indispo = conf.filter((c) => c.role === 'participant' && c.reponse === 'indisponible').length;
  const fc = conf.find((c) => c.role === 'formateur');
  const tally = { total: part.length, dispo, indispo, sansReponse: Math.max(0, part.length - dispo - indispo), formateur: fc ? fc.reponse : 'en_attente' };
  const lignes = []; const fms = formateursPlan(s.region_id); const exist = existantes().filter((x) => x.id !== s.id);
  const chev = (a, b, x, y) => a <= y && b >= x;
  if (d.type === 'report') {
    if (d.nouvelle_date) {
      const f2 = planner.fin(d.nouvelle_date, s.duree, feries());
      if (!planner.estOuvre(d.nouvelle_date, feries())) lignes.push({ ton: 'bad', texte: 'La date proposée n’est pas un jour ouvré (week-end ou jour férié).' });
      if (s.formateur_id && exist.some((x) => x.formateurId === s.formateur_id && x.dateDebut && chev(d.nouvelle_date, f2, x.dateDebut, x.dateFin)))
        lignes.push({ ton: 'bad', texte: 'Le formateur a déjà une session à la date proposée : un report à cette date créerait un conflit.' });
      if (s.formateur_id && indisponible(s.formateur_id, d.nouvelle_date, f2)) lignes.push({ ton: 'bad', texte: 'Le formateur a déclaré une indisponibilité à la date proposée.' });
    }
    if (!dispo && !indispo) lignes.push({ ton: 'muted', texte: 'Aucune confirmation reçue des participants pour le moment.' });
    else { const p = dispo / Math.max(1, part.length);
      lignes.push(p >= 0.7 ? { ton: 'ok', texte: `Report recommandé : ${Math.round(p * 100)} % des participants confirment la nouvelle date.` }
        : p < 0.5 ? { ton: 'bad', texte: `Seulement ${Math.round(p * 100)} % des participants sont disponibles : proposer une autre date ou maintenir.` }
        : { ton: 'warn', texte: `Disponibilité partielle (${Math.round(p * 100)} %) : le report est possible mais à arbitrer.` }); }
  } else lignes.push({ ton: 'muted', texte: 'Une annulation fait baisser le taux de réalisation de l’objectif annuel.' });
  const remplacants = s.date_debut ? fms.filter((f) => f.id !== s.formateur_id && !exist.some((x) => x.formateurId === f.id && chev(s.date_debut, s.date_fin, x.dateDebut, x.dateFin)) && !f.indispos.some((i) => chev(s.date_debut, s.date_fin, i.debut, i.fin))).map((f) => ({ id: f.id, nom: f.nom })) : [];
  if (remplacants.length) lignes.push({ ton: 'info', texte: `Maintien possible : ${remplacants.length} autre(s) formateur(s) du même lieu sont libres aux dates prévues (${remplacants.slice(0, 3).map((r) => r.nom).join(', ')}).` });
  let datesAlternatives = [];
  if (d.type === 'report' && s.date_debut) {
    const occ = part.length ? db.prepare(`SELECT i.participant_id AS participantId, s2.id AS sessionId, s2.date_debut AS debut, s2.date_fin AS fin FROM inscriptions i JOIN sessions s2 ON s2.id = i.session_id
      WHERE i.participant_id IN (${part.map(() => '?').join(',')}) AND s2.date_debut IS NOT NULL AND s2.statut NOT IN ('annulee','non_planifiee')`).all(...part) : [];
    const demain = planner.addDays(auj(), 1); const apres = planner.addDays(s.date_debut, 1) > demain ? planner.addDays(s.date_debut, 1) : demain;
    datesAlternatives = planner.suggererDates({ session: { id: s.id, formateurId: s.formateur_id, regionId: s.region_id, duree: s.duree, participantIds: part, dateDebut: s.date_debut },
      apres, formateurs: fms, existantes: exist, occupationsParticipants: occ, feries: feries() });
  }
  // Recommandation principale : date proposée bonne => on la garde ; taux de confirmation très faible => formateur remplaçant ; sinon autres dates
  const taux = part.length ? dispo / part.length : null; const pc = Math.round((taux || 0) * 100); const dateOk = !lignes.some((l) => l.ton === 'bad' && /date proposée|conflit|indisponibilité/.test(l.texte));
  let principale = { action: 'arbitrer', texte: 'À arbitrer selon le contexte.' };
  if (d.type === 'report') {
    if (!dispo && !indispo) principale = { action: 'attendre', texte: 'Attendez les confirmations des participants avant de décider.' };
    else if (tally.sansReponse / Math.max(1, tally.total) > 0.5) principale = { action: 'attendre', texte: `${tally.sansReponse} participant(s) sur ${tally.total} n’ont pas encore répondu : attendez davantage de réponses avant de décider.` };
    else if (taux < 0.5) principale = remplacants.length ? { action: 'remplacer_formateur', texte: `Taux de confirmation très faible (${pc} %) : maintenez la session à sa date avec un formateur remplaçant (${remplacants.slice(0, 3).map((r) => r.nom).join(', ')}).` }
      : { action: 'autre_date', texte: `Taux de confirmation très faible (${pc} %) et aucun remplaçant libre : retenez plutôt l’une des dates alternatives.` };
    else if (!dateOk) principale = { action: 'autre_date', texte: 'La date proposée pose problème : retenez plutôt l’une des dates alternatives.' };
    else if (taux >= 0.7) principale = { action: 'garder_date', texte: `Gardez la date proposée : ${pc} % des participants la confirment et le formateur est libre.` };
    else principale = { action: 'arbitrer', texte: `Confirmation partielle (${pc} %) : comparez la date proposée avec les dates alternatives.` };
  }
  return { demandeId: d.id, type: d.type, recommandationPrincipale: principale, session: { id: s.id, dateDebut: s.date_debut, dateFin: s.date_fin, formateurId: s.formateur_id }, nouvelleDate: d.nouvelle_date, confirmations: tally, recommandations: lignes, remplacants, datesAlternatives };
}
router.get('/:id/aide', requireRole('central', 'regional'), (req, res) => {
  const { w, p } = visible(req.user);
  const d = db.prepare(`${SQL} WHERE d.id = ? AND ${w}`).get(req.params.id, ...p);
  d ? res.json(aide(d)) : res.status(404).json({ error: 'Demande introuvable.' });
});

// Étape finale : seul l'administrateur central décide (accepter, refuser, ou maintenir avec un autre formateur)
router.post('/:id/decision', requireRole('central'), validate(z.object({
  decision: z.enum(['accepter', 'refuser', 'maintenir_autre_formateur']), commentaire: z.string().max(500).optional(), nouvelleDate: iso.optional(), formateurId: z.number().int().optional()
})), (req, res) => {
  const d = db.prepare(`${SQL} WHERE d.id = ?`).get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Demande introuvable.' });
  if (d.statut !== 'transmise_central') return res.status(409).json({ error: 'Cette demande n’est pas à la décision du central.' });
  const s = db.prepare('SELECT * FROM sessions WHERE id = ?').get(d.session_id);
  const dec = req.body.decision; let msg = 'La demande est refusée : la session est maintenue.';
  if (dec === 'maintenir_autre_formateur') {
    const fm = db.prepare("SELECT id, nom FROM users WHERE id = ? AND role = 'formateur' AND region_id = ? AND id <> ?").get(req.body.formateurId || 0, s.region_id, s.formateur_id || 0);
    if (!fm) return res.status(422).json({ error: 'Choisissez un autre formateur du même lieu de formation.' });
    if (s.date_debut && (conflit(fm.id, s.date_debut, s.date_fin, s.id) || indisponible(fm.id, s.date_debut, s.date_fin))) return res.status(409).json({ error: 'Ce formateur n’est pas libre aux dates de la session.' });
    db.prepare("UPDATE sessions SET formateur_id = ?, reponse_formateur = 'en_attente' WHERE id = ?").run(fm.id, s.id);
    notifier([fm.id], `Vous remplacez le formateur initial pour la session S${s.id}. Merci de confirmer votre disponibilité.`);
    msg = `La session est maintenue avec ${fm.nom}.`;
  } else if (dec === 'accepter') {
    if (d.type === 'annulation') { db.prepare("UPDATE sessions SET statut='annulee' WHERE id = ?").run(s.id); msg = 'La session est annulée.'; }
    else {
      const date = req.body.nouvelleDate || d.nouvelle_date;
      if (!date) return res.status(422).json({ error: 'Une date est nécessaire pour reporter la session.' });
      const out = planifier(s, date, req.body.formateurId || s.formateur_id, null, req.user.id);
      if (!out.ok) return res.status(out.status).json({ error: out.error });
      msg = `La session est reportée au ${date}.`;
    }
  }
  const typeDec = dec === 'refuser' ? 'maintien' : dec === 'maintenir_autre_formateur' ? 'reaffectation' : d.type;
  db.prepare('UPDATE demandes SET statut=?, commentaire_central=?, date_central=?, decision_type=?, decision_par=? WHERE id=?').run(dec === 'refuser' ? 'refusee_central' : 'acceptee', req.body.commentaire || null, now(), typeDec, req.user.id, d.id);
  notifier([d.user_id, s.formateur_id, ...inscrits(s.id), ...parRole('regional', s.region_id)], `Session S${s.id} : ${msg}${req.body.commentaire ? ' Message du central : ' + req.body.commentaire : ''}`);
  audit(req.user.id, `demande_${dec}_central`, `D${d.id}`, d.type); res.json({ ok: true, message: msg });
});
module.exports = router;
