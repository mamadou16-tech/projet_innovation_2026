// Données au format attendu par le site, filtrées par le serveur selon le profil connecté.
const router = require('express').Router();
const db = require('../db');
const I = require('../services/ids');
const P = require('../services/participants');

const LIB = { session_planifiee: 'Session planifiée', session_reportee: 'Session reportée', inscription: 'Inscription d’un participant', desinscription: 'Retrait d’un participant',
  demande_creee: 'Demande de report ou d’annulation déposée', realisation_declaree: 'Réalisation déclarée par le formateur', session_realisee: 'Réalisation validée', session_non_realisee: 'Session marquée non réalisée',
  formateur_disponible: 'Le formateur confirme sa disponibilité', formateur_indisponible: 'Le formateur n’est pas disponible', resultats_saisis: 'Résultats d’évaluation saisis', support_depose: 'Support de cours déposé',
  demande_acceptee_central: 'Demande acceptée par l’administrateur central', demande_refusee_central: 'Demande refusée par l’administrateur central', demande_maintenir_autre_formateur_central: 'Session maintenue avec un autre formateur',
  demande_valider_regional: 'Demande validée par l’administrateur régional', demande_refuser_regional: 'Demande refusée par l’administrateur régional' };
const jour = (iso) => String(iso || '').slice(0, 10);

router.get('/', (req, res) => {
  const u = req.user; const an = new Date().getFullYear();
  // ---- sessions (périmètre du profil)
  const w = u.role === 'central' ? '1=1' : u.role === 'regional' ? 's.region_id = @r' : u.role === 'formateur' ? 's.formateur_id = @u' : 's.id IN (SELECT session_id FROM inscriptions WHERE participant_id = @p)';
  const arg = { r: u.regionId, u: u.id, p: u.participantId || 0 };
  const rows = db.prepare(`SELECT s.* FROM sessions s WHERE ${w} ORDER BY s.id`).all(arg);
  const ids = rows.map((s) => s.id); const inn = ids.length ? ids.map(() => '?').join(',') : 'NULL';
  const insc = db.prepare(`SELECT * FROM inscriptions WHERE session_id IN (${inn})`).all(...ids);
  const pend = db.prepare(`SELECT id, session_id FROM demandes WHERE statut IN ('en_attente_regional','transmise_central') AND session_id IN (${inn})`).all(...ids);
  const aud = db.prepare(`SELECT date, action, detail, cible FROM audit WHERE cible IN (${ids.map(() => '?').join(',') || "''"}) ORDER BY id`).all(...ids.map((i) => 'S' + i));
  const nbSup = {}; db.prepare(`SELECT session_id, COUNT(*) n FROM supports WHERE session_id IN (${inn}) GROUP BY session_id`).all(...ids).forEach((r) => { nbSup[r.session_id] = r.n; });
  const sessions = rows.map((s) => {
    const mine = insc.filter((x) => x.session_id === s.id); const demande = pend.find((x) => x.session_id === s.id);
    const date = s.date_debut; const resultats = {}; mine.forEach((x) => { if (x.resultat) resultats[I.pid(x.participant_id)] = x.resultat; });
    return { id: I.sid(s.id), formationId: I.fid(s.formation_id), regionId: s.region_id, formateurId: s.formateur_id ? I.uid(s.formateur_id) : null,
      dateDebut: s.date_debut, dateFin: s.date_fin, moisCible: date ? parseInt(date.slice(5, 7), 10) - 1 : null, lieu: s.lieu, inscrits: s.inscrits, presents: s.presents,
      statut: s.statut === 'a_valider' ? 'planifiee' : s.statut, nbReports: s.nb_reports, declaration: s.statut === 'a_valider' ? { presents: s.presents, date: s.date_fin } : null,
      demandeId: demande ? I.did(demande.id) : null, reponseFormateur: s.reponse_formateur, motifFormateur: s.motif_formateur, bilan: s.bilan_formateur, nbSupports: nbSup[s.id] || 0,
      historique: aud.filter((a) => a.cible === 'S' + s.id).map((a) => ({ date: jour(a.date), texte: (LIB[a.action] || a.action) + (a.detail ? ' : ' + a.detail : '') })),
      participantIds: mine.map((x) => I.pid(x.participant_id)), resultats };
  });
  // ---- demandes
  const dw = u.role === 'central' ? '1=1' : u.role === 'regional' ? 's.region_id = @r' : u.role === 'formateur' ? '(d.user_id = @u OR s.formateur_id = @u)' : '(d.user_id = @u OR d.session_id IN (SELECT session_id FROM inscriptions WHERE participant_id = @p))';
  const dem = db.prepare(`SELECT d.*, s.region_id, s.formateur_id AS s_formateur, s.inscrits, (SELECT nom FROM users WHERE id = d.user_id) AS demandeur_nom FROM demandes d JOIN sessions s ON s.id = d.session_id WHERE ${dw} ORDER BY d.id`).all(arg);
  const conf = dem.length ? db.prepare(`SELECT c.demande_id, c.reponse, usr.role, usr.participant_id FROM confirmations c JOIN users usr ON usr.id = c.user_id WHERE c.demande_id IN (${dem.map(() => '?').join(',')})`).all(...dem.map((d) => d.id)) : [];
  const demandes = dem.map((d) => {
    const cs = conf.filter((c) => c.demande_id === d.id); const parts = cs.filter((c) => c.role === 'participant');
    const dispo = parts.filter((c) => c.reponse === 'disponible').length, indispo = parts.filter((c) => c.reponse === 'indisponible').length;
    const reponses = {}; parts.forEach((c) => { if (c.participant_id) reponses[I.pid(c.participant_id)] = c.reponse; });
    const statut = d.statut === 'acceptee' ? 'acceptee' : /^refusee/.test(d.statut) ? 'refusee' : 'en_attente';
    return { id: I.did(d.id), statut, etape: d.statut === 'en_attente_regional' ? 'regional' : 'central', origine: d.origine, demandeur: d.demandeur_nom, sessionId: I.sid(d.session_id), formateurId: I.uid(d.origine === 'formateur' ? d.user_id : d.s_formateur || d.user_id),
      regionId: d.region_id, type: d.type, motif: d.motif, commentaire: d.precisions, nouvelleDate: d.nouvelle_date, dateDemande: jour(d.date_creation), reponses,
      confirmations: cs.length ? { total: d.inscrits, dispo, indispo, sansReponse: Math.max(0, d.inscrits - dispo - indispo), formateur: cs.some((c) => c.role === 'formateur' && c.reponse === 'disponible') } : null,
      decision: d.decision_type, decisionPar: d.decision_par ? I.uid(d.decision_par) : null, decisionCommentaire: d.commentaire_central || d.commentaire_regional, dateDecision: jour(d.date_central || d.date_regional) || null };
  });
  // ---- référentiels
  const nbPlan = {}; db.prepare('SELECT formation_id, COUNT(*) n FROM sessions GROUP BY formation_id').all().forEach((r) => { nbPlan[r.formation_id] = r.n; });
  const formations = db.prepare('SELECT * FROM formations ORDER BY code').all().map((f) => ({ id: I.fid(f.id), code: f.code, intitule: f.intitule, domaine: f.domaine, sousDomaine: f.sous_domaine, nature: f.nature, public: f.public,
    duree: f.duree, capacite: f.capacite, actif: !!f.actif, objectif: nbPlan[f.id] || 0, prerequis: JSON.parse(f.prerequis || '[]'), sourceIff: !!f.source_iff }));
  const regions = db.prepare('SELECT id, nom, centre FROM regions').all();
  // Noms des intervenants nécessaires à l'affichage ; les comptes des participants ne sont visibles que de l'administrateur central
  const users = db.prepare(`SELECT id, nom, role, region_id, participant_id, fonction, specialites FROM users WHERE ${u.role === 'central' ? '1=1' : "role <> 'participant' OR id = @u"}`).all({ u: u.id }).map((x) => ({ id: I.uid(x.id), nom: x.nom, role: x.role, regionId: x.region_id, participantId: x.participant_id ? I.pid(x.participant_id) : null, fonction: x.fonction, specialites: JSON.parse(x.specialites || '[]') }));
  let plist = [];
  if (u.role === 'central' || u.role === 'regional') plist = P.all();
  else if (u.role === 'participant') plist = [P.one(u.participantId)].filter(Boolean);
  else { const pid = [...new Set(insc.map((x) => x.participant_id))]; plist = P.all().filter((p) => pid.includes(p.id)); }
  const participants = plist.map((p) => ({ id: I.pid(p.id), matricule: p.matricule, nom: p.nom, poste: p.poste, categorie: p.categorie, diplome: { niveau: p.diplome.niveau, filiere: p.diplome.filiere, justificatif: null }, experienceMois: p.experienceMois, habilitation: p.habilitation, acuiteVisuelle: p.acuiteVisuelle, formationsSuivies: p.formationsSuivies }));
  const notifications = db.prepare('SELECT id, texte, date, lu FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(u.id).map((n) => ({ id: I.nid(n.id), texte: n.texte, date: jour(n.date), lu: !!n.lu, toUser: I.uid(u.id) }));
  const iw = u.role === 'central' ? '1=1' : u.role === 'regional' ? 'x.region_id = @r' : 'i.user_id = @u';
  const indispos = u.role === 'participant' ? [] : db.prepare(`SELECT i.* FROM indisponibilites i JOIN users x ON x.id = i.user_id WHERE ${iw}`).all(arg).map((i) => ({ id: I.iid(i.id), userId: I.uid(i.user_id), debut: i.debut, fin: i.fin, motif: i.motif }));
  const avis = u.role === 'formateur' ? [] : db.prepare(`SELECT * FROM avis WHERE session_id IN (${inn})${u.role === 'participant' ? ' AND participant_id = ' + (u.participantId || 0) : ''}`).all(...ids).map((a) => ({ sessionId: I.sid(a.session_id), participantId: I.pid(a.participant_id), note: a.note, remarque: a.remarque, suggestion: a.suggestion, date: a.date }));
  const feries = db.prepare('SELECT date, libelle, source FROM jours_feries WHERE actif = 1 ORDER BY date').all();
  res.json({ annee: an, regions, formations, users, participants, sessions, demandes, notifications, avis, indispos, feries, moi: I.uid(u.id) });
});
module.exports = router;