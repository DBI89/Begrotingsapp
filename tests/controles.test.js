import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import { berekenControles, meldingenActiviteit } from '../src/core/controles.js';
import { sluitImportPeriodes } from '../src/core/periodes.js';
import { berekenStand } from '../src/core/voortgang.js';
import { elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();
sluitImportPeriodes(p, { datum: '2026-11-27' });
const c = berekenControles(p);
const nr = (n) => c.find((x) => x.nr === n);

test('vijftien controles, genummerd en met status', () => {
  assert.deepEqual(c.map((x) => x.nr), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  for (const x of c) assert.equal(x.status, x.aantal ? 'Actie' : 'OK');
});

test('meldingen per activiteit exact als kolom Controle van 3.Voortgang', () => {
  const stand = berekenStand(p, 12);
  for (const [code, exp] of Object.entries(verwacht.activiteiten)) {
    assert.deepEqual(meldingenActiviteit(p, stand, elementByCode(p, code).id), exp.meldingen, code);
  }
  assert.equal(nr(1).aantal, 17);
});

test('aantallen gelijk aan blad Controles', () => {
  assert.equal(nr(2).aantal, verwacht.controles['2']); // 6
  assert.equal(nr(3).aantal, verwacht.controles['3']); // 1
  assert.equal(nr(4).aantal, verwacht.controles['4']); // 2
  bijna(nr(4).bedrag, verwacht.controles['5'], 'bedrag zonder activiteit');
  assert.equal(nr(5).aantal, verwacht.controles['6']); // 0
  assert.equal(nr(8).aantal, verwacht.controles['11']); // 1
  assert.equal(nr(9).aantal, verwacht.controles['12'] + verwacht.controles['13']); // 0 + 1
  assert.equal(nr(10).aantal, verwacht.controles['14'] + verwacht.controles['15']); // 0
  assert.equal(nr(11).aantal, verwacht.controles['16']); // 8
});

test('nieuwe controles', () => {
  assert.equal(nr(6).aantal, 0, 'geen scopebestand gekoppeld');
  assert.equal(nr(7).aantal, 0);
  assert.equal(nr(12).aantal, 0, 'afgesloten periodes gelijk aan herberekening');
  assert.equal(nr(13).aantal, p.uren.regels.filter((r) => !r.soortUren).length);
  assert.equal(nr(14).aantal, 32, 'meetellende uren zonder verkoopbedrag');
  assert.ok(nr(14).items.every((i) => i.sleutel));
});
