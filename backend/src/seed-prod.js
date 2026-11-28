// Initialisation « ENTREPRISE » : SUPPRIME TOUTES LES DONNÉES (comptes de test, sessions, fichiers déposés) puis recrée uniquement
// les lieux, le catalogue réel (formations et sessions du plan, non planifiées) et UN compte administrateur central.
// Usage : npm run seed:prod -- --oui     (ADMIN_EMAIL et ADMIN_PASSWORD dans .env, sinon un mot de passe est généré et affiché une fois)
const crypto = require('crypto'), fs = require('fs'), path = require('path'), bcrypt = require('bcryptjs');
const envPath = path.resolve(__dirname, '..', '.env');
const lu = require('dotenv').config({ path: envPath });
if (!process.argv.includes('--oui')) { console.error('Opération destructive : relancez avec « -- --oui » pour confirmer la suppression de toutes les données.'); process.exit(1); }
const nettoyer = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').trim();
const email = nettoyer(process.env.ADMIN_EMAIL).toLowerCase(); const mdp = nettoyer(process.env.ADMIN_PASSWORD) || crypto.randomBytes(9).toString('base64url');
if (!/^\S+@\S+\.\S+$/.test(email)) {
  console.error(`ADMIN_EMAIL manquant ou invalide.\n  Fichier .env cherché : ${envPath}\n  Fichier trouvé : ${fs.existsSync(envPath) ? 'oui' : 'NON (créez-le avec : Copy-Item .env.example .env)'}\n  Variables lues dans ce fichier : ${lu.parsed ? Object.keys(lu.parsed).length : 0}\n  Valeur lue pour ADMIN_EMAIL : « ${process.env.ADMIN_EMAIL || ''} »\n  Conseil : enregistrez .env en UTF-8, avec une ligne  ADMIN_EMAIL=votre@adresse.ma`);
  process.exit(1);
}
if (mdp.length < 10) { console.error(`ADMIN_PASSWORD : 10 caractères minimum (lu : ${mdp.length} caractères). Choisissez un mot de passe plus long.`); process.exit(1); }
const db = require('./db'); const formations = require('../data/formations.json');
db.pragma('foreign_keys = OFF');
['audit', 'invitations', 'jours_feries', 'notifications', 'confirmations', 'indisponibilites', 'demandes', 'avis', 'supports', 'historique', 'inscriptions', 'sessions', 'formations', 'users', 'participants', 'regions'].forEach((t) => db.exec(`DROP TABLE IF EXISTS ${t}`));
require('./schema')(db); db.pragma('foreign_keys = ON');
const up = path.resolve(__dirname, '..', 'uploads', 'supports'); if (fs.existsSync(up)) fs.readdirSync(up).forEach((f) => fs.rmSync(path.join(up, f), { force: true }));
db.transaction(() => {
  const reg = db.prepare('INSERT INTO regions (id, nom, centre) VALUES (?,?,?)');
  [['IFF', 'IFF', 'IFF'], ['RAB', 'IF&DC Rabat', 'IF&DC Rabat'], ['CAS', 'IF&DC Casa', 'IF&DC Casa'], ['EXT', 'Externe', 'Externe (intra et inter-entreprise)']].forEach((x) => reg.run(...x));
  const fi = db.prepare('INSERT INTO formations (code,intitule,domaine,sous_domaine,nature,public,duree,capacite,actif,prerequis,source_iff) VALUES (?,?,?,?,?,?,?,?,1,?,?)');
  const si = db.prepare("INSERT INTO sessions (formation_id, region_id, statut) VALUES (?,?, 'non_planifiee')");
  formations.forEach((f) => { const id = fi.run(f.code, f.intitule, f.domaine, f.sousDomaine, f.nature, f.public, f.duree, f.capacite, JSON.stringify(f.prerequis || []), f.sourceIff ? 1 : 0).lastInsertRowid; (f.lieux || []).forEach((l) => si.run(id, l)); });
  db.prepare("INSERT INTO users (email, password_hash, nom, role, fonction) VALUES (?,?,?,'central','Administrateur central')").run(email, bcrypt.hashSync(mdp, 10), nettoyer(process.env.ADMIN_NOM) || 'Administrateur central');
})();
require('./services/feries').charger();
console.log(`Base entreprise initialisée.\nCompte administrateur central : ${email}\nMot de passe : ${mdp}\n(Notez-le : il n'est affiché qu'une fois. Changez-le ensuite.)`);