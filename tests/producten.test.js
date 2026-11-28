import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, bijna } from './helpers.js';
import { productBerekening, vergelijkBegrotingen } from '../src/core/producten.js';
import { elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();

test('productbegroting uit Begroting - Producten: 8 documenten', () => {
  assert.equal(p.producten.length, 8);
  const eerste = p.producten[0];
  assert.equal(eerste.titel, 'VO Ontwerpnota gemaal Zwetterpolder');
  assert.equal(eerste.fase, 'VO');
  assert.equal(eerste.vakgebied, 'Management/Coördinatie');
  assert.equal(eerste.opsteller.functieId, 'Functie 05');
  assert.deepEqual([eerste.aantal, eerste.inzet, eerste.opsteller.fte, eerste.controleur.fte, eerste.factorRedo], [1, 24, 1, 0.1, 1.2]);
});

test('berekening per product: uren en kosten opsteller en controleur, factor redo', () => {
  const b = productBerekening(p, p.producten[0]);
  bijna(b.urenOpsteller, 24, 'uren opsteller');
  bijna(b.kostenOpsteller, 2916, 'kosten opsteller');
  bijna(b.urenControleur, 2.4, 'uren controleur');
  bijna(b.kostenControleur, 0, 'geen functie controleur → tarief 0');
  bijna(b.kostenProductie, 2916, 'productie');
  bijna(b.budget, 3499.2, 'budget = productie × 1,2');
  bijna(productBerekening(p, { ...p.producten[0], factorRedo: 0 }).budget, 2916, 'factor 0 telt als 1');
});

test('vergelijking: activiteit, product en staf per categorie (gelijk aan 2.Ontwerpbudget kolom F en G)', () => {
  const v = vergelijkBegrotingen(p);
  const vo = v.fase.find((r) => r.code === 'VO');
  bijna(vo.activiteit, 79136, 'VO activiteit');
  bijna(vo.product, 3499.2, 'VO product');
  assert.equal(vo.staf, null, 'staf heeft geen fase');
  const mgmt = v.vakgebied.find((r) => r.naam === 'Management/Coördinatie');
  bijna(mgmt.activiteit, 77468.8, 'mgmt activiteit');
  bijna(mgmt.product, 3499.2, 'mgmt product');
  bijna(mgmt.staf, 142800, 'mgmt staf');
  bijna(v.specialisme.find((r) => r.naam === 'Integraal ontwerp').staf, 142800, 'specialisme staf');
  assert.equal(v.werkpakket.length, 10);
  bijna(v.totaal.activiteit, 390787.25, 'totaal activiteit');
  bijna(v.totaal.product, 3499.2, 'totaal product');
  bijna(v.totaal.staf, 142800, 'totaal staf');
});

test('product gekoppeld aan een activiteit telt bij het werkpakket van die activiteit', () => {
  const q = structuredClone(p);
  q.producten[0].activiteitId = elementByCode(q, '000996.1.3.1').id;
  const wp = vergelijkBegrotingen(q).werkpakket.find((r) => r.code === '000996.1.3');
  bijna(wp.product, 3499.2, 'werkpakket Zwetterpolder');
});
