const { test } = require('node:test');
const assert = require('node:assert');
const P = require('../src/services/planner');
const FER = ['2026-11-06', '2026-11-18'];
const fm = (id, region, extra) => ({ id, nom: 'F' + id, regionId: region, specialites: ['Matériel'], indispos: [], ...extra });
const ses = (id, region, duree) => ({ id, regionId: region, duree, domaine: 'Matériel' });

test('jours ouvrés : week-ends et fériés exclus, une session de 3 jours saute le week-end', () => {
  assert.equal(P.estOuvre('2026-11-07', FER), false); // samedi
  assert.equal(P.estOuvre('2026-11-06', FER), false); // férié
  assert.equal(P.fin('2026-11-04', 3, FER), '2026-11-09'); // mer, jeu, (ven férié), lun
});
test('planification automatique : aucun conflit, aucun week-end, respect du lieu et des indisponibilités', () => {
  const formateurs = [fm(1, 'CAS', { indispos: [{ debut: '2026-11-01', fin: '2026-11-30' }] }), fm(2, 'CAS'), fm(3, 'RAB')];
  const aPlacer = [...Array.from({ length: 8 }, (_, i) => ses('c' + i, 'CAS', 3)), ...Array.from({ length: 4 }, (_, i) => ses('r' + i, 'RAB', 2))];
  const r = P.planifierAuto({ aPlacer, existantes: [{ formateurId: 2, dateDebut: '2026-11-09', dateFin: '2026-11-11' }], formateurs, debut: '2026-11-02', fin: '2026-12-31', feries: FER });
  assert.equal(r.propositions.length, 12); assert.equal(r.nonPlacees.length, 0);
  r.propositions.forEach((p) => { assert.ok(P.estOuvre(p.dateDebut, FER) && P.estOuvre(p.dateFin, FER)); });
  const par = {}; r.propositions.forEach((p) => { (par[p.formateurId] = par[p.formateurId] || []).push(p); });
  Object.values(par).forEach((l) => l.forEach((a, i) => l.forEach((b, j) => { if (i < j) assert.ok(a.dateFin < b.dateDebut || b.dateFin < a.dateDebut, 'chevauchement'); })));
  r.propositions.filter((p) => p.formateurId === 1).forEach((p) => assert.ok(p.dateDebut > '2026-11-30', 'indisponible en novembre : jamais proposé sur cette période'));
  r.propositions.filter((p) => p.sessionId[0] === 'c').forEach((p) => assert.ok(p.formateurId === 1 || p.formateurId === 2));
  r.propositions.filter((p) => p.sessionId[0] === 'r').forEach((p) => assert.equal(p.formateurId, 3)); // jamais hors de son lieu
  const dates = r.propositions.map((p) => p.dateDebut).sort(); assert.ok(dates[dates.length - 1] > '2026-12-01', 'sessions réparties sur la période');
});
test('sessions non plaçables : raison explicite', () => {
  const r = P.planifierAuto({ aPlacer: [ses('x', 'EXT', 2), ses('y', 'CAS', 2)], formateurs: [fm(1, 'CAS', { indispos: [{ debut: '2026-11-01', fin: '2027-01-31' }] })], debut: '2026-11-02', fin: '2026-12-31' });
  assert.equal(r.propositions.length, 0); assert.match(r.nonPlacees.find((n) => n.sessionId === 'x').raison, /qualifié/); assert.match(r.nonPlacees.find((n) => n.sessionId === 'y').raison, /créneau/);
});
test('dates alternatives : conflit du formateur évité, remplaçant proposé, participants occupés pénalisés', () => {
  const s = { id: 's1', formateurId: 1, regionId: 'CAS', duree: 2, participantIds: ['p1', 'p2'], dateDebut: '2026-11-09' };
  const formateurs = [fm(1, 'CAS'), fm(2, 'CAS')];
  const r = P.suggererDates({ session: s, apres: '2026-11-10', formateurs, feries: FER,
    existantes: [{ id: 'a', formateurId: 1, dateDebut: '2026-11-10', dateFin: '2026-11-13' }, { id: 'b', formateurId: 2, dateDebut: '2026-11-10', dateFin: '2026-11-10' }],
    occupationsParticipants: [{ participantId: 'p1', sessionId: 'z', debut: '2026-11-16', fin: '2026-11-17' }] });
  assert.equal(r.length, 3);
  r.forEach((x) => assert.ok(x.dateDebut > '2026-11-13' || x.remplacant)); // le formateur 1 est pris du 10 au 13
  assert.ok(!r.some((x) => !x.remplacant && x.dateDebut >= '2026-11-10' && x.dateDebut <= '2026-11-13'));
  const evite = r.find((x) => x.dateDebut === '2026-11-16'); assert.ok(!evite || evite.conflitsParticipants === 1);
});
test('spécialités : un formateur non qualifié pour le domaine n’est jamais proposé', () => {
  const r = P.planifierAuto({ aPlacer: [ses('m', 'CAS', 2)], formateurs: [fm(1, 'CAS', { specialites: ['Sécurité'] })], debut: '2026-11-02', fin: '2026-12-31' });
  assert.equal(r.propositions.length, 0); assert.match(r.nonPlacees[0].raison, /qualifié/);
  const r2 = P.planifierAuto({ aPlacer: [ses('m', 'CAS', 2)], formateurs: [fm(1, 'CAS', { specialites: [] })], debut: '2026-11-02', fin: '2026-12-31' });
  assert.equal(r2.propositions.length, 1); // liste de spécialités non renseignée : aucun filtre
});
