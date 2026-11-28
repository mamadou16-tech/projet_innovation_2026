// Remplit la base : lieux, catalogue (66 formations dont fiches IFF), sessions du plan, comptes et agents de DÉMONSTRATION.
// Attention : « npm run seed » EFFACE toutes les données existantes.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');
const formations = require('../data/formations.json');

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const slug = (nom) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim().split(/\s+/).slice(0, 2).join('.');

function seed() {
  const r = rng(20260115);
  const pw = (k, d) => process.env['SEED_PASSWORD_' + k] || d;
  const pwd = { central: pw('CENTRAL', 'Central2026!'), regional: pw('REGIONAL', 'Regional2026!'), formateur: pw('FORMATEUR', 'Formateur2026!'), participant: pw('PARTICIPANT', 'Participant2026!') };
  db.pragma('foreign_keys = OFF');
  ['audit', 'invitations', 'jours_feries', 'notifications', 'confirmations', 'indisponibilites', 'demandes', 'avis', 'supports', 'historique', 'inscriptions', 'sessions', 'formations', 'users', 'participants', 'regions'].forEach((t) => db.exec(`DROP TABLE IF EXISTS ${t}`));
  require('./schema')(db); db.pragma('foreign_keys = ON');
  db.transaction(() => {
    const reg = db.prepare('INSERT INTO regions (id, nom, centre) VALUES (?,?,?)');
    [['IFF', 'IFF', 'IFF'], ['RAB', 'IF&DC Rabat', 'IF&DC Rabat'], ['CAS', 'IF&DC Casa', 'IF&DC Casa'], ['EXT', 'Externe', 'Externe (intra et inter-entreprise)']].forEach((x) => reg.run(...x));

    const usr = db.prepare('INSERT INTO users (email, password_hash, nom, role, region_id, participant_id, fonction, specialites) VALUES (?,?,?,?,?,?,?,?)');
    const add = (email, nom, role, region, pid, fonction, spec) => usr.run(email, bcrypt.hashSync(pwd[role], 10), nom, role, region, pid || null, fonction, JSON.stringify(spec || []));
    add(`${slug('Leila Amrani')}@pilotform.ma`, 'Leila Amrani', 'central', null, null, 'Responsable du plan de formation');
    [['Rachid Mansouri', 'CAS'], ['Hind Bouzidi', 'RAB'], ['Adil Sqalli', 'IFF'], ['Meryem Haddaoui', 'EXT']].forEach(([n, g]) => add(`${slug(n)}@pilotform.ma`, n, 'regional', g, null, 'Administrateur formation régional'));
    [['Youssef Benali', 'CAS'], ['Salma El Idrissi', 'CAS'], ['Karim Tazi', 'RAB'], ['Nadia Alaoui', 'RAB'], ['Hamza Bennani', 'IFF'], ['Imane Chraibi', 'IFF'], ['Cabinet Atlas Formation', 'EXT'], ['Cabinet Rail Expertise', 'EXT']]
      .forEach(([n, g]) => add(`${slug(n)}@pilotform.ma`, n, 'formateur', g, null, 'Formateur', ['Matériel', 'Sécurité']));

    const fi = db.prepare('INSERT INTO formations (code,intitule,domaine,sous_domaine,nature,public,duree,capacite,actif,prerequis,source_iff) VALUES (?,?,?,?,?,?,?,?,1,?,?)');
    const si = db.prepare("INSERT INTO sessions (formation_id, region_id, statut) VALUES (?,?, 'non_planifiee')");
    formations.forEach((f) => {
      const id = fi.run(f.code, f.intitule, f.domaine, f.sousDomaine, f.nature, f.public, f.duree, f.capacite, JSON.stringify(f.prerequis || []), f.sourceIff ? 1 : 0).lastInsertRowid;
      (f.lieux || []).forEach((l) => si.run(id, l));
    });

    // Agents fictifs (à remplacer par la liste réelle du PM, voir POST /api/imports/participants)
    const PRE = ['Amine', 'Sara', 'Omar', 'Lina', 'Mehdi', 'Aya', 'Anas', 'Khadija', 'Ilyas', 'Zineb', 'Reda', 'Hajar', 'Yassine', 'Meriem', 'Soufiane', 'Chaimae', 'Badr', 'Ghita', 'Walid', 'Houda'];
    const NOM = ['Berrada', 'Lahlou', 'Ouazzani', 'Kettani', 'Naciri', 'Fassi', 'Sebti', 'Amine', 'Jabri', 'Rifai', 'Zniber', 'Belkadi'];
    const POSTES = [['Technicien en maintenance matériel', 'TEN'], ['Technicien de maintenance mécanique', 'TEN'], ['Technicien de maintenance électrique', 'TEN'], ['Technicien frein', 'TEN'], ['Visiteur matériel', 'TEN'], ['Technicien en maintenance matériel', 'TEN'], ['Responsable d’unité de production', 'Cadres'], ['Chef d’équipe maintenance', 'Encadrants']];
    const FIL = ['Génie mécanique', 'Génie industriel', 'Génie électrique', 'Systèmes automatisés'];
    const CH = [['IFF MA 01', 'IFF MA 03', 'IFF MA 06'], ['IFF MA 21', 'IFF MA 22', 'IFF MA 23'], ['MA.MELEC.01', 'MA.MELEC.02', 'MA.MELEC.09'], ['MA.MMEC.01', 'MA.MMEC.02', 'MA.MMEC.03'], ['MA.MCONF.01', 'MA.MCONF.02'], ['MA.MTH.01', 'MA.MTH.02']];
    const pi = db.prepare('INSERT INTO participants (matricule,nom,poste,categorie,diplome_niveau,diplome_filiere,experience_mois,habilitation,acuite_visuelle) VALUES (?,?,?,?,?,?,?,?,?)');
    const hi = db.prepare("INSERT INTO historique (participant_id, formation_code, date, resultat, source) VALUES (?,?,?,'admis','import')");
    const known = new Set(formations.map((f) => f.code));
    for (let i = 0; i < 40; i++) {
      const po = POSTES[Math.floor(r() * POSTES.length)]; const tech = po[1] === 'TEN';
      const nom = `${PRE[i % PRE.length]} ${NOM[(i * 5 + 2) % NOM.length]}`; const mat = 'PM-' + (2100 + i * 7);
      const pid = pi.run(mat, nom, po[0], po[1], tech ? 2 : [3, 5][Math.floor(r() * 2)], FIL[Math.floor(r() * FIL.length)], Math.floor(r() * 60), r() < 0.6 ? 1 : 0, r() < 0.95 ? 1 : 0).lastInsertRowid;
      CH.forEach((ch) => { for (const c of ch) { if (known.has(c) && r() < 0.5) hi.run(pid, c, `202${3 + Math.floor(r() * 3)}-0${1 + Math.floor(r() * 9)}-15`); else break; } });
      add(`${slug(nom)}.${mat.replace(/\D/g, '')}@pilotform.ma`, nom, 'participant', null, pid, 'Participant');
    }
  })();
  require('./services/feries').charger();
  return { formations: formations.length, sessions: db.prepare('SELECT COUNT(*) n FROM sessions').get().n, participants: db.prepare('SELECT COUNT(*) n FROM participants').get().n };
}
module.exports = seed;
if (require.main === module) { console.log('Base initialisée :', seed()); }
