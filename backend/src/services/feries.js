// Jours fériés : base locale + synchronisation en ligne (calendrier ICS, par exemple Google Agenda « Jours fériés au Maroc », ou Calendarific)
// + corrections manuelles de l'administrateur central. Les sources en ligne ne suppriment jamais une saisie manuelle.
const db = require('../db');
const audit = require('../audit');
const base = require('../../data/jours_feries.json');
let cache = null;

// Calcul automatique, sans internet ni clé : fêtes fixes + fêtes religieuses (calendrier hégirien) pour l'année en cours et les 6 suivantes.
// Les fêtes religieuses marocaines durent 2 jours (Aïd al-Fitr, Aïd al-Adha, Mawlid) ; les dates sont prévisionnelles (Habous).
function generer(opts = {}) {
  let Hol; try { Hol = require('date-holidays'); } catch (e) { return 0; }
  const h = new Hol('MA', { languages: ['fr'] }); const an = (opts.annee || new Date().getFullYear());
  const st = db.prepare("INSERT OR IGNORE INTO jours_feries (date, libelle, source, actif) VALUES (?,?,'local',1)"); let n = 0;
  for (let y = an - 1; y <= an + 6; y++) {
    h.getHolidays(y).filter((x) => x.type === 'public').forEach((x) => {
      const d = x.date.slice(0, 10); n += st.run(d, x.name).changes;
      if (/Fitr|Adha|Mawlid/i.test(x.name)) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); n += st.run(t.toISOString().slice(0, 10), x.name + ' (2e jour)').changes; }
    });
  }
  return n;
}
function charger() {
  const st = db.prepare("INSERT OR IGNORE INTO jours_feries (date, libelle, source, actif) VALUES (?,?,'local',1)");
  base.dates.forEach((d) => st.run(d, (base.libelles || {})[d.slice(5)] || 'Jour férié (fête religieuse, date prévisionnelle)'));
  generer();
  cache = null;
}
const liste = () => cache || (cache = db.prepare('SELECT date FROM jours_feries WHERE actif = 1 ORDER BY date').all().map((r) => r.date));
const invalider = () => { cache = null; };

function parseIcs(txt) {
  return String(txt).split('BEGIN:VEVENT').slice(1).map((b) => {
    const m = b.match(/DTSTART[^:\r\n]*:(\d{4})(\d{2})(\d{2})/); const s = b.match(/SUMMARY[^:\r\n]*:([^\r\n]+)/);
    return m ? { date: `${m[1]}-${m[2]}-${m[3]}`, libelle: s ? s[1].trim() : 'Jour férié' } : null;
  }).filter(Boolean);
}
function parseCalendarific(json) {
  const h = (json && json.response && json.response.holidays) || [];
  return h.filter((x) => (x.type || []).some((t) => /national/i.test(t))).map((x) => ({ date: String((x.date && x.date.iso) || '').slice(0, 10), libelle: x.name })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date));
}
async function synchroniser(opts = {}) {
  generer(); invalider();
  const source = opts.source || process.env.FERIES_SOURCE || 'aucune'; const f = opts.fetch || fetch; const sig = () => ({ signal: AbortSignal.timeout(10000) });
  if (source === 'aucune') return { source, ajoutes: 0, message: 'Calcul automatique actif (jusqu’à ' + (new Date().getFullYear() + 6) + ') ; aucune source en ligne supplémentaire configurée.' };
  let items = [];
  if (source === 'ics') {
    const url = opts.url || process.env.FERIES_ICS_URL; if (!url) throw new Error('FERIES_ICS_URL manquant.');
    const r = await f(url, sig()); if (!r.ok) throw new Error('Calendrier inaccessible (HTTP ' + r.status + ').'); items = parseIcs(await r.text());
  } else if (source === 'calendarific') {
    const key = opts.key || process.env.CALENDARIFIC_KEY; if (!key) throw new Error('CALENDARIFIC_KEY manquant.');
    const an = new Date().getFullYear();
    for (const y of [an, an + 1]) { const r = await f(`https://calendarific.com/api/v2/holidays?api_key=${encodeURIComponent(key)}&country=MA&year=${y}`, sig()); if (!r.ok) throw new Error('Calendrier inaccessible (HTTP ' + r.status + ').'); items.push(...parseCalendarific(await r.json())); }
  } else throw new Error('Source inconnue : ' + source);
  const st = db.prepare("INSERT OR IGNORE INTO jours_feries (date, libelle, source, actif) VALUES (?,?,'api',1)");
  let ajoutes = 0; items.forEach((i) => { ajoutes += st.run(i.date, i.libelle).changes; });
  invalider(); audit(null, 'feries_synchronises', source, `${ajoutes} nouveau(x) jour(s) férié(s)`);
  return { source, lus: items.length, ajoutes };
}
module.exports = { generer, charger, liste, invalider, parseIcs, parseCalendarific, synchroniser };