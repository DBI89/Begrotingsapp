import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import { berekenStand, optellen, procentTot } from '../src/core/voortgang.js';
import { createProject, addElement, addBegrotingsregel, elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();
const stand = berekenStand(p, 12);
const SOORTEN = ['Regulier', 'Issue', 'Wijziging intern', 'Wijziging extern'];
const waarde = (g, k) => (SOORTEN.includes(k) ? g.soort[k] : g[k]);

test('elke activiteit gelijk aan blad 3.Voortgang (peilperiode 12), tot op de cent', () => {
  for (const [code, exp] of Object.entries(verwacht.activiteiten)) {
    const g = stand.activiteiten[elementByCode(p, code).id];
    assert.ok(g, `activiteit ${code} ontbreekt`);
    for (const [k, v] of Object.entries(exp)) {
      if (k === 'status') assert.equal(g.status, v, `${code} status`);
      else if (k !== 'meldingen') bijna(waarde(g, k), v, `${code} ${k}`);
    }
  }
});

test('projecttotaal gewogen gelijk aan de totaalregel van 3.Voortgang', () => {
  const t = stand.elementen[p.elementen[0].id];
  for (const [k, v] of Object.entries(verwacht.totaal)) bijna(waarde(t, k), v, `totaal ${k}`);
  bijna(t.pew, 454737.4935, 'PEW');
  assert.equal(t.cpi.toFixed(2), '0.80');
  assert.equal(t.tcpi.toFixed(1), '14.6');
});

test('subtotaal werkpakket is de gewogen optelling van zijn activiteiten', () => {
  const wp = elementByCode(p, '000996.1.4');
  const s = stand.elementen[wp.id];
  const acts = ['000996.1.4.1', '000996.1.4.2', '000996.1.4.3'].map((c) => stand.activiteiten[elementByCode(p, c).id]);
  bijna(s.bac, acts.reduce((x, a) => x + a.bac, 0), 'bac');
  bijna(s.cpi, s.ev / s.ac, 'cpi');
  bijna(s.procent, s.ev / s.bac, 'procent');
  bijna(optellen(acts).pew, s.pew, 'optellen');
});

test('% gereed vult door tot een nieuwe waarde; nooit ingevuld is null', () => {
  const a = elementByCode(p, '000996.1.1.1').id;
  assert.equal(procentTot(p, a, 20), 1);
  assert.equal(procentTot(p, elementByCode(p, '000996.2.1.2').id, 12), null);
  assert.equal(procentTot(p, a, 0), null);
});

test('omgekeerde planning en lege activiteit: geen deling door nul, KPI leeg', () => {
  const q = createProject({ projectnummer: '1', startdatum: '2026-01-05' });
  const wp = addElement(q, addElement(q, q.elementen[0].id, {}).id, {});
  const a = addElement(q, wp.id, { fase: 'VO', afasActiviteit: 'WP' });
  const leeg = addElement(q, wp.id, { fase: 'VO' });
  addBegrotingsregel(q, a.id, { uren: 10, fracties: { 'Functie 01': 1 } });
  q.functies[0].tarief = 100;
  q.voortgang[a.id] = { procent: { 1: 0.5 }, startGepland: '2026-05-01', eindGepland: '2026-04-01' };
  q.meta.peilperiode = 1;
  const s = berekenStand(q, 1);
  const ga = s.activiteiten[a.id];
  assert.equal(ga.pv, 0);
  assert.equal(ga.spi, null);
  assert.equal(ga.cpi, null);
  assert.equal(ga.ev, 500);
  assert.equal(ga.status, 'In productie');
  const gl = s.activiteiten[leeg.id];
  assert.equal(gl.bac, 0);
  assert.deepEqual([gl.cpi, gl.spi, gl.tcpi, gl.eac1, gl.eac3, gl.procentGepland], [null, null, null, null, null, null]);
  assert.equal(gl.status, 'Niet gestart');
});

test('goedgekeurde wijziging verhoogt het werkbudget (BAC) en daarmee EV, prognose en delta; pijplijn niet', () => {
  const { project: q } = laadVbg();
  const w = q.wijzigingen.find((x) => x.nr === 'W-005'); // 27.023,25 op 1.4.2
  const id = elementByCode(q, '000996.1.4.2').id;
  const voor = berekenStand(q, 12).activiteiten[id];
  w.status = 'Goedgekeurd';
  const na = berekenStand(q, 12).activiteiten[id];
  bijna(na.bacOorspronkelijk, 36751.2, 'oorspronkelijk budget');
  bijna(na.wijzigingenGoedgekeurd, 27023.25, 'goedgekeurd');
  bijna(na.bac, 36751.2 + 27023.25, 'werkbudget');
  bijna(na.ev, (36751.2 + 27023.25) * 0.95, 'EV op werkbudget');
  bijna(na.pew, na.ac + na.bac - na.ev + na.correctie, 'prognose');
  bijna(na.deltaEinde, na.bac - na.pew, 'delta op werkbudget');
  bijna(na.gecorrigeerd, voor.gecorrigeerd, 'gecorrigeerd budget (werkbudget + pijplijn) blijft gelijk');
  bijna(voor.bac, 36751.2, 'pijplijn telt niet in BAC');
  const t = berekenStand(q, 12).elementen[q.elementen[0].id];
  bijna(t.bac, 390787.25 + 27023.25, 'projecttotaal');
  bijna(t.bacOorspronkelijk, 390787.25, 'oorspronkelijk projecttotaal');
});
