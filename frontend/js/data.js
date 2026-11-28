/* =========================================================
   PilotForm — données de démonstration et stockage local
   ---------------------------------------------------------
   Toutes les données sont fictives. Elles sont générées au
   premier lancement puis enregistrées dans le localStorage
   du navigateur. Pour brancher un vrai back-end, remplacer
   PF.load / PF.save par des appels API.
   ========================================================= */
(function () {
  'use strict';
  const PF = (window.PF = window.PF || {});
  const DB_KEY = 'pilotform_db_v8';

  /* ---------- Utilitaires de dates (format ISO AAAA-MM-JJ) ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;
  function nextWeekday(d) { while (isWeekend(d)) d.setDate(d.getDate() + 1); return d; }
  function addBusinessDays(s, n) {
    const d = parse(s); let k = Math.ceil(n);
    while (k > 0) { d.setDate(d.getDate() + 1); if (!isWeekend(d)) k--; }
    return iso(d);
  }
  function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  const now = new Date();
  // Jours fériés (fêtes religieuses approximatives : à vérifier chaque année)
  PF.FERIES = ["2026-01-01", "2026-01-11", "2026-01-14", "2026-03-20", "2026-03-21", "2026-05-01", "2026-05-27", "2026-05-28", "2026-06-17", "2026-07-30", "2026-08-14", "2026-08-20", "2026-08-21", "2026-08-25", "2026-08-26", "2026-11-06", "2026-11-18", "2027-01-01", "2027-01-11", "2027-01-14", "2027-05-01", "2027-07-30", "2027-08-14", "2027-08-20", "2027-08-21", "2027-11-06", "2027-11-18"];
  PF.util = { pad, iso, parse, nextWeekday, addBusinessDays, addDays, today: iso(now), year: now.getFullYear() };

  /* ---------- Référentiels ---------- */
  // Lieux de formation du plan (source : canevas de suivi du plan de formation PM)
  PF.REGIONS = [
    { id: 'IFF', nom: 'IFF', centre: 'IFF' },
    { id: 'RAB', nom: 'IF&DC Rabat', centre: 'IF&DC Rabat' },
    { id: 'CAS', nom: 'IF&DC Casa', centre: 'IF&DC Casa' },
    { id: 'EXT', nom: 'Externe', centre: 'Externe (intra et inter-entreprise)' }
  ];

  // Catégories de fonction (source : canevas de suivi)
  PF.PUBLICS = ['Dirigeants', 'C. Manager', 'C. Sup', 'Cadres', 'Encadrants', 'TEN'];

  PF.DOMAINES = ['Matériel', 'Sécurité'];

  PF.MOTIFS = [
    'Indisponibilité du formateur',
    'Effectif insuffisant',
    "Contrainte d'exploitation (trafic, travaux)",
    'Salle ou matériel indisponible',
    'Participants mobilisés sur le terrain',
    'Autre'
  ];

  // Formations du plan 2026 (catalogue de formation + canevas de suivi du plan PM)
  const FORMATIONS = [
 {
  "code": "IFF MA 01",
  "intitule": "ORTB : Technologie de base des organes de roulements",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (Essieux)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "diplome",
    "niveau": 2,
    "filieres": [],
    "libelle": "Diplôme de technologie mécanique ou équivalent"
   },
   {
    "type": "experience",
    "mois": 6,
    "libelle": "6 mois d’expérience minimum dans le domaine de la maintenance du matériel"
   },
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 03",
  "intitule": "OREEMV : Expertise des essieux des matériels moteurs et voyageurs sous véhicules",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (Essieux)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 6,
    "libelle": "6 mois d’expérience minimum dans l’activité organes de roulement"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 06",
  "intitule": "OREMR : Optimisation du reprofilage des essieux",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (Essieux)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 6,
    "libelle": "6 mois d’expérience minimum dans l’activité organes de roulement"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 07",
  "intitule": "OREG : Epertise de la graisse 2760B , ORER : Expertise des roulements",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (Essieux)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 6,
    "libelle": "6 mois d’expérience minimum dans l’activité organes de roulement"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 08",
  "intitule": "OREE: expertise des essieux déposés",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (Essieux)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 10",
  "intitule": "Calage à froid sur portée cylindrique",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (Essieux)",
  "public": "TEN",
  "duree": 3.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 24,
    "libelle": "24 mois d’expérience minimum dans l’activité"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 13",
  "intitule": "Session Initiation Technique Matériel (SITM)",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 9.5,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF MA 21",
  "intitule": "Initiation au système frein",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum dans le domaine de la maintenance du matériel"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 22",
  "intitule": "Description des systèmes de freinage communs à tous les matériels",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum dans le domaine de la maintenance du matériel"
   },
   {
    "type": "formation",
    "code": "IFF MA 21",
    "libelle": "Avoir suivi la formation IFF MA 21"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 23",
  "intitule": "EFM :Initiation au freinage électrique",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 9,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "IFF MA 21",
    "libelle": "Avoir suivi la formation IFF MA 21"
   },
   {
    "type": "formation",
    "code": "IFF MA 22",
    "libelle": "Avoir suivi la formation IFF MA 22"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 24",
  "intitule": "FLD : Systeme de freinage spécifique aux locomotives diesels",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "IFF MA 21",
    "libelle": "Avoir suivi la formation IFF MA 21"
   },
   {
    "type": "formation",
    "code": "IFF MA 22",
    "libelle": "Avoir suivi la formation IFF MA 22"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 25",
  "intitule": "FLE : Systeme de freinage spécifique aux locomotives électriques",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "IFF MA 21",
    "libelle": "Avoir suivi la formation IFF MA 21"
   },
   {
    "type": "formation",
    "code": "IFF MA 22",
    "libelle": "Avoir suivi la formation IFF MA 22"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 26",
  "intitule": "FA : Systeme de freinage spécifique aux automoteurs",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "externe",
    "libelle": "Prérequis définis dans le catalogue IFF (à vérifier)"
   }
  ]
 },
 {
  "code": "IFF MA 27",
  "intitule": "FMF: système de freinage specifique aux materiel fret",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 12,
    "libelle": "12 mois d’expérience minimum dans le domaine de la maintenance du matériel"
   },
   {
    "type": "formation",
    "code": "IFF MA 21",
    "libelle": "Avoir suivi la formation IFF MA 21"
   },
   {
    "type": "formation",
    "code": "IFF MA 22",
    "libelle": "Avoir suivi la formation IFF MA 22"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 30.5",
  "intitule": "Assemblage bouloné (ASBOUL 1)",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 2,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF MA 30.7",
  "intitule": "DSC (Dénudage, sertissage et câblage) + BT (Mesures Basse tension)",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 5,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF MA 30.8",
  "intitule": "Formation Risque Electrique Ferroviaire",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 2,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF MA 40",
  "intitule": "Génériques du depannage (MAGENDEP)",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 9,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF MA 29",
  "intitule": "Module électronique de puissance, technologie et maintenance (IGBT, Modules ONIX, Onduleurs ,Hacheurs)",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF TV 19",
  "intitule": "Enjeux et outils de l’Excellence opérationnelle",
  "domaine": "Matériel",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 5,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF TV 12",
  "intitule": "Management de la sécurité ferroviaire",
  "domaine": "Sécurité",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF TV 13",
  "intitule": "Management de la sécurité au sein d'un établissement ONCF",
  "domaine": "Sécurité",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "IFF TV 13 BIS",
  "intitule": "IFF TV 13bis Facteurs organisationnels et humains (FOH)",
  "domaine": "Sécurité",
  "sousDomaine": "Catalogue IFF",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "IFF"
  ],
  "prerequis": []
 },
 {
  "code": "MA.MTH.01",
  "intitule": "Technologie des MDZ",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Thermique",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum en maintenance du matériel"
   }
  ]
 },
 {
  "code": "MA.MTH.02",
  "intitule": "Maintenance Niveaux 1- 2 et 3 des MDZ",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Thermique",
  "public": "TEN",
  "duree": 4,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MTH.01",
    "libelle": "Avoir suivi la formation MA.MTH.01"
   }
  ]
 },
 {
  "code": "MA.MTH.03",
  "intitule": "Diagnostic et panne des MDZ",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Thermique",
  "public": "TEN",
  "duree": 4,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MTH.02",
    "libelle": "Avoir suivi la formation MA.MTH.02"
   }
  ]
 },
 {
  "code": "MA.MMEC.01",
  "intitule": "Technologie sur Bogies, suspension organes Traction et organes de choc",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Mecanique",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum en maintenance du matériel"
   }
  ]
 },
 {
  "code": "MA.MMEC.02",
  "intitule": "Maintenance Mécanique Niv 1- 2 MM",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Mecanique",
  "public": "TEN",
  "duree": 4,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MMEC.01",
    "libelle": "Avoir suivi la formation MA.MMEC.01"
   }
  ]
 },
 {
  "code": "MA.MMEC.03",
  "intitule": "Maintenance Mécanique Niv 1-2 MR",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Mecanique",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MMEC.01",
    "libelle": "Avoir suivi la formation MA.MMEC.01"
   }
  ]
 },
 {
  "code": "MA.MMEC.04",
  "intitule": "Maintenance Mécanique Niv 3 MR",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Mecanique",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MMEC.03",
    "libelle": "Avoir suivi la formation MA.MMEC.03"
   }
  ]
 },
 {
  "code": "MA.MELEC.01",
  "intitule": "Technologie  Electricité Générale",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum en maintenance du matériel"
   }
  ]
 },
 {
  "code": "MA.MELEC.02",
  "intitule": "Technologie Groupes Tournants",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.01",
    "libelle": "Avoir suivi la formation MA.MELEC.01"
   }
  ]
 },
 {
  "code": "MA.MELEC.07",
  "intitule": "Maintenance Niveaux 1-2 Attelage Automatique Rames Automotrices. - Maintenance Niveaux 3  Attelage Automatique Rames Automotrices.",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.01",
    "libelle": "Avoir suivi la formation MA.MELEC.01"
   }
  ]
 },
 {
  "code": "MA.MELEC.08",
  "intitule": "Maintenance Appareillage Niv 1- 2 et 3 Lecture Schémas des Locos  GM",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.01",
    "libelle": "Avoir suivi la formation MA.MELEC.01"
   }
  ]
 },
 {
  "code": "MA.MELEC.09",
  "intitule": "Maintenance Appareillage Niv 1-2 et Lecture Schémas du Matériel des Locos ALSTOM",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MELEC.02",
    "libelle": "Avoir suivi la formation MA.MELEC.02"
   }
  ]
 },
 {
  "code": "MA.MELEC.11",
  "intitule": "Maintenance Niv 1-2 Appareillage et Lecture Schémas des Locos HITACHI",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MELEC.02",
    "libelle": "Avoir suivi la formation MA.MELEC.02"
   }
  ]
 },
 {
  "code": "MA.MELEC.12",
  "intitule": "Maintenance Appareillage Niv 3.et Lecture Schémas des Locos HITACHI",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.11",
    "libelle": "Avoir suivi la formation MA.MELEC.11"
   }
  ]
 },
 {
  "code": "MA.MELEC.13",
  "intitule": "Maintenance Appareillage Niv 1-2 et Lecture Schémas des Voitures et FG",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.01",
    "libelle": "Avoir suivi la formation MA.MELEC.01"
   }
  ]
 },
 {
  "code": "MA.MELEC.14",
  "intitule": "Maintenance Appareillage Niv 3 et Lecture Schémas des Voitures et FG",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.13",
    "libelle": "Avoir suivi la formation MA.MELEC.13"
   }
  ]
 },
 {
  "code": "MA.INTEG.01",
  "intitule": "Formation d'intégration à la fonction de Technicien de Maintenance Matériel",
  "domaine": "Matériel",
  "sousDomaine": "Technologies Ferroviaires",
  "public": "TEN",
  "duree": 32,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (1er Emploi)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "diplome",
    "niveau": 2,
    "filieres": [
     "Génie mécanique",
     "Génie industriel",
     "Génie électrique",
     "Systèmes automatisés"
    ],
    "libelle": "Bac + 2 en génie mécanique, génie industriel, génie électrique ou systèmes automatisés"
   }
  ]
 },
 {
  "code": "MA.INTEG.03",
  "intitule": "Formation d'intégration des nouvelles recrues Cadres & Encadrants",
  "domaine": "Matériel",
  "sousDomaine": "Capital Humain",
  "public": "Cadres",
  "duree": 4,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (1er Emploi)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": [
   {
    "type": "diplome",
    "niveau": 3,
    "filieres": [],
    "libelle": "Bac + 3 et plus selon le poste de travail"
   }
  ]
 },
 {
  "code": "HC-42",
  "intitule": "formation GMAO OSED",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 1,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation autre que celle liée à la sécurité",
  "objectifForm": "Prise de poste (1er Emploi)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "RAB"
  ],
  "prerequis": []
 },
 {
  "code": "MA.MCONF.01",
  "intitule": "Principe technologie froid et clim cas général",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Confort: CLIMATISATION",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": [
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum en maintenance du matériel"
   }
  ]
 },
 {
  "code": "MA.MCONF.02",
  "intitule": "Technologie et Principe fonctionnement  clim matériel ferroviaire ONCF (ZM - Z2M & Voitures)",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Confort: CLIMATISATION",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MCONF.01",
    "libelle": "Avoir suivi la formation MA.MCONF.01"
   }
  ]
 },
 {
  "code": "MA.MCONF.03",
  "intitule": "Diagnostic, analyse pannes frigorifiques, électriques, électroniques, Soft et télémaintenance matériel feroviaire  ONCF (ZM - Z2M & Voitures)",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Confort: CLIMATISATION",
  "public": "TEN",
  "duree": 4,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": [
   {
    "type": "formation",
    "code": "MA.MCONF.02",
    "libelle": "Avoir suivi la formation MA.MCONF.02"
   }
  ]
 },
 {
  "code": "MA.MEEP.01",
  "intitule": "Technologie Electronique Embarqué",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": []
 },
 {
  "code": "MA.MEEP.02",
  "intitule": "Technologie Electronique de Puissance",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": []
 },
 {
  "code": "MA.MEEP.03",
  "intitule": "Maintenance Electronique Embarqué",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": []
 },
 {
  "code": "MA.MEEP.04",
  "intitule": "Maintenance Electronique de Puissance",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": []
 },
 {
  "code": "MA.VM. 01",
  "intitule": "formation continue des visiteurs+TMD",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 4,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Maintien des compétences",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": []
 },
 {
  "code": "MA.INTEG.02",
  "intitule": "Formation à la fonction de Visiteur Matériel",
  "domaine": "Matériel",
  "sousDomaine": "Visite de Matériel",
  "public": "TEN",
  "duree": 39,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (1er Emploi)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": [
   {
    "type": "diplome",
    "niveau": 2,
    "filieres": [
     "Génie mécanique",
     "Génie industriel",
     "Génie électrique",
     "Systèmes automatisés"
    ],
    "libelle": "Bac + 2 en génie mécanique, génie industriel, génie électrique ou systèmes automatisés"
   },
   {
    "type": "poste",
    "libelle": "Occuper un poste de technicien en maintenance matériel"
   }
  ]
 },
 {
  "code": "MA.INTEG.02 bis",
  "intitule": "Formation d'intégration VISITEUR MATERIEL ASM",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 17,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (1er Emploi)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "CAS"
  ],
  "prerequis": []
 },
 {
  "code": "HC-53",
  "intitule": "Formation Gestes, postures et manutention",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 1,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "EXT"
  ],
  "prerequis": []
 },
 {
  "code": "HC-54",
  "intitule": "habilitation électrique : Formation des formateurs",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 8,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Maintien des compétences",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "EXT"
  ],
  "prerequis": []
 },
 {
  "code": "HC-55",
  "intitule": "habilitation électrique : Formation sur tous symboles",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 2,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Maintien des compétences",
  "nature": "Habilitation",
  "mode": "Formation en présentiel",
  "lieux": [
   "EXT"
  ],
  "prerequis": []
 },
 {
  "code": "HC-56",
  "intitule": "Formation Soudeurs Polyvalents",
  "domaine": "Matériel",
  "sousDomaine": "",
  "public": "TEN",
  "duree": 31,
  "capacite": 12,
  "animation": "Externe",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "Prise de poste (Liée à la fonction)",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [
   "EXT"
  ],
  "prerequis": []
 },
 {
  "code": "MA.MELEC.03",
  "intitule": "Technologie Pantographe",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.01",
    "libelle": "Avoir suivi la formation MA.MELEC.01"
   }
  ]
 },
 {
  "code": "MA.MELEC.10",
  "intitule": "Maintenance Appareillage Niv 3 et Lecture Schémas du Matériel des Locos ALSTOM",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance Electricité",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "habilitation",
    "libelle": "Habilitation en cours de validité"
   },
   {
    "type": "formation",
    "code": "MA.MELEC.09",
    "libelle": "Avoir suivi la formation MA.MELEC.09"
   }
  ]
 },
 {
  "code": "MA.MFR.01",
  "intitule": "Maintenance Niv 3 GPTA",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 3,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "formation",
    "code": "IFF MA 22",
    "libelle": "Avoir suivi la formation IFF MA 22"
   }
  ]
 },
 {
  "code": "MA.MFR.02",
  "intitule": "Maintenance frein Niv 3 révision et organes de frein",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance frein",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "formation",
    "code": "IFF MA 22",
    "libelle": "Avoir suivi la formation IFF MA 22"
   }
  ]
 },
 {
  "code": "IFF MA 14",
  "intitule": "Ultrasons - Applications aux essieux",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (CND)",
  "public": "TEN",
  "duree": 15,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum dans l’activité organes de roulement"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 15",
  "intitule": "MTe1 : Examen par magnétoscopie des essieux Niveau 1",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (CND)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum dans l’activité organes de roulement"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 16",
  "intitule": "PTos1 : Examen par ressuage des organes et structures Niveau 1",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (CND)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum dans l’activité organes de roulement"
   },
   {
    "type": "formation",
    "code": "IFF MA 01",
    "libelle": "Avoir suivi la formation IFF MA 01"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 17",
  "intitule": "PTos2 :Examen par ressuage des organes et structures Niveau 2",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (CND)",
  "public": "TEN",
  "duree": 4.5,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 12,
    "libelle": "12 mois d’expérience minimum comme opérateur ressuage"
   },
   {
    "type": "formation",
    "code": "IFF MA 16",
    "libelle": "Avoir suivi la formation IFF MA 16"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 18",
  "intitule": "UTe2 : Examen par ultrasons des organes et structures Niveau 2",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (CND)",
  "public": "TEN",
  "duree": 15,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 3,
    "libelle": "3 mois d’expérience minimum en contrôle par ultrasons"
   },
   {
    "type": "formation",
    "code": "IFF MA 14",
    "libelle": "Avoir suivi la formation IFF MA 14"
   }
  ],
  "sourceIff": true
 },
 {
  "code": "IFF MA 19",
  "intitule": "MT2 - partie théorique : Formation à la magnétoscopie niveau 2 Partie 1",
  "domaine": "Matériel",
  "sousDomaine": "Maintenance OR (CND)",
  "public": "TEN",
  "duree": 9,
  "capacite": 12,
  "animation": "Interne",
  "groupe": "Formation liée à la sécurité",
  "objectifForm": "",
  "nature": "Professionnalisation",
  "mode": "Formation en présentiel",
  "lieux": [],
  "prerequis": [
   {
    "type": "aptitude",
    "libelle": "Acuité visuelle vérifiée"
   },
   {
    "type": "experience",
    "mois": 12,
    "libelle": "12 mois d’expérience minimum comme opérateur magnétoscopie"
   },
   {
    "type": "formation",
    "code": "IFF MA 15",
    "libelle": "Avoir suivi la formation IFF MA 15"
   }
  ],
  "sourceIff": true
 }
];

  // Formateurs fictifs : nom, lieu, spécialités
  const FORMATEURS = [
    ['Youssef Benali', 'CAS', ['Matériel', 'Sécurité']],
    ['Salma El Idrissi', 'CAS', ['Matériel']],
    ['Karim Tazi', 'RAB', ['Matériel', 'Sécurité']],
    ['Nadia Alaoui', 'RAB', ['Matériel']],
    ['Hamza Bennani', 'IFF', ['Matériel', 'Sécurité']],
    ['Imane Chraibi', 'IFF', ['Matériel']],
    ['Cabinet Atlas Formation', 'EXT', ['Matériel', 'Sécurité']],
    ['Cabinet Rail Expertise', 'EXT', ['Matériel', 'Sécurité']]
  ];

  const ADMINS_REG = [
    ['Rachid Mansouri', 'CAS'],
    ['Hind Bouzidi', 'RAB'],
    ['Adil Sqalli', 'IFF'],
    ['Meryem Haddaoui', 'EXT']
  ];

  /* ---------- Générateur pseudo-aléatoire déterministe ---------- */
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Empreinte du mot de passe (démonstration : un vrai déploiement doit hacher côté serveur) */
  function hash(s) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  PF.hash = (email, pwd) => hash(String(email).toLowerCase() + '|' + pwd);
  PF.DEMO_HINTS = true; // mettre false pour masquer les comptes de démonstration
  PF.DEMO_PWD = { central: 'Central2026!', regional: 'Regional2026!', formateur: 'Formateur2026!', participant: 'Participant2026!' };
  const mailOf = (nom) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim().split(/\s+/).slice(0, 2).join('.') + '@pilotform.ma';
  const acct = (u) => ({ ...u, email: mailOf(u.nom), mdp: PF.hash(mailOf(u.nom), PF.DEMO_PWD[u.role]) });

  const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const fmt = (s) => { const d = parse(s); return `${d.getDate()} ${MOIS_C[d.getMonth()]}`; };

  /* ---------- Jeu de données initial ---------- */
  function seed() {
    const r = rng(20260115);
    const Y = PF.util.year;
    const today = PF.util.today;
    const curMonth = now.getMonth();

    const db = {
      version: 8,
      annee: Y,
      regions: PF.REGIONS.map((x) => ({ ...x })),
      formations: FORMATIONS.map((f, i) => ({ id: 'FM' + pad(i + 1), ...f, objectif: f.lieux.length, actif: true })),
      users: [],
      participants: [],
      sessions: [],
      demandes: [],
      notifications: [],
      seq: { session: 0, demande: 0, notif: 0, formation: FORMATIONS.length }
    };

    /* Agents PM (fictifs) : dossier pour la vérification des prérequis */
    const PRE = ['Amine', 'Sara', 'Omar', 'Lina', 'Mehdi', 'Aya', 'Anas', 'Khadija', 'Ilyas', 'Zineb', 'Reda', 'Hajar', 'Yassine', 'Meriem', 'Soufiane', 'Chaimae', 'Badr', 'Ghita', 'Walid', 'Houda'];
    const NOMF = ['Berrada', 'Lahlou', 'Ouazzani', 'Kettani', 'Naciri', 'Fassi', 'Sebti', 'Amine', 'Jabri', 'Rifai', 'Zniber', 'Belkadi'];
    const POSTES = [['Technicien en maintenance matériel', 'TEN'], ['Technicien de maintenance électrique', 'TEN'], ['Technicien de maintenance mécanique', 'TEN'], ['Visiteur matériel', 'TEN'], ['Responsable d’unité de production', 'Cadres'], ['Chef d’équipe maintenance', 'Encadrants']];
    const FILS = ['Génie mécanique', 'Génie industriel', 'Génie électrique', 'Systèmes automatisés', 'Gestion'];
    const CHAINES = [['IFF MA 01', 'IFF MA 03', 'IFF MA 06'], ['IFF MA 21', 'IFF MA 22', 'IFF MA 23'], ['MA.MELEC.01', 'MA.MELEC.02', 'MA.MELEC.09'], ['MA.MMEC.01', 'MA.MMEC.02', 'MA.MMEC.03'], ['MA.MCONF.01', 'MA.MCONF.02'], ['MA.MTH.01', 'MA.MTH.02'], ['IFF MA 22']];
    for (let i = 0; i < 40; i++) {
      const po = POSTES[Math.floor(r() * POSTES.length)];
      const suivies = [];
      CHAINES.forEach((ch) => { for (const c of ch) { if (r() < 0.55) suivies.push(c); else break; } });
      const justif = r() < 0.75 ? { nom: `diplome_pm${2100 + i * 7}.pdf`, valide: r() < 0.7 } : null;
      db.participants.push({
        id: 'P' + pad(i + 1), nom: `${PRE[i % PRE.length]} ${NOMF[(i * 5 + 2) % NOMF.length]}`, matricule: 'PM-' + (2100 + i * 7),
        poste: po[0], categorie: po[1],
        diplome: { niveau: [2, 2, 2, 3, 3, 5][Math.floor(r() * 6)], filiere: FILS[Math.floor(r() * FILS.length)], justificatif: justif },
        experienceMois: Math.floor(r() * 60), habilitation: r() < 0.6, acuiteVisuelle: true, formationsSuivies: suivies
      });
    }

    db.users.push(acct({ id: 'U-C01', nom: 'Leila Amrani', role: 'central', fonction: 'Responsable du plan de formation – Direction RH' }));
    ADMINS_REG.forEach(([nom, reg], i) =>
      db.users.push(acct({ id: 'U-R0' + (i + 1), nom, role: 'regional', regionId: reg, fonction: 'Administrateur formation régional' })));
    FORMATEURS.forEach(([nom, reg, spec], i) =>
      db.users.push(acct({ id: 'U-F' + pad(i + 1), nom, role: 'formateur', regionId: reg, specialites: spec, fonction: 'Formateur interne' })));

    const formateurs = db.users.filter((u) => u.role === 'formateur');

    /* Sessions du plan annuel */
    const raw = [];
    db.formations.forEach((f, fi) => {
      for (let i = 0; i < f.objectif; i++) {
        const region = db.regions.find((x) => x.id === f.lieux[i % f.lieux.length]);
        let month = f.objectif > 1 ? Math.floor(((i + 0.5) * 12) / f.objectif + (r() - 0.5)) : Math.floor(((fi * 5 + 3) % 12) + (r() - 0.5)); // une seule session : réparties sur l'année
        month = Math.max(0, Math.min(11, month));
        const d = nextWeekday(new Date(Y, month, 2 + Math.floor(r() * 22)));
        const debut = iso(d);
        const fin = addBusinessDays(debut, f.duree - 1);
        const pool = formateurs.filter((u) => u.regionId === region.id);
        const spec = pool.filter((u) => u.specialites.includes(f.domaine));
        const choix = spec.length ? spec : pool;
        const formateur = choix[Math.floor(r() * choix.length)];
        const inscrits = f.capacite - Math.floor(r() * 4);
        const s = {
          id: '', formationId: f.id, regionId: region.id, formateurId: formateur.id,
          dateDebut: debut, dateFin: fin, moisCible: month, lieu: region.centre,
          inscrits, presents: null, statut: 'planifiee', nbReports: 0,
          declaration: null, demandeId: null,
          historique: [{ date: `${Y}-01-12`, texte: 'Session inscrite au plan annuel de formation' }]
        };
        const x = r();
        if (fin < today) {
          if (x < 0.70) {
            s.statut = 'realisee';
            s.presents = inscrits - Math.floor(r() * 3);
            s.historique.push({ date: fin, texte: `Réalisation validée – ${s.presents} présents sur ${inscrits} inscrits` });
          } else if (x < 0.77) {
            s.statut = 'annulee';
            s._annul = PF.MOTIFS[Math.floor(r() * 5)];
          } else if (x < 0.81) {
            s.statut = 'non_realisee';
            s.historique.push({ date: addDays(fin, 3), texte: 'Constat régional : session non réalisée' });
          } else if (x < 0.91) {
            s.declaration = { presents: inscrits - Math.floor(r() * 2), date: addDays(fin, 1), commentaire: '' };
            s.historique.push({ date: addDays(fin, 1), texte: `Réalisation déclarée par le formateur – ${s.declaration.presents} présents` });
          }
          // sinon : date passée sans déclaration → « à confirmer »
        } else if (month > curMonth && r() < 0.55) {
          s.statut = 'non_planifiee';
          s.formateurId = null; s.dateDebut = null; s.dateFin = null;
        }
        if (s.dateDebut && s.statut !== 'annulee' && r() < 0.13) {
          s.nbReports = 1;
          s._reportDe = addDays(s.dateDebut, -14 - Math.floor(r() * 20));
          s._reportMotif = PF.MOTIFS[Math.floor(r() * 5)];
        }
        raw.push(s);
      }
    });

    raw.sort((a, b) => (a.dateDebut || `${Y}-${pad(a.moisCible + 1)}-99`).localeCompare(b.dateDebut || `${Y}-${pad(b.moisCible + 1)}-99`));
    raw.forEach((s) => { s.id = `S${String(Y).slice(2)}-${String(++db.seq.session).padStart(3, '0')}`; });
    db.sessions = raw;

    const newDemande = (o) => {
      const d = Object.assign({
        id: 'D-' + String(++db.seq.demande).padStart(3, '0'), statut: 'en_attente', confirmations: null,
        decision: null, decisionPar: null, decisionCommentaire: '', dateDecision: null, commentaire: ''
      }, o);
      db.demandes.push(d);
      return d;
    };
    const adminOf = (reg) => db.users.find((u) => u.role === 'regional' && u.regionId === reg);

    /* Historique : reports et annulations déjà traités */
    raw.forEach((s) => {
      if (s.nbReports) {
        newDemande({
          sessionId: s.id, formateurId: s.formateurId, regionId: s.regionId, type: 'report',
          motif: s._reportMotif, commentaire: 'Demande transmise au service formation.',
          nouvelleDate: s.dateDebut, dateDemande: addDays(s._reportDe, -10),
          statut: 'acceptee', decision: 'report', decisionPar: adminOf(s.regionId).id,
          decisionCommentaire: 'Report validé, participants informés.', dateDecision: addDays(s._reportDe, -7)
        });
        s.historique.push({ date: addDays(s._reportDe, -7), texte: `Reportée du ${fmt(s._reportDe)} au ${fmt(s.dateDebut)} – ${s._reportMotif}` });
      }
      if (s.statut === 'annulee') {
        newDemande({
          sessionId: s.id, formateurId: s.formateurId, regionId: s.regionId, type: 'annulation',
          motif: s._annul, commentaire: '', nouvelleDate: null, dateDemande: addDays(s.dateDebut, -9),
          statut: 'acceptee', decision: 'annulation', decisionPar: adminOf(s.regionId).id,
          decisionCommentaire: 'Annulation confirmée.', dateDecision: addDays(s.dateDebut, -6)
        });
        s.historique.push({ date: addDays(s.dateDebut, -6), texte: `Session annulée – ${s._annul}` });
      }
      delete s._annul; delete s._reportDe; delete s._reportMotif;
    });

    // Deux demandes refusées (session maintenue)
    raw.filter((s) => s.statut === 'realisee' && !s.nbReports).slice(3, 5).forEach((s, i) => {
      newDemande({
        sessionId: s.id, formateurId: s.formateurId, regionId: s.regionId, type: i ? 'annulation' : 'report',
        motif: i ? 'Effectif insuffisant' : 'Participants mobilisés sur le terrain', commentaire: '',
        nouvelleDate: i ? null : addDays(s.dateDebut, 21), dateDemande: addDays(s.dateDebut, -12),
        statut: 'refusee', decision: 'maintien', decisionPar: adminOf(s.regionId).id,
        decisionCommentaire: 'Session maintenue : effectif confirmé par les chefs d’unité.', dateDecision: addDays(s.dateDebut, -8)
      });
      s.historique.push({ date: addDays(s.dateDebut, -8), texte: 'Demande de modification refusée – session maintenue' });
    });

    /* Demandes en attente (sessions à venir) */
    const horizon = addDays(today, 75);
    const futures = raw.filter((s) => s.statut === 'planifiee' && s.dateDebut > today && s.dateDebut <= horizon);
    const choisies = [];
    db.regions.forEach((reg) => futures.filter((x) => x.regionId === reg.id).slice(0, 2).forEach((s) => choisies.push(s)));

    const motifsAtt = ['Indisponibilité du formateur', 'Effectif insuffisant', "Contrainte d'exploitation (trafic, travaux)", 'Participants mobilisés sur le terrain', 'Salle ou matériel indisponible', 'Indisponibilité du formateur'];
    const comms = [
      'Convocation à une commission technique à la même date.',
      'Seuls 5 agents confirmés à ce jour, plusieurs en congé.',
      'Travaux de nuit sur la ligne : agents réquisitionnés.',
      'Pic de charge à l’atelier, les chefs d’unité demandent un décalage.',
      'Banc d’essai indisponible jusqu’à fin du mois.',
      'Mission de formation dans une autre région.'
    ];
    choisies.forEach((s, i) => {
      const type = i % 3 === 1 ? 'annulation' : 'report';
      const d = newDemande({
        sessionId: s.id, formateurId: s.formateurId, regionId: s.regionId, type,
        motif: motifsAtt[i % motifsAtt.length], commentaire: comms[i % comms.length],
        nouvelleDate: type === 'report' ? PF.util.iso(nextWeekday(parse(addDays(s.dateDebut, 21)))) : null,
        dateDemande: addDays(today, -1 - (i % 4))
      });
      if (i % 2 === 1 && type === 'report') {
        const dispo = Math.round(s.inscrits * 0.8);
        d.confirmations = { total: s.inscrits, dispo, indispo: s.inscrits - dispo - 1, sansReponse: 1, formateur: true };
      }
      s.demandeId = d.id;
      s.historique.push({ date: d.dateDemande, texte: `${type === 'report' ? 'Demande de report' : "Demande d'annulation"} déposée par le formateur – ${d.motif}` });
    });

    /* Notifications */
    const N = (target, texte, date) => db.notifications.push(Object.assign({ id: 'N' + (++db.seq.notif), texte, date: date || today, lu: false }, target));
    db.demandes.filter((d) => d.statut === 'en_attente').forEach((d) => {
      const s = raw.find((x) => x.id === d.sessionId);
      N({ toRole: 'regional', toRegion: d.regionId }, `Nouvelle demande ${d.type === 'report' ? 'de report' : "d'annulation"} pour la session ${s.id}`, d.dateDemande);
    });
    N({ toRole: 'central' }, `${db.demandes.filter((d) => d.statut === 'en_attente').length} demandes de report ou d'annulation sont en cours de traitement dans les régions.`);
    N({ toRole: 'central' }, 'Le catalogue de formation pourra être importé au format CSV depuis l’onglet Catalogue.', addDays(today, -3));
    formateurs.forEach((u) => {
      const next = raw.find((s) => s.formateurId === u.id && s.dateDebut > today && s.statut === 'planifiee');
      if (next) N({ toUser: u.id }, `Vous êtes affecté(e) à la session ${next.id} qui débute le ${fmt(next.dateDebut)}.`, addDays(today, -5));
    });

    /* Profil participant : comptes et inscriptions de démonstration */
    db.participants.forEach((p, i) => db.users.push(acct({ id: 'U-P' + pad(i + 1), nom: p.nom, role: 'participant', participantId: p.id, fonction: 'Participant' })));
    db.avis = [];
    // Indisponibilités déclarées par quelques formateurs (démonstration)
    db.indispos = []; db.feriesManuels = [];
    db.users.filter((u) => u.role === 'formateur').slice(0, 5).forEach((u, i) => db.indispos.push({ id: 'IN-' + (i + 1), userId: u.id, debut: PF.util.addDays(PF.util.today, 14 + i * 3), fin: PF.util.addDays(PF.util.today, 18 + i * 3), motif: ['Congé annuel', 'Mission à l’étranger', 'Autre engagement', 'Congé annuel', 'Formation continue'][i] }));
    const libres = db.sessions.filter((s) => s.statut !== 'non_planifiee' && s.statut !== 'annulee' && !((db.formations.find((f) => f.id === s.formationId) || {}).prerequis || []).length);
    db.participants.slice(0, 8).forEach((p, i) => {
      [libres[(i * 3) % libres.length], libres[(i * 3 + 7) % libres.length]].forEach((s) => {
        if (!s || (s.participantIds || []).includes(p.id)) return;
        s.participantIds = (s.participantIds || []).concat(p.id); s.inscrits = Math.max(s.inscrits, s.participantIds.length);
        if (s.statut === 'realisee') { const f = db.formations.find((x) => x.id === s.formationId); s.resultats = Object.assign(s.resultats || {}, { [p.id]: r() < 0.85 ? 'admis' : 'non_admis' }); if (s.resultats[p.id] === 'admis' && !p.formationsSuivies.includes(f.code)) p.formationsSuivies.push(f.code); }
      });
    });
    // Les premiers participants sont inscrits aux sessions dont le report est en cours : ils ont des confirmations à donner
    db.demandes.filter((q) => q.statut === 'en_attente' && q.type === 'report').slice(0, 3).forEach((q) => {
      const s = db.sessions.find((x) => x.id === q.sessionId);
      db.participants.slice(0, 2).forEach((p) => { if (!(s.participantIds || []).includes(p.id)) s.participantIds = (s.participantIds || []).concat(p.id); });
      s.inscrits = Math.max(s.inscrits, s.participantIds.length); q.reponses = {};
    });
    return db;
  }

  /* ---------- Stockage ---------- */
  PF.seed = seed;
  PF.load = function () {
    try {
      const rawTxt = localStorage.getItem(DB_KEY);
      if (rawTxt) {
        const d = JSON.parse(rawTxt);
        if (d && d.version === 8 && d.annee === PF.util.year) return d;
      }
    } catch (e) { /* stockage indisponible */ }
    return null;
  };
  PF.save = function (db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* stockage indisponible */ }
  };
  PF.clear = function () {
    try { localStorage.removeItem(DB_KEY); } catch (e) { /* ignore */ }
  };
})();
