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
