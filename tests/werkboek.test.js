import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg } from './helpers.js';
import { elementByCode, activiteiten, addElement, regelsVan } from '../src/core/model.js';

const { project: p } = laadVbg();
const telNiveau = (n) => p.elementen.filter((e) => e.niveau === n).length;

test('structuur: project, 3 werkdomeinen, 10 werkpakketten, 20 activiteiten, 123 begrotingsregels', () => {
  assert.deepEqual([1, 2, 3, 4].map(telNiveau), [1, 3, 10, 20]);
  assert.equal(p.begrotingsregels.length, 123);
  assert.equal(p.elementen[0].code, '000996');
  assert.equal(p.elementen[0].naam, 'Van Boekel - Gemalen');
});

test('codes en velden van een activiteit', () => {
  const a = elementByCode(p, '000996.1.2.2');
  assert.equal(a.naam, 'Opstellen DO gemaal Voorofsepolder');
  assert.equal(a.afasActiviteit, 'Werkpakket 3');
  assert.equal(a.fase, 'DO');
  assert.equal(elementByCode(p, '000996.2.4.2').naam, 'As-built Ridderveld de Bijlen');
  const r = regelsVan(p, elementByCode(p, '000996.1.2.1').id)[0];
  assert.equal(r.code, '000996.1.2.1.1');
  assert.equal(r.uren, 100);
  assert.deepEqual(r.fracties, { 'Functie 02': 1, 'Functie 07': 0.2 });
  assert.equal(r.vakgebied, 'Betonwerk');
  assert.equal(r.specialisme, 'Constructief ontwerp');
  assert.equal(regelsVan(p, elementByCode(p, '000996.1.1.1').id)[0].specifiekBudget, 19550);
});

test('projectgegevens, fasen en functies', () => {
  assert.equal(p.meta.startdatum, '2025-12-29');
  assert.equal(p.meta.periodelengte, 4);
  assert.equal(p.meta.peilperiode, 12);
  assert.equal(p.meta.omschrijving, 'Diverse gemalen voor HH Rijnland');
  assert.equal(p.fasen.find((f) => f.code === 'VO').start, '2026-02-23');
  assert.equal(p.functies[0].naam, 'Werkstudent');
  assert.equal(p.functies[0].tarief, 54);
  assert.equal(p.functies[12].tarief, 185.5);
  assert.equal(p.functies[13].tarief, 0);
});

test('voortgang: alleen ingevulde percentages en de planningsdatums', () => {
  const v = p.voortgang[elementByCode(p, '000996.1.1.1').id];
  assert.equal(v.procent[1], 0.75);
  assert.equal(v.procent[12], 1);
  assert.equal(13 in v.procent, false);
  assert.equal(v.startGepland, '2026-02-06');
  assert.equal(v.eindGepland, '2026-06-05');
  assert.equal(v.eindVerwacht, '2026-08-14');
  assert.match(v.bevinding, /6K is meerwerk prefab dek/);
  assert.equal(Object.keys(p.voortgang).length, 20);
});

test('uren, facturen en wijzigingen', () => {
  assert.equal(p.uren.regels.length, 1033);
  const u = p.uren.regels[0];
  assert.equal(u.datum, '2026-01-05');
  assert.equal(u.werkpakket, 'Werkpakket 3');
  assert.equal(u.uren, 8);
  assert.equal(u.geacc, 1);
  assert.equal(u.soortUren, 'Regulier');
  assert.equal(p.facturen.filter((f) => f.teControleren).length, 1);
  const f = p.facturen[0];
  assert.equal(f.activiteitCode, '000996.1.2.1');
  assert.equal(f.factuurdatum, '2026-03-17');
  assert.equal(f.afboekingAlsCorrectie, false);
  assert.equal(p.facturen.filter((x) => x.afboekingAlsCorrectie).length > 0, true);
  assert.equal(p.wijzigingen.length, 8);
  assert.ok(p.wijzigingen.every((w) => w.status === 'Pijplijn' && w.soort === ''));
  assert.equal(p.wijzigingen[0].activiteitCode, '000996.1.2.2');
});

test('na de import krijgt een nieuw element het volgende vrije nummer', () => {
  const kopie = structuredClone(p);
  const wd = elementByCode(kopie, '000996.1');
  assert.equal(addElement(kopie, wd.id, { naam: 'nieuw' }).code, '000996.1.6');
  assert.equal(activiteiten(kopie).length, 20);
});

test('einddatum project wordt ingelezen (0.Projectinformatie B10)', () => {
  assert.equal(p.meta.einddatum, '2026-12-04');
});

test('staflijst uit Begroting - Staf', async () => {
  const { stafVoorNaam, stafPlanning, weken } = await import('../src/core/staf.js');
  assert.equal(p.staf.length, 13);
  const davy = p.staf.find((s) => s.naam === 'Davy Bijleveld');
  assert.equal(davy.functieId, 'Functie 12');
  assert.equal(davy.vakgebied, 'Management/Coördinatie');
  assert.equal(davy.specialisme, 'Integraal ontwerp');
  assert.equal(davy.rol, 'Integraal ontwerpleider');
  assert.equal(davy.inzet[4], 1);
  assert.deepEqual(stafPlanning(p, davy), { tarief: 170, uren: 840, budget: 142800 });
  assert.equal(stafVoorNaam(p, '  lars  De Vries ').naam, 'Lars de Vries');
  assert.equal(stafVoorNaam(p, 'Toon Hollanders'), null);
  const w = weken(p);
  assert.deepEqual(w[0], { nr: 1, maandag: '2025-12-29', isoWeek: 1 });
  assert.equal(w.length, 26 * 4);
});
