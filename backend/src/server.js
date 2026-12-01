const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
const { port, prod } = require('./config');
const { requireAuth } = require('./middleware/auth');

const app = express();
app.disable('x-powered-by');
if (prod) app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'self'"], frameSrc: ["'self'"],
    upgradeInsecureRequests: process.env.HTTPS === '1' ? [] : null // en http (test sur le réseau local), ne pas forcer https
  } },
  hsts: process.env.HTTPS === '1'
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Les routes d'authentification sont publiques (sauf logout / me) ; tout le reste exige une session valide
app.use('/api/auth', require('./routes/auth'));
app.use('/api/formations', requireAuth, require('./routes/formations'));
app.use('/api/sessions', requireAuth, require('./routes/sessions'));
app.use('/api/participants', requireAuth, require('./routes/participants'));
app.use('/api/invitations', requireAuth, require('./routes/invitations'));
app.use('/api/comptes', requireAuth, require('./routes/comptes'));
app.use('/api/export', requireAuth, require('./routes/export'));
app.use('/api/snapshot', requireAuth, require('./routes/snapshot'));
app.use('/api/planning', requireAuth, require('./routes/planning'));
app.use('/api/indisponibilites', requireAuth, require('./routes/indisponibilites'));
app.use('/api/notifications', requireAuth, require('./routes/notifications'));
app.use('/api/feries', requireAuth, require('./routes/feries'));
app.use('/api/me', requireAuth, require('./routes/me'));
app.use('/api/demandes', requireAuth, require('./routes/demandes'));
app.use('/api/imports', requireAuth, require('./routes/imports'));
app.use('/api/kpis', requireAuth, require('./routes/kpis'));
app.use('/api/audit', requireAuth, require('./routes/audit'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue.' }));

// Le site (dossier frontend) est servi par le même serveur
app.use(express.static(path.resolve(__dirname, '..', '..', 'frontend')));

app.use((err, req, res, next) => { // aucune trace technique envoyée au navigateur
  console.error(err);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
});

if (require.main === module) {
  try { require('./db').prepare('SELECT statut, doit_changer_mdp, specialites FROM users LIMIT 1').get(); } catch (e) {
    console.error('Base de données obsolète (créée par une ancienne version du projet).\nRelancez « npm run seed » (démonstration) ou « npm run seed:prod -- --oui » (base propre), puis « npm start ».'); process.exit(1);
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`PilotForm : http://localhost:${port}`);
    const ips = Object.values(require('os').networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
    if (ips.length) console.log('Depuis un téléphone (même Wi-Fi) :', ips.map((a) => `http://${a}:${port}`).join('  ou  '));
  });
  const F = require('./services/feries'); F.charger();
  const sync = () => F.synchroniser().then((r) => console.log('Jours fériés :', r.message || `${r.ajoutes} nouveau(x) (${r.source})`)).catch((e) => console.warn('Synchronisation des jours fériés impossible :', e.message));
  sync(); setInterval(sync, 24 * 3600 * 1000); // une fois par jour
}
module.exports = app;