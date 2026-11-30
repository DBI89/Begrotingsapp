import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import { regelBudget, regelNettoUren, begrotingPerElement, ontwerpbudget, fasenRegels } from '../src/core/begroting.js';
import { elementByCode, regelsVan } from '../src/core/model.js';

const { project: p } = laadVbg();

test('begrotingsregel: uren × Σ(fractie × tarief) + specifiek budget', () => {
  const [modelleren] = regelsVan(p, elementByCode(p, '000996.1.2.1').id);
  bijna(regelBudget(p, modelleren), 11510, 'budget'); // 100 × (1×88 + 0.2×135.5)
  bijna(regelNettoUren(p, modelleren), 120, 'netto uren');
  const [indicatie] = regelsVan(p, elementByCode(p, '000996.1.1.1').id);
  bijna(regelBudget(p, indicatie), 19550, 'specifiek budget');
});

test('budget per element telt op tot het project', () => {
  const b = begrotingPerElement(p);
  const pr = b.get(p.elementen[0].id);
  bijna(pr.budget, 390787.25, 'projecttotaal');
  bijna(pr.nettoUren, 2729.135, 'netto uren');
  bijna(pr.nettoFte, 2729.135 / 40, 'fte');
  bijna(b.get(elementByCode(p, '000996.1.2').id).budget, 87590.5, 'werkpakket');
  bijna(b.get(elementByCode(p, '000996.1.2.2').id).budget, 38822.5, 'activiteit');
});

test('ontwerpbudget gelijk aan blad 2.Ontwerpbudget, met volledige lijsten', () => {
  const o = ontwerpbudget(p);
  assert.equal(o.vakgebied.length, 16);
  assert.equal(o.specialisme.length, 16);
  assert.equal(o.fase.length, 7);
  for (const r of o.fase) bijna(r.budget, verwacht.ontwerpbudget.fase[r.code], `fase ${r.code}`);
  for (const r of o.werkdomein) bijna(r.budget, verwacht.ontwerpbudget.werkdomein[r.code], `werkdomein ${r.code}`);
  for (const r of o.vakgebied) bijna(r.budget, verwacht.ontwerpbudget.vakgebied[r.naam], `vakgebied ${r.naam}`);
  for (const r of o.specialisme) bijna(r.budget, verwacht.ontwerpbudget.specialisme[r.naam], `specialisme ${r.naam}`);
  bijna(o.vakgebied.reduce((s, r) => s + r.budget, 0), 276866.1, 'totaal vakgebied');
  bijna(o.vakgebied.find((r) => r.naam === 'Betonwerk').budget, 136876.9, 'Betonwerk');
  bijna(o.fase.find((r) => r.code === 'FO').aandeel, 24860 / 390787.25, 'aandeel');
});

test('activiteiten plus begrotingsregels per fase', () => {
  assert.deepEqual(fasenRegels(p), verwacht.fasenRegels);
});

test('ontwerpbudget per werkpakket (i.p.v. werkdomein)', () => {
  const o = ontwerpbudget(p);
  assert.equal(o.werkpakket.length, 10);
  bijna(o.werkpakket.find((r) => r.code === '000996.1.2').budget, 87590.5, 'werkpakket 1.2');
  bijna(o.werkpakket.reduce((s, r) => s + r.budget, 0), 390787.25, 'totaal');
});
