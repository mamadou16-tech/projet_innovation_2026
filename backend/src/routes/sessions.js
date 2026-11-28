const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { check, toFormation } = require('../services/prerequis');
const P = require('../services/participants');
const { planifier } = require('../services/planning');
const { notifier, parRole } = require('../services/notify');

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const today = () => new Date().toISOString().slice(0, 10);
const SQL = `SELECT s.*, f.code, f.intitule, f.duree, f.capacite, u.nom AS formateur_nom FROM sessions s
  JOIN formations f ON f.id = s.formation_id LEFT JOIN users u ON u.id = s.formateur_id`;
const CLOS = ['realisee', 'annulee', 'non_realisee'];

// Périmètre de lecture imposé par le serveur selon le profil
function scopeWhere(u) {
  if (u.role === 'central') return { w: '1=1', p: [] };
  if (u.role === 'regional') return { w: 's.region_id = ?', p: [u.regionId] };
  if (u.role === 'formateur') return { w: 's.formateur_id = ?', p: [u.id] };
  return { w: 's.id IN (SELECT session_id FROM inscriptions WHERE participant_id = ?)', p: [u.participantId || 0] };
}
function loadScoped(req, res) {
  const { w, p } = scopeWhere(req.user);
  const s = db.prepare(`${SQL} WHERE s.id = ? AND ${w}`).get(req.params.id, ...p);
  if (!s) { res.status(404).json({ error: 'Session introuvable.' }); return null; }
  return s;
}

router.get('/', (req, res) => {
  const { w, p } = scopeWhere(req.user);
  res.json(db.prepare(`${SQL} WHERE ${w} ORDER BY COALESCE(s.date_debut,'9999'), s.id`).all(...p));
});
router.get('/:id', (req, res) => { const s = loadScoped(req, res); if (s) res.json(s); });

/* ---------- Planification : réservée à l'administrateur central ---------- */
const plan = z.object({ dateDebut: iso, formateurId: z.number().int(), lieu: z.string().max(120).optional() });
router.post('/', requireRole('central'), validate(plan.extend({ formationId: z.number().int(), regionId: z.string().max(10) })), (req, res) => {
  const f = db.prepare('SELECT id FROM formations WHERE id = ? AND actif = 1').get(req.body.formationId);
  const g = db.prepare('SELECT id FROM regions WHERE id = ?').get(req.body.regionId);
  if (!f || !g) return res.status(404).json({ error: 'Formation ou lieu introuvable.' });
  const r = db.prepare("INSERT INTO sessions (formation_id, region_id) VALUES (?,?)").run(f.id, g.id);
  const s = db.prepare('SELECT * FROM sessions WHERE id = ?').get(r.lastInsertRowid);
  const out = planifier(s, req.body.dateDebut, req.body.formateurId, req.body.lieu, req.user.id);
  if (!out.ok) { db.prepare('DELETE FROM sessions WHERE id = ?').run(s.id); return res.status(out.status).json({ error: out.error }); }
  res.status(201).json({ id: s.id, ...out });
});
router.put('/:id', requireRole('central'), validate(plan), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  if (CLOS.includes(s.statut)) return res.status(409).json({ error: 'Session clôturée.' });
  const out = planifier(s, req.body.dateDebut, req.body.formateurId, req.body.lieu, req.user.id);
  out.ok ? res.json(out) : res.status(out.status).json({ error: out.error });
});

/* ---------- Formateur : disponibilité, déclaration ; régional : validation ---------- */
router.post('/:id/reponse', requireRole('formateur'), validate(z.object({ reponse: z.enum(['disponible', 'indisponible']), motif: z.string().max(300).optional() })), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  db.prepare('UPDATE sessions SET reponse_formateur = ?, motif_formateur = ? WHERE id = ?').run(req.body.reponse, req.body.motif || null, s.id);
  if (req.body.reponse === 'indisponible') notifier([...parRole('central'), ...parRole('regional', s.region_id)], `${req.user.nom} n’est pas disponible pour la session S${s.id} (${s.code})${req.body.motif ? ' : ' + req.body.motif : ''}.`);
  audit(req.user.id, `formateur_${req.body.reponse}`, `S${s.id}`, req.body.motif); res.json({ ok: true });
});
router.post('/:id/declaration', requireRole('formateur'), validate(z.object({ presents: z.number().int().min(0).max(500) })), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  if (s.statut !== 'planifiee') return res.status(409).json({ error: 'La session n’est pas planifiée.' });
  db.prepare("UPDATE sessions SET statut='a_valider', presents=? WHERE id=?").run(Math.min(req.body.presents, s.inscrits), s.id);
  audit(req.user.id, 'realisation_declaree', `S${s.id}`); res.json({ ok: true });
});
router.post('/:id/validation', requireRole('regional'), validate(z.object({ resultat: z.enum(['realisee', 'non_realisee']), presents: z.number().int().min(0).optional() })), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  // validation d'une déclaration du formateur, ou constat direct d'une session dont les dates sont passées
  if (s.statut !== 'a_valider' && !(s.statut === 'planifiee' && s.date_fin && s.date_fin < today())) return res.status(409).json({ error: 'Cette session n’est pas à valider.' });
  const presents = req.body.resultat === 'realisee' ? Math.min(req.body.presents ?? s.presents ?? 0, s.inscrits) : null;
  db.prepare('UPDATE sessions SET statut=?, presents=? WHERE id=?').run(req.body.resultat, presents, s.id);
  audit(req.user.id, `session_${req.body.resultat}`, `S${s.id}`); res.json({ ok: true });
});

/* ---------- Inscriptions (administrateur régional) : le serveur vérifie les prérequis ---------- */
router.get('/:id/inscriptions', requireRole('regional', 'central', 'formateur'), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  res.json(db.prepare('SELECT p.id, p.matricule, p.nom, i.statut, i.resultat, i.remarque_formateur AS remarque FROM inscriptions i JOIN participants p ON p.id = i.participant_id WHERE i.session_id = ?').all(s.id));
});
router.post('/:id/inscriptions', requireRole('regional'), validate(z.object({ participantId: z.number().int() })), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  if (CLOS.includes(s.statut)) return res.status(409).json({ error: 'Session clôturée.' });
  const p = P.one(req.body.participantId);
  if (!p) return res.status(404).json({ error: 'Participant introuvable.' });
  if (s.inscrits >= s.capacite) return res.status(409).json({ error: 'La session est complète.' });
  const f = toFormation(db.prepare('SELECT * FROM formations WHERE id = ?').get(s.formation_id));
  if (p.formationsSuivies.some((c) => c.replace(/\s+/g, '').toUpperCase() === f.code.replace(/\s+/g, '').toUpperCase()))
    return res.status(409).json({ error: 'Ce participant a déjà réussi cette formation.' });
  const r = check(p, f);
  if (r.statut === 'bloque') return res.status(422).json({ error: 'Prérequis non remplis.', verification: r });
  try {
    db.transaction(() => {
      db.prepare('INSERT INTO inscriptions (session_id, participant_id, statut, date) VALUES (?,?,?,?)').run(s.id, p.id, r.statut === 'ok' ? 'confirmee' : 'sous_reserve', today());
      db.prepare('UPDATE sessions SET inscrits = inscrits + 1 WHERE id = ?').run(s.id);
    })();
  } catch (e) { return res.status(409).json({ error: 'Participant déjà inscrit.' }); }
  audit(req.user.id, 'inscription', `S${s.id}`, `participant ${p.matricule} (${r.statut})`);
  res.status(201).json({ ok: true, verification: r });
});
router.delete('/:id/inscriptions/:pid', requireRole('regional'), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  const r = db.prepare('DELETE FROM inscriptions WHERE session_id = ? AND participant_id = ?').run(s.id, req.params.pid);
  if (!r.changes) return res.status(404).json({ error: 'Inscription introuvable.' });
  db.prepare('UPDATE sessions SET inscrits = MAX(0, inscrits - 1) WHERE id = ?').run(s.id);
  audit(req.user.id, 'desinscription', `S${s.id}`, `participant ${req.params.pid}`); res.json({ ok: true });
});

/* ---------- Supports de cours : déposés par le formateur, CONSULTÉS en ligne par les participants inscrits ---------- */
const UP = path.resolve(__dirname, '..', '..', 'uploads', 'supports');
fs.mkdirSync(UP, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: UP, filename: (q, f, cb) => cb(null, crypto.randomBytes(16).toString('hex') + '.pdf') }),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (q, file, cb) => (file.mimetype === 'application/pdf' ? cb(null, true) : cb(new Error('Seuls les fichiers PDF sont acceptés.')))
});
router.get('/:id/supports', (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  res.json(db.prepare('SELECT id, titre, nom_original AS nom, taille, date FROM supports WHERE session_id = ? ORDER BY id').all(s.id));
});
router.post('/:id/supports', requireRole('formateur'), (req, res) => upload.single('fichier')(req, res, (err) => {
  if (err) return res.status(400).json({ error: err.message });
  const s = loadScoped(req, res);
  if (!s || !req.file) { if (req.file) fs.rmSync(req.file.path, { force: true }); return s ? res.status(400).json({ error: 'Fichier manquant.' }) : undefined; }
  const titre = String(req.body.titre || req.file.originalname).slice(0, 120);
  db.prepare('INSERT INTO supports (session_id, titre, fichier, nom_original, taille, user_id, date) VALUES (?,?,?,?,?,?,?)')
    .run(s.id, titre, req.file.filename, path.basename(req.file.originalname).slice(0, 120), req.file.size, req.user.id, today());
  audit(req.user.id, 'support_depose', `S${s.id}`, titre); res.status(201).json({ ok: true });
}));
router.delete('/:id/supports/:sid', requireRole('formateur'), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  const f = db.prepare('SELECT * FROM supports WHERE id = ? AND session_id = ?').get(req.params.sid, s.id);
  if (!f) return res.status(404).json({ error: 'Support introuvable.' });
  db.prepare('DELETE FROM supports WHERE id = ?').run(f.id); fs.rmSync(path.join(UP, f.fichier), { force: true });
  audit(req.user.id, 'support_supprime', `S${s.id}`, f.titre); res.json({ ok: true });
});
// Affichage en ligne uniquement (pas de téléchargement proposé). Aucun site ne peut empêcher une capture d'écran.
router.get('/:id/supports/:sid/voir', (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  const f = db.prepare('SELECT * FROM supports WHERE id = ? AND session_id = ?').get(req.params.sid, s.id);
  if (!f) return res.status(404).json({ error: 'Support introuvable.' });
  if (req.user.role === 'participant') audit(req.user.id, 'support_consulte', `S${s.id}`, f.titre);
  // La visionneuse PDF du navigateur a besoin d'une politique moins stricte que le reste du site (object-src)
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'self'" });
  res.sendFile(path.join(UP, f.fichier));
});

/* ---------- Résultats d'évaluation et bilan du formateur ---------- */
function enregistrerResultats(s, user, liste, bilan) {
  const upd = db.prepare('UPDATE inscriptions SET resultat = ?, remarque_formateur = ? WHERE session_id = ? AND participant_id = ?');
  const delH = db.prepare('DELETE FROM historique WHERE session_id = ? AND participant_id = ?');
  const insH = db.prepare("INSERT INTO historique (participant_id, formation_code, date, resultat, source, session_id) VALUES (?,?,?,?,'session',?)");
  let n = 0;
  db.transaction(() => {
    liste.forEach((r) => {
      if (!upd.run(r.resultat, r.remarque || null, s.id, r.participantId).changes) return;
      delH.run(s.id, r.participantId); insH.run(r.participantId, s.code, s.date_fin || today(), r.resultat, s.id); n++;
    });
    if (bilan !== undefined) db.prepare('UPDATE sessions SET bilan_formateur = ? WHERE id = ?').run(bilan, s.id);
  })();
  audit(user.id, 'resultats_saisis', `S${s.id}`, `${n} résultat(s)`);
  return n;
}
function resultatsOk(s, res) {
  if (!['planifiee', 'a_valider'].includes(s.statut)) { res.status(409).json({ error: 'Session non éligible à la saisie des résultats.' }); return false; }
  if (!s.date_debut || s.date_debut > today()) { res.status(409).json({ error: 'La session n’a pas encore commencé.' }); return false; }
  return true;
}
router.post('/:id/resultats', requireRole('formateur'), validate(z.object({
  resultats: z.array(z.object({ participantId: z.number().int(), resultat: z.enum(['admis', 'non_admis']), remarque: z.string().max(500).optional() })).min(1).max(200),
  bilan: z.string().max(2000).optional()
})), (req, res) => {
  const s = loadScoped(req, res); if (!s || !resultatsOk(s, res)) return;
  res.json({ ok: true, enregistres: enregistrerResultats(s, req.user, req.body.resultats, req.body.bilan) });
});
// Même saisie par fichier CSV : matricule;resultat;remarque
router.post('/:id/resultats/csv', requireRole('formateur'), validate(z.object({ csv: z.string().max(200000), bilan: z.string().max(2000).optional() })), (req, res) => {
  const s = loadScoped(req, res); if (!s || !resultatsOk(s, res)) return;
  const liste = []; const erreurs = [];
  req.body.csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((l, i) => {
    const [mat, resu, rem] = l.split(/[;,]/).map((x) => x.trim());
    if (i === 0 && /matricule/i.test(mat)) return;
    const p = db.prepare('SELECT id FROM participants WHERE matricule = ?').get(mat);
    const r = String(resu || '').toLowerCase().replace(/[ -]/g, '_');
    if (!p || !['admis', 'non_admis'].includes(r)) return erreurs.push(`Ligne ${i + 1} ignorée`);
    liste.push({ participantId: p.id, resultat: r, remarque: rem });
  });
  res.json({ ok: true, enregistres: liste.length ? enregistrerResultats(s, req.user, liste, req.body.bilan) : 0, erreurs });
});

/* ---------- Avis des participants sur la qualité du cours ---------- */
router.post('/:id/avis', requireRole('participant'), validate(z.object({ note: z.number().int().min(1).max(5), remarque: z.string().max(1000).optional(), suggestion: z.string().max(1000).optional() })), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  db.prepare(`INSERT INTO avis (session_id, participant_id, note, remarque, suggestion, date) VALUES (?,?,?,?,?,?)
    ON CONFLICT(session_id, participant_id) DO UPDATE SET note=excluded.note, remarque=excluded.remarque, suggestion=excluded.suggestion, date=excluded.date`)
    .run(s.id, req.user.participantId, req.body.note, req.body.remarque || null, req.body.suggestion || null, today());
  audit(req.user.id, 'avis_depose', `S${s.id}`); res.status(201).json({ ok: true });
});
router.get('/:id/avis', requireRole('formateur', 'regional', 'central'), (req, res) => {
  const s = loadScoped(req, res); if (!s) return;
  const anon = req.user.role === 'formateur'; // le formateur ne voit pas l'identité des auteurs
  const rows = db.prepare('SELECT a.note, a.remarque, a.suggestion, a.date, p.nom FROM avis a JOIN participants p ON p.id = a.participant_id WHERE a.session_id = ?').all(s.id);
  res.json(rows.map((r) => (anon ? { note: r.note, remarque: r.remarque, suggestion: r.suggestion, date: r.date } : r)));
});

module.exports = router;