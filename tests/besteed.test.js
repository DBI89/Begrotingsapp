import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import { ontwerpbudgetBesteed, besteedPerActiviteit } from '../src/core/besteed.js';
import { gekoppeldeUren } from '../src/core/uren.js';
import { elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();
const o = ontwerpbudgetBesteed(p, 12);
const som = (rijen, k) => rijen.reduce((s, r) => s + r[k], 0);

test('besteed per activiteit: uren en kosten per soort t/m de peilperiode', () => {
  const b = besteedPerActiviteit(p, 12);
  const a = b[elementByCode(p, '000996.1.4.2').id];
  bijna(a.kosten.Regulier, verwacht.activiteiten['000996.1.4.2'].Regulier, 'kosten regulier');
  const uren = gekoppeldeUren(p).filter((r) => r.teltMee && r.periode <= 12 && r.activiteitId === elementByCode(p, '000996.1.4.2').id && r.soort === 'Regulier')
    .reduce((s, r) => s + r.uren, 0);
  bijna(a.uren.Regulier, uren, 'uren regulier');
});

test('per fase en per werkdomein telt alles op tot het project', () => {
  bijna(som(o.fase, 'kostenRegulier'), verwacht.totaal.Regulier, 'fase regulier');
  bijna(som(o.werkdomein, 'kostenRegulier'), verwacht.totaal.Regulier, 'werkdomein regulier');
  bijna(som(o.fase, 'kostenTotaal'), verwacht.totaal.ac, 'fase totaal');
  assert.equal(o.fase.length, 7);
  assert.equal(o.vakgebied.length, 16);
});

test('percentages issue en wijziging zijn het aandeel in de bestede kosten', () => {
  const r = o.fase.find((x) => x.code === 'DO');
  bijna(r.pctIssue, r.kostenIssue / r.kostenTotaal, 'issue');
  bijna(r.pctWijziging, r.kostenWijziging / r.kostenTotaal, 'wijziging');
  const leeg = o.fase.find((x) => x.code === 'SO');
  assert.equal(leeg.pctIssue, null);
});

test('vakgebied en specialisme: kosten verdeeld naar budgetaandeel van de begrotingsregels; totaal niet hoger dan het project', () => {
  const v = som(o.vakgebied, 'kostenTotaal');
  assert.ok(v > 0 && v <= verwacht.totaal.ac + 0.01, `${v}`);
  const beton = o.vakgebied.find((x) => x.naam === 'Betonwerk');
  assert.ok(beton.kostenRegulier > 0);
});
