// Valide le corps de la requête avec un schéma zod
module.exports = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.body);
  if (!r.success) return res.status(400).json({ error: 'Données invalides.', details: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
  req.body = r.data; next();
};
