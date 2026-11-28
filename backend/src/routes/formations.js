const router = require('express').Router();
const { z } = require('zod');
const db = require('../db');
const audit = require('../audit');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/auth');
const { toFormation } = require('../services/prerequis');
const { synchroniserSessions } = require('../services/catalogue');

const schema = z.object({
  code: z.string().min(2).max(40), intitule: z.string().min(3).max(200), domaine: z.string().max(60).optional(),
  sousDomaine: z.string().max(80).optional(), nature: z.string().max(60).optional(), public: z.string().max(40).optional(),
  duree: z.number().positive().max(60), capacite: z.number().int().min(1).max(200).default(12), objectif: z.number().int().min(0).max(200).optional(),
  prerequis: z.array(z.object({ type: z.string(), libelle: z.string() }).passthrough()).default([])
});

// Lecture : tous les profils connectés
router.get('/', (req, res) => res.json(db.prepare('SELECT * FROM formations ORDER BY code').all().map(toFormation)));
// Écriture : administrateur central uniquement
router.post('/', requireRole('central'), validate(schema), (req, res) => {
  const f = req.body;
  try {
    const id = db.prepare('INSERT INTO formations (code,intitule,domaine,sous_domaine,nature,public,duree,capacite,prerequis) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(f.code, f.intitule, f.domaine, f.sousDomaine, f.nature, f.public, f.duree, f.capacite, JSON.stringify(f.prerequis)).lastInsertRowid;
    const sessionsCreees = synchroniserSessions(id, f.objectif);
    audit(req.user.id, 'formation_creee', f.code); res.status(201).json({ id, sessionsCreees });
  } catch (e) { res.status(409).json({ error: 'Ce code de formation existe déjà.' }); }
});
router.put('/:id', requireRole('central'), validate(schema), (req, res) => {
  const f = req.body;
  try {
    const r = db.prepare('UPDATE formations SET code=?,intitule=?,domaine=?,sous_domaine=?,nature=?,public=?,duree=?,capacite=?,prerequis=? WHERE id=?')
      .run(f.code, f.intitule, f.domaine, f.sousDomaine, f.nature, f.public, f.duree, f.capacite, JSON.stringify(f.prerequis), req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Formation introuvable.' });
  } catch (e) { return res.status(409).json({ error: 'Ce code de formation existe déjà.' }); }
  const sessionsCreees = synchroniserSessions(Number(req.params.id), f.objectif);
  audit(req.user.id, 'formation_modifiee', f.code); res.json({ ok: true, sessionsCreees });
});
// Supprimée si elle n'a jamais eu de session, sinon archivée (on garde l'historique et les indicateurs)
router.delete('/:id', requireRole('central'), (req, res) => {
  const f = db.prepare('SELECT id, code FROM formations WHERE id = ?').get(req.params.id);
  if (!f) return res.status(404).json({ error: 'Formation introuvable.' });
  const n = db.prepare('SELECT COUNT(*) n FROM sessions WHERE formation_id = ?').get(f.id).n;
  if (n) db.prepare('UPDATE formations SET actif = 0 WHERE id = ?').run(f.id); else db.prepare('DELETE FROM formations WHERE id = ?').run(f.id);
  audit(req.user.id, n ? 'formation_archivee' : 'formation_supprimee', f.code); res.json({ ok: true, supprimee: !n });
});
router.post('/:id/reactiver', requireRole('central'), (req, res) => {
  const r = db.prepare('UPDATE formations SET actif = 1 WHERE id = ?').run(req.params.id);
  if (!r.changes) return res.status(404).json({ error: 'Formation introuvable.' });
  audit(req.user.id, 'formation_reactivee', req.params.id); res.json({ ok: true });
});
module.exports = router;