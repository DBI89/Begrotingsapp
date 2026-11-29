import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, bijna } from './helpers.js';
import { planningPerActiviteit, resultaatPerActiviteit, urenPerFunctie, NIET_IN_STAF, korteFunctie } from '../src/core/analyse.js';
import { gekoppeldeUren } from '../src/core/uren.js';

test('planning: verwachte einddatum = start + geplande duur ÷ SPI, alleen bij achterstand', () => {
  const { project: p } = laadVbg();
  const pl = planningPerActiviteit(p);
  const r = pl.find((x) => x.code === '1.3.3');
  assert.equal(r.start, '2026-08-31');
  assert.equal(r.eind, '2026-11-27');
  bijna(r.procent, 0.85);
  assert.equal(r.verwachtEind, '2026-12-13', '89 dagen / 0,85 = 105 dagen');
  assert.equal(pl.find((x) => x.code === '1.1.1').verwachtEind, null, 'gereed: geen uitloop');
  assert.equal(pl.find((x) => x.code === '1.4.3').geldig, false, 'einddatum vóór start');
  assert.equal(pl.find((x) => x.code === '2.1.2').geldig, false, 'geen planning');
});

test('resultaat per activiteit = budget + pijplijn − prognose einde werk, oplopend gesorteerd', () => {
  const { project: p } = laadVbg();
  const r = resultaatPerActiviteit(p);
  assert.equal(r[0].code, '1.1.1');
  bijna(r[0].resultaat, r[0].gecorrigeerd - r[0].pew);
  assert.ok(r.every((x, i) => i === 0 || x.resultaat >= r[i - 1].resultaat));
  assert.ok(!r.some((x) => x.code === '2.1.2'), 'zonder kosten en afwijking niet getoond');
});

test('uren per functie: begroot uit de FTE-mix, geschreven via de staflijst', () => {
  const { project: p } = laadVbg();
  const u = urenPerFunctie(p);
  const begroot = p.begrotingsregels.reduce((s, r) => s + (Number(r.uren) || 0) * Object.values(r.fracties || {}).reduce((a, b) => a + b, 0), 0);
  bijna(u.reduce((s, x) => s + x.begroot, 0), begroot, 'som begroot');
  const geschreven = gekoppeldeUren(p).filter((r) => r.teltMee && r.periode && r.periode <= 12).reduce((s, r) => s + r.uren, 0);
  bijna(u.reduce((s, x) => s + x.geschreven, 0), geschreven, 'som geschreven');
  assert.ok(u.some((x) => x.naam === NIET_IN_STAF && x.geschreven > 0));
  assert.equal(korteFunctie('Jr. Adviseur | Jr. Constructeur'), 'Jr. Adviseur');
});
