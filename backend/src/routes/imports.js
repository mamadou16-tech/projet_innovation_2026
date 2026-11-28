const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
router.use(requireRole('central'));

const lignes = (csv) => csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[;,]/).map((x) => x.trim())).filter((c, i) => !(i === 0 && /^(matricule|nom|code)$/i.test(c[0])));
const slug = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim().split(/\s+/).slice(0, 2).join('.');
const body = validate(z.object({ csv: z.string().max(1000000) }));

// Agents : matricule;nom;poste;categorie;niveau_diplome;filiere;experience_mois;habilitation(0/1)
// Par défaut, seule la liste des agents est chargée : chaque agent crée ensuite son compte avec son matricule (approbation requise).
// Avec creerComptes: true, un compte est créé pour chaque nouvel agent ; le mot de passe initial n'est affiché qu'une fois.
router.post('/participants', validate(z.object({ csv: z.string().max(1000000), creerComptes: z.boolean().optional() })), (req, res) => {
  const out = []; const erreurs = [];
  db.transaction(() => lignes(req.body.csv).forEach((c, i) => {
    const [mat, nom, poste, cat, niv, fil, exp, hab] = c;
    if (!mat || !nom) return erreurs.push(`Ligne ${i + 1} ignorée`);
    const ex = db.prepare('SELECT id FROM participants WHERE matricule = ?').get(mat);
    const vals = [nom, poste || null, cat || 'TEN', parseInt(niv, 10) || 2, fil || null, parseInt(exp, 10) || 0, hab === '1' ? 1 : 0];
    if (ex) { db.prepare('UPDATE participants SET nom=?, poste=?, categorie=?, diplome_niveau=?, diplome_filiere=?, experience_mois=?, habilitation=? WHERE id=?').run(...vals, ex.id); return; }
    const id = db.prepare('INSERT INTO participants (nom, poste, categorie, diplome_niveau, diplome_filiere, experience_mois, habilitation, matricule) VALUES (?,?,?,?,?,?,?,?)').run(...vals, mat).lastInsertRowid;
    if (!req.body.creerComptes) return; // par défaut : l'agent crée lui-même son compte avec son matricule
    const email = `${slug(nom)}.${mat.replace(/\D/g, '') || id}@pilotform.ma`; const mdp = crypto.randomBytes(6).toString('base64url');
    db.prepare("INSERT INTO users (email, password_hash, nom, role, participant_id, fonction) VALUES (?,?,?,'participant',?,'Participant')").run(email, bcrypt.hashSync(mdp, 10), nom, id);
    out.push({ matricule: mat, email, motDePasseInitial: mdp });
  }))();
  audit(req.user.id, 'import_participants', null, `${out.length} créé(s)`); res.json({ ok: true, comptesCrees: out, erreurs });
});
// Catalogue : code;intitule;domaine;public;duree_jours;capacite;objectif_annuel (un code existant est mis à jour)
router.post('/formations', body, (req, res) => {
  const { synchroniserSessions } = require('../services/catalogue');
  let ajoutees = 0, misesAJour = 0, sessionsCreees = 0; const erreurs = [];
  const nb = (v, d) => { const n = parseFloat(String(v).replace(',', '.')); return n > 0 ? n : d; };
  db.transaction(() => lignes(req.body.csv).forEach((c, i) => {
    const [code, intitule, domaine, pub, duree, cap, obj] = c; const k = String(code || '').toUpperCase();
    if (!k || !intitule) return erreurs.push(`Ligne ${i + 1} ignorée (code et intitulé obligatoires)`);
    const ex = db.prepare('SELECT id FROM formations WHERE code = ?').get(k); let id;
    if (ex) { id = ex.id; db.prepare('UPDATE formations SET intitule = ?, domaine = COALESCE(?, domaine), public = COALESCE(?, public), duree = ?, capacite = ? WHERE id = ?').run(intitule, domaine || null, pub || null, nb(duree, 1), Math.round(nb(cap, 12)), id); misesAJour++; }
    else { id = db.prepare("INSERT INTO formations (code, intitule, domaine, public, nature, duree, capacite) VALUES (?,?,?,?,'Professionnalisation',?,?)").run(k, intitule, domaine || 'Autre', pub || 'TEN', nb(duree, 1), Math.round(nb(cap, 12))).lastInsertRowid; ajoutees++; }
    const o = parseInt(obj, 10); if (!Number.isNaN(o) && o >= 0) sessionsCreees += Math.max(0, synchroniserSessions(id, o));
  }))();
  audit(req.user.id, 'import_formations', null, `${ajoutees} ajoutée(s), ${misesAJour} mise(s) à jour`); res.json({ ok: true, ajoutees, misesAJour, sessionsCreees, erreurs });
});
// Formateurs : nom;email;lieu(IFF|RAB|CAS|EXT);specialites (Matériel|Sécurité, séparées par |)
// Les spécialités alimentent la planification automatique. Mot de passe initial affiché une seule fois.
router.post('/formateurs', body, (req, res) => {
  const out = []; const erreurs = [];
  db.transaction(() => lignes(req.body.csv).forEach((c, i) => {
    const [nom, email, lieu, spec] = c; const mail = String(email || '').toLowerCase();
    const reg = db.prepare('SELECT id FROM regions WHERE id = ? OR nom = ?').get(lieu, lieu);
    if (!nom || !/^\S+@\S+\.\S+$/.test(mail) || !reg) return erreurs.push(`Ligne ${i + 1} ignorée (nom, e-mail ou lieu invalide)`);
    const specs = JSON.stringify(String(spec || '').split('|').map((x) => x.trim()).filter(Boolean));
    const ex = db.prepare("SELECT id FROM users WHERE email = ? AND role = 'formateur'").get(mail);
    if (ex) { db.prepare('UPDATE users SET nom = ?, region_id = ?, specialites = ? WHERE id = ?').run(nom, reg.id, specs, ex.id); return; }
    const mdp = crypto.randomBytes(6).toString('base64url');
    try { db.prepare("INSERT INTO users (email, password_hash, nom, role, region_id, fonction, specialites) VALUES (?,?,?,'formateur',?,'Formateur',?)").run(mail, bcrypt.hashSync(mdp, 10), nom, reg.id, specs); out.push({ nom, email: mail, motDePasseInitial: mdp }); }
    catch (e) { erreurs.push(`Ligne ${i + 1} ignorée (e-mail déjà utilisé)`); }
  }))();
  audit(req.user.id, 'import_formateurs', null, `${out.length} créé(s)`); res.json({ ok: true, comptesCrees: out, erreurs });
});
// Historique des formations suivies : matricule;code_formation;date;resultat(admis|non_admis)
router.post('/historique', body, (req, res) => {
  let n = 0; const erreurs = [];
  db.transaction(() => lignes(req.body.csv).forEach((c, i) => {
    const [mat, code, date, res_] = c; const r = String(res_ || 'admis').toLowerCase().replace(/[ -]/g, '_');
    const p = db.prepare('SELECT id FROM participants WHERE matricule = ?').get(mat); const f = db.prepare('SELECT code FROM formations WHERE code = ?').get(code);
    if (!p || !f || !['admis', 'non_admis'].includes(r)) return erreurs.push(`Ligne ${i + 1} ignorée (matricule, code ou résultat inconnu)`);
    db.prepare("INSERT INTO historique (participant_id, formation_code, date, resultat, source) VALUES (?,?,?,?,'import')").run(p.id, f.code, date || null, r); n++;
  }))();
  audit(req.user.id, 'import_historique', null, `${n} ligne(s)`); res.json({ ok: true, importees: n, erreurs });
});
module.exports = router;