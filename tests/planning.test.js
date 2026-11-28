import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg } from './helpers.js';
import { leesPlanning, ontkoppelPlanning, planningDatum, PlanningError } from '../src/core/planning.js';
import { elementByCode } from '../src/core/model.js';

const planning = (baselines) => ({
  activities: [
    { id: 'a', level: 3, wbsCode: '000996.1.1', name: 'Werkpakket' },
    { id: 'b', level: 4, wbsCode: '000996.1.1.1', name: 'Opstellen UO' },
    { id: 'c', level: 4, wbsCode: '000996.9.9.9', name: 'Onbekend' },
    { id: 'd', level: 4, wbsCode: null, name: 'Zonder code' },
  ],
  baselines,
});

test('start en eind gepland komen uit de laatste baseline van de planning', () => {
  const { project: p } = laadVbg();
  const r = leesPlanning(p, planning([
    { nr: 1, entries: { b: { start: '2026-01-05', end: '2026-03-01' } } },
    { nr: 2, entries: { b: { start: '2026-02-02', end: '2026-06-26' }, c: { start: '2026-01-01', end: '2026-01-02' } } },
  ]), { bestandsnaam: 'vbg.planning.json', datum: '2026-11-27' });
  assert.equal(r.gekoppeld, 1);
  assert.deepEqual(r.nietGevonden, ['000996.9.9.9']);
  const a = elementByCode(p, '000996.1.1.1');
  assert.equal(p.voortgang[a.id].startGepland, '2026-02-02');
  assert.equal(p.voortgang[a.id].eindGepland, '2026-06-26');
  assert.equal(p.planningBron.baselineNr, 2);
  assert.deepEqual(planningDatum(p, a), { start: '2026-02-02', eind: '2026-06-26' });
  assert.equal(planningDatum(p, elementByCode(p, '000996.1.2.1')), null);
  ontkoppelPlanning(p);
  assert.equal(p.planningBron, null);
  assert.equal(p.voortgang[a.id].startGepland, '2026-02-02', 'datums blijven staan');
});

test('planning zonder baseline geeft een duidelijke fout', () => {
  const { project: p } = laadVbg();
  assert.throws(() => leesPlanning(p, planning([]), { bestandsnaam: 'x', datum: '2026-11-27' }),
    (e) => e instanceof PlanningError && e.message === 'Het planningsbestand heeft nog geen baseline.');
  assert.throws(() => leesPlanning(p, { foo: 1 }, { bestandsnaam: 'x', datum: '2026-11-27' }), /geen planningsbestand/);
});

const metRondes = (rondes) => ({
  activities: [
    { id: 'p', level: 1, kind: 'task', wbsCode: '000996', duration: 0 },
    { id: 'w', level: 3, kind: 'task', wbsCode: '000996.1.1', duration: 0 },
    { id: 'a', level: 4, kind: 'task', wbsCode: '000996.1.1.1', duration: 40 },
    { id: 's', level: 5, kind: 'task', wbsCode: null, duration: 40 },
    { id: 't1', level: 6, kind: 'task', wbsCode: null, duration: 99 },
    { id: 't2', level: 6, kind: 'task', wbsCode: null, duration: 99 },
    { id: 'm', level: 6, kind: 'milestone', wbsCode: null, duration: 0 },
    { id: 'b', level: 4, kind: 'task', wbsCode: '000996.1.2.1', duration: 5 },
  ],
  baselines: [{ nr: 1, entries: {
    a: { start: '2026-02-02', end: '2026-03-27', duration: 40 },
    t1: { start: '2026-02-02', end: '2026-02-13', duration: 10 },
    t2: { start: '2026-02-16', end: '2026-03-27', duration: 30 },
    m: { start: '2026-03-27', end: '2026-03-27', duration: 0 },
  } }],
  rounds: rondes,
});
const RONDES = [
  { date: '2026-10-30', entries: { t1: { pct: 100 }, t2: { pct: 0 }, m: { pct: 100 } } },
  { date: '2026-12-15', entries: { t1: { pct: 100 }, t2: { pct: 50 } } },
];

test('voorspelde voortgang: gewogen naar de baselineduur van de onderste taken, laatste ronde vóór de peildatum', async () => {
  const { voorspeldeVoortgang } = await import('../src/core/planning.js');
  const { project: p } = laadVbg();
  leesPlanning(p, metRondes(RONDES), { bestandsnaam: 'x', datum: '2026-11-28' });
  const a = elementByCode(p, '000996.1.1.1');
  assert.equal(voorspeldeVoortgang(p, a, 12), 0.25);
  assert.equal(voorspeldeVoortgang(p, a, 14), 0.625);
  assert.equal(voorspeldeVoortgang(p, a, 10), null, 'geen ronde vóór de peildatum');
  assert.equal(voorspeldeVoortgang(p, elementByCode(p, '000996.1.2.1'), 12), null, 'activiteit zonder taken');
});

test('voorspelde voortgang: planning zonder rondes geeft niets', async () => {
  const { voorspeldeVoortgang } = await import('../src/core/planning.js');
  const { project: p } = laadVbg();
  leesPlanning(p, metRondes([]), { bestandsnaam: 'x', datum: '2026-11-28' });
  assert.equal(voorspeldeVoortgang(p, elementByCode(p, '000996.1.1.1'), 12), null);
});

test('controle 15 meldt een verschil van meer dan 10 procentpunt met de planning', async () => {
  const { berekenControles } = await import('../src/core/controles.js');
  const { project: p } = laadVbg();
  leesPlanning(p, metRondes(RONDES), { bestandsnaam: 'x', datum: '2026-11-28' });
  const c15 = berekenControles(p).find((c) => c.nr === 15);
  assert.equal(c15.aantal, 1);
  assert.match(c15.items[0].tekst, /1\.1\.1.*100%.*25%/);
});
