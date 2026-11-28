process.env.DB_PATH = require('path').join(require('os').tmpdir(), `pilotform-test-${Date.now()}.db`);
process.env.NODE_ENV = 'test';
process.env.LOGIN_MAX = '1000'; // le verrou de connexion (10 essais) est testé à part
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const app = require('../src/server');
const seed = require('../src/seed');
const db = require('../src/db');

let server, base;
before(() => { seed(); return new Promise((ok) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; ok(); }); }); });
after(() => server.close());

function client() {
  let cookie = '';
  return async (method, url, body, raw) => {
    const r = await fetch(base + url, { method, headers: { ...(cookie ? { cookie } : {}), ...(body && !raw ? { 'content-type': 'application/json' } : {}) }, body: raw ? body : body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const ct = r.headers.get('content-type') || ''; let data = null;
    if (ct.includes('json')) data = await r.json(); else data = Buffer.from(await r.arrayBuffer());
    return { status: r.status, data, ct };
  };
}
const as = async (email, password, role) => { const c = client(); const r = await c('POST', '/api/auth/login', { email, password, role }); assert.equal(r.status, 200, `connexion ${email}`); return c; };
const PW = { central: 'Central2026!', regional: 'Regional2026!', formateur: 'Formateur2026!', participant: 'Participant2026!' };
const userOf = (role, region) => db.prepare('SELECT * FROM users WHERE role = ? AND COALESCE(region_id, ?) = ? LIMIT 1').get(role, region || '', region || '');
const login = (role, region) => as(userOf(role, region).email, PW[role], role);
const PAST = '2026-01-05';

test('visiteur non connecté, mauvais mot de passe et mauvais profil sont refusés', async () => {
  assert.equal((await client()('GET', '/api/sessions')).status, 401);
  const c = client();
  assert.equal((await c('POST', '/api/auth/login', { email: userOf('central').email, password: 'faux', role: 'central' })).status, 401);
  assert.equal((await c('POST', '/api/auth/login', { email: userOf('formateur', 'CAS').email, password: PW.formateur, role: 'central' })).status, 401);
});
test('le formateur n’accède ni au catalogue en écriture, ni aux participants, ni au journal, ni à la planification', async () => {
  const c = await login('formateur', 'CAS');
  assert.equal((await c('POST', '/api/formations', { code: 'XX.01', intitule: 'Test', duree: 1 })).status, 403);
  assert.equal((await c('GET', '/api/participants')).status, 403);
  assert.equal((await c('GET', '/api/audit')).status, 403);
  assert.equal((await c('PUT', '/api/sessions/1', { dateDebut: PAST, formateurId: 1 })).status, 403);
});
test('le participant n’accède ni aux autres profils ni aux sessions où il n’est pas inscrit', async () => {
  const c = await login('participant');
  assert.equal((await c('GET', '/api/participants')).status, 403);
  assert.equal((await c('GET', '/api/sessions')).data.length, 0);
  assert.equal((await c('GET', '/api/sessions/1')).status, 404);
});
test('seul l’administrateur central planifie ; le régional est refusé', async () => {
  const s = db.prepare("SELECT s.id FROM sessions s JOIN formations f ON f.id=s.formation_id WHERE f.code='IFF MA 01' LIMIT 1").get();
  const reg = db.prepare('SELECT region_id r FROM sessions WHERE id = ?').get(s.id).r;
  const fm = userOf('formateur', reg); const rg = await login('regional', reg); const ce = await login('central');
  assert.equal((await rg('PUT', `/api/sessions/${s.id}`, { dateDebut: PAST, formateurId: fm.id })).status, 403);
  assert.equal((await ce('PUT', `/api/sessions/${s.id}`, { dateDebut: PAST, formateurId: fm.id })).status, 200);
  const f2 = userOf('formateur', 'RAB');
  if (reg !== 'RAB') assert.equal((await ce('PUT', `/api/sessions/${s.id}`, { dateDebut: PAST, formateurId: f2.id })).status, 422);
});
test('progression : le cours de niveau supérieur reste fermé tant que le précédent n’est pas réussi', async () => {
  const ses = (code) => db.prepare('SELECT s.id, s.region_id r FROM sessions s JOIN formations f ON f.id=s.formation_id WHERE f.code=? LIMIT 1').get(code);
  const s1 = ses('IFF MA 01'), s3 = ses('IFF MA 03');
  const ce = await login('central');
  for (const [s, d] of [[s1, PAST], [s3, '2026-02-02']]) await ce('PUT', `/api/sessions/${s.id}`, { dateDebut: d, formateurId: userOf('formateur', s.r).id });
  // un nouveau technicien (importé par le central), sans aucun historique, avec 12 mois d'expérience
  const imp = await ce('POST', '/api/imports/participants', { csv: 'PM-9100;Nouvel Agent;Technicien en maintenance matériel;TEN;2;Génie mécanique;12;1' });
  assert.equal(imp.data.comptesCrees.length, 1);
  const p = db.prepare("SELECT id FROM participants WHERE matricule = 'PM-9100'").get();
  const cred = { email: imp.data.comptesCrees[0].email, mdp: imp.data.comptesCrees[0].motDePasseInitial };
  const rg1 = await login('regional', s1.r); const rg3 = await login('regional', s3.r);
  assert.equal((await rg1('PUT', `/api/participants/${p.id}`, { niveau: 2, experienceMois: 12, habilitation: true, acuiteVisuelle: true })).status, 200);
  const refus = await rg3('POST', `/api/sessions/${s3.id}/inscriptions`, { participantId: p.id });
  assert.equal(refus.status, 422); assert.ok(refus.data.verification.items.some((i) => /IFF MA 01/.test(i.motif)));
  // le plus bas niveau est accordé d'emblée (technicien : diplôme présumé, aucun justificatif)
  assert.equal((await rg1('POST', `/api/sessions/${s1.id}/inscriptions`, { participantId: p.id })).status, 201);
  // le formateur saisit les résultats : admis
  const fm = db.prepare('SELECT * FROM users WHERE id = (SELECT formateur_id FROM sessions WHERE id = ?)').get(s1.id);
  const cf = await as(fm.email, PW.formateur, 'formateur');
  const res = await cf('POST', `/api/sessions/${s1.id}/resultats`, { resultats: [{ participantId: p.id, resultat: 'admis', remarque: 'Très bon niveau' }], bilan: 'Session conforme' });
  assert.equal(res.status, 200); assert.equal(res.data.enregistres, 1);
  // le cours suivant s'ouvre
  assert.equal((await rg3('POST', `/api/sessions/${s3.id}/inscriptions`, { participantId: p.id })).status, 201);
  assert.equal((await rg1('POST', `/api/sessions/${s1.id}/inscriptions`, { participantId: p.id })).status, 409); // déjà réussi
  global.ctx = { p, s1, s3, cred };
});
test('supports : le formateur dépose un PDF, le participant inscrit le consulte, pas les autres', async () => {
  const { p, s3 } = global.ctx;
  const fm = db.prepare('SELECT * FROM users WHERE id = (SELECT formateur_id FROM sessions WHERE id = ?)').get(s3.id);
  const cf = await as(fm.email, PW.formateur, 'formateur');
  const bad = new FormData(); bad.append('fichier', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'x.exe');
  assert.equal((await cf('POST', `/api/sessions/${s3.id}/supports`, bad, true)).status, 400);
  const ok = new FormData(); ok.append('titre', 'Cours 1'); ok.append('fichier', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'cours.pdf');
  assert.equal((await cf('POST', `/api/sessions/${s3.id}/supports`, ok, true)).status, 201);
  const cp = await as(global.ctx.cred.email, global.ctx.cred.mdp, 'participant');
  const liste = (await cp('GET', `/api/sessions/${s3.id}/supports`)).data; assert.equal(liste.length, 1);
  const v = await cp('GET', `/api/sessions/${s3.id}/supports/${liste[0].id}/voir`);
  assert.equal(v.status, 200); assert.equal(v.ct, 'application/pdf');
  const autre = db.prepare('SELECT * FROM users WHERE role = ? AND participant_id <> ? LIMIT 1').get('participant', p.id);
  const ca = await as(autre.email, PW.participant, 'participant');
  assert.equal((await ca('GET', `/api/sessions/${s3.id}/supports`)).status, 404);
});
test('avis du participant, lisibles par le central et anonymes pour le formateur', async () => {
  const { p, s1 } = global.ctx;
  const cp = await as(global.ctx.cred.email, global.ctx.cred.mdp, 'participant');
  assert.equal((await cp('POST', `/api/sessions/${s1.id}/avis`, { note: 4, remarque: 'Clair', suggestion: 'Plus de pratique' })).status, 201);
  const ce = await login('central'); assert.ok((await ce('GET', `/api/sessions/${s1.id}/avis`)).data[0].nom);
  const fm = db.prepare('SELECT * FROM users WHERE id = (SELECT formateur_id FROM sessions WHERE id = ?)').get(s1.id);
  const cf = await as(fm.email, PW.formateur, 'formateur'); assert.equal((await cf('GET', `/api/sessions/${s1.id}/avis`)).data[0].nom, undefined);
  const parc = (await cp('GET', '/api/me/parcours')).data;
  assert.equal(parc.find((x) => x.code === 'IFF MA 01').statut, 'suivie'); assert.equal(parc.find((x) => x.code === 'IFF MA 03').statut, 'disponible');
});
test('report demandé par un participant : le régional le traite et propose la date, puis seul le central décide', async () => {
  const { p, s3 } = global.ctx;
  const cp = await as(global.ctx.cred.email, global.ctx.cred.mdp, 'participant');
  const d = await cp('POST', '/api/demandes', { sessionId: s3.id, type: 'report', motif: 'Mission' }); // sans date
  assert.equal(d.status, 201); assert.equal(d.data.statut, 'en_attente_regional');
  const reg = db.prepare('SELECT region_id r FROM sessions WHERE id = ?').get(s3.id).r;
  const rg = await login('regional', reg); const ce = await login('central');
  assert.equal((await ce('POST', `/api/demandes/${d.data.id}/decision`, { decision: 'accepter' })).status, 409); // pas encore transmise
  assert.equal((await rg('POST', `/api/demandes/${d.data.id}/decision`, { decision: 'accepter' })).status, 403); // le régional ne décide pas
  assert.equal((await rg('POST', `/api/demandes/${d.data.id}/avis-regional`, { decision: 'valider' })).status, 422); // pas de date : refusé
  assert.equal((await rg('POST', `/api/demandes/${d.data.id}/avis-regional`, { decision: 'valider', nouvelleDate: '2026-12-07', commentaire: 'Date proposée' })).status, 200);
  assert.equal((await ce('POST', `/api/demandes/${d.data.id}/decision`, { decision: 'accepter' })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inscriptions WHERE session_id = ? AND participant_id = ?').get(s3.id, p.id).n, 1); // jamais retiré de la session
  assert.equal(db.prepare('SELECT date_debut d FROM sessions WHERE id = ?').get(s3.id).d, '2026-12-07');
});
test('demande d’un formateur : elle va directement au central, le régional n’a rien à valider', async () => {
  const { s3 } = global.ctx;
  const fm = db.prepare('SELECT * FROM users WHERE id = (SELECT formateur_id FROM sessions WHERE id = ?)').get(s3.id);
  const cf = await as(fm.email, PW.formateur, 'formateur');
  const d = await cf('POST', '/api/demandes', { sessionId: s3.id, type: 'report', motif: 'Mission à l’étranger', nouvelleDate: '2027-01-11' });
  assert.equal(d.status, 201); assert.equal(d.data.statut, 'transmise_central');
  const reg = db.prepare('SELECT region_id r FROM sessions WHERE id = ?').get(s3.id).r;
  const rg = await login('regional', reg); const ce = await login('central');
  assert.equal((await rg('POST', `/api/demandes/${d.data.id}/avis-regional`, { decision: 'valider' })).status, 409);
  assert.equal((await ce('POST', `/api/demandes/${d.data.id}/decision`, { decision: 'refuser', commentaire: 'Maintenir la date' })).status, 200);
});
test('import de l’historique, indicateurs et journal d’audit', async () => {
  const ce = await login('central');
  const m = db.prepare('SELECT matricule FROM participants LIMIT 1').get().matricule;
  const imp = await ce('POST', '/api/imports/historique', { csv: `matricule;code_formation;date;resultat\n${m};IFF MA 21;2025-03-10;admis\n${m};CODE.INCONNU;2025-03-10;admis` });
  assert.equal(imp.data.importees, 1); assert.equal(imp.data.erreurs.length, 1);
  const np = await ce('POST', '/api/imports/participants', { csv: 'PM-9001;Test Agent;Technicien en maintenance matériel;TEN;2;Génie mécanique;18;1' });
  assert.equal(np.data.comptesCrees.length, 1);
  const k = (await ce('GET', '/api/kpis')).data; assert.ok(k.sessionsPrevues > 50);
  assert.ok((await ce('GET', '/api/audit')).data.length > 10);
});
test('le verrou bloque les essais de mot de passe répétés', async () => {
  process.env.LOGIN_MAX = '3';
  delete require.cache[require.resolve('../src/routes/auth')];
  const express = require('express'); const cookieParser = require('cookie-parser');
  const a = express(); a.use(express.json()); a.use(cookieParser()); a.use('/api/auth', require('../src/routes/auth'));
  const srv = await new Promise((ok) => { const s = a.listen(0, () => ok(s)); }); const url = `http://localhost:${srv.address().port}/api/auth/login`;
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'x@pilotform.ma', password: 'faux', role: 'central' }) })).status);
  srv.close(); assert.deepEqual(codes, [401, 401, 401, 429, 429]);
});
const planner = require('../src/services/planner');
const FER = require('../data/jours_feries.json').dates;
test('planification automatique : proposition sans conflit, appliquée par le central seul', async () => {
  const ce = await login('central'); const rg = await login('regional', 'CAS'); const fm = await login('formateur', 'CAS');
  assert.equal((await rg('POST', '/api/planning/proposer', {})).status, 403); assert.equal((await fm('POST', '/api/planning/proposer', {})).status, 403);
  const nb = db.prepare("SELECT COUNT(*) n FROM sessions WHERE statut = 'non_planifiee'").get().n;
  const r = await ce('POST', '/api/planning/proposer', { debut: '2026-11-02', fin: '2026-12-31' }); assert.equal(r.status, 200);
  assert.equal(r.data.propositions.length + r.data.nonPlacees.length, nb); assert.ok(r.data.propositions.length > nb / 2, 'la majorité est placée');
  const par = {}; r.data.propositions.forEach((p) => { assert.ok(planner.estOuvre(p.dateDebut, FER) && planner.estOuvre(p.dateFin, FER)); (par[p.formateurId] = par[p.formateurId] || []).push(p); });
  Object.values(par).forEach((l) => l.forEach((a, i) => l.forEach((b, j) => { if (i < j) assert.ok(a.dateFin < b.dateDebut || b.dateFin < a.dateDebut); })));
  const ap = await ce('POST', '/api/planning/appliquer', { propositions: r.data.propositions.slice(0, 3).map((p) => ({ sessionId: p.sessionId, dateDebut: p.dateDebut, formateurId: p.formateurId })) });
  assert.equal(ap.data.appliquees.length, 3); assert.equal(ap.data.erreurs.length, 0);
  assert.equal(db.prepare("SELECT reponse_formateur r FROM sessions WHERE id = ?").get(ap.data.appliquees[0]).r, 'en_attente'); // le formateur doit encore confirmer
});
test('les indisponibilités déclarées par le formateur sont respectées par la planification automatique', async () => {
  const f = userOf('formateur', 'RAB'); const cf = await as(f.email, PW.formateur, 'formateur');
  assert.equal((await cf('POST', '/api/indisponibilites', { debut: '2026-11-02', fin: '2026-12-31', motif: 'Mission' })).status, 201);
  const ce = await login('central'); const r = await ce('POST', '/api/planning/proposer', { regionId: 'RAB', debut: '2026-11-02', fin: '2026-12-31' });
  assert.ok(r.data.propositions.every((p) => p.formateurId !== f.id));
  const sess = db.prepare("SELECT id FROM sessions WHERE statut = 'non_planifiee' AND region_id = 'RAB' LIMIT 1").get();
  assert.equal((await ce('PUT', `/api/sessions/${sess.id}`, { dateDebut: '2026-11-17', formateurId: f.id })).status, 409); // planification manuelle aussi
  assert.equal((await ce('PUT', `/api/sessions/${sess.id}`, { dateDebut: '2026-11-07', formateurId: userOf('formateur', 'RAB').id })).status, 422); // samedi
});
test('aide à la décision : confirmations, dates alternatives, maintien avec un autre formateur, notifications', async () => {
  const { s3, cred } = global.ctx;
  const reg = db.prepare('SELECT region_id r, formateur_id f FROM sessions WHERE id = ?').get(s3.id);
  const fm = db.prepare('SELECT * FROM users WHERE id = ?').get(reg.f); const cf = await as(fm.email, PW.formateur, 'formateur');
  const d = await cf('POST', '/api/demandes', { sessionId: s3.id, type: 'report', motif: 'Indisponibilité du formateur', nouvelleDate: '2027-02-01' });
  assert.equal(d.data.statut, 'transmise_central');
  const cp = await as(cred.email, cred.mdp, 'participant');
  assert.ok((await cp('GET', '/api/notifications')).data.some((n) => /confirmer/.test(n.texte))); // le participant est invité à confirmer
  assert.equal((await cp('POST', `/api/demandes/${d.data.id}/confirmation`, { reponse: 'disponible' })).status, 200);
  const ce = await login('central'); const a = (await ce('GET', `/api/demandes/${d.data.id}/aide`)).data;
  assert.equal(a.confirmations.dispo, 1); assert.equal(a.confirmations.formateur, 'disponible'); assert.equal(a.datesAlternatives.length, 3);
  assert.equal(a.recommandationPrincipale.action, 'garder_date'); // 100 % de confirmations, formateur libre : on garde la date
  const mesConf = (await cp('GET', '/api/me/confirmations')).data; assert.ok(mesConf.some((c) => c.demandeId === d.data.id && c.maReponse === 'disponible'));
  await cp('POST', `/api/demandes/${d.data.id}/confirmation`, { reponse: 'indisponible' }); // le participant change d'avis
  assert.equal((await ce('GET', `/api/demandes/${d.data.id}/aide`)).data.recommandationPrincipale.action, 'remplacer_formateur'); // taux très faible : chercher un remplaçant
  await cp('POST', `/api/demandes/${d.data.id}/confirmation`, { reponse: 'disponible' });
  a.datesAlternatives.forEach((x) => assert.ok(planner.estOuvre(x.dateDebut, FER)));
  assert.ok(a.recommandations.some((l) => l.ton === 'ok'), 'report recommandé avec 100 % de confirmations');
  const autre = db.prepare("SELECT id FROM users WHERE role='formateur' AND region_id = ? AND id <> ?").get(reg.r, reg.f);
  const dec = await ce('POST', `/api/demandes/${d.data.id}/decision`, { decision: 'maintenir_autre_formateur', formateurId: autre.id, commentaire: 'Remplacement' });
  assert.equal(dec.status, 200); assert.equal(db.prepare('SELECT formateur_id f FROM sessions WHERE id = ?').get(s3.id).f, autre.id);
  assert.ok((await cp('GET', '/api/notifications')).data.some((n) => /maintenue avec/.test(n.texte))); // tous sont notifiés
});

const F = require('../src/services/feries');
test('jours fériés : analyse des calendriers en ligne, synchronisation, correction manuelle, effet sur la planification', async () => {
  assert.deepEqual(F.parseIcs('BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261106\r\nSUMMARY:Marche Verte\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20261118\r\nSUMMARY:Fête de l’Indépendance\r\nEND:VEVENT'), [{ date: '2026-11-06', libelle: 'Marche Verte' }, { date: '2026-11-18', libelle: 'Fête de l’Indépendance' }]);
  assert.equal(F.parseCalendarific({ response: { holidays: [{ name: 'Eid', date: { iso: '2026-12-30' }, type: ['National holiday'] }, { name: 'Ramadan Start', date: { iso: '2026-02-18' }, type: ['Observance'] }] } }).length, 1);
  const ics = 'BEGIN:VEVENT\nDTSTART;VALUE=DATE:20261230\nSUMMARY:Jour exceptionnel\nEND:VEVENT';
  const r = await F.synchroniser({ source: 'ics', url: 'http://exemple.test/ma.ics', fetch: async () => ({ ok: true, text: async () => ics }) });
  assert.equal(r.ajoutes, 1);
  const ce = await login('central'); const rg = await login('regional', 'CAS');
  assert.ok(planner.estOuvre('2026-12-29', F.liste()) && !planner.estOuvre('2026-12-30', F.liste()));
  const sess = db.prepare("SELECT s.id, s.region_id r FROM sessions s WHERE s.statut = 'non_planifiee' LIMIT 1").get();
  assert.equal((await ce('PUT', `/api/sessions/${sess.id}`, { dateDebut: '2026-12-30', formateurId: userOf('formateur', sess.r).id })).status, 422); // férié synchronisé
  assert.equal((await rg('POST', '/api/feries', { date: '2027-03-23', libelle: 'Jour exceptionnel' })).status, 403);
  assert.equal((await ce('POST', '/api/feries', { date: '2027-03-23', libelle: 'Jour exceptionnel' })).status, 201); assert.ok(F.liste().includes('2027-03-23'));
  assert.equal((await ce('DELETE', '/api/feries/2027-03-23')).status, 200); assert.ok(!F.liste().includes('2027-03-23'));
  assert.ok(F.liste().includes('2027-01-14') && F.liste().includes('2026-01-14'), 'Yennayer est férié');
});
test('import des formateurs avec spécialités : la planification automatique les respecte', async () => {
  const ce = await login('central');
  const imp = await ce('POST', '/api/imports/formateurs', { csv: 'nom;email;lieu;specialites\nSecuriste Seul;securiste@exemple.ma;EXT;Sécurité\nLigne;invalide' });
  assert.equal(imp.data.comptesCrees.length, 1); assert.equal(imp.data.erreurs.length, 1);
  const fp = require('../src/services/planning').formateursPlan('EXT').find((f) => f.nom === 'Securiste Seul'); assert.deepEqual(fp.specialites, ['Sécurité']);
  const rg = await login('regional', 'CAS'); assert.equal((await rg('POST', '/api/imports/formateurs', { csv: 'x;y@z.ma;CAS;Matériel' })).status, 403);
});

const crypto = require('crypto');
test('participant : inscription avec matricule, compte à approuver, le rôle ne se choisit pas', async () => {
  const c = client(); const base = { nom: 'Agent Libre', email: 'agent.libre@exemple.ma', password: 'motdepasse-solide', matricule: 'PM-7777' };
  assert.equal((await c('POST', '/api/auth/inscription', { ...base, password: 'court' })).status, 400);
  assert.equal((await c('POST', '/api/auth/inscription', base)).status, 400); // matricule inconnu de la liste des agents
  db.prepare("INSERT INTO participants (matricule, nom, poste, categorie, diplome_niveau, experience_mois) VALUES ('PM-7777','Agent Libre','Technicien','TEN',2,0)").run();
  const r = await c('POST', '/api/auth/inscription', { ...base, role: 'central' }); // un champ « role » éventuel est ignoré
  assert.equal(r.status, 201); assert.equal(r.data.statut, 'en_attente');
  assert.equal(db.prepare("SELECT role FROM users WHERE email = 'agent.libre@exemple.ma'").get().role, 'participant');
  assert.equal((await c('GET', '/api/auth/me')).status, 401); // pas connecté d'office
  const tentative = await c('POST', '/api/auth/login', { email: base.email, password: base.password, role: 'participant' }); assert.equal(tentative.status, 403); assert.match(tentative.data.error, /attente/);
  assert.equal((await c('POST', '/api/auth/inscription', { ...base, email: 'autre@exemple.ma' })).status, 409); // matricule déjà pris
  const rg = await login('regional', 'CAS'); const id = (await rg('GET', '/api/comptes/en-attente')).data.find((x) => x.email === base.email).id;
  assert.equal((await (await login('participant'))('GET', '/api/comptes/en-attente')).status, 403);
  assert.equal((await rg('POST', `/api/comptes/${id}/approuver`)).status, 200);
  assert.equal((await c('POST', '/api/auth/login', { email: base.email, password: base.password, role: 'participant' })).status, 200);
  assert.equal((await c('GET', '/api/participants')).status, 403);
  process.env.INSCRIPTION_PARTICIPANTS = '0';
  assert.equal((await client()('POST', '/api/auth/inscription', { ...base, email: 'ferme@exemple.ma', matricule: 'PM-0001' })).status, 403); process.env.INSCRIPTION_PARTICIPANTS = '1';
  process.env.INSCRIPTION_MATRICULE_LIBRE = '1';
  assert.equal((await client()('POST', '/api/auth/inscription', { ...base, email: 'libre@exemple.ma', matricule: 'PM-LIBRE-1' })).status, 201); process.env.INSCRIPTION_MATRICULE_LIBRE = '0';
});
test('invitations : seul le central en crée, un code ne sert qu’une fois, le profil vient de l’invitation', async () => {
  const ce = await login('central'); const rg = await login('regional', 'CAS');
  assert.equal((await rg('POST', '/api/invitations', { role: 'formateur', regionId: 'CAS' })).status, 403);
  assert.equal((await ce('POST', '/api/invitations', { role: 'formateur' })).status, 400); // lieu obligatoire
  const inv = await ce('POST', '/api/invitations', { role: 'formateur', regionId: 'CAS' }); assert.equal(inv.status, 201); const code = inv.data.code;
  assert.ok(!JSON.stringify((await ce('GET', '/api/invitations')).data).includes(code)); // le code n'est jamais relisible
  const c = client(); const base = { code, nom: 'Invité Formateur', email: 'invite.formateur@exemple.ma', password: 'motdepasse-solide' };
  assert.equal((await c('POST', '/api/auth/inscription/invitation', { ...base, code: 'mauvais' })).status, 403);
  assert.equal((await c('POST', '/api/auth/inscription/invitation', { ...base, password: 'court' })).status, 400);
  const ok = await c('POST', '/api/auth/inscription/invitation', base); assert.equal(ok.status, 201); assert.equal(ok.data.role, 'formateur');
  const me = (await c('GET', '/api/auth/me')).data; assert.equal(me.role, 'formateur'); assert.equal(me.regionId, 'CAS');
  assert.equal((await client()('POST', '/api/auth/inscription/invitation', { ...base, email: 'autre@exemple.ma' })).status, 403); // déjà utilisée
  assert.equal((await c('POST', '/api/formations', { code: 'ZZ.98', intitule: 'Test', duree: 1 })).status, 403); // reste limité à son profil
  const inv2 = await ce('POST', '/api/invitations', { role: 'regional', regionId: 'RAB', email: 'regional.invite@exemple.ma' });
  assert.equal((await client()('POST', '/api/auth/inscription/invitation', { code: inv2.data.code, nom: 'Mauvais Mail', email: 'pirate@exemple.ma', password: 'motdepasse-solide' })).status, 403); // réservée à une adresse
  assert.equal((await client()('POST', '/api/auth/inscription/invitation', { code: inv2.data.code, nom: 'Bon Mail', email: 'regional.invite@exemple.ma', password: 'motdepasse-solide' })).status, 201);
  const vieux = crypto.randomBytes(8).toString('hex');
  db.prepare("INSERT INTO invitations (code_hash, role, region_id, cree_le, expire_le) VALUES (?, 'formateur', 'CAS', '2020-01-01T00:00:00Z', '2020-01-08T00:00:00Z')").run(crypto.createHash('sha256').update(vieux).digest('hex'));
  assert.equal((await client()('POST', '/api/auth/inscription/invitation', { code: vieux, nom: 'Trop Tard', email: 'tard@exemple.ma', password: 'motdepasse-solide' })).status, 403); // expirée
  const inv3 = await ce('POST', '/api/invitations', { role: 'central' }); const id3 = (await ce('GET', '/api/invitations')).data[0].id;
  assert.equal((await ce('DELETE', `/api/invitations/${id3}`)).status, 200);
  assert.equal((await client()('POST', '/api/auth/inscription/invitation', { code: inv3.data.code, nom: 'Révoqué', email: 'revoque@exemple.ma', password: 'motdepasse-solide' })).status, 403); // révoquée
});
test('réinitialisation du mot de passe : mot de passe temporaire, accès bloqué tant qu’il n’est pas changé', async () => {
  const ce = await login('central'); const f = db.prepare("SELECT id, email FROM users WHERE role = 'formateur' AND region_id = 'CAS' ORDER BY id LIMIT 1").get();
  assert.equal((await (await login('regional', 'CAS'))('POST', `/api/comptes/${f.id}/reinitialiser-mdp`)).status, 403);
  const temp = (await ce('POST', `/api/comptes/${f.id}/reinitialiser-mdp`)).data.motDePasseTemporaire; assert.ok(temp.length >= 10);
  const c = client(); const l = await c('POST', '/api/auth/login', { email: f.email, password: temp, role: 'formateur' }); assert.equal(l.data.doitChangerMdp, true);
  const bloque = await c('GET', '/api/sessions'); assert.equal(bloque.status, 403); assert.equal(bloque.data.code, 'MDP');
  assert.equal((await c('POST', '/api/auth/mot-de-passe', { actuel: 'faux', nouveau: 'nouveau-mdp-solide' })).status, 401);
  assert.equal((await c('POST', '/api/auth/mot-de-passe', { actuel: temp, nouveau: temp })).status, 400);
  assert.equal((await c('POST', '/api/auth/mot-de-passe', { actuel: temp, nouveau: 'nouveau-mdp-solide' })).status, 200);
  assert.equal((await c('GET', '/api/sessions')).status, 200);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(require('bcryptjs').hashSync(PW.formateur, 10), f.id); // rétablit le compte de démonstration
});
test('données du site : chaque profil ne reçoit que son périmètre', async () => {
  const ce = (await (await login('central'))('GET', '/api/snapshot')).data; assert.ok(ce.sessions.length > 50 && ce.participants.length > 40 && ce.formations.length >= 60);
  const rg = (await (await login('regional', 'CAS'))('GET', '/api/snapshot')).data; assert.ok(rg.sessions.length > 0 && rg.sessions.every((s) => s.regionId === 'CAS'));
  const fm = (await (await login('formateur', 'CAS'))('GET', '/api/snapshot')).data; assert.ok(fm.sessions.every((s) => s.formateurId === fm.moi)); assert.ok(!fm.users.some((u) => u.role === 'participant'));
  const pa = (await (await login('participant'))('GET', '/api/snapshot')).data; assert.equal(pa.participants.length, 1); assert.ok(pa.sessions.every((s) => s.participantIds.includes(pa.participants[0].id)));
  assert.ok(!JSON.stringify(ce).includes('password') && !JSON.stringify(ce).includes('@pilotform.ma')); // jamais de mot de passe ni d'e-mail
  assert.equal((await client()('GET', '/api/snapshot')).status, 401);
});
