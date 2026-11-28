const db = require('../db');
// Charge les participants avec leur historique de formations RÉUSSIES (source : table historique)
function hydrate(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const h = db.prepare(`SELECT participant_id, formation_code FROM historique WHERE resultat = 'admis' AND participant_id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  const m = new Map(); h.forEach((x) => { if (!m.has(x.participant_id)) m.set(x.participant_id, []); m.get(x.participant_id).push(x.formation_code); });
  return rows.map((r) => ({ id: r.id, matricule: r.matricule, nom: r.nom, poste: r.poste, categorie: r.categorie,
    diplome: { niveau: r.diplome_niveau, filiere: r.diplome_filiere }, experienceMois: r.experience_mois, habilitation: !!r.habilitation,
    acuiteVisuelle: !!r.acuite_visuelle, formationsSuivies: m.get(r.id) || [] }));
}
const one = (id) => hydrate(db.prepare('SELECT * FROM participants WHERE id = ?').all(id))[0] || null;
const all = () => hydrate(db.prepare('SELECT * FROM participants ORDER BY nom').all());
module.exports = { hydrate, one, all };
