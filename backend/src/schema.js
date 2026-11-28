// Schéma de la base. « npm run seed » supprime puis recrée toutes les tables.
module.exports = (db) => db.exec(`
CREATE TABLE IF NOT EXISTS regions (id TEXT PRIMARY KEY, nom TEXT NOT NULL, centre TEXT);
CREATE TABLE IF NOT EXISTS participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT, matricule TEXT NOT NULL UNIQUE, nom TEXT NOT NULL, poste TEXT, categorie TEXT,
  diplome_niveau INTEGER, diplome_filiere TEXT, experience_mois INTEGER NOT NULL DEFAULT 0,
  habilitation INTEGER NOT NULL DEFAULT 0, acuite_visuelle INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, nom TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('central','regional','formateur','participant')),
  region_id TEXT REFERENCES regions(id), participant_id INTEGER REFERENCES participants(id), fonction TEXT, specialites TEXT NOT NULL DEFAULT '[]',
  statut TEXT NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif','en_attente','refuse')), doit_changer_mdp INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS formations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, intitule TEXT NOT NULL, domaine TEXT, sous_domaine TEXT,
  nature TEXT, public TEXT, duree REAL NOT NULL, capacite INTEGER NOT NULL DEFAULT 12, actif INTEGER NOT NULL DEFAULT 1,
  prerequis TEXT NOT NULL DEFAULT '[]', source_iff INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, formation_id INTEGER NOT NULL REFERENCES formations(id),
  region_id TEXT NOT NULL REFERENCES regions(id), formateur_id INTEGER REFERENCES users(id),
  date_debut TEXT, date_fin TEXT, lieu TEXT,
  statut TEXT NOT NULL DEFAULT 'non_planifiee' CHECK (statut IN ('non_planifiee','planifiee','a_valider','realisee','non_realisee','annulee')),
  inscrits INTEGER NOT NULL DEFAULT 0, presents INTEGER, nb_reports INTEGER NOT NULL DEFAULT 0,
  reponse_formateur TEXT NOT NULL DEFAULT 'en_attente' CHECK (reponse_formateur IN ('en_attente','disponible','indisponible')),
  motif_formateur TEXT, bilan_formateur TEXT);
CREATE TABLE IF NOT EXISTS inscriptions (
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, participant_id INTEGER NOT NULL REFERENCES participants(id),
  statut TEXT NOT NULL, date TEXT NOT NULL, resultat TEXT CHECK (resultat IN ('admis','non_admis')), remarque_formateur TEXT,
  PRIMARY KEY (session_id, participant_id));
CREATE TABLE IF NOT EXISTS historique (
  id INTEGER PRIMARY KEY AUTOINCREMENT, participant_id INTEGER NOT NULL REFERENCES participants(id), formation_code TEXT NOT NULL,
  date TEXT, resultat TEXT NOT NULL CHECK (resultat IN ('admis','non_admis')), source TEXT NOT NULL, session_id INTEGER);
CREATE TABLE IF NOT EXISTS supports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, titre TEXT NOT NULL,
  fichier TEXT NOT NULL, nom_original TEXT, taille INTEGER, user_id INTEGER, date TEXT);
CREATE TABLE IF NOT EXISTS avis (
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, participant_id INTEGER NOT NULL REFERENCES participants(id),
  note INTEGER NOT NULL, remarque TEXT, suggestion TEXT, date TEXT NOT NULL, PRIMARY KEY (session_id, participant_id));
CREATE TABLE IF NOT EXISTS demandes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL REFERENCES sessions(id), participant_id INTEGER REFERENCES participants(id),
  origine TEXT NOT NULL, user_id INTEGER NOT NULL, type TEXT NOT NULL CHECK (type IN ('report','annulation')), motif TEXT, precisions TEXT, nouvelle_date TEXT,
  statut TEXT NOT NULL CHECK (statut IN ('en_attente_regional','transmise_central','acceptee','refusee_regional','refusee_central')),
  commentaire_regional TEXT, commentaire_central TEXT, date_creation TEXT NOT NULL, date_regional TEXT, date_central TEXT, decision_type TEXT, decision_par INTEGER);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, user_id INTEGER, action TEXT NOT NULL, cible TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS indisponibilites (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), debut TEXT NOT NULL, fin TEXT NOT NULL, motif TEXT);
CREATE TABLE IF NOT EXISTS confirmations (
  demande_id INTEGER NOT NULL REFERENCES demandes(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id),
  reponse TEXT NOT NULL CHECK (reponse IN ('disponible','indisponible')), date TEXT NOT NULL, PRIMARY KEY (demande_id, user_id));
CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), texte TEXT NOT NULL, date TEXT NOT NULL, lu INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS jours_feries (date TEXT PRIMARY KEY, libelle TEXT, source TEXT NOT NULL CHECK (source IN ('local','api','manuel')), actif INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code_hash TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK (role IN ('central','regional','formateur')),
  region_id TEXT REFERENCES regions(id), email TEXT, cree_par INTEGER, cree_le TEXT NOT NULL, expire_le TEXT NOT NULL, utilise_le TEXT, utilise_par INTEGER);
CREATE INDEX IF NOT EXISTS idx_sessions_region ON sessions(region_id);
CREATE INDEX IF NOT EXISTS idx_hist_part ON historique(participant_id);
`);
