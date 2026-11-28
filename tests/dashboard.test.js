import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, bijna } from './helpers.js';
import { berekenStand } from '../src/core/voortgang.js';
import { selectieStand, topOverschrijdingen, onderdelen, normKleur } from '../src/core/dashboard.js';
import { elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();
const stand = berekenStand(p, 12);
const root = p.elementen[0].id;

test('selectieStand: project, werkpakket en activiteit', () => {
  bijna(selectieStand(p, stand, root).pew, 454737.4935, 'project');
  bijna(selectieStand(p, stand, elementByCode(p, '000996.1.4').id).bac, 83535.6, 'werkpakket');
  bijna(selectieStand(p, stand, elementByCode(p, '000996.1.4.2').id).ac, 66055, 'activiteit');
});

test('top 5 overschrijdingen van het project', () => {
  const t = topOverschrijdingen(p, stand, root);
  assert.deepEqual(t.map((x) => x.code), ['000996.1.4.2', '000996.1.1.1', '000996.1.2.3', '000996.1.3.1', '000996.1.4.1']);
  bijna(t[0].deltaEinde, -20901.36, 'grootste');
  assert.deepEqual(topOverschrijdingen(p, stand, elementByCode(p, '000996.2.3').id), [], 'werkpakket zonder kosten');
});

test('onderdelen: alle werkpakketten bij het project, kinderen bij een werkdomein', () => {
  const wp = onderdelen(p, stand, root);
  assert.equal(wp.length, 10);
  const rid = wp.find((x) => x.code === '000996.1.4');
  assert.equal(rid.g.cpi.toFixed(2), '0.61');
  assert.equal(onderdelen(p, stand, elementByCode(p, '000996.2').id).length, 4);
  assert.deepEqual(onderdelen(p, stand, elementByCode(p, '000996.1.4').id).map((x) => x.code), ['000996.1.4.1', '000996.1.4.2', '000996.1.4.3']);
});

test('werkpakket zonder kosten: KPI leeg, geen deling door nul', () => {
  const g = selectieStand(p, stand, elementByCode(p, '000996.2.3').id);
  assert.equal(g.ac, 0);
  assert.equal(g.cpi, null);
  assert.equal(g.spi, null);
});

test('normkleuren', () => {
  assert.equal(normKleur(0.8, 'cpi'), 'rood');
  assert.equal(normKleur(0.92, 'spi'), 'oranje');
  assert.equal(normKleur(0.95, 'cpi'), 'groen');
  assert.equal(normKleur(null, 'cpi'), null);
  assert.equal(normKleur(14.6, 'tcpi'), 'rood');
  assert.equal(normKleur(1.05, 'tcpi'), 'groen');
});

test('review 1: onderdelen slaat elementen over die niet in de (bevroren) stand voorkomen', async () => {
  const { addElement } = await import('../src/core/model.js');
  const q = structuredClone(p);
  addElement(q, elementByCode(q, '000996.1').id, { naam: 'Nieuw' });
  assert.equal(onderdelen(q, stand, q.elementen[0].id).length, 10);
});
