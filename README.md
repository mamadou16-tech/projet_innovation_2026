# PilotForm : plateforme de pilotage du plan de formation

```
pilotform/
├── frontend/        le site, branché sur le serveur (version à remettre)
├── frontend-demo/   copie autonome avec données fictives : s'ouvre par double-clic sur index.html (démonstration, secours)
├── backend/         le serveur sécurisé (Node.js, Express, SQLite)
│   ├── src/         server.js, db.js, seed.js, seed-prod.js, routes/, middleware/, services/
│   ├── data/        formations.json (catalogue réel), jours_feries.json, base pilotform.db (créée au lancement)
│   ├── uploads/     supports de cours (jamais publics)
│   └── test/        tests automatiques (serveur et recette du site)
├── docs/            MISE_EN_LIGNE.md : hébergement, phase de test avec invités, remise à l'entreprise
└── .gitignore
```

## État d'avancement
Le serveur et le site sont complets : les quatre profils disposent de toutes leurs actions (planification manuelle et automatique, décision des reports, inscriptions avec vérification des prérequis, supports de cours consultables en ligne, résultats d'évaluation, demandes de report à deux niveaux, chargement des listes, export du plan). Le scénario de test à dérouler avec l'entreprise est dans **docs/RECETTE.md**.

## Lancer le projet (VS Code, Windows)
1. Installer **Node.js 22.13 ou plus récent** (nodejs.org ; les versions 22, 24 et 26 conviennent). Aucun outil de compilation (Visual Studio) n'est nécessaire. Placer le dossier hors du Bureau et de OneDrive (par exemple `C:\pilotform`), ouvrir ce dossier dans VS Code, puis le terminal.
2. `cd backend` puis `npm install`
3. `copy .env.example .env`, puis renseigner dans `.env` : `JWT_SECRET` (clé aléatoire : `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`), et pour une base propre `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
4. Initialiser la base : `npm run seed:prod -- --oui` (base propre, un seul administrateur) **ou** `npm run seed` (démonstration avec comptes fictifs).
5. `npm start`, puis ouvrir http://localhost:3000
6. `npm test` lance les tests (serveur et recette du site).

Pour mettre le site en ligne et le faire tester par des invités, voir **docs/MISE_EN_LIGNE.md**.

## Comptes de démonstration (créés par `npm run seed`)

| Profil | E-mail | Mot de passe |
|---|---|---|
| Administrateur central | leila.amrani@pilotform.ma | Central2026! |
| Administrateur régional (IF&DC Casa) | rachid.mansouri@pilotform.ma | Regional2026! |
| Formateur (IF&DC Casa) | youssef.benali@pilotform.ma | Formateur2026! |
| Participant | amine.ouazzani.2100@pilotform.ma | Participant2026! |

Changez ces mots de passe dans `.env` (variables `SEED_PASSWORD_*`) avant tout usage réel.

## Règles métier

- **Planification** : seul l'administrateur central planifie les sessions (date, formateur, lieu) et décide des reports et annulations.
- **Inscription** : l'administrateur régional inscrit les participants de son lieu ; le serveur refuse tout participant qui ne remplit pas les prérequis.
- **Progression** : chaque formation exige les précédentes (ex. IFF MA 01, puis MA 03, puis MA 06). Le plus bas niveau est ouvert d'emblée aux techniciens (diplôme présumé, **aucun justificatif demandé**). Un cours est « réussi » quand le formateur saisit le résultat « admis » ; le suivant s'ouvre alors.
- **Formateur** : signale sa disponibilité, dépose ses supports de cours (PDF), saisit après évaluation les résultats (admis / non admis, remarque par participant) et son bilan du cours.
- **Participant** : consulte en ligne les supports des sessions où il est inscrit (sans bouton de téléchargement), voit son parcours (cours suivis, ouverts, verrouillés), donne son avis et ses suggestions, et peut demander un report.
- **Demandes de report ou d'annulation** :
  - demande d'un **participant** : l'administrateur régional la traite (il valide ou refuse, et propose la date, car un report est toujours soumis à une date), puis l'administrateur central décide ;
  - demande d'un **formateur** : elle va directement à l'administrateur central, qui planifie les sessions. Le régional n'a rien à valider ;
  - un report accepté replanifie la session à la date retenue ; le participant n'est jamais retiré de la session.
- **Planification automatique** (central) : le planificateur propose une date et un formateur pour chaque session non planifiée, sans conflit, hors week-ends et jours fériés, dans le lieu de la session, en répartissant la charge. Il **propose** : le central valide, puis le formateur confirme sa disponibilité. Il ne connaît pas les agendas : les formateurs déclarent leurs **indisponibilités connues** (congés, missions), le reste est considéré libre.
- **Dates alternatives** : pour chaque demande de report, la plateforme classe les 3 meilleures nouvelles dates (formateur libre ou remplaçant, aucun conflit pour les participants, délai court).
- **Aide à la décision** : confirmations des participants et du formateur, conflits, recommandation, formateurs remplaçants libres ; le central accepte, refuse ou maintient avec un autre formateur ; les personnes concernées sont notifiées dans l'application (pas d'e-mail).
- **Jours fériés** : base locale (`backend/data/jours_feries.json`, fêtes fixes exactes dont Yennayer) + **synchronisation quotidienne avec un calendrier en ligne** (variables `FERIES_SOURCE`, `FERIES_ICS_URL` ou `CALENDARIFIC_KEY` dans `.env`) + **correction manuelle** par l'administrateur central (jour exceptionnel annoncé par le gouvernement, date religieuse confirmée). Une saisie manuelle n'est jamais écrasée par la synchronisation. Les fêtes religieuses sont prévisionnelles tant qu'elles ne sont pas confirmées.
- **Formateurs et spécialités** : à charger par fichier CSV (`POST /api/imports/formateurs` : `nom;email;lieu;specialites`). Tant que les spécialités ne sont pas renseignées, la planification automatique ne filtre pas par domaine.
- **Confirmations de report** : les participants inscrits (et le formateur) confirment ou non la nouvelle date depuis leur espace. Recommandation : date gardée si au moins 70 % confirment et si le formateur est libre ; en dessous de 50 %, recherche d'un formateur remplaçant (sinon autre date) ; si plus de la moitié n'a pas répondu, attendre. La décision finale revient à l'administrateur central.
- **Historique** : importé par fichier CSV (`POST /api/imports/historique`) ; il alimente les prérequis.

## API (tout est sous /api, session par cookie sécurisé)

| Route | Profils | Rôle |
|---|---|---|
| POST /auth/login, /auth/logout, GET /auth/me | tous | Connexion (e-mail, mot de passe, profil) |
| POST /auth/inscription | public (participants) | Inscription avec matricule ; compte en attente d'approbation ; le rôle n'est jamais choisi par l'utilisateur |
| POST /auth/inscription/invitation | public (sur invitation) | Création d'un compte formateur, régional ou central avec un code à usage unique |
| POST /auth/mot-de-passe | tous | Changer son mot de passe (obligatoire après une réinitialisation) |
| POST, GET, DELETE /invitations | central | Générer, lister, révoquer les invitations |
| GET, POST /comptes/en-attente, /comptes/:id/approuver, /refuser | régional, central | Approuver ou refuser les comptes participants |
| GET /comptes, POST /comptes/:id/reinitialiser-mdp | central | Liste des comptes ; mot de passe temporaire |
| GET /formations | tous | Catalogue (avec prérequis) |
| POST, PUT, DELETE /formations | central | Ajout, modification, archivage |
| GET /sessions, /sessions/:id | tous, filtré par le serveur | Central : tout. Régional : son lieu. Formateur : ses sessions. Participant : ses inscriptions |
| POST /sessions, PUT /sessions/:id | central | Planifier, affecter un formateur, replanifier |
| POST /sessions/:id/reponse, /declaration | formateur | Disponibilité, déclaration de réalisation |
| POST /sessions/:id/validation | régional | Valider la réalisation |
| GET, POST, DELETE /sessions/:id/inscriptions | régional | Inscrire (prérequis vérifiés) |
| POST, GET, DELETE /sessions/:id/supports | formateur (dépôt), tous les inscrits (lecture) | Supports PDF, affichage en ligne via /supports/:sid/voir |
| POST /sessions/:id/resultats, /resultats/csv | formateur | Résultats d'évaluation et bilan |
| POST, GET /sessions/:id/avis | participant (dépôt), formateur, régional, central (lecture) | Qualité du cours, suggestions (anonymes pour le formateur) |
| GET /me/sessions, /me/parcours, /me/historique | participant | Espace du participant |
| POST /planning/proposer, /planning/appliquer | central | Planification automatique (proposition puis application) |
| GET, POST, DELETE /indisponibilites | formateur (écriture), régional et central (lecture) | Périodes d'indisponibilité déclarées |
| POST, GET /demandes | participant, formateur, régional | Demandes de report ou d'annulation |
| GET /demandes/:id/aide | central, régional | Confirmations, recommandations, remplaçants, 3 dates alternatives |
| POST /demandes/:id/confirmation | participant, formateur | Confirmer sa disponibilité à la date proposée |
| GET /me/confirmations | participant | Confirmations demandées |
| GET, POST, DELETE /feries, POST /feries/synchroniser | tous (lecture), central (écriture) | Jours fériés : liste, ajout manuel, synchronisation |
| POST /imports/formateurs | central | Import des formateurs et de leurs spécialités |
| GET /notifications, POST /notifications/lues | tous | Notifications dans l'application |
| POST /demandes/:id/avis-regional | régional | Demandes des participants uniquement : valider (avec une date) ou refuser |
| POST /demandes/:id/decision | central | Accepter, refuser ou maintenir avec un autre formateur ; un report accepté replanifie la session |
| GET, PUT /participants, /participants/:id | régional, central | Dossiers (diplôme, expérience, habilitation) |
| GET /participants/:id/parcours, /historique | régional, central | Progression et historique |
| POST /imports/participants, /imports/historique | central | Import CSV (comptes participants créés automatiquement) |
| GET /kpis | tous, filtré | Indicateurs (heures, participants, JP, taux) |
| GET /audit | central | Journal : qui a fait quoi, quand |
| GET /export/plan.csv | central, régional | Plan de formation au format tableur (Excel) |

## Sécurité mise en place

- Mots de passe hachés (bcrypt). Jamais stockés en clair.
- Session dans un cookie `httpOnly`, `SameSite=Strict` (et `Secure` en production), valable 8 h.
- Le profil est relu en base à chaque requête : on ne peut pas se donner un autre rôle.
- Droits et périmètre vérifiés par le serveur. Un formateur ne reçoit que ses sessions, un régional que son lieu.
- Prérequis vérifiés côté serveur avant toute inscription.
- Limite de 10 tentatives de connexion par 15 minutes, validation de toutes les entrées (zod), requêtes SQL paramétrées.
- En-têtes de sécurité (helmet, CSP), justificatifs hors du dossier public, noms de fichiers aléatoires.
- Journal d'audit des actions sensibles.

## Ce qui reste à faire

1. **Brancher le site sur l'API, et créer les écrans du dépôt de supports, de la saisie des résultats, de la demande de report du participant et de la décision du central.** (Le profil participant est visible sur le site : mes formations, mon parcours, avis ; les autres écrans y sont encore en données locales.) Le dossier `frontend` fonctionne encore avec ses données locales dans le navigateur : la sécurité réelle s'applique dès que ses écrans appellent l'API (`fetch('/api/...')`) à la place de `PF.load` et `PF.save`. C'est l'étape suivante.
2. **Mise en production** : HTTPS obligatoire, `NODE_ENV=production`, `JWT_SECRET` fort, sauvegardes de la base et des justificatifs, remplacement des comptes de démonstration par les vrais.
3. **Données réelles** : liste des agents, effectifs prévus par catégorie, dates et formateurs des sessions (absents des fichiers Excel reçus).
4. Notifications par e-mail : non prévues pour l'instant.