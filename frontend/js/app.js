/* =========================================================
   PilotForm — application (vues, actions, formulaires)
   Profils : administrateur central, administrateur régional,
   formateur. Rendu côté client, sans framework.
   ========================================================= */
(function () {
  'use strict';
  const PF = window.PF;
  const U = PF.util;
  const C = PF.charts;
  const TODAY = U.today;
  const YEAR = U.year;

  // Mode serveur : toutes les données viennent du serveur (filtrées selon le profil) et y sont enregistrées.
  PF.DEMO_HINTS = false;
  const dbVide = () => ({ annee: YEAR, regions: [], formations: [], users: [], participants: [], sessions: [], demandes: [], notifications: [], avis: [], indispos: [], feries: [] });
  let db = dbVide();
  const save = () => {};

  /* ---------- Accès aux données ---------- */
  const byId = (arr, id) => arr.find((x) => x.id === id);
  const F = (id) => byId(db.formations, id);
  const R = (id) => byId(db.regions, id);
  const USR = (id) => byId(db.users, id);
  const D = (id) => byId(db.demandes, id);
  const S = (id) => byId(db.sessions, id);
  const formateursDe = (regionId) => db.users.filter((u) => u.role === 'formateur' && (!regionId || u.regionId === regionId));
  const publics = () => [...new Set([...PF.PUBLICS, ...db.formations.map((f) => f.public)])];
  const domaines = () => [...new Set([...PF.DOMAINES, ...db.formations.map((f) => f.domaine)])];

  /* ---------- Formatage ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MOIS_L = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const MOIS_X = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const nf = (n) => Number(n).toLocaleString('fr-FR');
  const pct = (p) => `${Math.round(p * 100)} %`;
  function fmt(s) { if (!s) return '—'; const d = U.parse(s); return `${d.getDate()} ${MOIS_C[d.getMonth()]} ${d.getFullYear()}`; }
  function fmtRange(a, b) {
    if (!a) return 'Date à définir';
    const x = U.parse(a), y = U.parse(b || a);
    if (a === b || !b) return fmt(a);
    if (x.getMonth() === y.getMonth()) return `${x.getDate()}–${y.getDate()} ${MOIS_C[y.getMonth()]} ${y.getFullYear()}`;
    return `${x.getDate()} ${MOIS_C[x.getMonth()]} – ${y.getDate()} ${MOIS_C[y.getMonth()]} ${y.getFullYear()}`;
  }
  const monthOf = (s) => (s.dateDebut ? U.parse(s.dateDebut).getMonth() : (s.moisCible == null ? null : s.moisCible));
  const sortSessions = (a, b) => {
    const ka = a.dateDebut || `${YEAR}-${U.pad((a.moisCible || 0) + 1)}-99`;
    const kb = b.dateDebut || `${YEAR}-${U.pad((b.moisCible || 0) + 1)}-99`;
    return ka.localeCompare(kb);
  };

  /* ---------- État d'une session (statut affiché) ---------- */
  const STATUTS = {
    non_planifiee: { label: 'Non planifiée', tone: 'muted' },
    planifiee: { label: 'Planifiée', tone: 'info' },
    realisee: { label: 'Réalisée', tone: 'ok' },
    annulee: { label: 'Annulée', tone: 'bad' },
    non_realisee: { label: 'Non réalisée', tone: 'bad' }
  };
  function etat(s) {
    if (s.statut === 'planifiee') {
      const d = s.demandeId && D(s.demandeId);
      if (d && d.statut === 'en_attente') return { key: 'demande', label: d.type === 'report' ? 'Report demandé' : 'Annulation demandée', tone: 'warn' };
      if (s.declaration) return { key: 'declaree', label: 'Déclarée, à valider', tone: 'warn' };
      if (s.dateFin < TODAY) return { key: 'a_confirmer', label: 'Réalisation à confirmer', tone: 'warn' };
      if (s.dateDebut <= TODAY) return { key: 'en_cours', label: 'En cours', tone: 'info' };
    }
    return Object.assign({ key: s.statut }, STATUTS[s.statut]);
  }
  const badge = (e) => `<span class="badge t-${e.tone}">${esc(e.label)}</span>`;
  const ETAT_FILTRES = [
    ['all', 'Tous les états'], ['non_planifiee', 'Non planifiée'], ['planifiee', 'Planifiée (à venir)'], ['en_cours', 'En cours'],
    ['demande', 'Demande en attente'], ['a_confirmer', 'Réalisation à confirmer'], ['declaree', 'Déclarée, à valider'],
    ['realisee', 'Réalisée'], ['annulee', 'Annulée'], ['non_realisee', 'Non réalisée']
  ];

  /* ---------- Périodes ---------- */
  const PERIODES = [['Y', `Année ${YEAR}`], ['T1', '1er trimestre'], ['T2', '2e trimestre'], ['T3', '3e trimestre'], ['T4', '4e trimestre']]
    .concat(MOIS_L.map((m, i) => ['M' + i, `${m} ${YEAR}`]));
  function periodRange(p) {
    if (p === 'Y') return [0, 11];
    if (p[0] === 'T') { const q = +p[1] - 1; return [q * 3, q * 3 + 2]; }
    const m = +p.slice(1); return [m, m];
  }
  function inPeriod(s, p) { const m = monthOf(s); if (m == null) return p === 'Y'; const [a, b] = periodRange(p); return m >= a && m <= b; }
  function fracEcoulee(p) {
    const [a, b] = periodRange(p);
    const start = new Date(YEAR, a, 1).getTime(), end = new Date(YEAR, b + 1, 1).getTime();
    const t = U.parse(TODAY).getTime() + 86400000;
    return Math.max(0, Math.min(1, (t - start) / (end - start)));
  }

  /* ---------- État de l'interface ---------- */
  const state = {
    user: null, view: null, notifOpen: false, loginRole: null, loginMode: 'connexion', loading: true, medias: { photos: [], video: false, logos: [] }, cfg: { inscriptionParticipants: true, regions: [] }, info: null, mdpForce: false, tabs: {}, closed: new Set(),
    f: { region: 'all', formation: 'all', public: 'all', periode: 'Y' },
    list: { q: '', etat: 'all', formation: 'all', region: 'all', formateur: 'all', type: 'all', dstatut: 'all' }
  };

  const NAV = {
    central: [['dashboard', 'Tableau de bord'], ['catalogue', 'Catalogue des formations'], ['sessions', 'Sessions du plan'], ['planning', 'Planification'], ['demandes', 'Reports et annulations'], ['comptes', 'Comptes'], ['donnees', 'Chargement des données'], ['participants', 'Participants']],
    regional: [['dashboard', 'Tableau de bord'], ['planning', 'Planification'], ['suivi', 'Suivi de réalisation'], ['demandes', 'Demandes des participants'], ['participants', 'Participants'], ['comptes', 'Comptes à approuver'], ['formateurs', 'Formateurs']],
    formateur: [['mes_sessions', 'Mes sessions'], ['indispos', 'Mes indisponibilités'], ['mes_demandes', 'Mes demandes']],
    participant: [['p_sessions', 'Mes formations'], ['p_parcours', 'Mon parcours']]
  };
  const ROLE_LABEL = { central: 'Administrateur central', regional: 'Administrateur régional', formateur: 'Formateur', participant: 'Participant' };
  if (state.user) state.view = NAV[state.user.role][0][0];

  /* ---------- Notifications ---------- */
  function notify(target, texte) {
    db.notifications.unshift(Object.assign({ id: 'N' + (++db.seq.notif), texte, date: TODAY, lu: false }, target));
  }
  function mesNotifs() {
    const u = state.user;
    return db.notifications.filter((n) => n.toUser === u.id || (n.toRole && n.toRole === u.role && (!n.toRegion || n.toRegion === u.regionId)));
  }
  function hist(s, texte) { s.historique.push({ date: TODAY, texte }); }

  /* ---------- Sessions visibles ---------- */
  function scopeSessions() {
    const u = state.user;
    if (u.role === 'central') return db.sessions;
    if (u.role === 'regional') return db.sessions.filter((s) => s.regionId === u.regionId);
    if (u.role === 'participant') return db.sessions.filter((s) => (s.participantIds || []).includes(u.participantId));
    return db.sessions.filter((s) => s.formateurId === u.id);
  }
  function dashSessions(ignorePeriode) {
    const u = state.user, f = state.f;
    return db.sessions.filter((s) =>
      (u.role === 'regional' ? s.regionId === u.regionId : (f.region === 'all' || s.regionId === f.region)) &&
      (f.formation === 'all' || s.formationId === f.formation) &&
      (f.public === 'all' || F(s.formationId).public === f.public) &&
      (ignorePeriode || inPeriod(s, f.periode)));
  }

  function kpis(list, periode) {
    const k = { prevues: list.length, realisees: 0, annulees: 0, nonPlan: 0, reportees: 0, aConfirmer: 0, echues: 0, jp: 0, jpObj: 0, enAttente: 0 };
    list.forEach((s) => {
      const f = F(s.formationId); const e = etat(s).key;
      if (s.statut === 'realisee') { k.realisees++; k.jp += (s.presents || 0) * f.duree; }
      if (s.statut === 'annulee' || s.statut === 'non_realisee') k.annulees++;
      if (s.statut === 'non_planifiee') k.nonPlan++;
      if (s.nbReports > 0) k.reportees++;
      if (e === 'a_confirmer' || e === 'declaree') k.aConfirmer++;
      if (e === 'demande') k.enAttente++;
      if (s.dateFin && s.dateFin < TODAY) k.echues++;
      k.jpObj += s.inscrits * f.duree;
    });
    k.taux = k.prevues ? k.realisees / k.prevues : 0;
    k.avancement = k.echues ? k.realisees / k.echues : 0;
    k.frac = fracEcoulee(periode);
    k.trajectoire = Math.round(k.prevues * k.frac);
    k.ecart = k.realisees - k.trajectoire;
    k.projection = k.frac > 0.05 ? Math.round(k.realisees / k.frac) : null;
    return k;
  }

  /* ---------- Petits composants ---------- */
  function select(key, label, opts, val, attr) {
    const id = 'sel-' + key.replace('.', '-');
    return `<label class="field" for="${id}"><span>${label}</span>
      <select id="${id}" ${attr || `data-filter="${key}"`}>${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  }
  const searchBox = (ph) => `<label class="field grow" for="q-search"><span>Recherche</span><input id="q-search" type="search" data-search="1" value="${esc(state.list.q)}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  const btn = (action, label, data, cls) => `<button type="button" class="btn ${cls || ''}" data-action="${action}" ${Object.entries(data || {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${label}</button>`;
  const codeLink = (s) => `<button type="button" class="code-link" data-action="detail" data-id="${s.id}">${s.id}</button>`;
  function panel(title, body, extra, cls) {
    const k = String(title).replace(/<[^>]*>/g, '').replace(/[0-9]+/g, '#');
    return `<details class="panel ${cls || ''}" data-k="${esc(k)}"${state.closed.has(k) ? '' : ' open'}><summary class="panel-h"><h2>${title}</h2>${extra || ''}</summary><div class="panel-b">${body}</div></details>`;
  }
  const tabsBar = (key, items, cur) => `<div class="tabs" role="tablist">${items.map(([id, l]) => `<button type="button" role="tab" class="tab${id === cur ? ' is-on' : ''}" aria-selected="${id === cur}" data-action="tab" data-key="${key}" data-id="${id}">${l}</button>`).join('')}</div>`;
  const empty = (t) => `<p class="empty">${t}</p>`;

  /* =========================================================
     VUE : connexion (choix du profil)
     ========================================================= */
  function trainSvg() {
    const win = Array.from({ length: 10 }, (_, i) => `<rect x="${60 + i * 46}" y="66" width="32" height="20" rx="4" fill="#3A0F24"/>`).join('');
    return `<svg class="train" viewBox="0 0 700 150" role="img" aria-label="Train à grande vitesse sur une voie ferrée" preserveAspectRatio="xMaxYMax meet">
      <path d="M0 22H700M110 22V128M430 22V128" stroke="#E7C9D8" stroke-width="2" opacity=".4" fill="none"/>
      <path d="M260 54L280 36H310L330 54M295 36V22" stroke="#E7C9D8" stroke-width="3" fill="none"/>
      <path d="M30 118V70Q30 54 48 54H500Q580 54 640 104Q650 118 632 118Z" fill="#fff"/>
      <rect x="30" y="94" width="598" height="10" fill="#C9A0B5"/>${win}
      <path d="M510 62H540Q580 66 604 90H510Z" fill="#3A0F24"/>
      <g fill="#2B2F36"><circle cx="90" cy="122" r="9"/><circle cx="170" cy="122" r="9"/><circle cx="400" cy="122" r="9"/><circle cx="480" cy="122" r="9"/></g>
      <rect x="0" y="130" width="700" height="4" fill="#E7C9D8" opacity=".6"/>
      <path d="M0 142H700" stroke="#E7C9D8" stroke-width="3" stroke-dasharray="4 10" opacity=".4"/>
    </svg>`;
  }
  const ROLE_ICON = {
    formateur: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    regional: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    central: '<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/>',
    participant: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>'
  };
  const marque = (clair) => {
    const logos = (state.medias && state.medias.logos) || [];
    return `<div class="brand${clair ? ' light' : ''}${logos.length ? ' has-logo' : ''}">${logos.map((l) => `<img class="brand-logo" src="${esc(l)}" alt="ONCF">`).join('')}${logos.length ? '' : '<div class="mark" aria-hidden="true"><span></span><span></span><span></span></div>'}<div>${logos.length ? '' : `<strong>${esc(PF.BRAND.nom)}</strong>`}<small>${esc(PF.BRAND.sousTitre)}</small></div></div>`;
  };
  let heroIdx = 0;
  const medias = () => { const m = state.medias; return !!(m && (m.video || m.fixe || m.photos.length)); };
  const heroLayer = (bandeau) => {
    if (!medias()) return '';
    const m = state.medias;
    if (bandeau && m.fixe && !m.video) return `<div class="hero-layer" aria-hidden="true"><img class="hero-still" src="${esc(PF.MEDIAS.fixe)}" alt=""></div>`;
    return `<div class="hero-layer" aria-hidden="true">${m.video ? `<video class="hero-media" src="${esc(PF.MEDIAS.video)}"${m.fixe ? ` poster="${esc(PF.MEDIAS.fixe)}"` : ''} autoplay muted loop playsinline></video>` : `<div class="hero-slides">${m.photos.map((p, i) => `<img src="${esc(p)}" alt=""${i === heroIdx % m.photos.length ? ' class="is-on"' : ''}>`).join('')}</div>`}</div>`;
  };
  function viewMdpForce() {
    return `<div class="portal"><div class="portal-top"></div><div class="portal-in">
      ${marque(true)}
      <div class="portal-body"><form data-form="mdp" class="login-card" autocomplete="off"><h2>Choisissez votre mot de passe</h2><p>Votre mot de passe actuel est temporaire. Choisissez-en un nouveau (10 caractères minimum).</p>
        <label class="field" for="m-a"><span>Mot de passe temporaire</span><input id="m-a" name="actuel" type="password" required autocomplete="current-password"></label>
        <label class="field" for="m-n"><span>Nouveau mot de passe</span><input id="m-n" name="nouveau" type="password" minlength="10" required autocomplete="new-password"></label>
        <label class="field" for="m-n2"><span>Confirmer le nouveau mot de passe</span><input id="m-n2" name="nouveau2" type="password" minlength="10" required autocomplete="new-password"></label>
        <p class="form-error" role="alert" hidden></p><div class="btn-row"><button type="submit" class="btn primary">Enregistrer</button>${btn('logout', 'Annuler', {}, '')}</div></form></div></div></div>`;
  }
  function viewLogin() {
    const role = state.loginRole;
    const ROLES = [
      ['formateur', 'Formateur', 'Mes sessions, mes disponibilités et mes demandes de report'],
      ['regional', 'Administrateur régional', 'Planification, affectation des formateurs, décisions de report'],
      ['central', 'Administrateur central', 'Vue nationale, catalogue des formations et indicateurs'],
      ['participant', 'Participant', 'Mes formations, mon parcours et mes avis']
    ];
    let body;
    if (!role) {
      body = `<h2>Choisissez votre profil pour accéder à votre espace</h2>
        <div class="role-grid">${ROLES.map(([r, l, d]) => `<button type="button" class="role-btn" data-action="role" data-role="${r}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ROLE_ICON[r]}</svg>
          <strong>${l}</strong><span>${d}</span></button>`).join('')}</div>`;
    } else {
      const label = ROLES.find((x) => x[0] === role)[1];
      const hint = PF.DEMO_HINTS ? (() => { const u = db.users.find((x) => x.role === role); return `<details class="demo-hint"><summary>Compte de démonstration</summary><p>Identifiant : <b>${esc(u.email)}</b><br>Mot de passe : <b>${esc(PF.DEMO_PWD[role])}</b></p><p class="note">Affiché uniquement en mode démonstration.</p></details>`; })() : '';
      body = `<form data-form="login" class="login-card" autocomplete="off">
        <h2>Espace ${esc(label.toLowerCase())}</h2>
        <input type="hidden" name="role" value="${role}">
        <label class="field" for="l-id"><span>Identifiant (e-mail)</span><input id="l-id" name="email" type="email" required autocomplete="username"></label>
        <label class="field" for="l-pw"><span>Mot de passe</span><input id="l-pw" name="mdp" type="password" required autocomplete="current-password"></label>
        <p class="form-error" role="alert" hidden></p>
        <div class="btn-row"><button type="submit" class="btn primary">Se connecter</button>${btn('loginback', 'Retour', {}, '')}</div>
        ${hint}
      </form>`;
    }
    if (role) {
      const champ = (id, nom, lib, type, extra) => `<label class="field" for="${id}"><span>${lib}</span><input id="${id}" name="${nom}" type="${type || 'text'}" required ${extra || ''}></label>`;
      const mdps = (p) => champ('s-pw', p || 'password', 'Mot de passe (10 caractères minimum)', 'password', 'minlength="10" autocomplete="new-password"') + champ('s-pw2', (p || 'password') + '2', 'Confirmer le mot de passe', 'password', 'minlength="10" autocomplete="new-password"');
      const fin = (lib) => `<p class="form-error" role="alert" hidden></p><div class="btn-row"><button type="submit" class="btn primary">${lib}</button>${btn('loginback', 'Retour', {}, '')}</div></form>`;
      const second = role === 'participant' ? (state.cfg.inscriptionParticipants ? ['Créer mon compte', `<form data-form="inscription" class="login-card" autocomplete="off"><h2>Créer mon compte participant</h2>${champ('s-nom', 'nom', 'Nom et prénom', 'text', 'maxlength="80"')}${champ('s-mail', 'email', 'Adresse e-mail', 'email', 'autocomplete="username"')}${champ('s-mat', 'matricule', 'Matricule (votre numéro d’agent ONCF)', 'text', 'maxlength="30"')}${mdps()}<p class="hint">Votre compte sera activé après approbation d’un responsable.</p>${fin('Créer mon compte')}`] : null)
        : ['J’ai une invitation', `<form data-form="invitation" class="login-card" autocomplete="off"><h2>Créer mon compte avec une invitation</h2>${champ('s-code', 'code', 'Code d’invitation reçu de l’administrateur', 'text', 'autocomplete="off"')}${champ('s-nom', 'nom', 'Nom et prénom', 'text', 'maxlength="80"')}${champ('s-mail', 'email', 'Adresse e-mail', 'email', 'autocomplete="username"')}${mdps()}${fin('Créer mon compte')}`];
      const on = (m) => (state.loginMode === m ? ' is-on' : '');
      const info = state.info ? `<div class="callout t-ok portal-info">${esc(state.info)}</div>` : '';
      body = info + (second ? `<div class="mode-tabs"><button type="button" class="tab${on('connexion')}" data-action="mode" data-mode="connexion">Se connecter</button><button type="button" class="tab${on('inscription')}" data-action="mode" data-mode="inscription">${second[0]}</button></div>${state.loginMode === 'inscription' ? second[1] : body}` : body);
    }
    return `<div class="portal${medias() ? ' has-media' : ''}">${heroLayer()}
      <div class="portal-top"></div>
      <div class="portal-in">
        ${marque(true)}
        <div class="portal-body">${body}</div>
        ${medias() ? '' : trainSvg()}
      </div>
      <p class="portal-note">ONCF / IFF, plateforme de pilotage du plan de formation. Vos données sont protégées : chaque profil ne voit que son périmètre.</p>
    </div>`;
  }

  /* =========================================================
     Cadre de l'application (en-tête, menu, bandeau, pied de page)
     ========================================================= */
  const ICONS = {
    dashboard: '<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/>',
    catalogue: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5m4-2v13"/>',
    sessions: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    planning: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    mes_sessions: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    suivi: '<path d="m5 12 4 4 10-10"/>',
    demandes: '<path d="M4 4h16v12H8l-4 4z"/>',
    mes_demandes: '<path d="M4 4h16v12H8l-4 4z"/>',
    comptes: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 8v6m-3-3h6"/>',
    donnees: '<path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3"/>',
    indispos: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M9 14l6 5m0-5l-6 5"/>',
    p_sessions: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    p_parcours: '<path d="M4 19h4v-5h4V9h4V4h4"/>',
    participants: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0m1-9.5a3 3 0 1 0 0-6m2 15.5a6 6 0 0 0-3-5"/>',
    formateurs: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0m1-9.5a3 3 0 1 0 0-6m2 15.5a6 6 0 0 0-3-5"/>'
  };
  function shell(content, title) {
    const u = state.user;
    const notifs = mesNotifs();
    const nonLues = notifs.filter((n) => !n.lu).length;
    const pending = u.role === 'central' ? db.demandes.filter((d) => d.statut === 'en_attente' && d.etape !== 'regional').length : u.role === 'regional' ? db.demandes.filter((d) => d.etape === 'regional' && d.statut === 'en_attente').length : 0;
    const aSuivre = u.role === 'regional' ? db.sessions.filter((s) => s.regionId === u.regionId && ['a_confirmer', 'declaree'].includes(etat(s).key)).length : 0;
    const counts = { demandes: pending, suivi: aSuivre };
    const scope = u.role === 'central' ? 'Niveau national' : u.role === 'participant' ? 'Agent PM' : `Lieu de formation ${R(u.regionId).nom}`;
    const navBtns = (cls) => NAV[u.role].map(([v, l]) => `<button type="button" class="${cls}${state.view === v && cls === 'nav-i' ? ' is-on' : ''}" data-action="nav" data-view="${v}">${cls === 'nav-i' ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[v] || ''}</svg>` : ''}${l}${cls === 'nav-i' && counts[v] ? `<span class="count">${counts[v]}</span>` : ''}</button>`).join('');
    return `
    <div class="site">
      <div class="util"><div class="util-in">
        <span>Plateforme de pilotage du plan de formation ferroviaire</span>
        <div class="util-r">
          <span class="util-date">${fmt(TODAY)}</span>
          <div class="notif">
            <button type="button" class="bell" data-action="notifs" aria-expanded="${state.notifOpen}" aria-label="Notifications (${nonLues} non lues)">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z"/></svg>
              ${nonLues ? `<span class="dot">${nonLues}</span>` : ''}
            </button>
            ${state.notifOpen ? `<div class="notif-panel" role="dialog" aria-label="Notifications">
              <header><strong>Notifications</strong>${nonLues ? btn('notifs-lues', 'Tout marquer comme lu', {}, 'ghost xs') : ''}</header>
              <ul>${notifs.slice(0, 12).map((n) => `<li class="${n.lu ? '' : 'unread'}"><p>${esc(n.texte)}</p><time>${fmt(n.date)}</time></li>`).join('') || '<li><p>Aucune notification.</p></li>'}</ul>
            </div>` : ''}
          </div>
        </div>
      </div></div>
      <header class="brandbar"><div class="brandbar-in">
        ${marque(false)}
        <div class="util-r">
          <div class="who-me"><b>${esc(u.nom)}</b><span>${ROLE_LABEL[u.role]}, ${esc(scope)}</span></div>
          <details class="usermenu"><summary>Mon compte</summary><div class="pop">
            <button type="button" data-action="mdp">Changer mon mot de passe</button>
            <button type="button" data-action="logout">Changer de profil</button>
          </div></details>
        </div>
      </div></header>
      <nav class="menubar" aria-label="Navigation principale"><div class="menubar-in">${navBtns('nav-i')}</div></nav>
      <div class="titleband${medias() ? ' has-media' : ''}${state.medias && state.medias.fixe ? ' has-still' : ''}">${heroLayer(true)}<div class="titleband-in">
        <div><h1>${title}</h1><div class="crumbs">Accueil » ${ROLE_LABEL[u.role]} » ${title}</div></div>
        ${medias() ? '' : trainSvg()}
      </div></div>
      <main class="content" id="content">${content}</main>
      <footer class="site-foot">
        <div class="foot-in">
          <section><h3>Plan du site</h3><ul>${NAV[u.role].map(([v, l]) => `<li><button type="button" class="flink" data-action="nav" data-view="${v}">${l}</button></li>`).join('')}</ul></section>
          <section><h3>Nos formations</h3><ul>${db.formations.slice(0, 6).map((x) => `<li>${esc(x.intitule)}</li>`).join('')}</ul></section>
          <section><h3>Contact</h3><p>Direction de la Formation<br>Maroc<br>formation@votre-entreprise.ma</p></section>
          <section><h3>Horaires</h3><p>Du lundi au vendredi<br><strong>8h30 à 17h00</strong><br>Fermé le week-end.</p></section>
        </div>
        <div class="foot-bar">© ONCF / IFF ${YEAR}${PF.MEDIAS.credits ? ' | Photos : ' + esc(PF.MEDIAS.credits) : ''} | Plan du site | Conditions générales d’utilisation | Mentions légales</div>
      </footer>
    </div>`;
  }

  /* =========================================================
     VUE : tableau de bord (central et régional)
     ========================================================= */
  function viewDashboard() {
    const u = state.user, f = state.f, isC = u.role === 'central';
    const list = dashSessions();
    const k = kpis(list, f.periode);
    const [pa, pb] = periodRange(f.periode);

    const filters = `<div class="filters">
      ${isC ? select('f.region', 'Lieu de formation', [['all', 'Tous les lieux']].concat(db.regions.map((r) => [r.id, r.nom])), f.region) : ''}
      ${select('f.formation', 'Formation', [['all', 'Toutes les formations']].concat(db.formations.map((x) => [x.id, `${x.code}, ${x.intitule}`])), f.formation)}
      ${select('f.public', 'Public formé', [['all', 'Tous les publics']].concat(publics().map((p) => [p, p])), f.public)}
      ${select('f.periode', 'Période', PERIODES, f.periode)}
    </div>`;

    const tone = (p) => (p >= 0.8 ? 'ok' : p >= 0.6 ? 'warn' : 'bad');
    const kpiRow = `<div class="kpis">
      <div class="kpi lead-kpi"><span class="kpi-l">Taux de réalisation</span><strong class="kpi-v">${pct(k.taux)}</strong>
        <span class="kpi-s">${k.realisees} réalisées sur ${k.prevues} prévues</span>${C.meter(k.taux, 'accent')}</div>
      <div class="kpi"><span class="kpi-l">Avancement à date</span><strong class="kpi-v">${pct(k.avancement)}</strong>
        <span class="kpi-s">${k.realisees} / ${k.echues} sessions échues</span>${C.meter(k.avancement, tone(k.avancement))}</div>
      <div class="kpi"><span class="kpi-l">Sessions reportées</span><strong class="kpi-v">${k.reportees}</strong>
        <span class="kpi-s">${k.enAttente} demande(s) en attente</span></div>
      <div class="kpi"><span class="kpi-l">Annulées / non réalisées</span><strong class="kpi-v">${k.annulees}</strong>
        <span class="kpi-s">${k.prevues ? pct(k.annulees / k.prevues) : '—'} du plan</span></div>
      <div class="kpi"><span class="kpi-l">Non planifiées</span><strong class="kpi-v">${k.nonPlan}</strong>
        <span class="kpi-s">sans date ni formateur</span></div>
      <div class="kpi"><span class="kpi-l">Jours-participants</span><strong class="kpi-v">${nf(k.jp)}</strong>
        <span class="kpi-s">sur ${nf(k.jpObj)} visés (${k.jpObj ? pct(k.jp / k.jpObj) : '—'})</span></div>
    </div>`;

    const ecTone = k.ecart >= 0 ? 'ok' : k.ecart >= -Math.max(2, k.prevues * 0.1) ? 'warn' : 'bad';
    const perfLabel = f.periode === 'Y' ? 'annuel' : 'de la période';
    const perf = panel(`Écart à l’objectif ${perfLabel}`, `
      <dl class="perf">
        <div><dt>Objectif</dt><dd>${k.prevues}<small>sessions</small></dd></div>
        <div><dt>Attendu à date</dt><dd>${k.trajectoire}<small>trajectoire linéaire, ${pct(k.frac)} écoulé</small></dd></div>
        <div><dt>Réalisé</dt><dd>${k.realisees}<small>sessions validées</small></dd></div>
        <div class="t-${ecTone}-text"><dt>Écart</dt><dd>${k.ecart > 0 ? '+' : ''}${k.ecart}<small>${k.ecart >= 0 ? 'en avance sur la trajectoire' : 'en retard sur la trajectoire'}</small></dd></div>
        <div><dt>Reste à réaliser</dt><dd>${Math.max(0, k.prevues - k.realisees - k.annulees)}<small>${k.aConfirmer} réalisation(s) à confirmer</small></dd></div>
      </dl>
      ${k.projection != null && k.frac < 1 ? `<p class="note">Au rythme actuel, la projection de fin de période est de <strong>${k.projection}</strong> sessions réalisées pour un objectif de ${k.prevues}.</p>` : ''}
    `);

    // Volumétrie mensuelle (année entière, période sélectionnée mise en avant)
    const yearList = dashSessions(true);
    const curM = U.parse(TODAY).getMonth();
    const cols = MOIS_X.map((lab, m) => {
      const ms = yearList.filter((s) => monthOf(s) === m);
      const c = (fn) => ms.filter(fn).length;
      const rep = c((s) => s.nbReports > 0);
      return {
        label: lab, current: m === curM, dim: m < pa || m > pb, note: rep ? `↻${rep}` : '',
        segs: [
          { name: 'Réalisées', tone: 'ok', v: c((s) => s.statut === 'realisee') },
          { name: 'Planifiées', tone: 'info', v: c((s) => s.statut === 'planifiee') },
          { name: 'Annulées / non réalisées', tone: 'bad', v: c((s) => s.statut === 'annulee' || s.statut === 'non_realisee') },
          { name: 'Non planifiées', tone: 'muted', v: c((s) => s.statut === 'non_planifiee') }
        ]
      };
    });
    const monthly = panel('Volumétrie des sessions par mois', C.columns(cols, [
      { name: 'Réalisées', tone: 'ok' }, { name: 'Planifiées', tone: 'info' }, { name: 'Annulées / non réalisées', tone: 'bad' }, { name: 'Non planifiées', tone: 'muted' }
    ]) + '<p class="note">↻ nombre de sessions reportées dans le mois. Le mois en cours est souligné.</p>', '', 'span-2');

    // Répartition : régions (central) ou formateurs (régional / lieu filtré)
    let breakdown;
    if (isC && f.region === 'all') {
      breakdown = panel('Réalisation par lieu de formation', C.hbars(db.regions.map((r) => {
        const l = list.filter((s) => s.regionId === r.id); const re = l.filter((s) => s.statut === 'realisee').length;
        return { label: r.nom, value: re, total: l.length, sub: `${re}/${l.length}, ${l.length ? pct(re / l.length) : '—'}` };
      })));
    } else {
      const reg = isC ? f.region : u.regionId;
      breakdown = panel('Réalisation par formateur', C.hbars(formateursDe(reg).map((fo) => {
        const l = list.filter((s) => s.formateurId === fo.id); const re = l.filter((s) => s.statut === 'realisee').length;
        return { label: fo.nom, value: re, total: l.length, sub: `${re}/${l.length}` };
      })));
    }

    // Jours-participants par public
    const byPublic = publics().map((p) => {
      const l = list.filter((s) => F(s.formationId).public === p);
      const jp = l.filter((s) => s.statut === 'realisee').reduce((a, s) => a + (s.presents || 0) * F(s.formationId).duree, 0);
      const obj = l.reduce((a, s) => a + s.inscrits * F(s.formationId).duree, 0);
      return { label: p, value: jp, total: obj, sub: `${nf(jp)} j-p, ${l.length} sess.`, tone: 'accent' };
    }).filter((r) => r.total > 0);
    const publicsPanel = panel('Jours-participants par public formé', C.hbars(byPublic) + '<p class="note">Barre pleine = objectif (inscrits × durée) ; partie colorée = jours-participants réalisés.</p>');

    // Causes des reports et annulations
    const ids = new Set(list.map((s) => s.id));
    const dems = db.demandes.filter((d) => ids.has(d.sessionId));
    const motifs = PF.MOTIFS.map((m) => ({ label: m, value: dems.filter((d) => d.motif === m).length })).filter((x) => x.value);
    const maxM = Math.max(1, ...motifs.map((x) => x.value));
    const causes = panel('Causes des demandes de report / annulation', C.hbars(motifs.map((m) => ({ label: m.label, value: m.value, total: maxM, sub: String(m.value), tone: 'warn' })).map((x) => Object.assign(x, { total: x.value })), { solid: true }) +
      `<p class="note">${dems.length} demande(s) sur la sélection : ${dems.filter((d) => d.statut === 'acceptee').length} acceptée(s), ${dems.filter((d) => d.statut === 'refusee').length} refusée(s), ${dems.filter((d) => d.statut === 'en_attente').length} en attente.</p>`);

    // Tableau par formation
    const rows = db.formations.map((fo) => {
      const l = list.filter((s) => s.formationId === fo.id);
      if (!l.length) return null;
      const kk = kpis(l, f.periode);
      return { fo, kk };
    }).filter(Boolean);
    const table = panel('Suivi par formation', rows.length ? `<div class="table-wrap"><table class="tbl">
      <thead><tr><th>Formation</th><th class="num">Prévues</th><th class="num">Réalisées</th><th class="num">Reportées</th><th class="num">Annulées</th><th class="num">Non plan.</th><th>Taux de réalisation</th><th class="num">Jours-part.</th><th class="num">Écart</th></tr></thead>
      <tbody>${rows.map(({ fo, kk }) => `<tr>
        <td><span class="mono dim">${esc(fo.code)}</span> ${esc(fo.intitule)}</td>
        <td class="num">${kk.prevues}</td><td class="num">${kk.realisees}</td><td class="num">${kk.reportees}</td><td class="num">${kk.annulees}</td><td class="num">${kk.nonPlan}</td>
        <td><span class="inline-meter">${C.meter(kk.taux, tone(kk.taux))}<span class="num">${pct(kk.taux)}</span></span></td>
        <td class="num">${nf(kk.jp)}</td>
        <td class="num ${kk.ecart < 0 ? 'neg' : 'pos'}">${kk.ecart > 0 ? '+' : ''}${kk.ecart}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune session ne correspond aux filtres.'), '', 'span-2');

    // Croisement formation × lieu (central)
    let heat = '';
    if (isC && f.region === 'all') {
      heat = panel('Croisement formation × lieu de formation', `<div class="table-wrap"><table class="tbl heat">
        <thead><tr><th>Formation</th>${db.regions.map((r) => `<th class="num">${esc(r.nom)}</th>`).join('')}</tr></thead>
        <tbody>${db.formations.filter((fo) => f.formation === 'all' || fo.id === f.formation).map((fo) => `<tr><td><span class="mono dim">${esc(fo.code)}</span></td>${db.regions.map((r) => {
          const l = list.filter((s) => s.formationId === fo.id && s.regionId === r.id);
          if (!l.length) return '<td class="num cell-empty">—</td>';
          const re = l.filter((s) => s.statut === 'realisee').length; const p = re / l.length;
          return `<td class="num cell${p >= 0.6 ? ' hi' : ''}" style="--p:${Math.round(p * 100)}%" title="${esc(fo.intitule)}, ${esc(r.nom)} : ${re} réalisée(s) sur ${l.length}">${re}/${l.length}</td>`;
        }).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="note">Sessions réalisées / prévues. Plus la case est foncée, plus le taux de réalisation est élevé.</p>`, '', 'span-2');
    }

    /* Indicateurs de performance : reprise de la feuille « recap KPI PDC PM »
       Heures = JP x 8 ; moyenne par agent = heures / effectif moyen PM (1128), comme dans le canevas. */
    const HEURES_JOUR = 8, EFFECTIF_MOYEN = 1128;
    const r2 = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    const tx = (a, b) => (b ? pct(a / b) : '—');
    const agg = (l) => l.reduce((a, s) => {
      const d = F(s.formationId).duree;
      a.pp += s.inscrits; a.jpp += s.inscrits * d;
      if (s.statut === 'realisee') { a.pr += s.presents || 0; a.jpr += (s.presents || 0) * d; }
      return a;
    }, { pp: 0, pr: 0, jpp: 0, jpr: 0 });
    const gl = agg(list);
    const hPrev = gl.jpp * HEURES_JOUR, hReal = gl.jpr * HEURES_JOUR;
    const perfCards = `<div class="kpis">
      <div class="kpi lead-kpi"><span class="kpi-l">Taux de réalisation en heures par agent</span><strong class="kpi-v">${tx(hReal, hPrev)}</strong><span class="kpi-s">${r2(hReal / EFFECTIF_MOYEN)} h réalisées sur ${r2(hPrev / EFFECTIF_MOYEN)} h prévues par agent</span>${C.meter(hPrev ? hReal / hPrev : 0, 'accent')}</div>
      <div class="kpi"><span class="kpi-l">Taux de réalisation en participants</span><strong class="kpi-v">${tx(gl.pr, gl.pp)}</strong><span class="kpi-s">${nf(gl.pr)} présents sur ${nf(gl.pp)} prévus</span>${C.meter(gl.pp ? gl.pr / gl.pp : 0, 'accent')}</div>
      <div class="kpi"><span class="kpi-l">Taux de réalisation en jours-participants</span><strong class="kpi-v">${tx(gl.jpr, gl.jpp)}</strong><span class="kpi-s">${nf(gl.jpr)} JP réalisés sur ${nf(gl.jpp)} prévus</span>${C.meter(gl.jpp ? gl.jpr / gl.jpp : 0, 'accent')}</div>
      <div class="kpi"><span class="kpi-l">Heures moyennes par agent, prévu</span><strong class="kpi-v">${r2(hPrev / EFFECTIF_MOYEN)} h</strong><span class="kpi-s">${nf(hPrev)} heures de participation prévues</span></div>
      <div class="kpi"><span class="kpi-l">Heures moyennes par agent, réalisé</span><strong class="kpi-v">${r2(hReal / EFFECTIF_MOYEN)} h</strong><span class="kpi-s">${nf(hReal)} heures de participation réalisées</span></div>
    </div>`;
    const perfTable = (rows, first) => `<div class="table-wrap"><table class="tbl"><thead><tr><th>${first}</th><th class="num">Participants prévus</th><th class="num">Participants réalisés</th><th class="num">Taux participants</th><th class="num">JP prévus</th><th class="num">JP réalisés</th><th class="num">Taux JP</th><th class="num">Heures prévues</th><th class="num">Heures réalisées</th></tr></thead><tbody>${
      rows.map(([lab, a]) => `<tr><td>${lab}</td><td class="num">${nf(a.pp)}</td><td class="num">${nf(a.pr)}</td><td class="num">${tx(a.pr, a.pp)}</td><td class="num">${nf(a.jpp)}</td><td class="num">${nf(a.jpr)}</td><td class="num">${tx(a.jpr, a.jpp)}</td><td class="num">${nf(a.jpp * HEURES_JOUR)}</td><td class="num">${nf(a.jpr * HEURES_JOUR)}</td></tr>`).join('') || `<tr><td colspan="9">${empty('Aucune donnée pour ces filtres.')}</td></tr>`}</tbody></table></div>`;
    const groupBy = (keyFn) => { const m = new Map(); list.forEach((s) => { const k = keyFn(s); if (!m.has(k)) m.set(k, []); m.get(k).push(s); }); return [...m].map(([k, l]) => [esc(k), agg(l)]); };
    const perfPanels = `<div class="grid one">
      ${panel('Situation des réalisations', perfTable([['Présentiel', gl]], 'Type'))}
      ${panel('Par catégorie de fonction', perfTable(groupBy((s) => F(s.formationId).public), 'Catégorie'))}
      ${panel('Par formation', perfTable(groupBy((s) => `${F(s.formationId).code}, ${F(s.formationId).intitule}`).sort((x, y) => y[1].jpp - x[1].jpp), 'Formation'))}
      <p class="note">Hypothèses reprises du canevas : 1 jour de formation = ${HEURES_JOUR} heures, effectif moyen PM = ${nf(EFFECTIF_MOYEN)} agents. Participants prévus = inscrits, réalisés = présents des sessions réalisées. Les valeurs réelles apparaîtront quand les effectifs prévus et réalisés seront renseignés.</p>
    </div>`;
    const cur = state.tabs.dash || 'synthese';
    const panes = {
      synthese: `${kpiRow}<div class="grid">${perf}${breakdown}</div>`,
      perf: `${perfCards}${perfPanels}`,
      volume: `<div class="grid">${monthly}${publicsPanel}</div>`,
      formation: `<div class="grid one">${table}${heat}</div>`,
      reports: `<div class="grid one">${causes}</div>`
    };
    const items = [['synthese', 'Synthèse'], ['perf', 'Indicateurs de performance'], ['volume', 'Volumétrie'], ['formation', 'Suivi par formation'], ['reports', 'Reports et annulations']];
    return `${filters}${tabsBar('dash', items, cur)}${panes[cur]}`;
  }

  /* =========================================================
     Tableau de sessions réutilisable
     ========================================================= */
  function sessionsTable(list, opts) {
    opts = opts || {};
    if (!list.length) return empty('Aucune session ne correspond à ces critères.');
    return `<div class="table-wrap"><table class="tbl">
      <thead><tr><th>Session</th><th>Formation</th>${opts.region ? '<th>Lieu</th>' : ''}<th>Dates</th><th>Formateur</th><th class="num">Inscrits</th><th>État</th>${opts.actions ? '<th><span class="sr">Actions</span></th>' : ''}</tr></thead>
      <tbody>${list.map((s) => {
        const fo = F(s.formationId); const e = etat(s);
        const fm = s.formateurId ? USR(s.formateurId).nom : '<span class="dim">Non affecté</span>';
        return `<tr>
          <td>${codeLink(s)}${s.nbReports ? `<span class="rep" title="Reportée ${s.nbReports} fois">↻${s.nbReports}</span>` : ''}</td>
          <td><span class="mono dim">${esc(fo.code)}</span> ${esc(fo.intitule)}</td>
          ${opts.region ? `<td>${esc(R(s.regionId).nom)}</td>` : ''}
          <td class="nowrap">${s.dateDebut ? fmtRange(s.dateDebut, s.dateFin) : (s.moisCible == null ? '<span class="dim">À planifier</span>' : `<span class="dim">Prévue en ${MOIS_L[s.moisCible].toLowerCase()}</span>`)}</td>
          <td>${s.formateurId ? esc(fm) : fm}</td>
          <td class="num">${s.statut === 'realisee' ? `${s.presents}/${s.inscrits}` : s.inscrits}</td>
          <td>${badge(e)}</td>
          ${opts.actions ? `<td class="act">${regionalAction(s, e)}</td>` : ''}
        </tr>`;
      }).join('')}</tbody></table></div>`;
  }
  function regionalAction(s, e) {
    const central = state.user.role === 'central'; const detail = btn('detail', 'Détail', { id: s.id }, 'ghost xs');
    switch (e.key) {
      case 'non_planifiee': return central ? btn('planifier', 'Planifier', { id: s.id }, 'primary xs') : detail;
      case 'planifiee': case 'en_cours': return central ? btn('modifier', 'Modifier', { id: s.id }, 'xs') : detail;
      case 'a_confirmer': case 'declaree': return central ? detail : btn('valider', 'Valider la réalisation', { id: s.id }, 'primary xs');
      case 'demande': return central ? btn('traiter', 'Traiter la demande', { id: s.demandeId }, 'warn xs') : detail;
      default: return detail;
    }
  }
  function filterList(list, keys) {
    const L = state.list; const q = L.q.trim().toLowerCase();
    return list.filter((s) => {
      if (keys.includes('etat') && L.etat !== 'all' && etat(s).key !== L.etat) return false;
      if (keys.includes('formation') && L.formation !== 'all' && s.formationId !== L.formation) return false;
      if (keys.includes('region') && L.region !== 'all' && s.regionId !== L.region) return false;
      if (keys.includes('formateur') && L.formateur !== 'all' && (L.formateur === 'none' ? s.formateurId : s.formateurId !== L.formateur)) return false;
      if (q) {
        const fo = F(s.formationId); const fm = s.formateurId ? USR(s.formateurId).nom : '';
        if (!`${s.id} ${fo.code} ${fo.intitule} ${fm}`.toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort(sortSessions);
  }
  const listSelect = (key, label, opts) => select('list.' + key, label, opts, state.list[key]);
  const formationOpts = () => [['all', 'Toutes les formations']].concat(db.formations.map((x) => [x.id, `${x.code}, ${x.intitule}`]));

  /* =========================================================
     VUES : administrateur régional
     ========================================================= */
  function feriesPanel() {
    const prochains = feriesActifs().filter((x) => x >= TODAY).sort().slice(0, 8); const man = (db.feries || []).filter((x) => x.source === 'manuel');
    return `<p class="note">Sont exclus de la planification : les week-ends et les jours fériés. Les fêtes religieuses sont prévisionnelles (confirmées après observation de la lune) : ajoutez ici un jour exceptionnel annoncé.</p>
      <p><strong>À venir :</strong> ${prochains.map((x) => fmt(x)).join(', ')}</p>
      <form data-form="ferie" class="form"><div class="row2"><label class="field" for="fe-d"><span>Ajouter un jour férié exceptionnel</span><input id="fe-d" type="date" name="date" min="${TODAY}" required></label><label class="field" for="fe-l"><span>Libellé</span><input id="fe-l" name="libelle" maxlength="80"></label></div><div class="form-act"><button type="submit" class="btn xs">Ajouter</button></div></form>
      ${man.length ? `<ul class="plain">${man.map((x) => `<li>${fmt(x.date)}, ${esc(x.libelle || 'Jour exceptionnel')} ${btn('ferie-del', 'Retirer', { date: x.date }, 'xs')}</li>`).join('')}</ul>` : ''}
      <p class="note">Avec le serveur, ces dates se synchronisent automatiquement avec un calendrier en ligne (par exemple Google Agenda, « Jours fériés au Maroc »).</p>`;
  }
  function viewPlanning() {
    const u = state.user; const central = u.role === 'central';
    const base = scopeSessions();
    const list = filterList(base, central ? ['etat', 'formation', 'formateur', 'region'] : ['etat', 'formation', 'formateur']);
    const np = base.filter((s) => s.statut === 'non_planifiee').length;
    return `
      <div class="toolbar">
        <div class="filters tight">
          ${searchBox('Code, formation, formateur…')}
          ${central ? listSelect('region', 'Lieu de formation', [['all', 'Tous les lieux']].concat(db.regions.map((r) => [r.id, r.nom]))) : ''}
          ${listSelect('etat', 'État', ETAT_FILTRES)}
          ${listSelect('formation', 'Formation', formationOpts())}
          ${listSelect('formateur', 'Formateur', [['all', 'Tous'], ['none', 'Non affecté']].concat(formateursDe(u.regionId).map((x) => [x.id, x.nom])))}
        </div>
        ${central ? btn('auto', 'Planification automatique', {}, 'primary') : ''}<a class="btn" href="/api/export/plan.csv" download>Exporter (Excel)</a>
      </div>
      ${np ? `<div class="callout t-muted">${np} session(s) n’ont encore ni date ni formateur.${central ? ' Lancez la planification automatique pour obtenir une proposition, ou utilisez « Planifier » une à une.' : ' Elles seront planifiées par l’administrateur central.'}</div>` : ''}
      ${panel(`Planning des sessions, ${list.length} résultat(s)`, sessionsTable(list, { actions: true, region: central }))}
      ${central ? panel('Jours fériés pris en compte', feriesPanel()) : ''}`;
  }

  function viewSuivi() {
    const base = scopeSessions();
    const declarees = base.filter((s) => etat(s).key === 'declaree').sort(sortSessions);
    const aConf = base.filter((s) => etat(s).key === 'a_confirmer').sort(sortSessions);
    const prochaines = base.filter((s) => s.statut === 'planifiee' && s.dateDebut > TODAY && s.dateDebut <= U.addDays(TODAY, 30)).sort(sortSessions);
    const k = kpis(base, 'Y');
    return `
      <div class="kpis compact">
        <div class="kpi"><span class="kpi-l">Réalisées</span><strong class="kpi-v">${k.realisees}</strong><span class="kpi-s">sur ${k.prevues} prévues</span></div>
        <div class="kpi"><span class="kpi-l">Déclarées à valider</span><strong class="kpi-v">${declarees.length}</strong><span class="kpi-s">par les formateurs</span></div>
        <div class="kpi"><span class="kpi-l">Sans déclaration</span><strong class="kpi-v">${aConf.length}</strong><span class="kpi-s">date passée</span></div>
        <div class="kpi"><span class="kpi-l">Dans les 30 jours</span><strong class="kpi-v">${prochaines.length}</strong><span class="kpi-s">sessions à venir</span></div>
      </div>
      <div class="grid">
        ${panel('Réalisations déclarées par les formateurs', sessionsTable(declarees, { actions: true }), '', 'span-2')}
        ${panel('Sessions passées sans déclaration', sessionsTable(aConf, { actions: true }) + (aConf.length ? '<p class="note">Relancez le formateur ou confirmez directement la réalisation (ou la non-réalisation) de la session.</p>' : ''), '', 'span-2')}
        ${panel('Sessions des 30 prochains jours', sessionsTable(prochaines, { actions: true }), '', 'span-2')}
      </div>`;
  }

  function demandeCard(d, actions) {
    const s = S(d.sessionId); const fo = F(s.formationId); const fm = USR(d.formateurId);
    const st = { en_attente: ['En attente', 'warn'], acceptee: ['Acceptée', 'ok'], refusee: ['Refusée, maintenue', 'muted'] }[d.statut];
    return `<article class="dem">
      <header><span class="badge t-${d.type === 'report' ? 'info' : 'bad'}">${d.type === 'report' ? 'Report' : 'Annulation'}</span><span class="badge t-${st[1]}">${st[0]}</span><span class="mono dim">${d.id}</span></header>
      <h3>${esc(fo.intitule)}</h3>
      <p class="meta">${codeLink(s)}, ${fmtRange(s.dateDebut, s.dateFin)}, ${esc(fm.nom)}</p>
      ${d.origine === 'participant' ? `<p class="meta">Demandé par ${esc(d.demandeur || 'un participant')}</p>` : ''}
      <p class="cause"><strong>${esc(d.motif)}</strong>${d.commentaire ? ` — ${esc(d.commentaire)}` : ''}</p>
      ${d.type === 'report' && d.nouvelleDate ? `<p class="meta">Nouvelle date proposée : <strong>${fmt(d.nouvelleDate)}</strong></p>` : ''}
      ${d.statut !== 'en_attente' && d.decisionCommentaire ? `<p class="meta">Décision du ${fmt(d.dateDecision)} : ${esc(d.decisionCommentaire)}</p>` : ''}
      <footer><span class="dim">Déposée le ${fmt(d.dateDemande)}</span>${actions || ''}</footer>
    </article>`;
  }

  function viewDemandesRegional() {
    const u = state.user;
    const all = db.demandes.filter((d) => d.regionId === u.regionId);
    const pend = all.filter((d) => d.statut === 'en_attente').sort((a, b) => S(a.sessionId).dateDebut.localeCompare(S(b.sessionId).dateDebut));
    const done = all.filter((d) => d.statut !== 'en_attente').sort((a, b) => (b.dateDecision || '').localeCompare(a.dateDecision || ''));
    return `
      ${panel(`Demandes en attente de décision, ${pend.length}`, pend.length ? `<div class="dem-grid">${pend.map((d) => demandeCard(d, (d.etape === 'regional' ? '<span class="dim">En attente de l’avis du régional</span>' : btn('traiter', 'Examiner et décider', { id: d.id }, 'primary sm')))).join('')}</div>` : empty('Aucune demande en attente. Les nouvelles demandes des formateurs apparaîtront ici.'))}
      ${panel('Historique des décisions', demandesTable(done, false))}`;
  }

  function demandesTable(list, region) {
    if (!list.length) return empty('Aucune demande.');
    const st = { en_attente: ['En attente', 'warn'], acceptee: ['Acceptée', 'ok'], refusee: ['Refusée, maintenue', 'muted'] };
    const dec = { report: 'Reportée', annulation: 'Annulée', maintien: 'Maintenue', reaffectation: 'Maintenue, formateur remplacé' };
    return `<div class="table-wrap"><table class="tbl">
      <thead><tr><th>Demande</th><th>Session</th>${region ? '<th>Lieu</th>' : ''}<th>Type</th><th>Motif</th><th>Formateur</th><th>Déposée</th><th>Statut</th><th>Décision</th></tr></thead>
      <tbody>${list.map((d) => { const s = S(d.sessionId); return `<tr>
        <td class="mono">${d.id}</td><td>${codeLink(s)} <span class="dim">${esc(F(s.formationId).code)}</span></td>
        ${region ? `<td>${esc(R(d.regionId).nom)}</td>` : ''}
        <td>${d.type === 'report' ? 'Report' : 'Annulation'}</td><td>${esc(d.motif)}</td><td>${esc(USR(d.formateurId).nom)}</td>
        <td class="nowrap">${fmt(d.dateDemande)}</td><td><span class="badge t-${st[d.statut][1]}">${st[d.statut][0]}</span></td>
        <td>${d.decision ? `${dec[d.decision]}${d.decisionPar ? ` <span class="dim">· ${esc(USR(d.decisionPar).nom)}</span>` : ''}` : (d.statut === 'en_attente' && state.user.role === 'regional' ? btn('traiter', 'Traiter', { id: d.id }, 'xs warn') : '<span class="dim">—</span>')}</td>
      </tr>`; }).join('')}</tbody></table></div>`;
  }

  function viewFormateurs() {
    const u = state.user;
    const rows = formateursDe(u.regionId).map((fo) => {
      const l = db.sessions.filter((s) => s.formateurId === fo.id);
      const re = l.filter((s) => s.statut === 'realisee');
      const avenir = l.filter((s) => s.statut === 'planifiee' && s.dateDebut > TODAY).sort(sortSessions);
      const jours = re.reduce((a, s) => a + F(s.formationId).duree, 0);
      const jPlan = l.filter((s) => s.statut !== 'annulee' && s.statut !== 'non_realisee').reduce((a, s) => a + F(s.formationId).duree, 0);
      const dem = db.demandes.filter((d) => d.formateurId === fo.id).length;
      return `<tr>
        <td><strong>${esc(fo.nom)}</strong></td>
        <td>${fo.specialites.map((x) => `<span class="chip">${esc(x)}</span>`).join(' ')}</td>
        <td class="num">${l.length}</td><td class="num">${re.length}</td><td class="num">${avenir.length}</td>
        <td class="num">${jours} / ${jPlan}</td><td class="num">${dem}</td>
        <td class="nowrap">${avenir[0] ? `${codeLink(avenir[0])} ${fmt(avenir[0].dateDebut)}` : '<span class="dim">—</span>'}</td>
      </tr>`;
    });
    return panel('Charge des formateurs du même lieu', `<div class="table-wrap"><table class="tbl">
      <thead><tr><th>Formateur</th><th>Spécialités</th><th class="num">Sessions</th><th class="num">Réalisées</th><th class="num">À venir</th><th class="num">Jours animés / prévus</th><th class="num">Demandes</th><th>Prochaine session</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>`);
  }

  /* =========================================================
     VUES : administrateur central
     ========================================================= */
  function viewCatalogue() {
    const q = state.list.q.trim().toLowerCase();
    const list = db.formations.filter((f) => !q || `${f.code} ${f.intitule} ${f.domaine} ${f.sousDomaine || ''} ${f.nature || ''} ${f.public}`.toLowerCase().includes(q));
    const objTotal = db.formations.filter((f) => f.actif).reduce((a, f) => a + f.objectif, 0);
    return `
      <div class="toolbar">
        <div class="filters tight">${searchBox('Code, intitulé, domaine, sous-domaine…')}</div>
        <div class="btn-row">${btn('import', 'Importer un catalogue (CSV)', {}, '')}${btn('formation-new', '+ Nouvelle formation', {}, 'primary')}</div>
      </div>
      ${panel(`Catalogue, ${db.formations.filter((f) => f.actif).length} formations actives, objectif ${objTotal} sessions / an`, `<div class="table-wrap"><table class="tbl">
        <thead><tr><th>Code</th><th>Intitulé</th><th>Domaine</th><th>Sous-domaine</th><th>Nature</th><th>Public</th><th class="num">Durée</th><th class="num">Capacité</th><th class="num">Objectif / an</th><th class="num">Sessions au plan</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>${list.map((f) => { const n = db.sessions.filter((s) => s.formationId === f.id).length; return `<tr class="${f.actif ? '' : 'is-archived'}">
          <td class="mono">${esc(f.code)}</td><td>${esc(f.intitule)}${f.actif ? '' : ' <span class="badge t-muted">Archivée</span>'}</td><td>${esc(f.domaine)}</td><td>${esc(f.sousDomaine || '—')}</td><td>${esc(f.nature || '—')}</td><td>${esc(f.public)}</td>
          <td class="num">${String(f.duree).replace('.', ',')} j</td><td class="num">${f.capacite}</td><td class="num">${f.objectif}</td><td class="num">${n}</td>
          <td class="act">${btn('formation-edit', 'Modifier', { id: f.id }, 'xs')}${f.actif ? btn('formation-del', 'Retirer', { id: f.id }, 'ghost xs') : btn('formation-on', 'Réactiver', { id: f.id }, 'ghost xs')}</td>
        </tr>`; }).join('') || `<tr><td colspan="11">${empty('Aucune formation ne correspond.')}</td></tr>`}</tbody></table></div>`)}
      <p class="note">L’objectif annuel d’une formation alimente le plan : à l’enregistrement, les sessions manquantes sont créées « non planifiées » et réparties entre les lieux de formation.</p>`;
  }

  function viewSessionsCentral() {
    const list = filterList(db.sessions, ['etat', 'formation', 'region']);
    return `
      <div class="filters">
        ${searchBox('Code, formation, formateur…')}
        ${listSelect('region', 'Lieu de formation', [['all', 'Tous les lieux']].concat(db.regions.map((r) => [r.id, r.nom])))}
        ${listSelect('formation', 'Formation', formationOpts())}
        ${listSelect('etat', 'État', ETAT_FILTRES)}
      </div>
      ${panel(`Sessions du plan ${YEAR}, ${list.length} résultat(s)`, sessionsTable(list, { region: true }))}`;
  }

  function viewDemandesCentral() {
    const L = state.list;
    const all = db.demandes.filter((d) => (L.region === 'all' || d.regionId === L.region) && (L.type === 'all' || d.type === L.type));
    const pend = all.filter((d) => d.statut === 'en_attente').sort((x, y) => S(x.sessionId).dateDebut.localeCompare(S(y.sessionId).dateDebut));
    const done = all.filter((d) => d.statut !== 'en_attente').sort((x, y) => (y.dateDecision || '').localeCompare(x.dateDecision || ''));
    return `
      <div class="filters">
        ${listSelect('region', 'Lieu de formation', [['all', 'Tous les lieux']].concat(db.regions.map((r) => [r.id, r.nom])))}
        ${listSelect('type', 'Type', [['all', 'Reports et annulations'], ['report', 'Reports'], ['annulation', 'Annulations']])}
      </div>
      ${panel(`Demandes en attente de décision, ${pend.length}`, pend.length ? `<div class="dem-grid">${pend.map((d) => demandeCard(d, btn('traiter', 'Examiner et décider', { id: d.id }, 'primary sm'))).join('')}</div>` : empty('Aucune demande en attente.'))}
      ${panel(`Historique des décisions, ${done.length}`, demandesTable(done, true))}`;
  }

  /* =========================================================
     VUES : formateur
     ========================================================= */
  function sessCard(s) {
    const fo = F(s.formationId); const e = etat(s); const d = U.parse(s.dateDebut);
    let actions = btn('supports', 'Supports de cours', { id: s.id }, 'ghost sm');
    if (e.key === 'planifiee') {
      const dispo = s.reponseFormateur === 'en_attente' ? btn('dispo', 'Je serai présent', { id: s.id, rep: 'disponible' }, 'primary sm') + btn('dispo', 'Je ne serai pas disponible', { id: s.id, rep: 'indisponible' }, 'sm') : '';
      actions = dispo + btn('demande', 'Demander un report', { id: s.id, type: 'report' }, 'sm') + btn('demande', 'Demander une annulation', { id: s.id, type: 'annulation' }, 'ghost sm') + actions;
    } else if (e.key === 'a_confirmer' || e.key === 'en_cours' || e.key === 'declaree') {
      actions = (e.key === 'declaree' ? '' : btn('declarer', 'Déclarer la réalisation', { id: s.id }, 'primary sm')) + btn('resultats', 'Saisir les résultats', { id: s.id }, 'sm') + actions;
    }
    const dem = s.demandeId ? D(s.demandeId) : null;
    return `<article class="sess">
      <div class="sess-date" aria-hidden="true"><span class="d">${d.getDate()}</span><span class="m">${MOIS_C[d.getMonth()]}</span><span class="dur">${fo.duree} j</span></div>
      <div class="sess-b">
        <p class="mono dim">${codeLink(s)}, ${esc(fo.code)}</p>
        <h3>${esc(fo.intitule)}</h3>
        <p class="meta">${fmtRange(s.dateDebut, s.dateFin)}, ${esc(s.lieu)}, ${s.inscrits} inscrits${s.statut === 'realisee' ? `, ${s.presents} présents` : ''}</p>
        <div class="sess-tags">${badge(e)}${s.reponseFormateur === 'disponible' ? '<span class="badge t-ok">Disponibilité confirmée</span>' : s.reponseFormateur === 'indisponible' ? '<span class="badge t-warn">Indisponibilité signalée</span>' : ''}${s.nbReports ? `<span class="badge t-muted">Reportée ${s.nbReports}×</span>` : ''}</div>
        ${dem && dem.statut === 'en_attente' ? `<p class="meta">Votre demande ${dem.id} (${esc(dem.motif)}) attend la décision de l’administrateur central.</p>` : ''}
      </div>
      ${actions ? `<div class="sess-act">${actions}</div>` : ''}
    </article>`;
  }

  function viewMesSessions() {
    const mine = scopeSessions().slice().sort(sortSessions);
    const aDeclarer = mine.filter((s) => ['a_confirmer', 'en_cours'].includes(etat(s).key));
    const avenir = mine.filter((s) => s.statut === 'planifiee' && s.dateDebut > TODAY);
    const passees = mine.filter((s) => !aDeclarer.includes(s) && !avenir.includes(s)).reverse();
    const k = kpis(mine, 'Y');
    return `
      <div class="kpis compact">
        <div class="kpi"><span class="kpi-l">Sessions affectées</span><strong class="kpi-v">${mine.length}</strong><span class="kpi-s">plan ${YEAR}</span></div>
        <div class="kpi"><span class="kpi-l">Réalisées</span><strong class="kpi-v">${k.realisees}</strong><span class="kpi-s">${nf(k.jp)} jours-participants</span></div>
        <div class="kpi"><span class="kpi-l">À venir</span><strong class="kpi-v">${avenir.length}</strong><span class="kpi-s">${avenir[0] ? `prochaine le ${fmt(avenir[0].dateDebut)}` : 'aucune programmée'}</span></div>
        <div class="kpi"><span class="kpi-l">À déclarer</span><strong class="kpi-v">${aDeclarer.length}</strong><span class="kpi-s">réalisation à confirmer</span></div>
      </div>
      ${aDeclarer.length ? panel('À déclarer', `<div class="sess-list">${aDeclarer.map(sessCard).join('')}</div>`) : ''}
      ${panel('Prochaines sessions', avenir.length ? `<div class="sess-list">${avenir.map(sessCard).join('')}</div>` : empty('Aucune session à venir ne vous est affectée.'))}
      ${panel('Sessions passées', passees.length ? `<div class="sess-list">${passees.map(sessCard).join('')}</div>` : empty('Aucune session passée.'))}`;
  }

  function viewMesDemandes() {
    const mine = db.demandes.filter((d) => d.formateurId === state.user.id).sort((a, b) => b.dateDemande.localeCompare(a.dateDemande));
    return panel(`Mes demandes de report et d’annulation, ${mine.length}`, mine.length ? `<div class="dem-grid">${mine.map((d) => demandeCard(d)).join('')}</div>` : empty('Vous n’avez déposé aucune demande. Utilisez « Demander un report » sur une session à venir.'));
  }

  /* ---------- Table des vues ---------- */
  const VIEWS = {
    dashboard: [viewDashboard, () => (state.user.role === 'central' ? 'Tableau de bord national' : 'Tableau de bord régional')],
    planning: [viewPlanning, () => 'Planification des sessions'],
    suivi: [viewSuivi, () => 'Suivi de réalisation'],
    demandes: [() => (state.user.role === 'regional' ? viewDemandesParticipants() : viewDemandesCentral()), () => (state.user.role === 'regional' ? 'Demandes des participants' : 'Reports et annulations')],
    formateurs: [viewFormateurs, () => 'Formateurs'],
    catalogue: [viewCatalogue, () => 'Catalogue des formations'],
    sessions: [viewSessionsCentral, () => 'Sessions du plan'],
    mes_sessions: [viewMesSessions, () => 'Mes sessions'],
    mes_demandes: [viewMesDemandes, () => 'Mes demandes']
  };

  /* ---------- Rendu ---------- */
  const root = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  /* ---------- Droits d'accès par profil ---------- */
  // Actions et formulaires déjà branchés sur le serveur (les autres le seront à l'étape suivante)
  const ACTIONS_API = { has: (n) => n !== 'nouvelle' };
  const FORMS_API = { has: (n) => Object.prototype.hasOwnProperty.call(FORMS, n) };
  const NON_BRANCHE = 'Cette action sera activée à l’étape suivante : le site est en cours de branchement sur le serveur.';
  const ROLE_ACTIONS = {
    login: [], reset: ['central'], 'reset-ok': ['central'],
    'formation-new': ['central'], 'formation-edit': ['central'], 'formation-del': ['central'], 'formation-del-ok': ['central'], 'formation-on': ['central'], import: ['central'],
    planifier: ['central'], modifier: ['central'], nouvelle: ['central'], valider: ['regional'], traiter: ['central'], collecter: ['central'], confirmer: ['participant'], 'ferie-del': ['central'], auto: ['central'], altdate: ['central'], 'indispo-del': ['formateur'],
    declarer: ['formateur'], demande: ['formateur'],
    avis: ['participant'], supports: ['formateur', 'participant', 'regional', 'central'], voir: ['formateur', 'participant', 'regional', 'central'], 'support-del': ['formateur'], resultats: ['formateur'], dispo: ['formateur'], 'p-report': ['participant'], 'rg-valider': ['regional'], 'rg-refuser': ['regional'], approuver: ['regional', 'central'], 'refuser-compte': ['regional', 'central'], revoquer: ['central'], reinit: ['central'], dossier: ['regional', 'central'], participants: ['regional'], inscrire: ['regional'], retirer: ['regional']
  };
  const ROLE_FORMS = { session: ['central'], invite: ['central'], 'import-agents': ['central'], 'import-formateurs': ['central'], 'import-historique': ['central'], support: ['formateur'], resultats: ['formateur'], dispo: ['formateur'], preport: ['participant'], avisregional: ['regional'], autoappliquer: ['central'], ferie: ['central'], indispo: ['formateur'], valider: ['regional'], decision: ['central'], formation: ['central'], import: ['central'], declarer: ['formateur'], demande: ['formateur'], avis: ['participant'], dossier: ['regional', 'central'] };
  function allowed(name, d) {
    const u = state.user; const need = ROLE_ACTIONS[name];
    if (need && (!u || !need.includes(u.role))) return false;
    if (name === 'nav') return !!u && NAV[u.role].some(([v]) => v === d.view);
    if (d && d.id && u) { const s = db.sessions.find((x) => x.id === d.id); if (s && !scopeSessions().includes(s)) return false; }
    return true;
  }

  /* ---------- Participants et prérequis ---------- */
  const FILIERES = ['Génie mécanique', 'Génie industriel', 'Génie électrique', 'Systèmes automatisés', 'Gestion'];
  const normC = (c) => String(c || '').replace(/\s+/g, '').toUpperCase();
  function checkPrerequis(p, f) {
    const items = (f.prerequis || []).map((q) => {
      let etat = 'ok', motif = '';
      const d = p.diplome || {};
      if (q.type === 'diplome') {
        // Les techniciens sont réputés détenir le diplôme requis : aucun justificatif n'est demandé.
        if (!/technicien|visiteur/i.test(p.poste || '') && (d.niveau || 0) < q.niveau) { etat = 'ko'; motif = `Niveau Bac + ${d.niveau || '?'} insuffisant`; }
      } else if (q.type === 'aptitude') {
        if (p.acuiteVisuelle === false) { etat = 'ko'; motif = 'Acuité visuelle non validée'; }
      } else if (q.type === 'poste') {
        if (!/technicien/i.test(p.poste || '')) { etat = 'ko'; motif = `Poste actuel : ${p.poste}`; }
      } else if (q.type === 'experience') {
        if ((p.experienceMois || 0) < q.mois) { etat = 'ko'; motif = `${p.experienceMois || 0} mois d’expérience`; }
      } else if (q.type === 'habilitation') {
        if (!p.habilitation) { etat = 'ko'; motif = 'Habilitation non détenue'; }
      } else if (q.type === 'formation') {
        if (!(p.formationsSuivies || []).some((c) => normC(c) === normC(q.code))) { etat = 'ko'; motif = `Formation ${q.code} non suivie`; }
      } else { etat = 'attente'; motif = 'À vérifier dans le catalogue IFF'; }
      return { q, etat, motif };
    });
    const statut = items.some((i) => i.etat === 'ko') ? 'bloque' : items.some((i) => i.etat === 'attente') ? 'a_valider' : 'ok';
    return { statut, items };
  }
  const STAT_PR = { ok: ['t-ok', 'Éligible'], a_valider: ['t-warn', 'Éligible sous réserve'], bloque: ['t-bad', 'Prérequis non remplis'] };
  const prBadge = (st) => `<span class="badge ${STAT_PR[st][0]}">${STAT_PR[st][1]}</span>`;

  function viewParticipants() {
    const q = (state.list.q || '').toLowerCase();
    const rows = db.participants.filter((p) => !q || `${p.nom} ${p.matricule} ${p.poste} ${p.categorie}`.toLowerCase().includes(q));
    const just = (p) => { const j = p.diplome.justificatif; return j ? (j.valide ? '<span class="badge t-ok">Validé</span>' : '<span class="badge t-warn">À valider</span>') : '<span class="badge t-bad">Manquant</span>'; };
    return `<div class="filters">${searchBox('Nom, matricule, poste…')}</div>` + panel(`Dossiers des participants <span class="count">${rows.length}</span>`, `<div class="table-wrap"><table class="tbl"><thead><tr>
      <th>Matricule</th><th>Nom</th><th>Poste</th><th>Catégorie</th><th>Diplôme</th><th class="num">Expérience</th><th>Habilitation</th><th class="num">Formations suivies</th><th></th></tr></thead><tbody>${
      rows.map((p) => `<tr><td>${esc(p.matricule)}</td><td>${esc(p.nom)}</td><td>${esc(p.poste)}</td><td>${esc(p.categorie)}</td><td>Bac + ${p.diplome.niveau}, ${esc(p.diplome.filiere)}</td><td class="num">${p.experienceMois} mois</td><td>${p.habilitation ? 'Oui' : 'Non'}</td><td class="num">${p.formationsSuivies.length}</td><td>${btn('dossier', 'Dossier', { id: p.id }, 'xs')}</td></tr>`).join('') || `<tr><td colspan="10">${empty('Aucun participant.')}</td></tr>`}</tbody></table></div>`) +
      `<p class="note">Un participant ne peut être inscrit que si ses prérequis sont remplis (expérience, habilitation, formations préalables réussies). Les techniciens sont présumés détenir le diplôme requis : aucun justificatif n’est demandé.</p>`;
  }
  VIEWS.participants = [viewParticipants, () => 'Participants et prérequis'];

  function viewComptes() {
    const u = state.user; const c = db.comptes || { attente: [], tous: [], invitations: [] }; const central = u.role === 'central';
    const maintenant = new Date().toISOString();
    const attente = panel(`Comptes à approuver <span class="count">${c.attente.length}</span>`, c.attente.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Nom</th><th>E-mail</th><th>Matricule</th><th></th></tr></thead><tbody>${c.attente.map((x) => `<tr><td>${esc(x.nom)}</td><td>${esc(x.email)}</td><td>${esc(x.matricule || '—')}</td><td>${btn('approuver', 'Approuver', { id: x.id }, 'primary xs')} ${btn('refuser-compte', 'Refuser', { id: x.id }, 'xs')}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucun compte en attente.')) +
      '<p class="note">Un participant crée son compte avec son matricule ; il ne peut se connecter qu’après votre approbation. Vérifiez qu’il s’agit bien d’un agent.</p>';
    if (!central) return attente;
    const code = state.invitationCode ? `<div class="callout t-ok"><strong>Code d’invitation : ${esc(state.invitationCode.code)}</strong><br>Valable jusqu’au ${fmt(state.invitationCode.expire.slice(0, 10))}. Transmettez-le à la personne : il ne sera plus affiché et ne sert qu’une fois.</div>` : '';
    const inviter = panel('Inviter une personne (formateur, administrateur régional ou central)', `${code}<form data-form="invite" class="form"><div class="row2">
      <label class="field" for="v-r"><span>Profil</span><select id="v-r" name="role"><option value="formateur">Formateur</option><option value="regional">Administrateur régional</option><option value="central">Administrateur central</option></select></label>
      <label class="field" for="v-g"><span>Lieu de formation (sans objet pour le central)</span><select id="v-g" name="regionId">${db.regions.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</select></label></div>
      <div class="row2"><label class="field" for="v-m"><span>Adresse e-mail de la personne (facultatif, la réserve à cette adresse)</span><input id="v-m" name="email" type="email"></label>
      <label class="field" for="v-j"><span>Validité (jours)</span><input id="v-j" name="jours" type="number" min="1" max="30" value="7"></label></div>
      <p class="form-error" role="alert" hidden></p><div class="form-act"><button type="submit" class="btn primary">Générer l’invitation</button></div></form>`);
    const etatInv = (i) => (i.utiliseLe ? `Utilisée par ${esc(i.utilisePar || '')}` : i.expireLe < maintenant ? 'Expirée' : 'En attente');
    const invs = panel(`Invitations <span class="count">${c.invitations.length}</span>`, c.invitations.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Profil</th><th>Lieu</th><th>E-mail</th><th>Expire le</th><th>État</th><th></th></tr></thead><tbody>${c.invitations.map((i) => `<tr><td>${esc(ROLE_LABEL[i.role] || i.role)}</td><td>${i.regionId ? esc(R(i.regionId).nom) : '—'}</td><td>${esc(i.email || '—')}</td><td>${fmt(i.expireLe.slice(0, 10))}</td><td>${etatInv(i)}</td><td>${i.utiliseLe ? '' : btn('revoquer', 'Révoquer', { id: i.id }, 'xs')}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune invitation.'));
    const comptes = panel(`Comptes <span class="count">${c.tous.length}</span>`, `<div class="table-wrap"><table class="tbl"><thead><tr><th>Nom</th><th>E-mail</th><th>Profil</th><th>Statut</th><th></th></tr></thead><tbody>${c.tous.map((x) => `<tr><td>${esc(x.nom)}</td><td>${esc(x.email)}</td><td>${esc(ROLE_LABEL[x.role] || x.role)}</td><td>${{ actif: 'Actif', en_attente: 'En attente', refuse: 'Refusé' }[x.statut] || esc(x.statut)}</td><td>${btn('reinit', 'Réinitialiser le mot de passe', { id: x.id }, 'xs')}</td></tr>`).join('')}</tbody></table></div><p class="note">Un mot de passe temporaire est affiché une seule fois ; la personne devra le changer à sa prochaine connexion.</p>`);
    return attente + inviter + invs + comptes;
  }
  VIEWS.comptes = [viewComptes, () => (state.user.role === 'central' ? 'Comptes et invitations' : 'Comptes à approuver')];
  function modalMdp() {
    openModal('Changer mon mot de passe', `<form data-form="mdp" class="form" autocomplete="off">
      <label class="field" for="m-a"><span>Mot de passe actuel</span><input id="m-a" name="actuel" type="password" required autocomplete="current-password"></label>
      <label class="field" for="m-n"><span>Nouveau mot de passe (10 caractères minimum)</span><input id="m-n" name="nouveau" type="password" minlength="10" required autocomplete="new-password"></label>
      <label class="field" for="m-n2"><span>Confirmer le nouveau mot de passe</span><input id="m-n2" name="nouveau2" type="password" minlength="10" required autocomplete="new-password"></label>
      <p class="form-error" role="alert" hidden></p>${formActions('Enregistrer')}</form>`);
  }

  function viewIndispos() {
    const mine = (db.indispos || []).filter((i) => i.userId === state.user.id).sort((a, b) => a.debut.localeCompare(b.debut));
    return panel('Déclarer une indisponibilité', `<form data-form="indispo" class="form"><div class="row2">
      <label class="field" for="i-d"><span>Du</span><input id="i-d" type="date" name="debut" min="${TODAY}" required></label>
      <label class="field" for="i-f"><span>Au</span><input id="i-f" type="date" name="fin" min="${TODAY}" required></label></div>
      <label class="field" for="i-m"><span>Motif (congé, mission, autre engagement)</span><input id="i-m" name="motif" maxlength="120"></label>
      <div class="form-act"><button type="submit" class="btn primary">Enregistrer l’indisponibilité</button></div></form>`) +
      panel(`Mes indisponibilités <span class="count">${mine.length}</span>`, mine.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Période</th><th>Motif</th><th></th></tr></thead><tbody>${mine.map((i) => `<tr><td>${fmtRange(i.debut, i.fin)}</td><td>${esc(i.motif || '—')}</td><td>${btn('indispo-del', 'Supprimer', { id: i.id }, 'xs')}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucune indisponibilité déclarée.')) +
      '<p class="note">En dehors de ces périodes, vous êtes considéré(e) disponible. La planification automatique ne vous proposera aucune session sur ces dates ; vous confirmerez ensuite chaque session qui vous est proposée.</p>';
  }
  VIEWS.indispos = [viewIndispos, () => 'Mes indisponibilités'];

  /* ---------- Espace participant ---------- */
  const monProfil = () => db.participants.find((p) => p.id === state.user.participantId);
  const STAT_S = { planifiee: 'Planifiée', realisee: 'Réalisée', annulee: 'Annulée', non_realisee: 'Non réalisée', non_planifiee: 'Non planifiée' };
  function viewPSessions() {
    const me = monProfil(); const rows = scopeSessions().slice().sort((a, b) => (a.dateDebut || '').localeCompare(b.dateDebut || ''));
    const conf = db.demandes.filter((q) => q.type === 'report' && q.statut === 'en_attente' && (S(q.sessionId).participantIds || []).includes(me.id));
    const confHtml = conf.length ? panel(`Confirmations demandées <span class="count">${conf.length}</span>`, `<div class="conf-list">${conf.map((q) => { const s = S(q.sessionId); const rep = (q.reponses || {})[me.id];
      return `<div class="conf-item"><div><strong>${esc(F(s.formationId).code)}, ${esc(F(s.formationId).intitule)}</strong><br><small>Date actuelle : ${fmtRange(s.dateDebut, s.dateFin)}. Nouvelle date proposée : <strong>${fmt(q.nouvelleDate)}</strong>. Cause : ${esc(q.motif)}.</small>${rep ? `<br><small>Votre réponse : <strong>${rep === 'disponible' ? 'disponible' : 'indisponible'}</strong></small>` : ''}</div><div class="conf-act">${btn('confirmer', 'Je suis disponible', { id: q.id, rep: 'disponible' }, rep === 'disponible' ? 'primary xs' : 'xs')}${btn('confirmer', 'Je ne suis pas disponible', { id: q.id, rep: 'indisponible' }, rep === 'indisponible' ? 'primary xs' : 'xs')}</div></div>`; }).join('')}</div><p class="note">Le taux de confirmation aide l’administrateur central à décider : garder la date, chercher un formateur remplaçant ou choisir une autre date.</p>`) : '';
    return confHtml + panel(`Mes formations <span class="count">${rows.length}</span>`, `<div class="table-wrap"><table class="tbl"><thead><tr><th>Formation</th><th>Dates</th><th>Lieu</th><th>État</th><th>Résultat</th><th></th></tr></thead><tbody>${
      rows.map((s) => { const f = F(s.formationId); const res = (s.resultats || {})[me.id];
        return `<tr><td>${esc(f.code)}<br><small>${esc(f.intitule)}</small></td><td>${s.dateDebut ? fmt(s.dateDebut) + ' au ' + fmt(s.dateFin) : 'À définir'}</td><td>${esc(R(s.regionId).nom)}</td><td>${STAT_S[s.statut] || esc(s.statut)}</td><td>${res ? (res === 'admis' ? 'Admis' : 'Non admis') : '—'}</td><td class="nowrap">${btn('supports', 'Supports', { id: s.id }, 'xs')} ${s.statut === 'planifiee' && s.dateDebut > TODAY ? btn('p-report', 'Demander un report', { id: s.id }, 'xs') : ''} ${s.statut === 'annulee' ? '' : btn('avis', db.avis.some((a) => a.sessionId === s.id && a.participantId === me.id) ? 'Modifier mon avis' : 'Donner mon avis', { id: s.id }, 'xs')}</td></tr>`; }).join('') || `<tr><td colspan="6">${empty('Vous n’êtes inscrit à aucune formation pour le moment.')}</td></tr>`}</tbody></table></div>`) +
      '<p class="note">Les supports de cours déposés par les formateurs seront consultables ici en ligne, sans téléchargement (disponible avec le serveur).</p>';
  }
  function viewPParcours() {
    const me = monProfil(); const fs = db.formations.filter((f) => f.actif);
    const byCode = new Map(fs.map((f) => [normC(f.code), f])); const memo = new Map();
    const lvl = (f, seen = new Set()) => { const k = normC(f.code); if (memo.has(k)) return memo.get(k); if (seen.has(k)) return 1; seen.add(k); const n = 1 + Math.max(0, ...(f.prerequis || []).filter((q) => q.type === 'formation').map((q) => { const g = byCode.get(normC(q.code)); return g ? lvl(g, seen) : 0; })); memo.set(k, n); return n; };
    const rows = fs.map((f) => { const r = checkPrerequis(me, f); const suivie = me.formationsSuivies.some((c) => normC(c) === normC(f.code));
      return { f, n: lvl(f), st: suivie ? 'suivie' : r.statut === 'bloque' ? 'verrouillee' : 'ouverte', manque: r.items.filter((i) => i.etat !== 'ok').map((i) => i.motif) }; });
    const groups = {}; rows.forEach((x) => { const k = x.f.sousDomaine || 'Autres formations'; (groups[k] = groups[k] || []).push(x); });
    const intro = `<p class="note">Vous commencez par le cours de plus bas niveau. Chaque cours réussi ouvre le suivant. ${rows.filter((x) => x.st === 'suivie').length} cours réussi(s), ${rows.filter((x) => x.st === 'ouverte').length} ouvert(s) pour vous.</p>`;
    return intro + Object.keys(groups).sort().map((k) => {
      const list = groups[k].sort((a, b) => a.n - b.n || a.f.code.localeCompare(b.f.code));
      const best = Math.min(...list.filter((x) => x.st === 'ouverte').map((x) => x.n), 99);
      return panel(`${esc(k)} <span class="count">${list.length}</span>`, `<div class="table-wrap"><table class="tbl"><thead><tr><th class="num">Niveau</th><th>Formation</th><th>Statut</th><th>Détail</th></tr></thead><tbody>${list.map((x) =>
        `<tr><td class="num">${x.n}</td><td>${esc(x.f.code)}<br><small>${esc(x.f.intitule)}</small></td><td><span class="badge ${x.st === 'suivie' ? 't-ok' : x.st === 'ouverte' ? 't-info' : 't-warn'}">${x.st === 'suivie' ? 'Réussie' : x.st === 'ouverte' ? 'Ouverte' : 'Verrouillée'}</span></td><td>${x.st === 'ouverte' ? (x.n === best ? '<strong>Prochain cours recommandé</strong>' : 'Vous remplissez les prérequis') : x.st === 'verrouillee' ? esc(x.manque.join(', ')) : ''}</td></tr>`).join('')}</tbody></table></div>`);
    }).join('');
  }
  VIEWS.p_sessions = [viewPSessions, () => 'Mes formations'];
  VIEWS.p_parcours = [viewPParcours, () => 'Mon parcours'];
  function modalAvis(id) {
    const s = S(id); const f = F(s.formationId); const a = db.avis.find((x) => x.sessionId === id && x.participantId === state.user.participantId) || {};
    openModal(`Mon avis, ${esc(f.code)}`, `<form data-form="avis" class="form"><input type="hidden" name="id" value="${s.id}">
      <label class="field" for="a-n"><span>Qualité du cours</span><select id="a-n" name="note">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}"${n === (a.note || 4) ? ' selected' : ''}>${n} sur 5</option>`).join('')}</select></label>
      <label class="field" for="a-r"><span>Remarques sur le cours</span><textarea id="a-r" name="remarque" rows="3">${esc(a.remarque || '')}</textarea></label>
      <label class="field" for="a-s"><span>Suggestions pour améliorer la formation</span><textarea id="a-s" name="suggestion" rows="3">${esc(a.suggestion || '')}</textarea></label>
      ${formActions('Envoyer mon avis')}</form>`);
  }

  function modalDossier(id) {
    const p = db.participants.find((x) => x.id === id); const d = p.diplome; const j = d.justificatif;
    openModal(`Dossier de ${esc(p.nom)}`, `
      <p class="modal-ctx">${esc(p.matricule)}, ${esc(p.poste)}</p>
      <form data-form="dossier" class="form">
        <input type="hidden" name="id" value="${p.id}">
        <div class="row2">
          <label class="field" for="d-niv"><span>Niveau de diplôme</span><select id="d-niv" name="niveau">${[[2, 'Bac + 2'], [3, 'Bac + 3'], [5, 'Bac + 5 et plus']].map(([v, l]) => `<option value="${v}"${v === d.niveau ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="field" for="d-fil"><span>Filière</span><select id="d-fil" name="filiere">${FILIERES.map((x) => `<option${x === d.filiere ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
        </div>
        <div class="row2">
          <label class="field" for="d-exp"><span>Expérience en maintenance (mois)</span><input id="d-exp" name="experience" type="number" min="0" max="600" value="${p.experienceMois}"></label>
          <label class="field" for="d-hab"><span>Habilitation en cours de validité</span><select id="d-hab" name="habilitation"><option value="1"${p.habilitation ? ' selected' : ''}>Oui</option><option value="0"${p.habilitation ? '' : ' selected'}>Non</option></select></label>
        </div>
        <label class="field" for="d-suiv"><span>Formations déjà suivies (codes séparés par des virgules)</span><input id="d-suiv" name="suivies" value="${esc(p.formationsSuivies.join(', '))}"></label>
        ${formActions('Enregistrer le dossier')}
      </form>`);
  }

  function modalParticipants(id) {
    const s = S(id); const f = F(s.formationId); const ids = s.participantIds || [];
    const pr = f.prerequis || [];
    const rows = db.participants.map((p) => ({ p, r: checkPrerequis(p, f) }));
    const pleine = s.inscrits >= f.capacite;
    openModal(`Participants, session ${s.id}`, `
      <p class="modal-ctx">${esc(f.code)}, ${esc(f.intitule)}, ${s.inscrits} inscrits sur ${f.capacite} places</p>
      <h4 class="sub">Prérequis de la formation</h4>
      ${pr.length ? `<ul class="plain">${pr.map((q) => `<li>${esc(q.libelle)}</li>`).join('')}</ul>` : '<p class="prose">Aucun prérequis indiqué dans le catalogue.</p>'}
      <h4 class="sub">Inscrits nominatifs (${ids.length})</h4>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Participant</th><th>Vérification des prérequis</th><th></th></tr></thead><tbody>${
        rows.filter(({ p }) => ids.includes(p.id)).map(({ p, r }) => `<tr><td>${esc(p.nom)}<br><small>${esc(p.matricule)}</small></td><td>${prBadge(r.statut)}</td><td>${btn('retirer', 'Retirer', { id: s.id, p: p.id }, 'xs')}</td></tr>`).join('') || `<tr><td colspan="3">${empty('Aucun inscrit nominatif.')}</td></tr>`}</tbody></table></div>
      <h4 class="sub">Ajouter un participant</h4>
      ${pleine ? '<p class="form-error">La session est complète.</p>' : ''}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Participant</th><th>Vérification des prérequis</th><th></th></tr></thead><tbody>${
        rows.filter(({ p }) => !ids.includes(p.id)).map(({ p, r }) => {
          const prob = r.items.filter((i) => i.etat !== 'ok').map((i) => `${i.etat === 'ko' ? '✗' : '…'} ${esc(i.motif)}`).join('<br>');
          return `<tr><td>${esc(p.nom)}<br><small>${esc(p.matricule)}, ${esc(p.poste)}</small></td><td>${prBadge(r.statut)}${prob ? `<br><small>${prob}</small>` : ''}</td><td>${r.statut === 'bloque' || pleine ? btn('dossier', 'Compléter le dossier', { id: p.id }, 'xs') : btn('inscrire', 'Inscrire', { id: s.id, p: p.id }, 'xs primary')}</td></tr>`;
        }).join('')}</tbody></table></div>
      <div class="form-act">${btn('close', 'Fermer', {}, '')}</div>`, true);
  }

  function render() {
    const a = document.activeElement; const id = a && a.id; let pos = null;
    try { if (a && a.type === 'search') pos = a.selectionStart; } catch (e) { /* ignore */ }
    if (state.loading) { root.innerHTML = '<p class="loading">Chargement…</p>'; return; }
    if (state.mdpForce) { root.innerHTML = viewMdpForce(); return; }
    if (!state.user) { root.innerHTML = viewLogin(); return; }
    if (!NAV[state.user.role].some(([v]) => v === state.view)) state.view = NAV[state.user.role][0][0];
    const [fn, title] = VIEWS[state.view];
    root.innerHTML = shell(fn(), title());
    if (id && !modalRoot.innerHTML) {
      const n = document.getElementById(id);
      if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
    }
  }

  /* ---------- Modale et toast ---------- */
  function openModal(title, body, wide) {
    modalRoot.innerHTML = `<div class="overlay"><div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="m-title">
      <header class="modal-h"><h2 id="m-title">${title}</h2><button type="button" class="x" data-action="close" aria-label="Fermer">×</button></header>
      <div class="modal-b">${body}</div></div></div>`;
    const first = modalRoot.querySelector('.modal-b input:not([type=hidden]), .modal-b select, .modal-b textarea, .modal-b button');
    if (first) first.focus();
  }
  function closeModal() { modalRoot.innerHTML = ''; }
  function formError(form, msg) { const el = form.querySelector('.form-error'); if (el) { el.textContent = msg; el.hidden = false; } }
  function toast(msg) {
    const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 3600);
  }
  const formActions = (submitLabel, cls) => `<p class="form-error" role="alert" hidden></p><div class="form-act">${btn('close', 'Annuler', {}, 'ghost')}<button type="submit" class="btn ${cls || 'primary'}">${submitLabel}</button></div>`;

  /* ---------- Détail d'une session ---------- */
  function detailSession(id) {
    const s = S(id); const fo = F(s.formationId); const e = etat(s);
    const dems = db.demandes.filter((d) => d.sessionId === id);
    const h = s.historique.slice().sort((a, b) => a.date.localeCompare(b.date));
    openModal(`Session ${s.id}`, `
      <div class="detail-h"><h3>${esc(fo.intitule)}</h3>${badge(e)}</div>
      <dl class="kv">
        <div><dt>Formation</dt><dd><span class="mono">${esc(fo.code)}</span>, ${esc(fo.domaine)}, ${fo.duree} jour(s)</dd></div>
        <div><dt>Public</dt><dd>${esc(fo.public)}</dd></div>
        <div><dt>Lieu de formation</dt><dd>${esc(R(s.regionId).nom)}</dd></div>
        <div><dt>Dates</dt><dd>${s.dateDebut ? fmtRange(s.dateDebut, s.dateFin) : (s.moisCible == null ? 'Non planifiée' : `Non planifiée (prévue en ${MOIS_L[s.moisCible].toLowerCase()})`)}</dd></div>
        <div><dt>Formateur</dt><dd>${s.formateurId ? esc(USR(s.formateurId).nom) : 'Non affecté'}</dd></div>
        <div><dt>Lieu</dt><dd>${esc(s.lieu)}</dd></div>
        <div><dt>Participants</dt><dd>${s.inscrits} inscrits${s.presents != null ? `, ${s.presents} présents` : ''}${s.declaration ? `, ${s.declaration.presents} déclarés présents` : ''}</dd></div>
        <div><dt>Reports</dt><dd>${s.nbReports || 'Aucun'}</dd></div>
      </dl>
      ${dems.length ? `<h4 class="sub">Demandes liées</h4>${demandesTable(dems, false)}` : ''}
      <h4 class="sub">Historique</h4>
      <ol class="timeline">${h.map((x) => `<li><time>${fmt(x.date)}</time><p>${esc(x.texte)}</p></li>`).join('')}</ol>
      <div class="form-act">${state.user.role === 'regional' && !['realisee', 'annulee', 'non_realisee'].includes(s.statut) ? btn('participants', 'Gérer les participants', { id: s.id }, 'primary') : ''}${btn('close', 'Fermer', {}, '')}</div>`, true);
  }

  /* ---------- Formateur : déclaration de réalisation ---------- */
  function modalDeclarer(id) {
    const s = S(id); const fo = F(s.formationId);
    openModal('Déclarer la réalisation', `
      <p class="modal-ctx">${esc(fo.intitule)}, ${fmtRange(s.dateDebut, s.dateFin)}</p>
      <form data-form="declarer" class="form">
        <input type="hidden" name="id" value="${s.id}">
        <label class="field" for="m-presents"><span>Nombre de participants présents (sur ${s.inscrits} inscrits)</span>
          <input id="m-presents" name="presents" type="number" min="0" max="${s.inscrits}" value="${s.inscrits}" required></label>
        <label class="field" for="m-comm"><span>Commentaire (facultatif)</span><textarea id="m-comm" name="commentaire" rows="3" placeholder="Déroulement, absences, points d’amélioration…"></textarea></label>
        <p class="hint">Votre déclaration sera validée par l’administration régionale.</p>
        ${formActions('Envoyer la déclaration')}
      </form>`);
  }

  /* ---------- Formateur : demande de report / annulation ---------- */
  function modalDemande(id, type) {
    const s = S(id); const fo = F(s.formationId);
    const minDate = U.addDays(TODAY, 1);
    openModal('Demande de report ou d’annulation', `
      <p class="modal-ctx">${esc(fo.intitule)}, ${fmtRange(s.dateDebut, s.dateFin)}, ${s.inscrits} inscrits</p>
      <form data-form="demande" class="form">
        <input type="hidden" name="id" value="${s.id}">
        <fieldset class="seg-ctl"><legend>Type de demande</legend>
          <label><input type="radio" name="type" value="report" ${type !== 'annulation' ? 'checked' : ''}> Report</label>
          <label><input type="radio" name="type" value="annulation" ${type === 'annulation' ? 'checked' : ''}> Annulation</label>
        </fieldset>
        <label class="field" for="m-motif"><span>Cause</span><select id="m-motif" name="motif" required>
          <option value="">Choisir la cause…</option>${PF.MOTIFS.map((m) => `<option>${esc(m)}</option>`).join('')}</select></label>
        <label class="field js-date" for="m-date" ${type === 'annulation' ? 'hidden' : ''}><span>Nouvelle date de début proposée</span>
          <input id="m-date" name="nouvelleDate" type="date" min="${minDate}" value="${U.addDays(s.dateDebut, 21)}"></label>
        <label class="field" for="m-comm2"><span>Précisions pour l’administrateur central</span>
          <textarea id="m-comm2" name="commentaire" rows="3" required placeholder="Expliquez la situation en quelques mots."></textarea></label>
        <p class="hint">La demande sera examinée et décidée par l’administrateur central, qui planifie les sessions. Les participants seront sollicités pour confirmer leur disponibilité.</p>
        ${formActions('Envoyer la demande')}
      </form>`);
  }

  /* ---------- Disponibilité des formateurs ---------- */
  const feriesActifs = () => (db.feries && db.feries.length ? db.feries.map((x) => x.date) : PF.FERIES).concat((db.feriesManuels || []).map((x) => x.date));
  function recalculerConfirmations(d) {
    const s = S(d.sessionId); const total = s.inscrits; const base = d.simule || { dispo: 0, indispo: 0 }; const rep = Object.values(d.reponses || {});
    if (!rep.length && !d.simule) return;
    const dispo = Math.min(total, base.dispo + rep.filter((x) => x === 'disponible').length); const indispo = Math.min(total - dispo, base.indispo + rep.filter((x) => x === 'indisponible').length);
    d.confirmations = { total, dispo, indispo, sansReponse: Math.max(0, total - dispo - indispo), formateur: true };
  }
  const indispoDe = (userId, debut, fin) => (db.indispos || []).find((i) => i.userId === userId && debut && i.debut <= fin && i.fin >= debut);
  function donneesPlanning(regionId) {
    return {
      formateurs: formateursDe(regionId).map((u) => ({ id: u.id, nom: u.nom, regionId: u.regionId, specialites: u.specialites || [], indispos: (db.indispos || []).filter((i) => i.userId === u.id).map((i) => ({ debut: i.debut, fin: i.fin })) })),
      existantes: db.sessions.filter((s) => s.dateDebut && s.formateurId && !['annulee', 'non_planifiee'].includes(s.statut)).map((s) => ({ id: s.id, formateurId: s.formateurId, dateDebut: s.dateDebut, dateFin: s.dateFin }))
    };
  }
  function occupe(formateurId, debut, fin, exclude) {
    if (!debut) return false;
    return db.sessions.some((s) => s.id !== exclude && s.formateurId === formateurId && s.dateDebut && !['annulee', 'non_realisee'].includes(s.statut) && s.dateDebut <= fin && s.dateFin >= debut);
  }
  function formateurOptions(regionId, formationId, debut, exclude, selected) {
    const fo = F(formationId); const fin = debut ? U.addBusinessDays(debut, fo.duree - 1) : null;
    const opts = formateursDe(regionId).map((u) => {
      const busy = occupe(u.id, debut, fin, exclude) || !!indispoDe(u.id, debut, fin); const spec = u.specialites.includes(fo.domaine);
      return { u, busy, spec };
    }).sort((a, b) => (a.busy - b.busy) || (b.spec - a.spec));
    return `<option value="">Choisir un formateur…</option>` + opts.map(({ u, busy, spec }) =>
      `<option value="${u.id}"${u.id === selected ? ' selected' : ''}>${esc(u.nom)}${spec ? ', spécialiste ' + esc(fo.domaine) : ''}${busy ? ', déjà en session à ces dates' : ''}</option>`).join('');
  }
  function alternatives(s) {
    return formateursDe(s.regionId).filter((u) => u.id !== s.formateurId && !occupe(u.id, s.dateDebut, s.dateFin, s.id))
      .sort((a, b) => b.specialites.includes(F(s.formationId).domaine) - a.specialites.includes(F(s.formationId).domaine));
  }

  /* ---------- Régional : planifier / modifier / nouvelle session ---------- */
  function modalSession(mode, id) {
    const u = state.user;
    const s = id ? S(id) : null;
    const actives = db.formations.filter((f) => f.actif || (s && f.id === s.formationId));
    const formationId = s ? s.formationId : actives[0].id;
    let debut = s && s.dateDebut ? s.dateDebut : (s ? U.iso(U.nextWeekday(new Date(YEAR, Math.max(s.moisCible, U.parse(TODAY).getMonth()), 10))) : U.addDays(TODAY, 14));
    if (mode !== 'modifier' && debut <= TODAY) debut = U.iso(U.nextWeekday(U.parse(U.addDays(TODAY, 14))));
    if (mode === 'nouvelle') debut = U.iso(U.nextWeekday(U.parse(debut)));
    const title = { nouvelle: 'Nouvelle session', planifier: 'Planifier la session', modifier: 'Modifier la session' }[mode];
    openModal(title, `
      ${s ? `<p class="modal-ctx">${s.id}, ${esc(F(s.formationId).intitule)}</p>` : ''}
      <form data-form="session" class="form">
        <input type="hidden" name="id" value="${s ? s.id : ''}"><input type="hidden" name="mode" value="${mode}">
        <label class="field" for="m-form"><span>Formation du catalogue</span><select id="m-form" name="formation" ${s ? 'disabled' : ''}>
          ${actives.map((f) => `<option value="${f.id}"${f.id === formationId ? ' selected' : ''}>${esc(f.code)}, ${esc(f.intitule)} (${f.duree} j)</option>`).join('')}</select></label>
        <div class="row2">
          <label class="field" for="m-debut"><span>Date de début</span><input id="m-debut" name="dateDebut" type="date" value="${debut}" required></label>
        </div>
        <label class="field" for="m-fm"><span>Formateur affecté</span><select id="m-fm" name="formateur" required>${formateurOptions(s ? s.regionId : u.regionId, formationId, debut, s && s.id, s && s.formateurId)}</select></label>
        <label class="field" for="m-lieu"><span>Lieu</span><input id="m-lieu" name="lieu" type="text" value="${esc(s ? s.lieu : R(u.regionId).centre)}" required></label>
        <p class="hint js-fin">Fin prévue : ${fmt(U.addBusinessDays(debut, F(formationId).duree - 1))} (${F(formationId).duree} jour(s) ouvré(s)).${mode === 'modifier' ? ' Changer la date compte comme un report.' : ''}</p>
        ${formActions(mode === 'modifier' ? 'Enregistrer' : 'Planifier la session')}
      </form>`);
  }

  /* ---------- Central : planification automatique ---------- */
  function modalAuto() {
    const ap = db.sessions.filter((s) => s.statut === 'non_planifiee');
    const debut = U.addDays(TODAY, 7); const fin = `${YEAR}-12-31`; const dp = donneesPlanning();
    const r = PF.planner.planifierAuto({ aPlacer: ap.map((s) => ({ id: s.id, regionId: s.regionId, duree: F(s.formationId).duree, domaine: F(s.formationId).domaine })), existantes: dp.existantes, formateurs: dp.formateurs, debut, fin, feries: feriesActifs() });
    state.auto = r;
    const lignes = r.propositions.map((p) => { const s = S(p.sessionId); return `<tr><td>${esc(s.id)}<br><small>${esc(F(s.formationId).code)}, ${esc(F(s.formationId).intitule)}</small></td><td>${esc(R(s.regionId).nom)}</td><td class="nowrap">${fmtRange(p.dateDebut, p.dateFin)}</td><td>${esc(USR(p.formateurId).nom)}</td><td><small>${esc(p.raison)}</small></td></tr>`; }).join('');
    const nonP = r.nonPlacees.map((n) => `<li>${esc(n.sessionId)}, ${esc(F(S(n.sessionId).formationId).code)} : ${esc(n.raison)}</li>`).join('');
    openModal('Planification automatique', `
      <p class="modal-ctx">${ap.length} session(s) à planifier entre le ${fmt(debut)} et le ${fmt(fin)}</p>
      <p class="hint">Jours fériés pris en compte sur la période : ${feriesActifs().filter((x) => x >= debut && x <= fin).map((x) => fmt(x)).join(', ') || 'aucun'}.</p>
      <div class="callout t-info">Proposition à valider. Elle tient compte des sessions déjà affectées, des indisponibilités déclarées par les formateurs, du lieu de formation, des week-ends et jours fériés, et répartit la charge. Les formateurs confirmeront ensuite leur disponibilité.</div>
      ${r.propositions.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Session</th><th>Lieu</th><th>Dates proposées</th><th>Formateur</th><th>Pourquoi</th></tr></thead><tbody>${lignes}</tbody></table></div>` : empty('Aucune session à planifier pour le moment.')}
      ${nonP ? `<h4 class="sub">Sessions non placées (${r.nonPlacees.length})</h4><ul class="plain">${nonP}</ul><p class="hint">Planifiez-les à la main, ou demandez aux formateurs de revoir leurs indisponibilités.</p>` : ''}
      <form data-form="autoappliquer" class="form">${r.propositions.length ? formActions(`Appliquer les ${r.propositions.length} propositions`) : `<div class="form-act">${btn('close', 'Fermer', {}, '')}</div>`}</form>`, true);
  }

  /* ---------- Régional : valider la réalisation ---------- */
  function modalValider(id) {
    const s = S(id); const fo = F(s.formationId);
    const pres = s.declaration ? s.declaration.presents : s.inscrits;
    openModal('Valider la réalisation', `
      <p class="modal-ctx">${s.id}, ${esc(fo.intitule)}, ${fmtRange(s.dateDebut, s.dateFin)}, ${esc(USR(s.formateurId).nom)}</p>
      ${s.declaration ? `<div class="callout t-info">Déclaration du formateur le ${fmt(s.declaration.date)} : ${s.declaration.presents} présents sur ${s.inscrits}.${s.declaration.commentaire ? ` « ${esc(s.declaration.commentaire)} »` : ''}</div>` : '<div class="callout t-warn">Le formateur n’a pas encore déclaré cette session.</div>'}
      <form data-form="valider" class="form">
        <input type="hidden" name="id" value="${s.id}">
        <fieldset class="seg-ctl"><legend>Constat</legend>
          <label><input type="radio" name="resultat" value="realisee" checked> Session réalisée</label>
          <label><input type="radio" name="resultat" value="non_realisee"> Non réalisée</label>
        </fieldset>
        <label class="field" for="m-pres"><span>Participants présents</span><input id="m-pres" name="presents" type="number" min="0" max="${s.inscrits}" value="${pres}"></label>
        <label class="field" for="m-vcomm"><span>Commentaire</span><textarea id="m-vcomm" name="commentaire" rows="2"></textarea></label>
        ${formActions('Enregistrer le constat')}
      </form>`);
  }

  /* ---------- Régional : traiter une demande (aide à la décision) ---------- */
  function recommandation(d, s, alts) {
    const lines = [];
    if (d.type === 'report') {
      const fin = d.nouvelleDate ? U.addBusinessDays(d.nouvelleDate, F(s.formationId).duree - 1) : null;
      let dateOk = true;
      if (d.nouvelleDate && occupe(s.formateurId, d.nouvelleDate, fin, s.id)) { dateOk = false; lines.push(['bad', 'Le formateur a déjà une session à la date proposée : un report à cette date créerait un conflit.']); }
      if (d.nouvelleDate && indispoDe(s.formateurId, d.nouvelleDate, fin)) { dateOk = false; lines.push(['bad', 'Le formateur a déclaré une indisponibilité à la date proposée.']); }
      if (!d.confirmations) lines.push(['muted', 'Les participants n’ont pas encore répondu. Attendez leurs confirmations pour obtenir une recommandation.']);
      else {
        const p = d.confirmations.dispo / d.confirmations.total;
        if (d.confirmations.sansReponse / d.confirmations.total > 0.5) lines.push(['muted', `${d.confirmations.sansReponse} participant(s) sur ${d.confirmations.total} n’ont pas encore répondu : attendez davantage de réponses avant de décider.`]);
        else if (p < 0.5) lines.push(alts.length ? ['bad', `Taux de confirmation très faible (${pct(p)}) : maintenez la session à sa date avec un formateur remplaçant (${alts.slice(0, 3).map((a) => esc(a.nom)).join(', ')}).`] : ['bad', `Taux de confirmation très faible (${pct(p)}) et aucun remplaçant libre : retenez plutôt l’une des dates alternatives.`]);
        else if (!dateOk) lines.push(['warn', 'La date proposée pose problème : retenez plutôt l’une des dates alternatives.']);
        else if (p >= 0.7) lines.push(['ok', `Gardez la date proposée : ${pct(p)} des participants la confirment et le formateur est libre.`]);
        else lines.push(['warn', `Confirmation partielle (${pct(p)}) : comparez la date proposée avec les dates alternatives.`]);
      }
    } else {
      if (d.motif === 'Effectif insuffisant') lines.push(['warn', `Effectif inscrit : ${s.inscrits} pour une capacité de ${F(s.formationId).capacite}. Un report peut permettre de regrouper davantage d’agents plutôt qu’annuler.`]);
      else lines.push(['muted', 'À arbitrer selon le contexte d’exploitation. Une annulation fait baisser le taux de réalisation de l’objectif annuel.']);
    }
    if (d.motif === 'Indisponibilité du formateur' && alts.length && d.type === 'report' && !(d.confirmations && d.confirmations.dispo / d.confirmations.total < 0.5)) lines.push(['info', `Maintien possible : ${alts.length} autre(s) formateur(s) du même lieu sont libres aux dates initiales (${alts.slice(0, 2).map((a) => esc(a.nom)).join(', ')}).`]);
    return lines;
  }

  function modalTraiter(id) {
    const d = D(id); const s = S(d.sessionId); const fo = F(s.formationId); const fm = USR(d.formateurId);
    const alts = alternatives(s);
    const c = d.confirmations;
    const reco = recommandation(d, s, alts);
    const confHtml = c ? `
      <div class="conf">
        <div class="conf-bar" role="img" aria-label="${c.dispo} disponibles, ${c.indispo} indisponibles, ${c.sansReponse} sans réponse">
          <i class="t-ok" style="flex-grow:${c.dispo}"></i><i class="t-bad" style="flex-grow:${c.indispo}"></i><i class="t-muted" style="flex-grow:${c.sansReponse}"></i></div>
        <ul class="legend"><li><i class="sw t-ok"></i>${c.dispo} disponibles</li><li><i class="sw t-bad"></i>${c.indispo} indisponibles</li><li><i class="sw t-muted"></i>${c.sansReponse} sans réponse</li><li>Formateur : ${c.formateur ? 'confirme' : 'en attente'}</li></ul>
        
      </div>` : `<p class="hint">Aucune confirmation recueillie.</p>${btn('collecter', 'Demander confirmation aux participants et au formateur', { id: d.id }, 'sm')}<p class="hint">Les participants répondent depuis leur espace : leurs réponses s’affichent ici dès qu’ils les ont données.</p>`;
    const minDate = U.addDays(TODAY, 1);
    let altHtml = '';
    if (d.type === 'report' && s.dateDebut) {
      const dp = donneesPlanning(s.regionId); const occ = [];
      db.sessions.forEach((x) => { if (x.id !== s.id && x.dateDebut && !['annulee', 'non_planifiee'].includes(x.statut)) (x.participantIds || []).forEach((pid) => occ.push({ participantId: pid, sessionId: x.id, debut: x.dateDebut, fin: x.dateFin })); });
      const apres = U.addDays(s.dateDebut, 1) > minDate ? U.addDays(s.dateDebut, 1) : minDate;
      const alt3 = PF.planner.suggererDates({ session: { id: s.id, formateurId: s.formateurId, regionId: s.regionId, duree: fo.duree, participantIds: s.participantIds || [], dateDebut: s.dateDebut }, apres, formateurs: dp.formateurs, existantes: dp.existantes, occupationsParticipants: occ, feries: feriesActifs() });
      altHtml = `<h4 class="sub">Dates alternatives recommandées</h4><ul class="alt-dates">${alt3.map((a) => `<li><div><strong>${fmtRange(a.dateDebut, a.dateFin)}</strong><small>${esc(a.raison)}</small></div>${a.remplacant ? '<small>nécessite un autre formateur</small>' : btn('altdate', 'Utiliser', { date: a.dateDebut }, 'xs')}</li>`).join('') || '<li><small>Aucune date libre trouvée dans les 60 jours.</small></li>'}</ul>`;
    }
    openModal(`Demande ${d.id}, ${d.type === 'report' ? 'report' : 'annulation'}`, `
      <div class="decide">
        <div class="decide-l">
          <p class="modal-ctx">${codeLink(s)}, ${esc(fo.intitule)}</p>
          <dl class="kv">
            <div><dt>Dates prévues</dt><dd>${fmtRange(s.dateDebut, s.dateFin)}</dd></div>
            <div><dt>Formateur</dt><dd>${esc(fm.nom)}</dd></div>
            <div><dt>Inscrits</dt><dd>${s.inscrits} / ${fo.capacite} places</dd></div>
            <div><dt>Cause</dt><dd><strong>${esc(d.motif)}</strong></dd></div>
            ${d.commentaire ? `<div><dt>Précisions</dt><dd>${esc(d.commentaire)}</dd></div>` : ''}
            ${d.nouvelleDate ? `<div><dt>Date proposée</dt><dd>${fmt(d.nouvelleDate)}</dd></div>` : ''}
          </dl>
          <h4 class="sub">Confirmations ${d.type === 'report' ? 'pour la nouvelle date' : ''}</h4>
          ${confHtml}
          <h4 class="sub">Aide à la décision</h4>
          <ul class="reco">${reco.map(([t, x]) => `<li class="t-${t}-line">${x}</li>`).join('')}</ul>
          ${altHtml}
        </div>
        <form data-form="decision" class="form decide-r">
          <input type="hidden" name="id" value="${d.id}">
          <fieldset class="choices"><legend>Décision</legend>
            ${d.type === 'report' ? `<label><input type="radio" name="decision" value="report" checked> Accepter le report</label>` : `<label><input type="radio" name="decision" value="annulation" checked> Accepter l’annulation</label>
            <label><input type="radio" name="decision" value="report"> Reporter plutôt qu’annuler</label>`}
            <label><input type="radio" name="decision" value="maintien"> Refuser, maintenir la session</label>
            <label><input type="radio" name="decision" value="reaffectation" ${alts.length ? '' : 'disabled'}> Maintenir avec un autre formateur${alts.length ? '' : ' (aucun disponible)'}</label>
          </fieldset>
          <label class="field js-dec-date" for="m-ddate" ${d.type === 'report' ? '' : 'hidden'}><span>Nouvelle date de début</span><input id="m-ddate" type="date" name="date" min="${minDate}" value="${d.nouvelleDate || U.addDays(s.dateDebut, 21)}"></label>
          <label class="field js-dec-alt" for="m-alt" hidden><span>Formateur de remplacement</span><select id="m-alt" name="alt">${alts.map((a) => `<option value="${a.id}">${esc(a.nom)}${a.specialites.includes(fo.domaine) ? ', spécialiste' : ''}</option>`).join('')}</select></label>
          <label class="field" for="m-dcomm"><span>Message au formateur et aux participants</span><textarea id="m-dcomm" name="commentaire" rows="3" placeholder="Motif de la décision, consignes…"></textarea></label>
          ${formActions('Confirmer la décision')}
        </form>
      </div>`, true);
  }

  /* ---------- Central : formation (création / modification) ---------- */
  function modalFormation(id) {
    const f = id ? F(id) : { code: '', intitule: '', domaine: PF.DOMAINES[0], sousDomaine: '', nature: 'Professionnalisation', public: PF.PUBLICS[0], duree: 2, capacite: 12, objectif: 4 };
    openModal(id ? `Modifier ${esc(f.code)}` : 'Nouvelle formation', `
      <form data-form="formation" class="form">
        <input type="hidden" name="id" value="${id || ''}">
        <div class="row2">
          <label class="field" for="m-code"><span>Code</span><input id="m-code" name="code" value="${esc(f.code)}" required placeholder="F-XXX-01"></label>
          <label class="field" for="m-dom"><span>Domaine</span><select id="m-dom" name="domaine">${domaines().map((x) => `<option${x === f.domaine ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        </div>
        <label class="field" for="m-int"><span>Intitulé</span><input id="m-int" name="intitule" value="${esc(f.intitule)}" required></label>
        <div class="row2">
          <label class="field" for="m-sd"><span>Sous-domaine (filière)</span><input id="m-sd" name="sousDomaine" value="${esc(f.sousDomaine || '')}"></label>
          <label class="field" for="m-nat"><span>Nature de formation</span><select id="m-nat" name="nature">${['Habilitation', 'Professionnalisation', 'Prise de poste', 'Premier emploi'].map((x) => `<option${x === f.nature ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
        </div>
        <label class="field" for="m-pub"><span>Public formé</span><select id="m-pub" name="public">${publics().map((x) => `<option${x === f.public ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <div class="row3">
          <label class="field" for="m-dur"><span>Durée (jours)</span><input id="m-dur" name="duree" type="number" min="0.5" max="60" step="0.5" value="${f.duree}" required></label>
          <label class="field" for="m-cap"><span>Capacité / session</span><input id="m-cap" name="capacite" type="number" min="1" max="100" value="${f.capacite}" required></label>
          <label class="field" for="m-obj"><span>Objectif annuel (sessions)</span><input id="m-obj" name="objectif" type="number" min="0" max="200" value="${f.objectif}" required></label>
        </div>
        <p class="hint">Si l’objectif dépasse le nombre de sessions déjà au plan, les sessions manquantes sont créées « non planifiées ».</p>
        ${formActions(id ? 'Enregistrer' : 'Ajouter au catalogue')}
      </form>`);
  }

  function modalImport() {
    openModal('Importer un catalogue', `
      <form data-form="import" class="form">
        <p class="prose">Fichier CSV (séparateur « ; » ou « , »), une formation par ligne, avec les colonnes :</p>
        <pre class="code">code;intitule;domaine;public;duree_jours;capacite;objectif_annuel
F-SEC-04;Signalisation et postes d'aiguillage;Sécurité;Agents de circulation;3;12;6</pre>
        <label class="field" for="m-file"><span>Fichier</span><input id="m-file" type="file" accept=".csv,text/csv,text/plain"></label>
        <label class="field" for="m-csv"><span>… ou collez le contenu</span><textarea id="m-csv" name="csv" rows="6" placeholder="code;intitule;domaine;public;duree_jours;capacite;objectif_annuel"></textarea></label>
        <p class="hint">Une formation dont le code existe déjà est mise à jour ; les autres sont ajoutées.</p>
        ${formActions('Importer')}
      </form>`, true);
  }

  function parseCSV(txt) {
    const lines = txt.replace(/\r/g, '').split('\n').filter((l) => l.trim());
    if (!lines.length) return [];
    const sep = (lines[0].match(/;/g) || []).length >= (lines[0].match(/,/g) || []).length ? ';' : ',';
    const split = (l) => {
      const out = []; let cur = '', q = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch;
      }
      out.push(cur); return out.map((x) => x.trim());
    };
    let rows = lines.map(split);
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
    const header = rows[0].map(norm);
    const cols = ['code', 'intitule', 'domaine', 'public', 'duree', 'capacite', 'objectif'];
    let idx;
    if (header.includes('code') || header.some((h) => h.startsWith('intitule'))) { idx = cols.map((c) => header.findIndex((h) => h.startsWith(c))); rows = rows.slice(1); }
    else idx = cols.map((c, i) => i);
    return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, idx[i] >= 0 ? (r[idx[i]] || '') : '']))).filter((o) => o.code && o.intitule);
  }

  /* Crée les sessions manquantes pour atteindre l'objectif annuel */
  function ensurePlan(f) {
    const existing = db.sessions.filter((s) => s.formationId === f.id).length;
    const missing = f.objectif - existing;
    if (missing <= 0 || !f.actif) return 0;
    const m0 = U.parse(TODAY).getMonth();
    for (let i = 0; i < missing; i++) {
      const reg = db.regions.slice().sort((a, b) => db.sessions.filter((s) => s.formationId === f.id && s.regionId === a.id).length - db.sessions.filter((s) => s.formationId === f.id && s.regionId === b.id).length)[0];
      const span = 12 - m0;
      const mois = Math.min(11, m0 + Math.floor(((i + 0.5) * span) / missing));
      db.sessions.push({
        id: `S${String(YEAR).slice(2)}-${String(++db.seq.session).padStart(3, '0')}`, formationId: f.id, regionId: reg.id, formateurId: null,
        dateDebut: null, dateFin: null, moisCible: mois, lieu: reg.centre, inscrits: f.capacite, presents: null,
        statut: 'non_planifiee', nbReports: 0, declaration: null, demandeId: null,
        historique: [{ date: TODAY, texte: 'Session ajoutée au plan par l’administration centrale' }]
      });
      notify({ toRole: 'regional', toRegion: reg.id }, `Nouvelle session à planifier : ${f.code}, ${f.intitule}.`);
    }
    return missing;
  }

  /* ---------- Report appliqué à une session ---------- */
  function appliquerReport(s, date, motif) {
    const old = s.dateDebut;
    s.dateDebut = date; s.dateFin = U.addBusinessDays(date, F(s.formationId).duree - 1);
    s.moisCible = U.parse(date).getMonth();
    s.nbReports = (s.nbReports || 0) + 1; s.statut = 'planifiee'; s.declaration = null;
    hist(s, `Reportée du ${fmt(old)} au ${fmt(date)}${motif ? ' – ' + motif : ''}`);
  }

  /* =========================================================
     Actions (clics)
     ========================================================= */
  const ACTIONS = {
    role(d) { state.loginRole = d.role; render(); },
    loginsel() { const sel = document.getElementById('login-user'); if (sel) ACTIONS.login({ user: sel.value }); },
    loginback() { state.loginRole = null; render(); },
    tab(d) { state.tabs[d.key] = d.id; render(); },
    mode(d) { state.loginMode = d.mode; render(); },
    mdp() { modalMdp(); },
    async approuver(d) { try { await PF.api.post(`/api/comptes/${d.id}/approuver`); await chargerComptes(); render(); toast('Compte approuvé.'); } catch (e) { toast(e.message); } },
    async 'refuser-compte'(d) { try { await PF.api.post(`/api/comptes/${d.id}/refuser`); await chargerComptes(); render(); toast('Compte refusé.'); } catch (e) { toast(e.message); } },
    async revoquer(d) { try { await PF.api.del(`/api/invitations/${d.id}`); await chargerComptes(); render(); toast('Invitation révoquée.'); } catch (e) { toast(e.message); } },
    async reinit(d) { try { const r = await PF.api.post(`/api/comptes/${d.id}/reinitialiser-mdp`); openModal('Mot de passe temporaire', `<p>Transmettez ce mot de passe à la personne (il n’est affiché qu’une fois). Elle devra le changer à sa prochaine connexion.</p><p class="mono"><strong>${esc(r.motDePasseTemporaire)}</strong></p><div class="form-act">${btn('close', 'Fermer', {}, 'primary')}</div>`); } catch (e) { toast(e.message); } },
    async logout() { try { await PF.api.post('/api/auth/logout'); } catch (e) { /* session déjà fermée */ } state.loginRole = null; state.loginMode = 'connexion'; state.user = null; state.notifOpen = false; db = dbVide(); render(); },
    async nav(d) { state.view = d.view; state.notifOpen = false; resetList(); try { await recharger(); if (state.view === 'comptes') await chargerComptes(); } catch (e) { if (e.status === 401) { state.user = null; db = dbVide(); } } render(); window.scrollTo(0, 0); },
    notifs() { state.notifOpen = !state.notifOpen; render(); },
    async 'notifs-lues'() { try { await PF.api.post('/api/notifications/lues'); await recharger(); } catch (e) { toast(e.message); } render(); },
    close() { closeModal(); },
    detail(d) { detailSession(d.id); },
    dossier(d) { modalDossier(d.id); },
    auto() { modalAuto(); },
    'indispo-del'(d) { db.indispos = (db.indispos || []).filter((i) => i.id !== d.id); save(); render(); toast('Indisponibilité supprimée.'); },
    altdate(d) {
      const f = document.querySelector('form[data-form=decision]'); if (!f) return;
      f.querySelector('[name=date]').value = d.date; const r = f.querySelector('[name=decision][value=report]');
      if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    },
    avis(d) { modalAvis(d.id); },
    participants(d) { modalParticipants(d.id); },
    inscrire(d) {
      const s = S(d.id); const p = db.participants.find((x) => x.id === d.p); const f = F(s.formationId);
      const r = checkPrerequis(p, f);
      if (r.statut === 'bloque') { toast('Inscription refusée : prérequis non remplis.'); return; }
      if (s.inscrits >= f.capacite) { toast('La session est complète.'); return; }
      s.participantIds = (s.participantIds || []).concat(p.id); s.inscrits += 1;
      hist(s, `Inscription de ${p.nom} (${r.statut === 'ok' ? 'prérequis vérifiés' : 'sous réserve de validation'})`);
      save(); modalParticipants(s.id); render(); toast(`${p.nom} est inscrit.`);
    },
    retirer(d) {
      const s = S(d.id); const p = db.participants.find((x) => x.id === d.p);
      s.participantIds = (s.participantIds || []).filter((x) => x !== d.p); s.inscrits = Math.max(0, s.inscrits - 1);
      hist(s, `Retrait de ${p.nom}`); save(); modalParticipants(s.id); render();
    },
    declarer(d) { modalDeclarer(d.id); },
    demande(d) { modalDemande(d.id, d.type); },
    planifier(d) { modalSession('planifier', d.id); },
    modifier(d) { modalSession('modifier', d.id); },
    nouvelle() { modalSession('nouvelle'); },
    valider(d) { modalValider(d.id); },
    traiter(d) { modalTraiter(d.id); },
    collecter(d) {
      const dem = D(d.id); const s = S(dem.sessionId); const anon = Math.max(0, s.inscrits - (s.participantIds || []).length);
      const dispo = Math.round(anon * (0.5 + Math.random() * 0.45)); const sans = Math.min(anon - dispo, Math.floor(Math.random() * 3));
      dem.simule = { dispo, indispo: anon - dispo - sans };
      recalculerConfirmations(dem);
      hist(s, `Confirmations demandées aux ${s.inscrits} participants et au formateur`);
      save(); modalTraiter(dem.id); render();
    },
    confirmer(d) {
      const me = monProfil(); const dem = D(d.id); const s = S(dem.sessionId);
      if (dem.type !== 'report' || dem.statut !== 'en_attente' || !(s.participantIds || []).includes(me.id)) { toast('Confirmation non disponible.'); return; }
      if (!dem.simule && dem.confirmations && !Object.keys(dem.reponses || {}).length) dem.simule = { dispo: dem.confirmations.dispo, indispo: dem.confirmations.indispo }; // réponses antérieures simulées
      dem.reponses = dem.reponses || {}; dem.reponses[me.id] = d.rep; recalculerConfirmations(dem);
      hist(s, `${me.nom} ${d.rep === 'disponible' ? 'confirme sa disponibilité à la nouvelle date' : 'n’est pas disponible à la nouvelle date'}`);
      save(); render(); toast('Votre réponse est enregistrée.');
    },
    'ferie-del'(d) { db.feriesManuels = (db.feriesManuels || []).filter((x) => x.date !== d.date); save(); render(); toast('Jour férié retiré.'); },
    'formation-new'() { modalFormation(); },
    'formation-edit'(d) { modalFormation(d.id); },
    'formation-del'(d) {
      const f = F(d.id); const n = db.sessions.filter((s) => s.formationId === f.id).length;
      openModal(`Retirer ${esc(f.code)} du catalogue`, `<p class="prose">${n ? `Cette formation compte ${n} session(s) au plan ${YEAR}. Elle sera <strong>archivée</strong> : ses sessions restent dans l’historique et les indicateurs, mais elle ne pourra plus être programmée.` : 'Cette formation n’a aucune session au plan. Elle sera supprimée du catalogue.'}</p>
        <div class="form-act">${btn('close', 'Annuler', {}, 'ghost')}${btn('formation-del-ok', n ? 'Archiver' : 'Supprimer', { id: f.id }, 'danger')}</div>`);
    },
    'formation-del-ok'(d) {
      const f = F(d.id); const n = db.sessions.filter((s) => s.formationId === f.id).length;
      if (n) f.actif = false; else db.formations = db.formations.filter((x) => x.id !== f.id);
      save(); closeModal(); render(); toast(n ? `${f.code} archivée.` : `${f.code} supprimée du catalogue.`);
    },
    'formation-on'(d) { const f = F(d.id); f.actif = true; save(); render(); toast(`${f.code} réactivée.`); },
    import() { modalImport(); }
  };
  function resetList() { state.list = { q: '', etat: 'all', formation: 'all', region: 'all', formateur: 'all', type: 'all', dstatut: 'all' }; }

  /* =========================================================
     Formulaires (soumissions)
     ========================================================= */
  const FORMS = {
    autoappliquer(form) {
      const r = state.auto; if (!r) return;
      r.propositions.forEach((p) => {
        const s = S(p.sessionId); if (s.statut !== 'non_planifiee') return;
        s.dateDebut = p.dateDebut; s.dateFin = p.dateFin; s.formateurId = p.formateurId; s.statut = 'planifiee'; s.moisCible = U.parse(p.dateDebut).getMonth();
        hist(s, `Planifiée automatiquement le ${fmt(p.dateDebut)} (proposition validée par l’administrateur central), formateur ${USR(p.formateurId).nom}`);
        notify({ toUser: p.formateurId }, `Vous êtes proposé(e) pour la session ${s.id} (${F(s.formationId).intitule}) du ${fmt(p.dateDebut)}. Merci de confirmer votre disponibilité.`);
      });
      const n = r.propositions.length; state.auto = null; save(); closeModal(); render(); toast(`${n} session(s) planifiée(s).`);
    },
    ferie(form, fd) {
      const date = fd.get('date'); if (!date) return formError(form, 'Indiquez la date.');
      db.feriesManuels = (db.feriesManuels || []).filter((x) => x.date !== date).concat({ date, libelle: String(fd.get('libelle') || '').trim() });
      save(); render(); toast('Jour férié ajouté : il sera exclu de la planification.');
    },
    indispo(form, fd) {
      const debut = fd.get('debut'), fin = fd.get('fin');
      if (!debut || !fin) return formError(form, 'Indiquez le début et la fin.');
      if (fin < debut) return formError(form, 'La fin doit suivre le début.');
      db.indispos = (db.indispos || []).concat({ id: 'IN-' + Date.now(), userId: state.user.id, debut, fin, motif: String(fd.get('motif') || '').trim() });
      save(); render(); toast('Indisponibilité enregistrée.');
    },
    avis(form, fd) {
      const sid = fd.get('id'); const pid = state.user.participantId;
      db.avis = (db.avis || []).filter((x) => !(x.sessionId === sid && x.participantId === pid));
      db.avis.push({ sessionId: sid, participantId: pid, note: parseInt(fd.get('note'), 10), remarque: String(fd.get('remarque') || '').trim(), suggestion: String(fd.get('suggestion') || '').trim(), date: PF.util.today });
      save(); closeModal(); render(); toast('Merci, votre avis est enregistré.');
    },
    async login(form, fd) {
      try {
        const r = await PF.api.post('/api/auth/login', { email: String(fd.get('email') || '').trim(), password: String(fd.get('mdp') || ''), role: fd.get('role') });
        state.loginRole = null; state.info = null;
        if (r.doitChangerMdp) { state.mdpForce = true; render(); return; }
        await entrer(); resetList(); render(); window.scrollTo(0, 0);
      } catch (e) { formError(form, e.message); }
    },
    async inscription(form, fd) {
      if (fd.get('password') !== fd.get('password2')) return formError(form, 'Les deux mots de passe ne sont pas identiques.');
      try {
        const r = await PF.api.post('/api/auth/inscription', { nom: String(fd.get('nom') || '').trim(), email: String(fd.get('email') || '').trim(), password: String(fd.get('password') || ''), matricule: String(fd.get('matricule') || '').trim() });
        if (r.statut === 'actif') { await entrer(); state.loginRole = null; resetList(); render(); return; }
        state.loginMode = 'connexion'; state.info = 'Votre compte est créé. Il sera activé dès qu’un responsable l’aura approuvé : vous pourrez alors vous connecter.'; render();
      } catch (e) { formError(form, e.message); }
    },
    async invitation(form, fd) {
      if (fd.get('password') !== fd.get('password2')) return formError(form, 'Les deux mots de passe ne sont pas identiques.');
      try {
        await PF.api.post('/api/auth/inscription/invitation', { code: String(fd.get('code') || '').trim(), nom: String(fd.get('nom') || '').trim(), email: String(fd.get('email') || '').trim(), password: String(fd.get('password') || '') });
        await entrer(); state.loginRole = null; resetList(); render(); window.scrollTo(0, 0);
      } catch (e) { formError(form, e.message); }
    },
    async mdp(form, fd) {
      if (fd.get('nouveau') !== fd.get('nouveau2')) return formError(form, 'Les deux nouveaux mots de passe ne sont pas identiques.');
      try {
        await PF.api.post('/api/auth/mot-de-passe', { actuel: String(fd.get('actuel') || ''), nouveau: String(fd.get('nouveau') || '') });
        if (state.mdpForce) { state.mdpForce = false; await entrer(); resetList(); render(); } else { closeModal(); toast('Mot de passe modifié.'); }
      } catch (e) { formError(form, e.message); }
    },
    async invite(form, fd) {
      const role = fd.get('role'); const body = { role, jours: parseInt(fd.get('jours'), 10) || 7 };
      if (role !== 'central') body.regionId = fd.get('regionId'); if (String(fd.get('email') || '').trim()) body.email = String(fd.get('email')).trim();
      try { const r = await PF.api.post('/api/invitations', body); state.invitationCode = r; await chargerComptes(); render(); } catch (e) { formError(form, e.message); }
    },
    dossier(form, fd) {
      const p = db.participants.find((x) => x.id === fd.get('id'));
      p.diplome.niveau = parseInt(fd.get('niveau'), 10); p.diplome.filiere = fd.get('filiere');
      p.experienceMois = Math.max(0, parseInt(fd.get('experience'), 10) || 0);
      p.habilitation = fd.get('habilitation') === '1';
      p.formationsSuivies = String(fd.get('suivies') || '').split(/[;,]/).map((x) => x.trim()).filter(Boolean);
      save(); closeModal(); render(); toast('Dossier enregistré.');
    },
    declarer(form, fd) {
      const s = S(fd.get('id'));
      const presents = Math.max(0, Math.min(s.inscrits, parseInt(fd.get('presents'), 10) || 0));
      s.declaration = { presents, date: TODAY, commentaire: String(fd.get('commentaire') || '').trim() };
      hist(s, `Réalisation déclarée par le formateur – ${presents} présents`);
      notify({ toRole: 'regional', toRegion: s.regionId }, `${state.user.nom} a déclaré la session ${s.id} réalisée (${presents} présents). Validation attendue.`);
      save(); closeModal(); render(); toast('Déclaration envoyée à l’administration régionale.');
    },
    demande(form, fd) {
      const s = S(fd.get('id')); const type = fd.get('type'); const motif = fd.get('motif');
      const commentaire = String(fd.get('commentaire') || '').trim();
      const nd = fd.get('nouvelleDate');
      if (!motif) return formError(form, 'Choisissez la cause de la demande.');
      if (!commentaire) return formError(form, 'Ajoutez quelques précisions pour l’administrateur central.');
      if (type === 'report' && (!nd || nd <= TODAY)) return formError(form, 'Indiquez une nouvelle date postérieure à aujourd’hui.');
      if (type === 'report' && U.parse(nd).getDay() % 6 === 0) return formError(form, 'La nouvelle date tombe un week-end : choisissez un jour ouvré.');
      const d = {
        id: 'D-' + String(++db.seq.demande).padStart(3, '0'), sessionId: s.id, formateurId: state.user.id, regionId: s.regionId,
        type, motif, commentaire, nouvelleDate: type === 'report' ? nd : null, dateDemande: TODAY, statut: 'en_attente',
        confirmations: null, reponses: {}, simule: null, decision: null, decisionPar: null, decisionCommentaire: '', dateDecision: null
      };
      db.demandes.push(d); s.demandeId = d.id;
      hist(s, `${type === 'report' ? 'Demande de report' : 'Demande d’annulation'} déposée par le formateur – ${motif}`);
      if (type === 'report') db.users.filter((x) => x.role === 'participant' && (s.participantIds || []).includes(x.participantId)).forEach((x) => notify({ toUser: x.id }, `Report de la session ${s.id} envisagé au ${fmt(nd)} : merci de confirmer votre disponibilité.`));
      notify({ toRole: 'central' }, `Nouvelle demande ${type === 'report' ? 'de report' : 'd’annulation'} en ${R(s.regionId).nom} : session ${s.id}.`);
      save(); closeModal(); render(); toast('Demande envoyée. Vous serez notifié(e) de la décision.');
    },
    session(form, fd) {
      const mode = fd.get('mode'); const u = state.user;
      const s = fd.get('id') ? S(fd.get('id')) : null;
      const formationId = s ? s.formationId : fd.get('formation');
      const fo = F(formationId);
      const debut = fd.get('dateDebut'); const fm = fd.get('formateur');
      const inscrits = parseInt(fd.get('inscrits'), 10);
      if (!debut) return formError(form, 'Choisissez une date de début.');
      if (U.parse(debut).getDay() % 6 === 0 || feriesActifs().includes(debut)) return formError(form, 'La date de début tombe un week-end ou un jour férié : choisissez un jour ouvré.');
      if (!fm) return formError(form, 'Affectez un formateur à la session.');
      if (!(inscrits > 0)) return formError(form, 'Indiquez le nombre de participants inscrits.');
      if (inscrits > fo.capacite) return formError(form, `La capacité de cette formation est de ${fo.capacite} participants.`);
      const fin = U.addBusinessDays(debut, fo.duree - 1);
      if (occupe(fm, debut, fin, s && s.id)) return formError(form, `${USR(fm).nom} anime déjà une session sur ces dates. Choisissez un autre formateur ou une autre date.`);
      const ind = indispoDe(fm, debut, fin);
      if (ind) return formError(form, `${USR(fm).nom} a déclaré une indisponibilité sur cette période${ind.motif ? ' (' + ind.motif + ')' : ''}.`);
      const lieu = String(fd.get('lieu') || '').trim();
      if (mode === 'nouvelle') {
        const ns = {
          id: `S${String(YEAR).slice(2)}-${String(++db.seq.session).padStart(3, '0')}`, formationId, regionId: u.regionId, formateurId: fm,
          dateDebut: debut, dateFin: fin, moisCible: U.parse(debut).getMonth(), lieu, inscrits, presents: null, statut: 'planifiee',
          nbReports: 0, declaration: null, demandeId: null, historique: [{ date: TODAY, texte: `Session créée et affectée à ${USR(fm).nom}` }]
        };
        db.sessions.push(ns);
        notify({ toUser: fm }, `Vous êtes affecté(e) à la session ${ns.id} (${fo.intitule}) du ${fmt(debut)}.`);
        save(); closeModal(); render(); toast(`Session ${ns.id} planifiée.`);
        return;
      }
      const ancienFm = s.formateurId; const ancienneDate = s.dateDebut;
      if (mode === 'planifier') {
        s.dateDebut = debut; s.dateFin = fin; s.statut = 'planifiee'; s.formateurId = fm; s.moisCible = U.parse(debut).getMonth();
        hist(s, `Session planifiée le ${fmt(debut)} et affectée à ${USR(fm).nom}`);
      } else {
        if (ancienneDate !== debut) appliquerReport(s, debut, 'modification par l’administrateur central');
        if (ancienFm !== fm) { s.formateurId = fm; hist(s, `Formateur réaffecté : ${USR(ancienFm).nom} → ${USR(fm).nom}`); }
      }
      s.inscrits = inscrits; s.lieu = lieu;
      if (ancienFm !== fm) {
        notify({ toUser: fm }, `Vous êtes affecté(e) à la session ${s.id} (${fo.intitule}) du ${fmt(debut)}.`);
        if (ancienFm) notify({ toUser: ancienFm }, `La session ${s.id} a été réaffectée à un autre formateur.`);
      } else if (ancienneDate && ancienneDate !== debut) notify({ toUser: fm }, `La session ${s.id} est déplacée au ${fmt(debut)}.`);
      save(); closeModal(); render(); toast(mode === 'planifier' ? `Session ${s.id} planifiée.` : `Session ${s.id} mise à jour.`);
    },
    valider(form, fd) {
      const s = S(fd.get('id')); const res = fd.get('resultat'); const comm = String(fd.get('commentaire') || '').trim();
      if (res === 'realisee') {
        s.statut = 'realisee'; s.presents = Math.max(0, Math.min(s.inscrits, parseInt(fd.get('presents'), 10) || 0));
        hist(s, `Réalisation validée – ${s.presents} présents sur ${s.inscrits} inscrits${comm ? ', ' + comm : ''}`);
        notify({ toUser: s.formateurId }, `La réalisation de la session ${s.id} est validée.`);
      } else {
        s.statut = 'non_realisee'; s.presents = null;
        hist(s, `Constat régional : session non réalisée${comm ? ', ' + comm : ''}`);
        notify({ toUser: s.formateurId }, `La session ${s.id} est enregistrée comme non réalisée.`);
      }
      s.declaration = null;
      save(); closeModal(); render(); toast('Constat enregistré.');
    },
    decision(form, fd) {
      const d = D(fd.get('id')); const s = S(d.sessionId); const dec = fd.get('decision');
      const comm = String(fd.get('commentaire') || '').trim();
      let msg;
      if (dec === 'report') {
        const date = fd.get('date');
        if (!date || date <= TODAY) return formError(form, 'Choisissez une nouvelle date postérieure à aujourd’hui.');
        if (U.parse(date).getDay() % 6 === 0) return formError(form, 'La nouvelle date tombe un week-end : choisissez un jour ouvré.');
        const fin = U.addBusinessDays(date, F(s.formationId).duree - 1);
        if (occupe(s.formateurId, date, fin, s.id)) return formError(form, 'Le formateur a déjà une session à cette date. Choisissez une autre date.');
        appliquerReport(s, date, d.motif);
        d.statut = 'acceptee'; d.nouvelleDate = date;
        msg = `Report accepté : la session ${s.id} aura lieu le ${fmt(date)}. Participants informés.`;
      } else if (dec === 'annulation') {
        s.statut = 'annulee'; hist(s, `Session annulée – ${d.motif}`); d.statut = 'acceptee';
        msg = `Annulation acceptée pour la session ${s.id}. Participants informés.`;
      } else if (dec === 'reaffectation') {
        const alt = fd.get('alt'); if (!alt) return formError(form, 'Choisissez le formateur de remplacement.');
        const old = s.formateurId; s.formateurId = alt;
        hist(s, `Session maintenue – formateur remplacé : ${USR(old).nom} → ${USR(alt).nom}`);
        notify({ toUser: alt }, `Vous remplacez ${USR(old).nom} sur la session ${s.id} du ${fmt(s.dateDebut)}.`);
        d.statut = 'refusee';
        msg = `Session ${s.id} maintenue avec ${USR(alt).nom}.`;
      } else {
        hist(s, 'Demande refusée – session maintenue'); d.statut = 'refusee';
        msg = `Demande refusée : la session ${s.id} est maintenue.`;
      }
      d.decision = dec; d.decisionPar = state.user.id; d.dateDecision = TODAY; d.decisionCommentaire = comm || msg;
      s.demandeId = null;
      notify({ toUser: d.formateurId }, `Décision sur votre demande ${d.id} : ${msg}${comm ? ' « ' + comm + ' »' : ''}`);
      notify({ toRole: 'regional', toRegion: s.regionId }, `Demande ${d.id} décidée par l’administrateur central : ${msg}`);
      db.users.filter((x) => x.role === 'participant' && (s.participantIds || []).includes(x.participantId)).forEach((x) => notify({ toUser: x.id }, `Session ${s.id} : ${msg}`));
      save(); closeModal(); render(); toast(msg);
    },
    formation(form, fd) {
      const id = fd.get('id');
      const data = {
        code: String(fd.get('code')).trim().toUpperCase(), intitule: String(fd.get('intitule')).trim(),
        domaine: fd.get('domaine'), sousDomaine: String(fd.get('sousDomaine') || '').trim(), nature: fd.get('nature'), public: fd.get('public'),
        duree: parseFloat(String(fd.get('duree')).replace(',', '.')), capacite: parseInt(fd.get('capacite'), 10), objectif: parseInt(fd.get('objectif'), 10)
      };
      if (!data.code || !data.intitule) return formError(form, 'Le code et l’intitulé sont obligatoires.');
      if (db.formations.some((f) => f.code === data.code && f.id !== id)) return formError(form, `Le code ${data.code} existe déjà dans le catalogue.`);
      let f;
      if (id) { f = F(id); Object.assign(f, data); }
      else { f = Object.assign({ id: 'FM' + U.pad(++db.seq.formation), actif: true }, data); db.formations.push(f); }
      const created = ensurePlan(f);
      save(); closeModal(); render();
      toast(`${f.code} ${id ? 'mise à jour' : 'ajoutée au catalogue'}${created ? `, ${created} session(s) à planifier créée(s)` : ''}.`);
    },
    import(form, fd) {
      const rows = parseCSV(String(fd.get('csv') || ''));
      if (!rows.length) return formError(form, 'Aucune ligne valide : vérifiez que chaque ligne contient au moins un code et un intitulé.');
      let added = 0, updated = 0, sessions = 0;
      rows.forEach((r) => {
        const code = r.code.toUpperCase();
        const num = (v, def) => { const n = parseFloat(String(v).replace(',', '.')); return n > 0 ? n : def; };
        let f = db.formations.find((x) => x.code === code);
        if (f) {
          Object.assign(f, { intitule: r.intitule, domaine: r.domaine || f.domaine, public: r.public || f.public, duree: num(r.duree, f.duree), capacite: num(r.capacite, f.capacite), objectif: num(r.objectif, f.objectif), actif: true });
          updated++;
        } else {
          f = { id: 'FM' + U.pad(++db.seq.formation), code, intitule: r.intitule, domaine: r.domaine || 'Autre', public: r.public || 'Tous publics', duree: num(r.duree, 1), capacite: num(r.capacite, 12), objectif: num(r.objectif, 0), actif: true };
          db.formations.push(f); added++;
        }
        sessions += ensurePlan(f);
      });
      save(); closeModal(); render();
      toast(`Catalogue importé : ${added} ajoutée(s), ${updated} mise(s) à jour${sessions ? `, ${sessions} session(s) à planifier` : ''}.`);
    }
  };

  /* Réactions en direct dans les formulaires */
  const FORM_CHANGE = {
    demande(form, t) { if (t.name === 'type') form.querySelector('.js-date').hidden = t.value !== 'report'; },
    decision(form, t) {
      if (t.name !== 'decision') return;
      form.querySelector('.js-dec-date').hidden = t.value !== 'report';
      form.querySelector('.js-dec-alt').hidden = t.value !== 'reaffectation';
    },
    session(form, t) {
      if (!['dateDebut', 'formation'].includes(t.name)) return;
      const fd = new FormData(form);
      const id = fd.get('id'); const s = id ? S(id) : null;
      const formationId = s ? s.formationId : fd.get('formation');
      const debut = fd.get('dateDebut'); const fo = F(formationId);
      const sel = form.querySelector('[name=formateur]'); const cur = sel.value;
      sel.innerHTML = formateurOptions(id ? S(id).regionId : state.user.regionId, formationId, debut, id, cur);
      const ins = form.querySelector('[name=inscrits]'); ins.max = fo.capacite; if (+ins.value > fo.capacite) ins.value = fo.capacite;
      const fin = form.querySelector('.js-fin');
      if (fin && debut) fin.textContent = `Fin prévue : ${fmt(U.addBusinessDays(debut, fo.duree - 1))} (${fo.duree} jour(s) ouvré(s)).`;
    }
  };

  /* =========================================================
     Écouteurs globaux
     ========================================================= */
  document.addEventListener('click', (e) => {
    if (e.target.classList && e.target.classList.contains('overlay')) { closeModal(); return; }
    const el = e.target.closest('[data-action]');
    if (!el) {
      if (state.notifOpen && !e.target.closest('.notif-panel')) { state.notifOpen = false; render(); }
      return;
    }
    const fn = ACTIONS[el.dataset.action];
    if (fn) { e.preventDefault(); if (!allowed(el.dataset.action, el.dataset)) { toast('Action non autorisée pour votre profil.'); return; } if (!ACTIONS_API.has(el.dataset.action)) { toast(NON_BRANCHE); return; } fn(el.dataset, el); }
  });
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d.classList && d.classList.contains('panel') && d.dataset.k) { if (d.open) state.closed.delete(d.dataset.k); else state.closed.add(d.dataset.k); }
  }, true);
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.filter) {
      const [grp, key] = t.dataset.filter.split('.');
      state[grp][key] = t.value; render(); return;
    }
    if (t.id === 'm-file' && t.files && t.files[0]) {
      const reader = new FileReader();
      reader.onload = () => { const ta = document.getElementById('m-csv'); if (ta) ta.value = String(reader.result || ''); };
      reader.readAsText(t.files[0], 'utf-8');
      return;
    }
    const form = t.closest && t.closest('form[data-form]');
    if (form && FORM_CHANGE[form.dataset.form]) FORM_CHANGE[form.dataset.form](form, t);
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset && e.target.dataset.search) { state.list.q = e.target.value; render(); }
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const need = ROLE_FORMS[form.dataset.form];
    if (need && (!state.user || !need.includes(state.user.role))) { toast('Action non autorisée pour votre profil.'); return; }
    if (!FORMS_API.has(form.dataset.form)) { toast(NON_BRANCHE); return; }
    const h = FORMS[form.dataset.form];
    if (h) h(form, new FormData(form));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modalRoot.innerHTML) closeModal();
      else if (state.notifOpen) { state.notifOpen = false; render(); }
    }
  });

  /* ---------- Supports de cours, résultats, disponibilité, demandes des participants, chargement des données ---------- */
  function viewDemandesParticipants() {
    const mine = db.demandes.filter((d) => d.origine === 'participant').sort((a, b) => b.dateDemande.localeCompare(a.dateDemande));
    const att = mine.filter((d) => d.etape === 'regional' && d.statut === 'en_attente'); const autres = mine.filter((d) => !att.includes(d));
    return panel(`Demandes à traiter <span class="count">${att.length}</span>`, att.length ? `<div class="dem-grid">${att.map((d) => demandeCard(d, btn('rg-valider', 'Valider et proposer une date', { id: d.id }, 'primary xs') + btn('rg-refuser', 'Refuser', { id: d.id }, 'xs'))).join('')}</div>` : empty('Aucune demande de participant à traiter.')) +
      panel(`Déjà traitées, ${autres.length}`, autres.length ? `<div class="dem-grid">${autres.map((d) => demandeCard(d)).join('')}</div>` : empty('Aucune.')) +
      '<p class="note">Un report demandé par un participant est soumis à une date : vous la validez ou la proposez, puis l’administrateur central décide.</p>';
  }
  function modalSupports(id, liste) {
    const s = S(id); const f = F(s.formationId); const mien = state.user.role === 'formateur';
    openModal(`Supports de cours, ${esc(f.code)}`, `<p class="modal-ctx">${esc(f.intitule)}</p>
      ${liste.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Support</th><th>Déposé le</th><th></th></tr></thead><tbody>${liste.map((x) => `<tr><td>${esc(x.titre)}<br><small>${esc(x.nom || '')}</small></td><td>${fmt(x.date)}</td><td class="nowrap">${btn('voir', 'Consulter', { id: s.id, sid: x.id }, 'primary xs')}${mien ? ' ' + btn('support-del', 'Supprimer', { id: s.id, sid: x.id }, 'xs') : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('Aucun support déposé pour cette session.')}
      <p class="hint">Les supports se consultent en ligne : aucun téléchargement n’est proposé.</p>
      ${mien ? `<form data-form="support" class="form"><input type="hidden" name="id" value="${s.id}">
        <label class="field" for="sp-t"><span>Titre du support</span><input id="sp-t" name="titre" maxlength="120"></label>
        <label class="field" for="sp-f"><span>Fichier PDF (20 Mo maximum)</span><input id="sp-f" name="fichier" type="file" accept="application/pdf" required></label>
        <p class="form-error" role="alert" hidden></p><div class="form-act"><button type="submit" class="btn primary">Déposer le support</button>${btn('close', 'Fermer', {}, '')}</div></form>` : `<div class="form-act">${btn('close', 'Fermer', {}, '')}</div>`}`, true);
  }
  function modalResultats(id) {
    const s = S(id); const f = F(s.formationId); const ps = db.participants.filter((p) => (s.participantIds || []).includes(p.id));
    openModal(`Résultats d’évaluation, ${esc(f.code)}`, `<p class="modal-ctx">${esc(f.intitule)}, ${fmtRange(s.dateDebut, s.dateFin)}</p>
      <form data-form="resultats" class="form"><input type="hidden" name="id" value="${s.id}">
      ${ps.length ? ps.map((p) => `<div class="res-row"><span>${esc(p.nom)}<br><small>${esc(p.matricule)}</small></span><span class="nowrap"><label><input type="radio" name="r_${p.id}" value="admis"${(s.resultats || {})[p.id] === 'admis' ? ' checked' : ''}> Admis</label> <label><input type="radio" name="r_${p.id}" value="non_admis"${(s.resultats || {})[p.id] === 'non_admis' ? ' checked' : ''}> Non admis</label></span><input name="c_${p.id}" placeholder="Remarque" maxlength="500"></div>`).join('') : empty('Aucun participant inscrit nominativement à cette session.')}
      <label class="field" for="rs-b"><span>Votre bilan du cours (facultatif)</span><textarea id="rs-b" name="bilan" rows="3" maxlength="2000">${esc(s.bilan || '')}</textarea></label>
      <p class="hint">À saisir avant la validation de la réalisation par l’administration régionale. Un résultat « admis » ouvre le cours suivant du parcours.</p>
      <p class="form-error" role="alert" hidden></p>${formActions('Enregistrer les résultats')}</form>`, true);
  }
  function modalDispoNon(id) {
    openModal('Je ne serai pas disponible', `<form data-form="dispo" class="form"><input type="hidden" name="id" value="${S(id).id}"><p>Le central et l’administrateur régional seront prévenus. Pour déplacer la session, déposez aussi une demande de report.</p>
      <label class="field" for="dn-m"><span>Motif</span><input id="dn-m" name="motif" maxlength="300" required></label><p class="form-error" role="alert" hidden></p>${formActions('Envoyer')}</form>`);
  }
  function modalPReport(id) {
    const s = S(id); const f = F(s.formationId);
    openModal(`Demander un report, ${esc(f.code)}`, `<p class="modal-ctx">${esc(f.intitule)}, ${fmtRange(s.dateDebut, s.dateFin)}</p><form data-form="preport" class="form"><input type="hidden" name="id" value="${s.id}">
      <label class="field" for="pr-m"><span>Motif</span><select id="pr-m" name="motif">${PF.MOTIFS.map((m) => `<option>${esc(m)}</option>`).join('')}</select></label>
      <label class="field" for="pr-d"><span>Date de début souhaitée (facultatif)</span><input id="pr-d" type="date" name="nouvelleDate" min="${U.addDays(TODAY, 1)}"></label>
      <label class="field" for="pr-c"><span>Précisions</span><textarea id="pr-c" name="commentaire" rows="3" maxlength="1000"></textarea></label>
      <p class="hint">Votre demande est d’abord examinée par l’administrateur régional, qui propose une date, puis décidée par l’administrateur central.</p>
      <p class="form-error" role="alert" hidden></p>${formActions('Envoyer la demande')}</form>`);
  }
  function modalRg(id, valider) {
    const d = D(id); const s = S(d.sessionId);
    openModal(`${valider ? 'Valider' : 'Refuser'} la demande ${d.id}`, `<p class="modal-ctx">${esc(F(s.formationId).intitule)}, ${fmtRange(s.dateDebut, s.dateFin)}, demandé par ${esc(d.demandeur || '')}</p>
      <form data-form="avisregional" class="form"><input type="hidden" name="id" value="${d.id}"><input type="hidden" name="decision" value="${valider ? 'valider' : 'refuser'}">
      ${valider && d.type === 'report' ? `<label class="field" for="rv-d"><span>Date proposée pour le report</span><input id="rv-d" type="date" name="nouvelleDate" value="${esc(d.nouvelleDate || '')}" min="${U.addDays(TODAY, 1)}" required></label>` : ''}
      <label class="field" for="rv-c"><span>Commentaire (facultatif)</span><textarea id="rv-c" name="commentaire" rows="2" maxlength="500"></textarea></label>
      <p class="form-error" role="alert" hidden></p>${formActions(valider ? 'Valider et transmettre au central' : 'Refuser la demande')}</form>`);
  }
  function viewDonnees() {
    const r = state.importResult;
    const resultat = (x) => { const d = x.data; const cr = d.comptesCrees || [];
      return `<div class="callout t-ok"><strong>Import terminé</strong> : ${d.importees !== undefined ? d.importees + ' ligne(s) importée(s)' : cr.length + ' compte(s) créé(s)'}${(d.erreurs || []).length ? `, ${d.erreurs.length} ligne(s) ignorée(s)` : ''}.</div>
        ${cr.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>E-mail</th><th>Mot de passe initial</th></tr></thead><tbody>${cr.map((c) => `<tr><td>${esc(c.email)}</td><td class="mono">${esc(c.motDePasseInitial)}</td></tr>`).join('')}</tbody></table></div><p class="note"><strong>Notez ces mots de passe : ils ne seront plus affichés.</strong> Transmettez-les à chaque personne, qui devra le changer à sa première connexion.</p>` : ''}
        ${(d.erreurs || []).length ? `<ul class="plain">${d.erreurs.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}`; };
    const bloc = (cle, forme, titre, aide, exemple, extra) => panel(titre, `<p class="note">${aide}</p><form data-form="${forme}" class="form">
      <label class="field" for="${cle}-f"><span>Fichier CSV, enregistré en UTF-8 (remplit la zone ci-dessous)</span><input id="${cle}-f" type="file" accept=".csv,.txt" data-fill="${cle}-t"></label>
      <label class="field" for="${cle}-t"><span>Contenu</span><textarea id="${cle}-t" name="csv" rows="6" placeholder="${esc(exemple)}"></textarea></label>
      ${extra || ''}<p class="form-error" role="alert" hidden></p><div class="form-act"><button type="submit" class="btn primary">Importer</button></div></form>${r && r.cle === cle ? resultat(r) : ''}`);
    return bloc('ag', 'import-agents', 'Liste des agents (participants)', 'Colonnes séparées par « ; » : matricule ; nom ; poste ; catégorie ; niveau de diplôme ; filière ; expérience (mois) ; habilitation (1 ou 0). Le matricule est le numéro d’agent ONCF : chaque agent s’inscrit ensuite lui-même avec ce matricule (un responsable approuve son compte).', 'PM-2101;Amine Berrada;Technicien en maintenance matériel;TEN;2;Génie mécanique;18;1', '<label class="check"><input type="checkbox" id="ag-c" name="creerComptes"> Créer aussi un compte pour chaque agent (mot de passe initial affiché une seule fois) : à cocher seulement si les agents ne s’inscrivent pas eux-mêmes.</label>') +
      bloc('fo', 'import-formateurs', 'Liste des formateurs', 'Colonnes : nom ; e-mail ; lieu (IFF, RAB, CAS ou EXT) ; spécialités séparées par « | » (Matériel, Sécurité). Elles servent à la planification automatique.', 'Karim Tazi;karim.tazi@exemple.ma;RAB;Matériel|Sécurité') +
      bloc('hi', 'import-historique', 'Historique des formations suivies', 'Colonnes : matricule ; code de la formation ; date ; résultat (admis ou non_admis). L’historique définit les prérequis : un cours « admis » ouvre le suivant.', 'PM-2101;IFF MA 01;2025-03-10;admis');
  }
  VIEWS.donnees = [viewDonnees, () => 'Chargement des données'];
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.fill && t.files && t.files[0]) { const r = new FileReader(); r.onload = () => { const z = document.getElementById(t.dataset.fill); if (z) z.value = String(r.result || '').replace(/^\ufeff/, ''); }; r.readAsText(t.files[0], 'utf-8'); }
  });

  /* ---------- Actions enregistrées sur le serveur (remplacent l'ancien code local) ---------- */
  const nb = (id) => parseInt(String(id).replace(/^[A-Z]+-?/, ''), 10);
  const maj = async (fermer, msg) => { await recharger(); if (state.view === 'comptes') await chargerComptes(); if (fermer) closeModal(); render(); if (msg) toast(msg); };
  const essayer = async (form, fn) => { try { await fn(); } catch (e) { if (e.status === 401) { state.user = null; db = dbVide(); render(); return; } const det = e.data && Array.isArray(e.data.details) ? ' (' + e.data.details.join(' ; ') + ')' : ''; if (form) formError(form, e.message + det); else toast(e.message + det); } };
  const texte = (v) => { const t = String(v || '').trim(); return t || undefined; };
  Object.assign(FORMS, {
    session(form, fd) {
      return essayer(form, async () => {
        const mode = fd.get('mode');
        if (!fd.get('dateDebut')) throw new Error('Choisissez la date de début.');
        if (!fd.get('formateur')) throw new Error('Choisissez un formateur.');
        await PF.api.put(`/api/sessions/${nb(fd.get('id'))}`, { dateDebut: fd.get('dateDebut'), formateurId: nb(fd.get('formateur')), lieu: texte(fd.get('lieu')) });
        await maj(true, mode === 'planifier' ? 'Session planifiée. Le formateur est invité à confirmer.' : 'Session mise à jour.');
      });
    },
    autoappliquer(form) {
      return essayer(form, async () => {
        const r = state.auto; if (!r || !r.propositions.length) return;
        const rep = await PF.api.post('/api/planning/appliquer', { propositions: r.propositions.map((p) => ({ sessionId: nb(p.sessionId), dateDebut: p.dateDebut, formateurId: nb(p.formateurId) })) });
        state.auto = null; await maj(true, `${rep.appliquees.length} session(s) planifiée(s)${rep.erreurs.length ? `, ${rep.erreurs.length} refusée(s) : ${rep.erreurs[0].erreur}` : ''}.`);
      });
    },
    demande(form, fd) {
      return essayer(form, async () => {
        const type = fd.get('type'); const nd = fd.get('nouvelleDate'); const precisions = texte(fd.get('commentaire'));
        if (!fd.get('motif')) throw new Error('Choisissez la cause de la demande.');
        if (!precisions) throw new Error('Ajoutez quelques précisions pour l’administrateur central.');
        if (type === 'report' && !nd) throw new Error('Indiquez une nouvelle date de début.');
        await PF.api.post('/api/demandes', { sessionId: nb(fd.get('id')), type, motif: fd.get('motif'), precisions, nouvelleDate: type === 'report' ? nd : undefined });
        await maj(true, 'Demande envoyée. Vous serez notifié(e) de la décision.');
      });
    },
    decision(form, fd) {
      return essayer(form, async () => {
        const dec = fd.get('decision'); const commentaire = texte(fd.get('commentaire'));
        if (dec === 'report' && !fd.get('date')) throw new Error('Choisissez une nouvelle date.');
        if (dec === 'reaffectation' && !fd.get('alt')) throw new Error('Choisissez le formateur de remplacement.');
        const corps = dec === 'report' ? { decision: 'accepter', nouvelleDate: fd.get('date') } : dec === 'annulation' ? { decision: 'accepter' }
          : dec === 'reaffectation' ? { decision: 'maintenir_autre_formateur', formateurId: nb(fd.get('alt')) } : { decision: 'refuser' };
        const r = await PF.api.post(`/api/demandes/${nb(fd.get('id'))}/decision`, { ...corps, commentaire });
        await maj(true, r.message || 'Décision enregistrée.');
      });
    },
    valider(form, fd) {
      return essayer(form, async () => {
        const res = fd.get('resultat');
        await PF.api.post(`/api/sessions/${nb(fd.get('id'))}/validation`, { resultat: res, presents: res === 'realisee' ? parseInt(fd.get('presents'), 10) || 0 : undefined });
        await maj(true, 'Constat enregistré.');
      });
    },
    declarer(form, fd) {
      return essayer(form, async () => {
        await PF.api.post(`/api/sessions/${nb(fd.get('id'))}/declaration`, { presents: parseInt(fd.get('presents'), 10) || 0 });
        await maj(true, 'Déclaration envoyée à l’administration régionale.');
      });
    },
    avis(form, fd) {
      return essayer(form, async () => {
        await PF.api.post(`/api/sessions/${nb(fd.get('id'))}/avis`, { note: parseInt(fd.get('note'), 10), remarque: texte(fd.get('remarque')), suggestion: texte(fd.get('suggestion')) });
        await maj(true, 'Merci, votre avis est enregistré.');
      });
    },
    dossier(form, fd) {
      return essayer(form, async () => {
        const id = nb(fd.get('id')); const p = db.participants.find((x) => x.id === fd.get('id'));
        await PF.api.put(`/api/participants/${id}`, { niveau: parseInt(fd.get('niveau'), 10), filiere: texte(fd.get('filiere')), experienceMois: Math.max(0, parseInt(fd.get('experience'), 10) || 0), habilitation: fd.get('habilitation') === '1', acuiteVisuelle: p.acuiteVisuelle !== false });
        const deja = (p.formationsSuivies || []).map(normC);
        for (const c of String(fd.get('suivies') || '').split(/[;,]/).map((x) => x.trim()).filter(Boolean)) if (!deja.includes(normC(c))) await PF.api.post(`/api/participants/${id}/historique`, { code: c, date: TODAY, resultat: 'admis' });
        await maj(true, 'Dossier enregistré.');
      });
    },
    formation(form, fd) {
      return essayer(form, async () => {
        const id = fd.get('id'); const ex = id ? F(id) : null; const o = parseInt(fd.get('objectif'), 10);
        const corps = { code: String(fd.get('code') || '').trim().toUpperCase(), intitule: String(fd.get('intitule') || '').trim(), domaine: texte(fd.get('domaine')), sousDomaine: texte(fd.get('sousDomaine')), nature: texte(fd.get('nature')), public: texte(fd.get('public')),
          duree: parseFloat(String(fd.get('duree')).replace(',', '.')), capacite: parseInt(fd.get('capacite'), 10), objectif: Number.isNaN(o) ? undefined : o, prerequis: ex ? ex.prerequis || [] : [] };
        if (!corps.code || !corps.intitule) throw new Error('Le code et l’intitulé sont obligatoires.');
        const r = id ? await PF.api.put(`/api/formations/${nb(id)}`, corps) : await PF.api.post('/api/formations', corps);
        await maj(true, `${corps.code} ${id ? 'mise à jour' : 'ajoutée au catalogue'}${r.sessionsCreees > 0 ? `, ${r.sessionsCreees} session(s) à planifier créée(s)` : ''}.`);
      });
    },
    import(form, fd) {
      return essayer(form, async () => {
        const r = await PF.api.post('/api/imports/formations', { csv: String(fd.get('csv') || '') });
        await maj(true, `Import terminé : ${r.ajoutees} ajoutée(s), ${r.misesAJour} mise(s) à jour, ${r.sessionsCreees} session(s) à planifier créée(s).`);
      });
    },
    ferie(form, fd) {
      return essayer(form, async () => {
        if (!fd.get('date')) throw new Error('Indiquez la date.');
        await PF.api.post('/api/feries', { date: fd.get('date'), libelle: texte(fd.get('libelle')) });
        await maj(false, 'Jour férié ajouté : il sera exclu de la planification.');
      });
    },
    indispo(form, fd) {
      return essayer(form, async () => {
        if (!fd.get('debut') || !fd.get('fin')) throw new Error('Indiquez le début et la fin.');
        await PF.api.post('/api/indisponibilites', { debut: fd.get('debut'), fin: fd.get('fin'), motif: texte(fd.get('motif')) });
        await maj(false, 'Indisponibilité enregistrée.');
      });
    }
  });
  Object.assign(ACTIONS, {
    inscrire(d) { return essayer(null, async () => { await PF.api.post(`/api/sessions/${nb(d.id)}/inscriptions`, { participantId: nb(d.p) }); await recharger(); modalParticipants(d.id); render(); toast('Participant inscrit.'); }); },
    retirer(d) { return essayer(null, async () => { await PF.api.del(`/api/sessions/${nb(d.id)}/inscriptions/${nb(d.p)}`); await recharger(); modalParticipants(d.id); render(); }); },
    confirmer(d) { return essayer(null, async () => { await PF.api.post(`/api/demandes/${nb(d.id)}/confirmation`, { reponse: d.rep }); await maj(false, 'Votre réponse est enregistrée.'); }); },
    'indispo-del'(d) { return essayer(null, async () => { await PF.api.del(`/api/indisponibilites/${nb(d.id)}`); await maj(false, 'Indisponibilité supprimée.'); }); },
    'ferie-del'(d) { return essayer(null, async () => { await PF.api.del(`/api/feries/${d.date}`); await maj(false, 'Jour férié retiré.'); }); },
    'formation-del-ok'(d) { return essayer(null, async () => { const f = F(d.id); const r = await PF.api.del(`/api/formations/${nb(d.id)}`); await maj(true, r.supprimee ? `${f.code} supprimée du catalogue.` : `${f.code} archivée.`); }); },
    'formation-on'(d) { return essayer(null, async () => { await PF.api.post(`/api/formations/${nb(d.id)}/reactiver`); await maj(false, 'Formation réactivée.'); }); },
    collecter() { toast('Les réponses viennent des participants : elles s’affichent dès qu’ils répondent.'); },
    async supports(d) { return essayer(null, async () => { modalSupports(d.id, await PF.api.get(`/api/sessions/${nb(d.id)}/supports`)); }); },
    voir(d) { openModal('Support de cours', `<iframe class="pdf" title="Support de cours" src="/api/sessions/${nb(d.id)}/supports/${nb(d.sid)}/voir#toolbar=0&navpanes=0"></iframe><p class="hint">Consultation en ligne uniquement.</p><div class="form-act">${btn('close', 'Fermer', {}, '')}</div>`, true); },
    'support-del'(d) { return essayer(null, async () => { await PF.api.del(`/api/sessions/${nb(d.id)}/supports/${nb(d.sid)}`); modalSupports(d.id, await PF.api.get(`/api/sessions/${nb(d.id)}/supports`)); render(); toast('Support supprimé.'); }); },
    resultats(d) { modalResultats(d.id); },
    dispo(d) { if (d.rep === 'indisponible') { modalDispoNon(d.id); return; } return essayer(null, async () => { await PF.api.post(`/api/sessions/${nb(d.id)}/reponse`, { reponse: 'disponible' }); await maj(false, 'Votre disponibilité est confirmée.'); }); },
    'p-report'(d) { modalPReport(d.id); },
    'rg-valider'(d) { modalRg(d.id, true); },
    'rg-refuser'(d) { modalRg(d.id, false); }
  });
  const importer = (cle, url) => (form, fd) => essayer(form, async () => {
    const csv = String(fd.get('csv') || '').trim(); if (!csv) throw new Error('Collez le contenu ou choisissez un fichier.');
    state.importResult = { cle, data: await PF.api.post(url, cle === 'ag' ? { csv, creerComptes: fd.get('creerComptes') === 'on' } : { csv }) }; await maj(false);
  });
  Object.assign(FORMS, {
    'import-agents': importer('ag', '/api/imports/participants'),
    'import-formateurs': importer('fo', '/api/imports/formateurs'),
    'import-historique': importer('hi', '/api/imports/historique'),
    support(form, fd) {
      return essayer(form, async () => {
        const id = fd.get('id'); await PF.api.upload(`/api/sessions/${nb(id)}/supports`, fd);
        await recharger(); modalSupports(id, await PF.api.get(`/api/sessions/${nb(id)}/supports`)); render(); toast('Support déposé.');
      });
    },
    resultats(form, fd) {
      return essayer(form, async () => {
        const s = S(fd.get('id')); const liste = [];
        (s.participantIds || []).forEach((pid) => { const r = fd.get('r_' + pid); if (r) liste.push({ participantId: nb(pid), resultat: r, remarque: texte(fd.get('c_' + pid)) }); });
        if (!liste.length) throw new Error('Indiquez au moins un résultat (admis ou non admis).');
        await PF.api.post(`/api/sessions/${nb(s.id)}/resultats`, { resultats: liste, bilan: texte(fd.get('bilan')) });
        await maj(true, `${liste.length} résultat(s) enregistré(s).`);
      });
    },
    dispo(form, fd) {
      return essayer(form, async () => { await PF.api.post(`/api/sessions/${nb(fd.get('id'))}/reponse`, { reponse: 'indisponible', motif: texte(fd.get('motif')) }); await maj(true, 'Votre indisponibilité est signalée au central et au régional.'); });
    },
    preport(form, fd) {
      return essayer(form, async () => {
        await PF.api.post('/api/demandes', { sessionId: nb(fd.get('id')), type: 'report', motif: fd.get('motif'), precisions: texte(fd.get('commentaire')), nouvelleDate: texte(fd.get('nouvelleDate')) });
        await maj(true, 'Demande envoyée à l’administrateur régional.');
      });
    },
    avisregional(form, fd) {
      return essayer(form, async () => {
        await PF.api.post(`/api/demandes/${nb(fd.get('id'))}/avis-regional`, { decision: fd.get('decision'), nouvelleDate: texte(fd.get('nouvelleDate')), commentaire: texte(fd.get('commentaire')) });
        await maj(true, fd.get('decision') === 'valider' ? 'Demande transmise à l’administrateur central.' : 'Demande refusée.');
      });
    }
  });

  /* ---------- Démarrage : connexion de la session existante, puis données du serveur ---------- */
  const existe = (src) => fetch(src, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
  async function chargerMedias() {
    const M = PF.MEDIAS || {}; const garder = async (l) => { const r = await Promise.all((l || []).map(existe)); return (l || []).filter((_, i) => r[i]); };
    state.medias = { photos: M.video ? [] : await garder(M.photos), video: M.video ? await existe(M.video) : false, logos: await garder(PF.BRAND.logos), fixe: M.fixe && await existe(M.fixe) ? M.fixe : '' };
    if (!state.medias.video && (M.video || false)) state.medias.photos = await garder(M.photos);
  }
  let minuteur = null;
  function demarrerDefilement() { // défilement des photos (démarré seulement s'il y en a au moins deux)
    if (minuteur || !state.medias || state.medias.photos.length < 2) return;
    minuteur = setInterval(() => { heroIdx += 1; document.querySelectorAll('.hero-slides').forEach((c) => c.querySelectorAll('img').forEach((im, i) => im.classList.toggle('is-on', i === heroIdx % state.medias.photos.length))); }, (PF.MEDIAS && PF.MEDIAS.intervalle) || 7000);
  }
  async function recharger() { const c = db.comptes; db = await PF.api.get('/api/snapshot'); db.comptes = c; }
  async function chargerComptes() {
    const c = { attente: await PF.api.get('/api/comptes/en-attente'), tous: [], invitations: [] };
    if (state.user.role === 'central') { c.tous = await PF.api.get('/api/comptes'); c.invitations = await PF.api.get('/api/invitations'); }
    db.comptes = c;
  }
  async function entrer() {
    await recharger(); state.user = USR(db.moi) || null;
    if (state.user && !NAV[state.user.role].some(([v]) => v === state.view)) state.view = NAV[state.user.role][0][0];
  }
  async function boot() {
    await chargerMedias(); demarrerDefilement();
    try { state.cfg = await PF.api.get('/api/auth/config'); } catch (e) { /* serveur injoignable */ }
    try { const me = await PF.api.get('/api/auth/me'); if (me.doitChangerMdp) state.mdpForce = true; else await entrer(); } catch (e) { state.user = null; }
    state.loading = false; render();
  }
  boot();
})();