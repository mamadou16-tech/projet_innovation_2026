const router = require('express').Router();
const db = require('../db');
const audit = require('../audit');
const { requireRole } = require('../middleware/auth');
const { heuresJour } = require('../config');
router.use(requireRole('central', 'regional'));

const STATUT = { non_planifiee: 'Non planifiée', planifiee: 'Planifiée', a_valider: 'Réalisation à valider', realisee: 'Réalisée', non_realisee: 'Non réalisée', annulee: 'Annulée' };
const cel = (v) => { const t = v === null || v === undefined ? '' : String(v); return /[;"\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const nombre = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

// Export du plan de formation au format tableur (CSV avec séparateur « ; » et accents : s'ouvre directement dans Excel)
router.get('/plan.csv', (req, res) => {
  const u = req.user;
  const rows = db.prepare(`SELECT r.nom AS lieu, f.code, f.intitule, f.domaine, f.sous_domaine AS sd, f.nature, f.public, f.duree, s.statut, s.date_debut, s.date_fin, u.nom AS formateur, s.inscrits, s.presents, s.nb_reports
    FROM sessions s JOIN formations f ON f.id = s.formation_id JOIN regions r ON r.id = s.region_id LEFT JOIN users u ON u.id = s.formateur_id
    ${u.role === 'regional' ? 'WHERE s.region_id = ?' : ''} ORDER BY r.nom, f.code, s.id`).all(...(u.role === 'regional' ? [u.regionId] : []));
  const entete = ['Lieu de formation', 'Référence', 'Formation', 'Domaine', 'Sous-domaine', 'Nature', 'Public', 'Durée (jours)', 'Statut', 'Date de début', 'Date de fin', 'Formateur', 'Participants inscrits', 'Participants présents', 'Jours-participants réalisés', 'Heures de participation réalisées', 'Reports'];
  const lignes = rows.map((s) => { const jp = s.statut === 'realisee' ? (s.presents || 0) * s.duree : 0;
    return [s.lieu, s.code, s.intitule, s.domaine, s.sd, s.nature, s.public, nombre(s.duree), STATUT[s.statut] || s.statut, s.date_debut, s.date_fin, s.formateur, s.inscrits, s.presents, nombre(jp), nombre(jp * heuresJour), s.nb_reports]; });
  audit(u.id, 'export_plan', null, `${rows.length} ligne(s)`);
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="plan-de-formation-${new Date().toISOString().slice(0, 10)}.csv"` });
  res.send('\ufeff' + [entete, ...lignes].map((l) => l.map(cel).join(';')).join('\r\n'));
});
module.exports = router;