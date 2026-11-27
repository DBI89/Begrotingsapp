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
