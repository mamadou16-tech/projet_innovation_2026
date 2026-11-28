const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { secret, prod } = require('../config');

// 10 tentatives par 15 minutes et par adresse IP
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: parseInt(process.env.LOGIN_MAX, 10) || 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de tentatives. Réessayez plus tard.' } });
const DUMMY = bcrypt.hashSync('mot-de-passe-factice', 10); // temps de réponse identique si le compte n'existe pas

router.post('/login', limiter, validate(z.object({
  email: z.string().email().max(120), password: z.string().min(1).max(200), role: z.enum(['central', 'regional', 'formateur', 'participant'])
})), (req, res) => {
  const { email, password, role } = req.body;
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
  const ok = bcrypt.compareSync(password, u ? u.password_hash : DUMMY);
  if (u && ok && u.role === role && u.statut !== 'actif') return res.status(403).json({ error: u.statut === 'en_attente' ? 'Votre compte est en attente d’approbation par votre responsable.' : 'Votre inscription a été refusée. Contactez votre responsable.' });
  if (!u || !ok || u.role !== role) {
    audit(u && u.id, 'login_echec', email, `profil demandé : ${role}`);
    return res.status(401).json({ error: 'Identifiant ou mot de passe incorrect pour ce profil.' });
  }
  const token = jwt.sign({ sub: u.id }, secret, { expiresIn: '8h' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'strict', secure: prod, maxAge: 8 * 3600 * 1000 });
  audit(u.id, 'login', email);
  res.json({ id: u.id, nom: u.nom, role: u.role, regionId: u.region_id, participantId: u.participant_id, doitChangerMdp: !!u.doit_changer_mdp });
});

// ---- Inscription : libre pour les PARTICIPANTS seulement (compte à approuver) ; tous les autres profils : sur invitation
const crypto = require('crypto');
const { notifier, parRole } = require('../services/notify');
const signupLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: parseInt(process.env.LOGIN_MAX, 10) || 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de tentatives. Réessayez plus tard.' } });
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const pOuvert = () => process.env.INSCRIPTION_PARTICIPANTS !== '0';
const mdp = z.string().min(10, 'Le mot de passe doit comporter au moins 10 caractères.').max(200);
const ouvrirSession = (res, id) => res.cookie('token', jwt.sign({ sub: id }, secret, { expiresIn: '8h' }), { httpOnly: true, sameSite: 'strict', secure: prod, maxAge: 8 * 3600 * 1000 });
router.get('/config', (req, res) => res.json({ inscriptionParticipants: pOuvert(), regions: db.prepare('SELECT id, nom FROM regions ORDER BY nom').all() }));

router.post('/inscription', signupLimiter, validate(z.object({ nom: z.string().min(2).max(80), email: z.string().email().max(120), password: mdp, matricule: z.string().min(1).max(30) })), (req, res) => {
  const b = req.body;
  if (!pOuvert()) return res.status(403).json({ error: 'Les inscriptions de participants sont fermées. Contactez votre responsable.' });
  const email = b.email.toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'Cette adresse e-mail a déjà un compte.' });
  let p = db.prepare('SELECT id FROM participants WHERE matricule = ?').get(b.matricule);
  if (p && db.prepare('SELECT id FROM users WHERE participant_id = ?').get(p.id)) return res.status(409).json({ error: 'Ce matricule a déjà un compte.' });
  if (!p) {
    if (process.env.INSCRIPTION_MATRICULE_LIBRE !== '1') return res.status(400).json({ error: 'Matricule inconnu. Il doit figurer dans la liste des agents chargée par l’administrateur : vérifiez-le ou contactez votre responsable.' });
    p = { id: db.prepare("INSERT INTO participants (matricule, nom, poste, categorie, diplome_niveau, experience_mois) VALUES (?,?,'Technicien','TEN',2,0)").run(b.matricule, b.nom).lastInsertRowid };
  }
  const statut = process.env.APPROBATION_AUTO === '1' ? 'actif' : 'en_attente';
  const id = db.prepare("INSERT INTO users (email, password_hash, nom, role, participant_id, fonction, statut) VALUES (?,?,?,'participant',?,'Participant',?)").run(email, bcrypt.hashSync(b.password, 10), b.nom, p.id, statut).lastInsertRowid;
  audit(id, 'inscription_participant', email, statut);
  if (statut === 'actif') { ouvrirSession(res, id); return res.status(201).json({ statut }); }
  notifier([...parRole('central'), ...parRole('regional')], `Nouveau compte participant à approuver : ${b.nom} (${b.matricule}).`);
  res.status(201).json({ statut });
});
router.post('/inscription/invitation', signupLimiter, validate(z.object({ code: z.string().min(1).max(100), nom: z.string().min(2).max(80), email: z.string().email().max(120), password: mdp })), (req, res) => {
  const b = req.body; const email = b.email.toLowerCase();
  const inv = db.prepare('SELECT * FROM invitations WHERE code_hash = ?').get(sha(b.code.trim()));
  if (!inv || inv.utilise_le || inv.expire_le < new Date().toISOString()) { audit(null, 'invitation_refusee', email); return res.status(403).json({ error: 'Invitation invalide, déjà utilisée ou expirée.' }); }
  if (inv.email && inv.email.toLowerCase() !== email) return res.status(403).json({ error: 'Cette invitation est réservée à une autre adresse e-mail.' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'Cette adresse e-mail a déjà un compte.' });
  const fonction = { central: 'Administrateur central', regional: 'Administrateur régional', formateur: 'Formateur' }[inv.role];
  let id;
  db.transaction(() => {
    id = db.prepare('INSERT INTO users (email, password_hash, nom, role, region_id, fonction) VALUES (?,?,?,?,?,?)').run(email, bcrypt.hashSync(b.password, 10), b.nom, inv.role, inv.region_id, fonction).lastInsertRowid;
    db.prepare('UPDATE invitations SET utilise_le = ?, utilise_par = ? WHERE id = ?').run(new Date().toISOString(), id, inv.id);
  })();
  ouvrirSession(res, id); audit(id, 'inscription_invitation', email, `profil ${inv.role}`); res.status(201).json({ id, nom: b.nom, role: inv.role });
});
router.post('/mot-de-passe', requireAuth, validate(z.object({ actuel: z.string().min(1).max(200), nouveau: mdp })), (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(req.body.actuel, u.password_hash)) return res.status(401).json({ error: 'Le mot de passe actuel est incorrect.' });
  if (req.body.actuel === req.body.nouveau) return res.status(400).json({ error: 'Choisissez un mot de passe différent.' });
  db.prepare('UPDATE users SET password_hash = ?, doit_changer_mdp = 0 WHERE id = ?').run(bcrypt.hashSync(req.body.nouveau, 10), u.id);
  audit(u.id, 'mot_de_passe_change'); res.json({ ok: true });
});

router.post('/logout', requireAuth, (req, res) => { audit(req.user.id, 'logout'); res.clearCookie('token'); res.json({ ok: true }); });
router.get('/me', requireAuth, (req, res) => res.json(req.user));

module.exports = router;