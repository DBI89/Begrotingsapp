import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, bijna } from './helpers.js';
import { legVersieVast, vergelijkVersies, VersieError } from '../src/core/versies.js';
import { addElement, addBegrotingsregel, removeElement, elementByCode, regelsVan } from '../src/core/model.js';

test('versie 1 uit het werkboek (Begrotingsversies, 23-11-2026)', () => {
  const { project: p } = laadVbg();
  assert.equal(p.begrotingsversies.length, 1);
  const v = p.begrotingsversies[0];
  assert.deepEqual([v.nr, v.datum], [1, '2026-11-23']);
  assert.equal(Object.keys(v.activiteiten).length, 20);
  bijna(v.totaal, 390787.25, 'totaal versie 1');
  assert.equal(v.activiteiten[elementByCode(p, '000996.1.1.1').id].budget, 32184);
});

test('versie vastleggen: volgend nummer, momentopname van de activiteitbegroting', () => {
  const { project: p } = laadVbg();
  const v = legVersieVast(p, { datum: '2026-11-29', door: 'D', omschrijving: 'Na herziening DO' });
  assert.equal(v.nr, 2);
  bijna(v.totaal, 390787.25, 'totaal');
  assert.equal(v.activiteiten[elementByCode(p, '000996.1.2.1').id].naam, 'Opstellen VO gemaal Voorofsepolder');
  assert.throws(() => legVersieVast(p, { datum: '2026-11-29', door: 'D', omschrijving: ' ' }), (e) => e instanceof VersieError && /omschrijving/.test(e.message));
});

test('vergelijking: versies naast actueel, verschil t.o.v. versie 1, wijzigingen en opmerkingen', () => {
  const { project: p } = laadVbg();
  const a = elementByCode(p, '000996.1.2.1');
  regelsVan(p, a.id)[0].uren = 200; // +11.510
  p.wijzigingen.find((w) => w.nr === 'W-002').status = 'Goedgekeurd'; // 1.3.1: 5.101,50
  const nieuw = addElement(p, elementByCode(p, '000996.1.2').id, { naam: 'Nieuwe activiteit', fase: 'UO' });
  addBegrotingsregel(p, nieuw.id, { specifiekBudget: 1000 });
  removeElement(p, elementByCode(p, '000996.3.1.1').id);
  elementByCode(p, '000996.1.1.1').naam = 'Opstellen UO Doespolder (herzien)';
  legVersieVast(p, { datum: '2026-11-29', door: 'D', omschrijving: 'v2' });
  const v = vergelijkVersies(p);
  assert.deepEqual(v.versies.map((x) => x.nr), [1, 2]);
  const r = (code) => v.rijen.find((x) => x.code === code);
  bijna(r('000996.1.2.1').verschilV1, 11510, 'verschil 1.2.1');
  bijna(r('000996.1.2.1').versies[1], 29640 + 11510, 'versie 2');
  bijna(r('000996.1.3.1').goedgekeurd, 5101.5, 'goedgekeurd');
  bijna(r('000996.1.2.2').pijplijn, 5468.75, 'pijplijn');
  assert.equal(r('000996.1.2.4').opmerking, 'nieuw sinds versie 1');
  assert.equal(r('000996.1.2.4').versies[0], null);
  assert.equal(r('000996.3.1.1').opmerking, 'niet meer in de begroting');
  assert.equal(r('000996.3.1.1').actueel, null);
  assert.match(r('000996.1.1.1').opmerking, /naam gewijzigd/);
  bijna(v.totaal.actueel, 390787.25 + 11510 + 1000 - 5500, 'totaal actueel');
  bijna(v.totaal.versies[0], 390787.25, 'totaal v1');
});
