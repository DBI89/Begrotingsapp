import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import { bonverzoek } from '../src/core/bonverzoek.js';

const { project: p } = laadVbg();

test('bonverzoek periode 11: 74 urenregels, 319,75 uur, € 33.674', () => {
  const b = bonverzoek(p, 11);
  assert.equal(b.specificatie.length, verwacht.bonverzoekP11.regels);
  bijna(b.specificatie.reduce((s, r) => s + r.uren, 0), 319.75, 'uren');
  bijna(b.activiteiten.reduce((s, a) => s + a.totaalKosten, 0), 33674.375, 'kosten');
  bijna(b.activiteiten.reduce((s, a) => s + a.totaalUren, 0), 319.75, 'uren per activiteit');
  assert.equal(b.kop.periode, 11);
  assert.equal(b.kop.start, '2026-10-05');
  assert.equal(b.kop.einde, '2026-11-01');
});

test('specificatie gesorteerd op code, soort uren en datum', () => {
  const s = bonverzoek(p, 11).specificatie;
  const volgorde = ['Regulier', 'Issue', 'Wijziging intern', 'Wijziging extern', 'Onbekend'];
  for (let i = 1; i < s.length; i++) {
    const [a, b] = [s[i - 1], s[i]];
    const k = (r) => [r.activiteitCode, volgorde.indexOf(r.soort), r.datum];
    const [x, y] = [k(a), k(b)];
    assert.ok(x[0] < y[0] || (x[0] === y[0] && (x[1] < y[1] || (x[1] === y[1] && x[2] <= y[2]))), `regel ${i}`);
  }
});

test('bonverzoek voor één AFAS-activiteit', () => {
  const b = bonverzoek(p, 11, 'Werkpakket 12');
  assert.ok(b.activiteiten.length === 1 && b.activiteiten[0].code === '000996.1.4.2');
  assert.ok(b.specificatie.every((r) => r.werkpakket === 'Werkpakket 12'));
});
