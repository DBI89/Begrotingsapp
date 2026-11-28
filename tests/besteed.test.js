import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import { ontwerpbudgetBesteed, besteedPerActiviteit, OVERIG } from '../src/core/besteed.js';
import { gekoppeldeUren } from '../src/core/uren.js';
import { stafVoorNaam } from '../src/core/staf.js';
import { elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();
const o = ontwerpbudgetBesteed(p, 12);
const som = (rijen, k) => rijen.reduce((s, r) => s + r[k], 0);
const meetellend = gekoppeldeUren(p).filter((r) => r.teltMee && r.activiteitId && r.periode !== null && r.periode <= 12);

test('besteed per activiteit: uren en kosten per soort t/m de peilperiode', () => {
  const b = besteedPerActiviteit(p, 12);
  const id = elementByCode(p, '000996.1.4.2').id;
  bijna(b[id].kosten.Regulier, verwacht.activiteiten['000996.1.4.2'].Regulier, 'kosten regulier');
  bijna(b[id].uren.Regulier, meetellend.filter((r) => r.activiteitId === id && r.soort === 'Regulier').reduce((s, r) => s + r.uren, 0), 'uren');
});

test('per fase, per werkpakket en per activiteit telt alles op tot het project', () => {
  for (const k of ['fase', 'werkpakket', 'activiteit']) {
    bijna(som(o[k], 'kostenRegulier'), verwacht.totaal.Regulier, `${k} regulier`);
    bijna(som(o[k], 'kostenTotaal'), verwacht.totaal.ac, `${k} totaal`);
  }
  assert.equal(o.fase.length, 7);
  assert.equal(o.werkpakket.length, 10);
  assert.equal(o.activiteit.length, 20);
  assert.equal(o.werkpakket[0].code, '000996.1.1');
});

test('vakgebied en specialisme via de medewerker in de staflijst, met Overig voor onbekende medewerkers', () => {
  for (const k of ['vakgebied', 'specialisme']) {
    bijna(som(o[k], 'kostenTotaal'), verwacht.totaal.ac, `${k} incl. overig = AC`);
    const ov = o[k].find((r) => r.naam === OVERIG);
    bijna(ov.kostenTotaal, meetellend.filter((r) => !stafVoorNaam(p, r.naam)).reduce((s, r) => s + r.verkoopBV, 0), `${k} overig`);
  }
  const beton = o.vakgebied.find((x) => x.naam === 'Betonwerk');
  bijna(beton.kostenTotaal, meetellend.filter((r) => stafVoorNaam(p, r.naam)?.vakgebied === 'Betonwerk').reduce((s, r) => s + r.verkoopBV, 0), 'betonwerk');
  assert.equal(o.vakgebied.length, 17, '16 vakgebieden + Overig');
});

test('percentages issue en wijziging zijn het aandeel in de bestede kosten', () => {
  const r = o.fase.find((x) => x.code === 'DO');
  bijna(r.pctIssue, r.kostenIssue / r.kostenTotaal, 'issue');
  bijna(r.pctWijziging, r.kostenWijziging / r.kostenTotaal, 'wijziging');
  assert.equal(o.fase.find((x) => x.code === 'SO').pctIssue, null);
});
