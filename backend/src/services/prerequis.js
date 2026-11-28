// Prérequis et progression : un cours n'est ouvert qu'une fois les cours précédents réussis (résultat « admis »).
const norm = (c) => String(c || '').replace(/\s+/g, '').toUpperCase();
const estTechnicien = (p) => /technicien|visiteur/i.test(p.poste || '');

function check(p, formation) {
  const suivies = (p.formationsSuivies || []).map(norm);
  const items = (formation.prerequis || []).map((q) => {
    let etat = 'ok', motif = '';
    if (q.type === 'diplome') {
      // Les techniciens sont réputés détenir le diplôme requis : aucun justificatif n'est demandé.
      if (!estTechnicien(p) && (p.diplome.niveau || 0) < q.niveau) { etat = 'ko'; motif = `Niveau Bac + ${p.diplome.niveau || '?'} insuffisant`; }
    } else if (q.type === 'aptitude') {
      if (!p.acuiteVisuelle) { etat = 'ko'; motif = 'Acuité visuelle non validée'; }
    } else if (q.type === 'poste') {
      if (!estTechnicien(p)) { etat = 'ko'; motif = `Poste actuel : ${p.poste}`; }
    } else if (q.type === 'experience') {
      if ((p.experienceMois || 0) < q.mois) { etat = 'ko'; motif = `${p.experienceMois || 0} mois d’expérience`; }
    } else if (q.type === 'habilitation') {
      if (!p.habilitation) { etat = 'ko'; motif = 'Habilitation non détenue'; }
    } else if (q.type === 'formation') {
      if (!suivies.includes(norm(q.code))) { etat = 'ko'; motif = `Formation ${q.code} non réussie`; }
    } else { etat = 'attente'; motif = 'Prérequis non précisés : à confirmer'; }
    return { prerequis: q.libelle, etat, motif };
  });
  const statut = items.some((i) => i.etat === 'ko') ? 'bloque' : items.some((i) => i.etat === 'attente') ? 'a_valider' : 'ok';
  return { statut, items };
}

// Niveau d'une formation = 1 + niveau le plus élevé de ses formations préalables
function niveaux(formations) {
  const byCode = new Map(formations.map((f) => [norm(f.code), f])); const memo = new Map();
  const nv = (f, pile = new Set()) => {
    const k = norm(f.code); if (memo.has(k)) return memo.get(k); if (pile.has(k)) return 1;
    pile.add(k);
    const n = 1 + Math.max(0, ...(f.prerequis || []).filter((q) => q.type === 'formation').map((q) => { const g = byCode.get(norm(q.code)); return g ? nv(g, pile) : 0; }));
    memo.set(k, n); return n;
  };
  formations.forEach((f) => nv(f)); return memo;
}

// Parcours d'un participant : suivie / disponible / verrouillée, et le prochain cours recommandé (le plus bas niveau ouvert)
function parcours(p, formations) {
  const nv = niveaux(formations); const done = new Set((p.formationsSuivies || []).map(norm));
  const list = formations.filter((f) => f.actif !== 0).map((f) => {
    const r = check(p, f); const suivie = done.has(norm(f.code));
    return { formationId: f.id, code: f.code, intitule: f.intitule, sousDomaine: f.sous_domaine, duree: f.duree, niveau: nv.get(norm(f.code)),
      statut: suivie ? 'suivie' : r.statut === 'bloque' ? 'verrouillee' : 'disponible', manquants: suivie ? [] : r.items.filter((i) => i.etat !== 'ok').map((i) => i.motif) };
  }).sort((a, b) => (a.sousDomaine || '').localeCompare(b.sousDomaine || '') || a.niveau - b.niveau || a.code.localeCompare(b.code));
  const best = {};
  list.filter((x) => x.statut === 'disponible').forEach((x) => { const k = x.sousDomaine || ''; if (!(k in best) || x.niveau < best[k].niveau) best[k] = x; });
  Object.values(best).forEach((x) => { x.recommandee = true; });
  return list;
}

const toFormation = (r) => ({ ...r, prerequis: JSON.parse(r.prerequis || '[]') });
module.exports = { check, parcours, niveaux, toFormation, norm };
