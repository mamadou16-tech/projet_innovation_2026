# Mise en ligne et phase de test avec des invités

Ce guide explique comment mettre PilotForm sur Internet, le faire tester par des amis ou des collègues, puis **tout effacer** avant de le remettre à l'entreprise.

## 1. Choisir où héberger
Il faut un serveur Node.js (**version 22.13 ou plus récente**, la base SQLite est intégrée à Node) avec **HTTPS** et un **stockage qui ne s'efface pas** (la base `pilotform.db` et le dossier `uploads/` sont des fichiers).

| Option | Avantage | Attention |
|---|---|---|
| Serveur de l'entreprise ou de l'école | Données restent chez vous | Demander à l'équipe informatique : Node.js, HTTPS, sauvegardes |
| Serveur loué (VPS) | Le plus simple pour garder des fichiers | Vous installez et surveillez le serveur |
| Plateformes (Render, Railway, Fly.io) | Mise en ligne rapide, HTTPS inclus | **Disque persistant obligatoire** : sans lui, les données disparaissent à chaque redémarrage (offre gratuite de Render comprise) |

Je n'ai pas pu tester sur une plateforme précise : suivez la documentation de celle que vous choisissez avec les réglages ci-dessous.

## 2. Réglages de l'hébergeur
- **Commande d'installation** : `cd backend && npm install`
- **Commande de démarrage** : `cd backend && npm start`
- **Variables d'environnement** (jamais dans GitHub) :

| Variable | Valeur |
|---|---|
| `NODE_ENV` | `production` |
| `JWT_SECRET` | une longue clé aléatoire (48 octets). Générer : `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `DB_PATH` | un chemin sur le **disque persistant** (par exemple `/data/pilotform.db`) |
| `ADMIN_EMAIL`, `ADMIN_NOM`, `ADMIN_PASSWORD` | votre compte administrateur central (mot de passe de 10 caractères minimum) |
| `INSCRIPTION_PARTICIPANTS` | `1` : les participants peuvent créer leur compte ; `0` : fermé |
| `INSCRIPTION_MATRICULE_LIBRE` | `1` pendant les tests (un matricule inconnu est accepté) ; `0` en production (seuls les matricules importés peuvent s'inscrire) |
| `APPROBATION_AUTO` | `0` (recommandé) : un responsable approuve chaque compte participant ; `1` : accès immédiat |
| `FERIES_SOURCE` | `aucune`, `ics` (avec `FERIES_ICS_URL`) ou `calendarific` (avec `CALENDARIFIC_KEY`) |

Le dossier `backend/uploads/` doit aussi être sur le disque persistant (supports de cours).

## 3. Initialiser la base
Dans le terminal de l'hébergeur (ou en local avant le téléversement) :
- **Base propre** (recommandé, même pour les tests) : `npm run seed:prod -- --oui`
  Crée les lieux, le catalogue réel, les sessions du plan (non planifiées) et **un seul compte** : votre administrateur central.
- **Base de démonstration** (agents, formateurs, dates fictifs) : `npm run seed`. À éviter si le site est public.

## 4. Comment les personnes obtiennent un compte
Le principe des plateformes professionnelles : **on ne choisit jamais son profil à l'inscription**.

| Profil | Comment créer le compte |
|---|---|
| **Participant** | Il clique sur « Participant », puis « Créer mon compte », et saisit son nom, son e-mail, son **matricule** et un mot de passe. Le compte est **en attente** : un administrateur régional ou central l'approuve dans l'écran **Comptes**. |
| **Formateur, administrateur régional, administrateur central** | **Sur invitation uniquement.** L'administrateur central ouvre l'écran **Comptes**, choisit le profil et le lieu, puis clique sur « Générer l'invitation ». Un **code à usage unique** s'affiche (une seule fois) ; il est valable 7 jours et peut être réservé à une adresse e-mail. La personne clique sur son profil, puis « J'ai une invitation », et saisit le code. |

Le profil et le lieu viennent de l'invitation : personne ne peut s'attribuer un rôle d'administration.

**Mot de passe oublié** : l'administrateur central ouvre **Comptes** et clique sur « Réinitialiser le mot de passe ». Un mot de passe temporaire s'affiche une fois ; la personne doit le changer à sa prochaine connexion.

## 5. Faire tester des invités, puis tout effacer avant la remise
**Pendant les tests**
1. Mettez `INSCRIPTION_MATRICULE_LIBRE=1`.
2. Pour chaque ami formateur ou administrateur régional : générez une invitation dans **Comptes** et envoyez-lui le code en message privé.
3. Pour chaque ami participant : il crée son compte avec un matricule de son choix ; vous l'approuvez dans **Comptes**.

**Avant la remise à l'entreprise**
1. Exécutez `npm run seed:prod -- --oui` : cela **supprime tous les comptes de test, toutes les sessions modifiées, tous les avis, toutes les invitations et tous les fichiers déposés**, puis recrée une base propre avec un seul administrateur central.
2. Mettez `INSCRIPTION_MATRICULE_LIBRE=0` et `APPROBATION_AUTO=0`.
3. Changez le mot de passe de l'administrateur central (menu **Mon compte**, « Changer mon mot de passe »).
4. Remettez à l'entreprise : le dossier du projet, ce guide, et les mots de passe par un canal sûr.
5. Vérifiez que la sauvegarde de `pilotform.db` et de `uploads/` est en place.

## 6. Chargement des vraies données par l'entreprise
Avec le compte administrateur central, via les routes d'import (voir README) :
- `POST /api/imports/formateurs` : `nom;email;lieu;specialites`
- `POST /api/imports/participants` : `matricule;nom;poste;categorie;niveau_diplome;filiere;experience_mois;habilitation`
- `POST /api/imports/historique` : `matricule;code_formation;date;resultat`

Les comptes créés reçoivent un mot de passe initial, affiché une seule fois dans la réponse.

## 7. Bonnes pratiques
- HTTPS obligatoire (sinon les cookies de session sécurisés ne fonctionnent pas).
- Sauvegarde quotidienne de la base et des fichiers déposés.
- Ne jamais publier le fichier `.env` ni les codes d'inscription.
