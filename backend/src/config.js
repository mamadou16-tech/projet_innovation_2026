require('dotenv').config();
const crypto = require('crypto');
const prod = process.env.NODE_ENV === 'production';
let secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  if (prod) { console.error('JWT_SECRET manquant ou trop court (32 caractères minimum). Arrêt.'); process.exit(1); }
  secret = crypto.randomBytes(48).toString('hex');
  console.warn('[dev] JWT_SECRET absent : clé temporaire générée (les sessions sont perdues au redémarrage).');
}
module.exports = {
  prod, secret,
  port: parseInt(process.env.PORT, 10) || 3000,
  heuresJour: parseFloat(process.env.HEURES_JOUR) || 8,
  effectifMoyen: parseFloat(process.env.EFFECTIF_MOYEN) || 1128
};
