/* Planificateur de sessions. Il PROPOSE des créneaux (date + formateur) sous contraintes ; l'administrateur central valide,
   puis le formateur confirme sa disponibilité. Il ne connaît pas les agendas : il part de ce que la plateforme sait
   (sessions déjà affectées, indisponibilités déclarées, lieu, spécialités, week-ends, jours fériés, charge).
   Même fichier côté site (window.PF.planner) et côté serveur (module). */
(function (g) {
  'use strict';
  const D = (s) => new Date(s + 'T00:00:00Z');
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const diff = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  const mois = (s) => s.slice(0, 7);
  const estOuvre = (s, feries) => { const j = D(s).getUTCDay(); return j !== 0 && j !== 6 && !(feries || []).includes(s); };
  const chevauche = (a1, b1, a2, b2) => a1 <= b2 && b1 >= a2;
  // Dernier jour d'une session de `duree` jours ouvrés commençant le jour ouvré `debut`
  function fin(debut, duree, feries) { let n = Math.ceil(duree), d = debut; while (n > 1) { d = addDays(d, 1); if (estOuvre(d, feries)) n--; } return d; }
  const sid = (x) => String(x);

  function planifierAuto(o) {
    const feries = o.feries || [], maxMois = o.maxParMois || 6;
    const occ = new Map(), charge = new Map();
    o.formateurs.forEach((f) => { occ.set(sid(f.id), []); charge.set(sid(f.id), 0); });
    (o.existantes || []).forEach((s) => { const k = sid(s.formateurId); if (occ.has(k) && s.dateDebut) { occ.get(k).push({ debut: s.dateDebut, fin: s.dateFin }); charge.set(k, charge.get(k) + 1); } });
    const eligibles = (s) => o.formateurs.filter((f) => f.regionId === s.regionId && (!f.specialites || !f.specialites.length || !s.domaine || f.specialites.includes(s.domaine)));
    const ordre = o.aPlacer.map((s) => ({ s, el: eligibles(s) })).sort((a, b) => a.el.length - b.el.length || b.s.duree - a.s.duree);
    const parLieu = {}; ordre.forEach((x) => { (parLieu[x.s.regionId] = parLieu[x.s.regionId] || []).push(x); });
    const span = Math.max(1, diff(o.debut, o.fin));
    Object.values(parLieu).forEach((l) => l.forEach((x, k) => { x.cible = addDays(o.debut, Math.floor(((k + 0.5) / l.length) * span)); })); // répartition sur la période
    const jours = []; for (let d = o.debut; d <= o.fin; d = addDays(d, 1)) if (estOuvre(d, feries)) jours.push(d);
    const propositions = [], nonPlacees = [];
    ordre.forEach(({ s, el, cible }) => {
      if (!el.length) { nonPlacees.push({ sessionId: s.id, raison: 'Aucun formateur qualifié dans ce lieu de formation.' }); return; }
      const triés = jours.slice().sort((a, b) => Math.abs(diff(cible, a)) - Math.abs(diff(cible, b)) || (a < b ? -1 : 1));
      let choix = null;
      for (const d of triés) {
        const f2 = fin(d, s.duree, feries); if (f2 > o.fin) continue;
        const libres = el.filter((f) => !occ.get(sid(f.id)).some((x) => chevauche(d, f2, x.debut, x.fin))
          && !(f.indispos || []).some((x) => chevauche(d, f2, x.debut, x.fin))
          && occ.get(sid(f.id)).filter((x) => mois(x.debut) === mois(d)).length < maxMois);
        if (libres.length) { libres.sort((a, b) => charge.get(sid(a.id)) - charge.get(sid(b.id)) || sid(a.id).localeCompare(sid(b.id))); choix = { d, f2, f: libres[0] }; break; }
      }
      if (!choix) { nonPlacees.push({ sessionId: s.id, raison: `Aucun créneau libre entre le ${o.debut} et le ${o.fin} (formateurs occupés, indisponibles ou limite mensuelle atteinte).` }); return; }
      occ.get(sid(choix.f.id)).push({ debut: choix.d, fin: choix.f2 }); charge.set(sid(choix.f.id), charge.get(sid(choix.f.id)) + 1);
      const spec = s.domaine && (choix.f.specialites || []).includes(s.domaine);
      propositions.push({ sessionId: s.id, dateDebut: choix.d, dateFin: choix.f2, formateurId: choix.f.id,
        raison: `${spec ? 'Spécialiste ' + s.domaine + ', ' : ''}formateur le moins chargé disponible, ${Math.abs(diff(cible, choix.d))} jour(s) du créneau cible` });
    });
    const out = {}; charge.forEach((v, k) => { out[k] = v; });
    return { propositions, nonPlacees, charge: out };
  }

  // Trois meilleures dates alternatives pour un report : formateur libre (ou remplaçant), participants sans conflit, délai court
  function suggererDates(o) {
    const s = o.session, feries = o.feries || [], base = o.apres;
    const mesFm = (o.formateurs || []).filter((f) => f.regionId === s.regionId);
    const occF = (id) => (o.existantes || []).filter((x) => sid(x.formateurId) === sid(id) && sid(x.id) !== sid(s.id) && x.dateDebut);
    const cand = [];
    for (let i = 0; i < (o.jours || 60); i++) {
      const d = addDays(base, i); if (!estOuvre(d, feries)) continue;
      const f2 = fin(d, s.duree, feries);
      const libre = (f) => !occF(f.id).some((x) => chevauche(d, f2, x.dateDebut, x.dateFin)) && !(f.indispos || []).some((x) => chevauche(d, f2, x.debut, x.fin));
      const confl = new Set((o.occupationsParticipants || []).filter((x) => (s.participantIds || []).map(sid).includes(sid(x.participantId)) && sid(x.sessionId) !== sid(s.id) && chevauche(d, f2, x.debut, x.fin)).map((x) => sid(x.participantId))).size;
      const actuel = mesFm.find((f) => sid(f.id) === sid(s.formateurId));
      let fm = actuel && libre(actuel) ? actuel : null, remplacant = false;
      if (!fm) { const autres = mesFm.filter((f) => sid(f.id) !== sid(s.formateurId) && libre(f)); if (autres.length) { fm = autres[0]; remplacant = true; } }
      if (!fm) continue;
      cand.push({ dateDebut: d, dateFin: f2, formateurId: fm.id, formateurNom: fm.nom, remplacant, conflitsParticipants: confl,
        score: diff(base, d) + 6 * confl + (remplacant ? 10 : 0),
        raison: `${remplacant ? fm.nom + ' remplace le formateur' : 'Formateur inchangé, aucun conflit'}, ${confl ? confl + ' participant(s) déjà occupé(s)' : 'aucun conflit pour les participants'}` });
    }
    return cand.sort((a, b) => a.score - b.score || (a.dateDebut < b.dateDebut ? -1 : 1)).slice(0, o.max || 3);
  }

  const API = { planifierAuto, suggererDates, estOuvre, fin, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else { g.PF = g.PF || {}; g.PF.planner = API; }
})(typeof window !== 'undefined' ? window : globalThis);
