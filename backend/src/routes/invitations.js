const router = require('express').Router();
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
router.use(requireRole('central'));

// Invitation : code à usage unique, lié à un rôle (et à un lieu), qui expire. Le code n'est affiché qu'à la création.
router.post('/', validate(z.object({ role: z.enum(['central', 'regional', 'formateur']), regionId: z.string().max(10).optional(), email: z.string().email().max(120).optional(), jours: z.number().int().min(1).max(30).default(7) })), (req, res) => {
  const b = req.body;
  if (b.role !== 'central' && !db.prepare('SELECT id FROM regions WHERE id = ?').get(b.regionId || '')) return res.status(400).json({ error: 'Choisissez le lieu de formation de la personne invitée.' });
  const code = crypto.randomBytes(9).toString('base64url'); const now = new Date(); const exp = new Date(now.getTime() + b.jours * 864e5);
  db.prepare('INSERT INTO invitations (code_hash, role, region_id, email, cree_par, cree_le, expire_le) VALUES (?,?,?,?,?,?,?)')
    .run(crypto.createHash('sha256').update(code).digest('hex'), b.role, b.role === 'central' ? null : b.regionId, b.email ? b.email.toLowerCase() : null, req.user.id, now.toISOString(), exp.toISOString());
  audit(req.user.id, 'invitation_creee', b.email || null, `profil ${b.role}`);
  res.status(201).json({ code, expire: exp.toISOString() });
});
router.get('/', (req, res) => res.json(db.prepare(`SELECT i.id, i.role, i.region_id AS regionId, i.email, i.cree_le AS creeLe, i.expire_le AS expireLe, i.utilise_le AS utiliseLe, u.nom AS utilisePar
  FROM invitations i LEFT JOIN users u ON u.id = i.utilise_par ORDER BY i.id DESC LIMIT 100`).all()));
router.delete('/:id', (req, res) => {
  const r = db.prepare('DELETE FROM invitations WHERE id = ? AND utilise_le IS NULL').run(req.params.id);
  r.changes ? (audit(req.user.id, 'invitation_revoquee', req.params.id), res.json({ ok: true })) : res.status(404).json({ error: 'Invitation introuvable ou déjà utilisée.' });
});
module.exports = router;
