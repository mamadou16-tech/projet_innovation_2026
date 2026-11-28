const db = require('../db');
const audit = require('../audit');
const planner = require('./planner');
const { liste: feries } = require('./feries');

const conflit = (formateurId, debut, fin, exceptId) => db.prepare(
  `SELECT id FROM sessions WHERE formateur_id = ? AND id <> ? AND statut NOT IN ('annulee','non_planifiee') AND date_debut <= ? AND date_fin >= ?`).get(formateurId, exceptId || 0, fin, debut);
const indisponible = (formateurId, debut, fin) => db.prepare('SELECT id, motif FROM indisponibilites WHERE user_id = ? AND debut <= ? AND fin >= ?').get(formateurId, fin, debut);

// Données du planificateur, lues dans la base
function formateursPlan(regionId) {
  const rows = db.prepare(`SELECT id, nom, region_id, specialites FROM users WHERE role = 'formateur'${regionId ? ' AND region_id = ?' : ''}`).all(...(regionId ? [regionId] : []));
  const ind = db.prepare('SELECT user_id, debut, fin FROM indisponibilites').all();
  return rows.map((r) => ({ id: r.id, nom: r.nom, regionId: r.region_id, specialites: JSON.parse(r.specialites || '[]'), indispos: ind.filter((i) => i.user_id === r.id).map((i) => ({ debut: i.debut, fin: i.fin })) }));
}
const existantes = () => db.prepare("SELECT id, formateur_id AS formateurId, date_debut AS dateDebut, date_fin AS dateFin FROM sessions WHERE date_debut IS NOT NULL AND statut NOT IN ('annulee','non_planifiee')").all();

// Planifie ou replanifie une session : jour ouvré, formateur du bon lieu, sans conflit ni indisponibilité
function planifier(s, dateDebut, formateurId, lieu, userId) {
  const f = db.prepare('SELECT duree FROM formations WHERE id = ?').get(s.formation_id);
  if (!planner.estOuvre(dateDebut, feries())) return { status: 422, error: 'La date de début doit être un jour ouvré (ni week-end, ni jour férié).' };
  const fm = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'formateur' AND region_id = ?").get(formateurId, s.region_id);
  if (!fm) return { status: 422, error: 'Formateur inconnu dans le lieu de formation de cette session.' };
  const fin = planner.fin(dateDebut, f.duree, feries());
  const c = conflit(fm.id, dateDebut, fin, s.id);
  if (c) return { status: 409, error: `Le formateur est déjà affecté à la session ${c.id} sur cette période.` };
  const ind = indisponible(fm.id, dateDebut, fin);
  if (ind) return { status: 409, error: `Le formateur a déclaré une indisponibilité sur cette période${ind.motif ? ' (' + ind.motif + ')' : ''}.` };
  const report = s.date_debut && s.date_debut !== dateDebut ? 1 : 0;
  db.prepare("UPDATE sessions SET date_debut=?, date_fin=?, formateur_id=?, lieu=?, statut='planifiee', reponse_formateur='en_attente', nb_reports=nb_reports+? WHERE id=?")
    .run(dateDebut, fin, fm.id, lieu || s.lieu, report, s.id);
  audit(userId, report ? 'session_reportee' : 'session_planifiee', `S${s.id}`, dateDebut);
  return { ok: true, dateFin: fin };
}
module.exports = { planifier, conflit, indisponible, formateursPlan, existantes, feries, planner };
