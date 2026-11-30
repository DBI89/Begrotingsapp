import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, bijna } from './helpers.js';
import { capaciteit } from '../src/core/capaciteit.js';

const { project: p } = laadVbg();
const c = capaciteit(p);
const mw = (naam) => c.medewerkers.find((m) => m.naam === naam);

test('gepland = FTE per week × 40 uit de staflijst', () => {
  assert.equal(mw('Davy Bijleveld').totaalGepland, 840);
  assert.equal(mw('Davy Bijleveld').gepland[3], 40, 'week 4');
  assert.equal(mw('Davy Bijleveld').gepland[0], 0);
});

test('werkelijk = geschreven uren in die week (gelijk aan werkboekblad Capaciteit)', () => {
  bijna(mw('Davy Bijleveld').totaalWerkelijk, 478, 'Davy');
  bijna(mw('Ruud Steenbrink').totaalWerkelijk, 111.5, 'Ruud');
  bijna(mw('Lars de Vries').totaalWerkelijk, 1055.25, 'Lars (in AFAS "Lars De Vries")');
  bijna(mw('Sharon Veldman').totaalWerkelijk, 919.5, 'Sharon');
  assert.deepEqual(mw('Ruud Steenbrink').werkelijk.slice(0, 6), [0, 3, 14, 15, 14, 7]);
});

test('medewerkers met uren die niet in de staflijst staan komen er apart bij', () => {
  const buiten = c.medewerkers.filter((m) => !m.inStaf).map((m) => m.naam).sort();
  assert.deepEqual(buiten, ['Rik Cederhout', 'Toon Hollanders']);
  assert.equal(c.medewerkers.length, 15);
  assert.equal(mw('Toon Hollanders').totaalGepland, 0);
});

test('totaal per week en weken vanaf de projectstart', () => {
  assert.equal(c.weken[0].maandag, '2025-12-29');
  assert.equal(c.totaal.gepland.length, c.weken.length);
  bijna(c.totaal.werkelijk.reduce((s, x) => s + x, 0), c.medewerkers.reduce((s, m) => s + m.totaalWerkelijk, 0), 'som');
  bijna(c.totaal.werkelijk.reduce((s, x) => s + x, 0), p.uren.regels.reduce((s, r) => s + r.uren, 0), 'alle uren vallen in een week');
});
