# Recette : scénario de test à dérouler (environ 30 minutes)

Cochez chaque ligne. Notez ce qui ne marche pas (écran, action, message affiché).

## Préparation
- [ ] Base propre : `npm run seed:prod -- --oui`, puis `npm start`
- [ ] Connexion en **Administrateur central** avec votre compte

## 1. Administrateur central
- [ ] **Comptes** : générer une invitation « Formateur » (lieu IF&DC Casa) ; noter le code
- [ ] **Comptes** : générer une invitation « Administrateur régional » (lieu IF&DC Casa) ; noter le code
- [ ] **Chargement des données** : importer 3 agents (modèle affiché à l'écran) ; noter les mots de passe initiaux
- [ ] **Chargement des données** : importer l'historique d'un agent (formation « admis »)
- [ ] **Planification** : « Planification automatique », vérifier la proposition, l'appliquer
- [ ] **Planification** : planifier une session à la main (date + formateur)
- [ ] **Planification** : « Exporter (Excel) » s'ouvre dans Excel avec les accents
- [ ] **Catalogue** : ajouter une formation avec un objectif de 2 sessions ; vérifier les 2 sessions à planifier
- [ ] **Tableau de bord** : les onglets s'affichent ; **Indicateurs de performance** cohérents

## 2. Formateur (compte créé par invitation)
- [ ] Se connecter avec le code, créer le compte, se déconnecter, se reconnecter
- [ ] **Mes indisponibilités** : déclarer une période
- [ ] **Mes sessions** : « Je serai présent » puis, sur une autre, « Je ne serai pas disponible » (le central est notifié)
- [ ] **Supports de cours** : déposer un PDF
- [ ] **Demander un report** avec cause, nouvelle date et précisions

## 3. Administrateur régional (compte créé par invitation)
- [ ] **Détail d'une session, Gérer les participants** : inscrire un agent éligible
- [ ] Essayer d'inscrire un agent qui n'a pas les prérequis : refus avec la raison
- [ ] **Comptes à approuver** : approuver un participant inscrit seul
- [ ] **Demandes des participants** : valider une demande en proposant une date

## 4. Participant
- [ ] Créer un compte (matricule), vérifier le message « en attente »
- [ ] Après approbation : se connecter ; **Mon parcours** : cours réussis, ouverts, verrouillés
- [ ] **Confirmer** « disponible » à une nouvelle date proposée
- [ ] **Supports** : consulter en ligne (aucun bouton de téléchargement)
- [ ] **Demander un report** ; **Donner mon avis**

## 5. Retour au central
- [ ] **Reports et annulations** : examiner la demande, voir le taux de confirmation, la recommandation et les dates alternatives
- [ ] Décider (accepter, refuser ou maintenir avec un autre formateur) ; les personnes concernées reçoivent une notification
- [ ] Le formateur saisit les **résultats** (admis) : le cours suivant s'ouvre dans « Mon parcours » du participant

## 6. Sécurité
- [ ] Un formateur ne voit aucune page d'administration
- [ ] Un participant ne peut pas s'inscrire comme administrateur
- [ ] Une invitation ne fonctionne qu'une fois
- [ ] Après l'essai : `npm run seed:prod -- --oui` efface tout (voir docs/MISE_EN_LIGNE.md)