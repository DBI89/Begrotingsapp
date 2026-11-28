import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/app/store.js';
import { laadVbg } from './helpers.js';

test('mutate, undo en redo', () => {
  const s = createStore(laadVbg().project);
  s.mutate('naam', (p) => { p.meta.naam = 'A'; });
  assert.equal(s.get().meta.naam, 'A');
  assert.ok(s.undo());
  assert.equal(s.get().meta.naam, 'Van Boekel - Gemalen');
  assert.ok(s.redo());
  assert.equal(s.get().meta.naam, 'A');
});

test('een mutatie die faalt laat het project ongewijzigd', () => {
  const s = createStore(laadVbg().project);
  assert.throws(() => s.mutate('kapot', (p) => { p.meta.naam = 'B'; throw new Error('mis'); }), /mis/);
  assert.equal(s.get().meta.naam, 'Van Boekel - Gemalen');
  assert.equal(s.canUndo(), false);
});

test('stand() wordt bewaard tot de volgende mutatie', () => {
  const s = createStore(laadVbg().project);
  const a = s.stand();
  assert.equal(s.stand(), a);
  assert.equal(a.nr, 12);
  s.mutate('peil', (p) => { p.meta.peilperiode = 11; });
  assert.notEqual(s.stand(), a);
  assert.equal(s.stand().nr, 11);
});

test('alleen-lezen weigert mutaties', () => {
  const s = createStore(laadVbg().project);
  s.setReadOnly(true);
  assert.throws(() => s.mutate('x', () => {}), /alleen-lezen/);
});

test('review 1: na een mislukte mutatie krijgen de schermen een seintje (rollback)', () => {
  const s = createStore(laadVbg().project);
  const labels = [];
  s.subscribe((l) => labels.push(l));
  const voor = s.get();
  assert.throws(() => s.mutate('kapot', () => { throw new Error('mis'); }));
  assert.deepEqual(labels, ['rollback']);
  assert.notEqual(s.get(), voor, 'project is vervangen door de herstelde kopie');
});

test('review 2: peilperiode bekijken mag ook in alleen-lezen, zonder undo-stap', () => {
  const s = createStore(laadVbg().project);
  s.setReadOnly(true);
  s.bekijkPeriode(11);
  assert.equal(s.get().meta.peilperiode, 11);
  assert.equal(s.stand().nr, 11);
  assert.equal(s.canUndo(), false);
});

test('ongedaan maken bewaart hooguit 30 stappen', () => {
  const s = createStore(laadVbg().project);
  for (let i = 0; i < 40; i++) s.mutate('x', (p) => { p.meta.versie = String(i); });
  let n = 0;
  while (s.undo()) n++;
  assert.equal(n, 30);
});

test('review 5/7: controles en de stand van de peilperiode worden één keer per wijziging berekend, bevroren als de periode dicht is', async () => {
  const { sluitImportPeriodes } = await import('../src/core/periodes.js');
  const p = laadVbg().project;
  sluitImportPeriodes(p, { datum: 'x' });
  const s = createStore(p);
  const c = s.controles();
  assert.equal(s.controles(), c);
  s.bekijkPeriode(11);
  assert.equal(s.standPeil().bevroren, true);
  assert.equal(s.standPeil().stand, s.get().periodestanden.find((x) => x.nr === 11));
  assert.notEqual(s.controles(), c);
});
