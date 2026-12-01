// Recette automatique du site branché sur le serveur : un vrai serveur, un navigateur simulé, les quatre profils.
process.env.DB_PATH = require('path').join(require('os').tmpdir(), `pilotform-site-${Date.now()}.db`);
process.env.NODE_ENV = 'test'; process.env.LOGIN_MAX = '1000'; process.env.INSCRIPTION_MATRICULE_LIBRE = '1';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const app = require('../src/server'); const seed = require('../src/seed'); const db = require('../src/db');

const FRONT = path.resolve(__dirname, '..', '..', 'frontend');
const HTML = fs.readFileSync(path.join(FRONT, 'index.html'), 'utf8').replace(/<link[^>]*>/g, '').replace(/<script src="(.*?)"><\/script>/g, (m, s) => '<script>' + fs.readFileSync(path.join(FRONT, s), 'utf8') + '</script>');
let server, base; const erreursProcess = []; const fenetres = [];
before(() => { seed(); process.on('unhandledRejection', (e) => erreursProcess.push(String(e && e.message || e))); return new Promise((ok) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; ok(); }); }); });
after(() => { fenetres.forEach((w) => { try { w.close(); } catch (e) { /* déjà fermée */ } }); server.close(); });

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) { const t = Date.now(); for (;;) { try { const v = fn(); if (v) return v; } catch (e) { /* pas encore */ } if (Date.now() - t > ms) throw new Error('délai dépassé : ' + fn.toString().slice(0, 90)); await pause(15); } }
function ouvrir() {
  const jar = {}; const erreurs = [];
  const dom = new JSDOM(HTML, { runScripts: 'dangerously', url: base + '/', pretendToBeVisual: true, beforeParse(w) {
    w.scrollTo = () => {}; w.addEventListener('error', (e) => erreurs.push(e.message));
    w.fetch = async (u, o = {}) => {
      const headers = { ...(o.headers || {}) }; const ck = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '); if (ck) headers.cookie = ck;
      const r = await fetch(new URL(u, base), { method: o.method, headers, body: o.body });
      (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach((c) => { const kv = c.split(';')[0]; const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) jar[kv.slice(0, i)] = v; else delete jar[kv.slice(0, i)]; });
      return r;
    }; } });
  fenetres.push(dom.window);
  return { w: dom.window, d: dom.window.document, erreurs };
}
const soumettre = (w, sel) => w.document.querySelector(sel).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
async function connecter(s, role, email, pwd) {
  await until(() => s.d.querySelector('.role-btn')); s.d.querySelector(`[data-role=${role}]`).click();
  s.d.getElementById('l-id').value = email; s.d.getElementById('l-pw').value = pwd; soumettre(s.w, 'form[data-form=login]');
  await until(() => s.d.querySelector('.titleband h1'));
}
const compte = (role, region) => db.prepare('SELECT email FROM users WHERE role = ? AND COALESCE(region_id, ?) = ? LIMIT 1').get(role, region || '', region || '').email;
const PW = { central: 'Central2026!', regional: 'Regional2026!', formateur: 'Formateur2026!', participant: 'Participant2026!' };

for (const [role, region] of [['central'], ['regional', 'CAS'], ['formateur', 'CAS'], ['participant']]) {
  test(`profil ${role} : connexion réelle puis tous les écrans affichent les données du serveur sans erreur`, async () => {
    const s = ouvrir(); await connecter(s, role, compte(role, region), PW[role]);
    const vues = [...s.d.querySelectorAll('.menubar .nav-i')].map((b) => b.dataset.view); assert.ok(vues.length >= 2, 'menu du profil');
    for (const v of vues) {
      s.d.querySelector(`[data-action=nav][data-view=${v}]`).click();
      await until(() => !s.d.querySelector('.loading')); await pause(60);
      assert.ok(s.d.querySelector('#content').textContent.trim().length > 15, `écran ${v} vide`);
    }
    assert.deepEqual(s.erreurs, [], `erreurs JavaScript sur ${role}`);
    assert.ok(!s.d.querySelector('.loading'), 'le site reste bloqué sur « Chargement »');
  });
}
test('connexion refusée avec un mauvais mot de passe, et le site ne garde aucun mot de passe', async () => {
  const s = ouvrir(); await until(() => s.d.querySelector('.role-btn')); s.d.querySelector('[data-role=central]').click();
  s.d.getElementById('l-id').value = compte('central'); s.d.getElementById('l-pw').value = 'faux'; soumettre(s.w, 'form[data-form=login]');
  await until(() => !s.d.querySelector('.form-error').hidden); assert.match(s.d.querySelector('.form-error').textContent, /incorrect/);
  assert.equal(s.w.localStorage.length, 0);
});
const remplir = (s, valeurs) => Object.entries(valeurs).forEach(([id, v]) => { s.d.getElementById(id).value = v; });
test('invitation de bout en bout : le central génère un code à l’écran, un invité crée son compte formateur, se déconnecte, se reconnecte', async () => {
  const ce = ouvrir(); await connecter(ce, 'central', compte('central'), PW.central);
  ce.d.querySelector('[data-action=nav][data-view=comptes]').click(); await until(() => ce.d.querySelector('form[data-form=invite]'));
  remplir(ce, { 'v-r': 'formateur', 'v-g': 'CAS' }); soumettre(ce.w, 'form[data-form=invite]');
  await until(() => /Code d’invitation : /.test(ce.d.body.textContent.replace(/<[^>]*>/g, '')) && ce.d.querySelector('.callout strong'));
  const code = ce.d.querySelector('.callout strong').textContent.replace('Code d’invitation : ', '').trim(); assert.ok(code.length >= 10);
  const s = ouvrir(); await until(() => s.d.querySelector('.role-btn')); s.d.querySelector('[data-role=formateur]').click();
  s.d.querySelector('[data-action=mode][data-mode=inscription]').click();
  remplir(s, { 's-code': 'mauvais', 's-nom': 'Ami Testeur', 's-mail': 'ami.testeur@exemple.ma', 's-pw': 'motdepasse-long', 's-pw2': 'motdepasse-long' });
  soumettre(s.w, 'form[data-form=invitation]'); await until(() => !s.d.querySelector('.form-error').hidden); assert.match(s.d.querySelector('.form-error').textContent, /invalide|expirée/);
  remplir(s, { 's-code': code }); soumettre(s.w, 'form[data-form=invitation]');
  await until(() => s.d.querySelector('.titleband h1')); assert.equal(s.d.querySelector('.titleband h1').textContent, 'Mes sessions'); assert.match(s.d.body.textContent, /Ami Testeur/);
  s.d.querySelector('[data-action=logout]').click(); await until(() => s.d.querySelector('.role-btn'));
  await connecter(s, 'formateur', 'ami.testeur@exemple.ma', 'motdepasse-long'); assert.equal(s.d.querySelector('.titleband h1').textContent, 'Mes sessions');
  assert.deepEqual(s.erreurs, []); assert.deepEqual(ce.erreurs, []);
});
test('participant : il crée son compte, attend l’approbation du régional (écran Comptes), puis se connecte', async () => {
  const s = ouvrir(); await until(() => s.d.querySelector('.role-btn')); s.d.querySelector('[data-role=participant]').click();
  assert.ok(s.d.querySelector('[data-mode=inscription]'), 'onglet « Créer mon compte »'); s.d.querySelector('[data-action=mode][data-mode=inscription]').click();
  remplir(s, { 's-nom': 'Agent Nouveau', 's-mail': 'agent.nouveau@exemple.ma', 's-mat': 'PM-5555', 's-pw': 'motdepasse-long', 's-pw2': 'motdepasse-long' });
  soumettre(s.w, 'form[data-form=inscription]'); await until(() => s.d.querySelector('.portal-info')); assert.match(s.d.querySelector('.portal-info').textContent, /approuvé/);
  s.d.getElementById('l-id').value = 'agent.nouveau@exemple.ma'; s.d.getElementById('l-pw').value = 'motdepasse-long'; soumettre(s.w, 'form[data-form=login]');
  await until(() => !s.d.querySelector('.form-error').hidden); assert.match(s.d.querySelector('.form-error').textContent, /attente/);
  const rg = ouvrir(); await connecter(rg, 'regional', compte('regional', 'CAS'), PW.regional);
  rg.d.querySelector('[data-action=nav][data-view=comptes]').click(); await until(() => rg.d.querySelector('[data-action=approuver]'));
  rg.d.querySelector('[data-action=approuver]').click(); await until(() => !rg.d.querySelector('[data-action=approuver]'));
  s.d.getElementById('l-pw').value = 'motdepasse-long'; soumettre(s.w, 'form[data-form=login]');
  await until(() => s.d.querySelector('.titleband h1')); assert.equal(s.d.querySelector('.titleband h1').textContent, 'Mes formations');
  assert.deepEqual(s.erreurs, []); assert.deepEqual(rg.erreurs, []);
});
test('mot de passe temporaire : le site impose son changement avant tout accès', async () => {
  const ce = ouvrir(); await connecter(ce, 'central', compte('central'), PW.central);
  const f = db.prepare("SELECT id, email FROM users WHERE role = 'formateur' AND region_id = 'RAB' LIMIT 1").get();
  ce.d.querySelector('[data-action=nav][data-view=comptes]').click(); await until(() => ce.d.querySelector(`[data-action=reinit][data-id="${f.id}"]`));
  ce.d.querySelector(`[data-action=reinit][data-id="${f.id}"]`).click(); await until(() => ce.d.querySelector('.modal .mono'));
  const temp = ce.d.querySelector('.modal .mono').textContent.trim();
  const s = ouvrir(); await until(() => s.d.querySelector('.role-btn')); s.d.querySelector('[data-role=formateur]').click();
  s.d.getElementById('l-id').value = f.email; s.d.getElementById('l-pw').value = temp; soumettre(s.w, 'form[data-form=login]');
  await until(() => s.d.querySelector('form[data-form=mdp]')); assert.match(s.d.body.textContent, /Choisissez votre mot de passe/);
  remplir(s, { 'm-a': temp, 'm-n': 'nouveau-mdp-solide', 'm-n2': 'nouveau-mdp-solide' }); soumettre(s.w, 'form[data-form=mdp]');
  await until(() => s.d.querySelector('.titleband h1')); assert.equal(s.d.querySelector('.titleband h1').textContent, 'Mes sessions');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(require('bcryptjs').hashSync(PW.formateur, 10), f.id);
  assert.deepEqual(s.erreurs, []);
});
test('actions pas encore branchées : refusées proprement, sans modifier les données', async () => {
  const s = ouvrir(); await connecter(s, 'central', compte('central'), PW.central);
  s.d.querySelector('[data-action=nav][data-view=planning]').click(); await until(() => /Planification/.test(s.d.querySelector('.titleband h1').textContent)); await pause(60);
  const avant = db.prepare("SELECT COUNT(*) n FROM sessions WHERE statut = 'non_planifiee'").get().n;
  const b = s.d.querySelector('[data-action=planifier]'); if (b) b.click();
  await pause(60); assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions WHERE statut = 'non_planifiee'").get().n, avant);
  assert.deepEqual(erreursProcess, []);
});

test('scénario complet par l’interface : le central planifie, le régional inscrit, le formateur demande un report, le participant confirme, le central décide', async () => {
  const sess = db.prepare(`SELECT s.id FROM sessions s JOIN formations f ON f.id = s.formation_id WHERE s.statut = 'non_planifiee' AND s.region_id = 'CAS' AND f.prerequis = '[]' LIMIT 1`).get();
  const part = db.prepare('SELECT p.id, u.email FROM participants p JOIN users u ON u.participant_id = p.id ORDER BY p.id LIMIT 1').get();
  const sid = 'S' + sess.id, DATE1 = '2027-03-01', DATE2 = '2027-04-05'; const cas = () => db.prepare('SELECT * FROM sessions WHERE id = ?').get(sess.id);
  // 1. central : planifier une session non planifiée
  const ce = ouvrir(); await connecter(ce, 'central', compte('central'), PW.central);
  ce.d.querySelector('[data-action=nav][data-view=planning]').click(); await until(() => ce.d.querySelector(`[data-action=planifier][data-id="${sid}"]`));
  ce.d.querySelector(`[data-action=planifier][data-id="${sid}"]`).click(); await until(() => ce.d.querySelector('form[data-form=session]'));
  const choix = [...ce.d.querySelectorAll('#m-fm option')].find((o) => o.value && !o.disabled); remplir(ce, { 'm-debut': DATE1, 'm-fm': choix.value });
  soumettre(ce.w, 'form[data-form=session]'); await until(() => cas().statut === 'planifiee'); assert.equal(cas().date_debut, DATE1);
  // 2. régional : inscrire un participant (prérequis vérifiés par le serveur)
  const rg = ouvrir(); await connecter(rg, 'regional', compte('regional', 'CAS'), PW.regional);
  rg.d.querySelector('[data-action=nav][data-view=planning]').click(); await until(() => rg.d.querySelector(`[data-action=detail][data-id="${sid}"]`));
  rg.d.querySelector(`[data-action=detail][data-id="${sid}"]`).click(); await until(() => rg.d.querySelector('[data-action=participants]'));
  rg.d.querySelector('[data-action=participants]').click(); await until(() => rg.d.querySelector(`[data-action=inscrire][data-p="P${part.id}"]`));
  rg.d.querySelector(`[data-action=inscrire][data-p="P${part.id}"]`).click(); await until(() => db.prepare('SELECT 1 FROM inscriptions WHERE session_id = ? AND participant_id = ?').get(sess.id, part.id));
  assert.equal(cas().inscrits, 1);
  // 3. formateur : demande de report avec une nouvelle date
  const fm = db.prepare('SELECT email FROM users WHERE id = ?').get(cas().formateur_id); const fo = ouvrir(); await connecter(fo, 'formateur', fm.email, PW.formateur);
  await until(() => fo.d.querySelector(`[data-action=demande][data-type=report][data-id="${sid}"]`)); fo.d.querySelector(`[data-action=demande][data-type=report][data-id="${sid}"]`).click();
  await until(() => fo.d.querySelector('form[data-form=demande]'));
  const f = fo.d.querySelector('form[data-form=demande]'); f.querySelector('[name=motif]').value = 'Indisponibilité du formateur'; f.querySelector('[name=commentaire]').value = 'Commission technique'; f.querySelector('[name=nouvelleDate]').value = DATE2;
  soumettre(fo.w, 'form[data-form=demande]'); await until(() => db.prepare('SELECT 1 FROM demandes WHERE session_id = ?').get(sess.id));
  const dem = db.prepare('SELECT * FROM demandes WHERE session_id = ?').get(sess.id); assert.equal(dem.statut, 'transmise_central');
  // 4. participant : confirme la nouvelle date avec le bouton
  const pa = ouvrir(); await connecter(pa, 'participant', part.email, PW.participant);
  await until(() => pa.d.querySelector('[data-action=confirmer][data-rep=disponible]')); pa.d.querySelector('[data-action=confirmer][data-rep=disponible]').click();
  await until(() => db.prepare('SELECT 1 FROM confirmations WHERE demande_id = ?').get(dem.id) && db.prepare("SELECT COUNT(*) n FROM confirmations WHERE demande_id = ? AND reponse = 'disponible'").get(dem.id).n >= 2);
  // 5. central : examine la demande (taux de confirmation et recommandation) puis accepte le report
  ce.d.querySelector('[data-action=nav][data-view=demandes]').click(); await until(() => ce.d.querySelector(`[data-action=traiter][data-id="D${dem.id}"]`));
  ce.d.querySelector(`[data-action=traiter][data-id="D${dem.id}"]`).click(); await until(() => ce.d.querySelector('form[data-form=decision]'));
  assert.match(ce.d.querySelector('.decide, .modal').textContent, /Gardez la date proposée|participants/);
  const dec = ce.d.querySelector('form[data-form=decision]'); dec.querySelector('[name=decision][value=report]').checked = true; dec.querySelector('[name=date]').value = DATE2;
  soumettre(ce.w, 'form[data-form=decision]'); await until(() => db.prepare('SELECT statut FROM demandes WHERE id = ?').get(dem.id).statut === 'acceptee'); assert.equal(cas().date_debut, DATE2);
  for (const s of [ce, rg, fo, pa]) assert.deepEqual(s.erreurs, []);
  assert.deepEqual(erreursProcess, []);
});

test('formateur : disponibilité, supports de cours, résultats d’évaluation ; participant : consultation et demande de report ; régional : avis ; central : chargement des données et export', async () => {
  const bcryptjs = require('bcryptjs');
  const part = db.prepare('SELECT p.id, u.email FROM participants p JOIN users u ON u.participant_id = p.id WHERE p.id <= 40 ORDER BY p.id DESC LIMIT 1').get();
  const deux = db.prepare("SELECT id FROM sessions WHERE statut = 'non_planifiee' AND region_id = 'RAB' ORDER BY id LIMIT 2").all(); const sess = deux[0];
  const fm = db.prepare("SELECT id, email FROM users WHERE role = 'formateur' AND region_id = 'RAB' ORDER BY id DESC LIMIT 1").get();
  const sid = 'S' + sess.id; const ligne = () => db.prepare('SELECT * FROM sessions WHERE id = ?').get(sess.id);
  // session déjà passée (pour les résultats) et participant inscrit
  db.prepare("UPDATE sessions SET date_debut = '2026-02-02', date_fin = '2026-02-03', formateur_id = ?, statut = 'planifiee', inscrits = 1 WHERE id = ?").run(fm.id, sess.id);
  db.prepare("INSERT INTO inscriptions (session_id, participant_id, statut, date) VALUES (?,?,'confirmee','2026-01-10')").run(sess.id, part.id);
  const futur = deux[1];
  db.prepare("UPDATE sessions SET date_debut = '2027-05-03', date_fin = '2027-05-04', formateur_id = ?, statut = 'planifiee', inscrits = 1 WHERE id = ?").run(fm.id, futur.id);
  db.prepare("INSERT INTO inscriptions (session_id, participant_id, statut, date) VALUES (?,?,'confirmee','2026-01-10')").run(futur.id, part.id);
  const fid = 'S' + futur.id;
  // support déposé (le dépôt par fichier est testé côté serveur)
  const dir = path.resolve(__dirname, '..', 'uploads', 'supports'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'test-support.pdf'), '%PDF-1.4 test');
  db.prepare("INSERT INTO supports (session_id, titre, fichier, nom_original, taille, user_id, date) VALUES (?,?,?,?,?,?,?)").run(futur.id, 'Cours 1', 'test-support.pdf', 'cours.pdf', 13, fm.id, '2026-11-20');
  // formateur : disponibilité, consultation des supports, saisie des résultats
  const fo = ouvrir(); await connecter(fo, 'formateur', fm.email, PW.formateur);
  await until(() => fo.d.querySelector(`[data-action=dispo][data-id="${fid}"][data-rep=disponible]`)); fo.d.querySelector(`[data-action=dispo][data-id="${fid}"][data-rep=disponible]`).click();
  await until(() => db.prepare('SELECT reponse_formateur r FROM sessions WHERE id = ?').get(futur.id).r === 'disponible');
  fo.d.querySelector(`[data-action=supports][data-id="${fid}"]`).click(); await until(() => fo.d.querySelector('[data-action=voir]')); assert.ok(fo.d.querySelector('form[data-form=support]'));
  fo.d.querySelector('[data-action=voir]').click(); await until(() => fo.d.querySelector('iframe.pdf')); assert.match(fo.d.querySelector('iframe.pdf').getAttribute('src'), new RegExp(`/api/sessions/${futur.id}/supports/\\d+/voir`));
  fo.d.querySelector('[data-action=close]').click();
  await until(() => fo.d.querySelector(`[data-action=resultats][data-id="${sid}"]`)); fo.d.querySelector(`[data-action=resultats][data-id="${sid}"]`).click();
  await until(() => fo.d.querySelector('form[data-form=resultats]')); fo.d.querySelector(`input[name=r_P${part.id}][value=admis]`).checked = true; fo.d.querySelector('#rs-b').value = 'Bon groupe';
  soumettre(fo.w, 'form[data-form=resultats]'); await until(() => db.prepare('SELECT resultat FROM inscriptions WHERE session_id = ? AND participant_id = ?').get(sess.id, part.id).resultat === 'admis');
  assert.ok(db.prepare("SELECT 1 FROM historique WHERE participant_id = ? AND session_id = ? AND resultat = 'admis'").get(part.id, sess.id));
  // participant : consulte le support et demande un report
  const pa = ouvrir(); await connecter(pa, 'participant', part.email, PW.participant);
  await until(() => pa.d.querySelector(`[data-action=supports][data-id="${fid}"]`)); pa.d.querySelector(`[data-action=supports][data-id="${fid}"]`).click();
  await until(() => pa.d.querySelector('[data-action=voir]')); assert.ok(!pa.d.querySelector('form[data-form=support]') && !pa.d.querySelector('[data-action=support-del]'), 'le participant ne dépose ni ne supprime');
  pa.d.querySelector('[data-action=close]').click();
  pa.d.querySelector(`[data-action=p-report][data-id="${fid}"]`).click(); await until(() => pa.d.querySelector('form[data-form=preport]'));
  pa.d.querySelector('#pr-m').value = 'Participants mobilisés sur le terrain'; pa.d.querySelector('#pr-c').value = 'Formation interne'; soumettre(pa.w, 'form[data-form=preport]');
  await until(() => db.prepare("SELECT 1 FROM demandes WHERE session_id = ? AND origine = 'participant'").get(futur.id));
  const dem = db.prepare("SELECT * FROM demandes WHERE session_id = ? AND origine = 'participant'").get(futur.id); assert.equal(dem.statut, 'en_attente_regional');
  // régional : valide en proposant une date
  const rg = ouvrir(); await connecter(rg, 'regional', compte('regional', 'RAB'), PW.regional);
  rg.d.querySelector('[data-action=nav][data-view=demandes]').click(); await until(() => rg.d.querySelector(`[data-action=rg-valider][data-id="D${dem.id}"]`));
  rg.d.querySelector(`[data-action=rg-valider][data-id="D${dem.id}"]`).click(); await until(() => rg.d.querySelector('form[data-form=avisregional]'));
  rg.d.querySelector('#rv-d').value = '2027-06-07'; soumettre(rg.w, 'form[data-form=avisregional]');
  await until(() => db.prepare('SELECT statut FROM demandes WHERE id = ?').get(dem.id).statut === 'transmise_central'); assert.equal(db.prepare('SELECT nouvelle_date d FROM demandes WHERE id = ?').get(dem.id).d, '2027-06-07');
  // central : chargement des données (compte créé avec mot de passe initial) et lien d'export
  const ce = ouvrir(); await connecter(ce, 'central', compte('central'), PW.central);
  ce.d.querySelector('[data-action=nav][data-view=donnees]').click(); await until(() => ce.d.querySelector('form[data-form=import-agents]'));
  ce.d.getElementById('ag-c').checked = true; ce.d.getElementById('ag-t').value = 'PM-9301;Nouvel Agent Test;Technicien en maintenance matériel;TEN;2;Génie mécanique;12;1'; soumettre(ce.w, 'form[data-form=import-agents]');
  await until(() => ce.d.querySelector('td.mono')); assert.ok(db.prepare("SELECT 1 FROM participants WHERE matricule = 'PM-9301'").get()); assert.ok(ce.d.querySelector('td.mono').textContent.length >= 8);
  ce.d.querySelector('[data-action=nav][data-view=planning]').click(); await until(() => ce.d.querySelector('a[href="/api/export/plan.csv"]'));
  for (const s of [fo, pa, rg, ce]) assert.deepEqual(s.erreurs, []);
  assert.deepEqual(erreursProcess, []); fs.rmSync(path.join(dir, 'test-support.pdf'), { force: true });
});

test('identité ONCF / IFF : logo, vidéo en boucle à la connexion, image fixe dans les bandeaux', async () => {
  const s1 = ouvrir(); await until(() => s1.d.querySelector('.role-btn'));
  const marque = s1.d.querySelector('.portal .brand'); assert.ok(marque.querySelector('img.brand-logo'), 'logo ONCF'); assert.ok(!marque.querySelector('.mark'), 'plus les trois traits');
  assert.match(marque.textContent, /pilotage/); assert.ok(!marque.querySelector('strong'), 'pas de texte IFF à côté du logo'); assert.ok(!/PilotForm/.test(s1.d.querySelector('.portal').textContent));
  const v = s1.d.querySelector('.portal > .hero-layer video.hero-media'); assert.ok(v && v.hasAttribute('loop') && v.hasAttribute('muted'), 'vidéo en boucle'); assert.ok(!s1.d.querySelector('svg.train'));
  await connecter(s1, 'central', compte('central'), PW.central);
  assert.ok(s1.d.querySelector('.titleband.has-still video.hero-media[loop]'), 'vidéo dans le bandeau après connexion'); assert.match(s1.d.querySelector('.foot-bar').textContent, /ONCF \/ IFF/);
  assert.deepEqual(s1.erreurs, []);
});