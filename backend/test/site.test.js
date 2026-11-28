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
let server, base; const erreursProcess = [];
before(() => { seed(); process.on('unhandledRejection', (e) => erreursProcess.push(String(e && e.message || e))); return new Promise((ok) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; ok(); }); }); });
after(() => server.close());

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
