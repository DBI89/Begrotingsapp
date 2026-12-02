import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject, periodes, periodeVan, peildatum, addElement, addBegrotingsregel, removeElement,
  kinderen, activiteiten, elementByCode, korteCode,
} from '../src/core/model.js';
import { FASEN, VAKGEBIEDEN, SPECIALISMEN, SOORT_UREN } from '../src/core/lijsten.js';

const nieuw = () => createProject({ projectnummer: '000996', naam: 'Van Boekel - Gemalen', startdatum: '2025-12-29' });

test('vaste lijsten volgens de overdracht', () => {
  assert.deepEqual(FASEN.map((f) => f.code), ['FO', 'SO', 'VO', 'DO', 'UO', 'SE', 'AB']);
  assert.equal(VAKGEBIEDEN.length, 16);
  assert.deepEqual(VAKGEBIEDEN[0], { code: 'WG.01', naam: 'Management/Coördinatie' });
  assert.equal(VAKGEBIEDEN[15].naam, 'Kabel & Leidingwerk');
  assert.equal(SPECIALISMEN.length, 16);
  assert.deepEqual(SPECIALISMEN[4], { code: 'SP.05', naam: 'Constructief ontwerp' });
  assert.deepEqual(SOORT_UREN, ['Regulier', 'Issue', 'Wijziging intern', 'Wijziging extern']);
});

test('nieuw project heeft het project als element op niveau 1 en 15 functies', () => {
  const p = nieuw();
  assert.equal(p.format, 'begroting');
  assert.equal(p.schemaVersion, 1);
  assert.equal(p.elementen.length, 1);
  assert.equal(p.elementen[0].niveau, 1);
  assert.equal(p.elementen[0].code, '000996');
  assert.equal(p.functies.length, 15);
  assert.equal(p.functies[14].id, 'Functie 15');
  assert.equal(p.meta.periodelengte, 4);
  assert.equal(p.meta.aantalPeriodes, 26);
});

test('periodetabel volgt startdatum en periodelengte', () => {
  const p = nieuw();
  const t = periodes(p);
  assert.equal(t.length, 26);
  assert.deepEqual(t[0], { nr: 1, start: '2025-12-29', einde: '2026-01-25' });
  assert.deepEqual(t[11], { nr: 12, start: '2026-11-02', einde: '2026-11-29' });
  assert.equal(peildatum(p, 12), '2026-11-29');
});

test('periodeVan: laatste dag hoort bij de periode, buiten de tabel geeft null', () => {
  const p = nieuw();
  assert.equal(periodeVan(p, '2026-01-25'), 1);
  assert.equal(periodeVan(p, '2026-01-26'), 2);
  assert.equal(periodeVan(p, '2025-12-28'), null);
  assert.equal(periodeVan(p, periodes(p)[25].einde), 26);
  assert.equal(periodeVan(p, '2027-12-27'), null);
  assert.equal(periodeVan(p, null), null);
});

test('codes worden bij aanmaken vastgelegd en nooit hergebruikt', () => {
  const p = nieuw();
  const root = p.elementen[0];
  const wd1 = addElement(p, root.id, { naam: 'Ontwerpen Gemalen' });
  const wd2 = addElement(p, root.id, { naam: 'Realisatiefase' });
  assert.equal(wd1.code, '000996.1');
  assert.equal(wd2.code, '000996.2');
  const wp = addElement(p, wd1.id, { naam: 'Gemaal Doespolder' });
  const act = addElement(p, wp.id, { naam: 'Opstellen UO', fase: 'UO', afasActiviteit: 'Werkpakket 1' });
  assert.equal(act.code, '000996.1.1.1');
  assert.equal(act.niveau, 4);
  assert.deepEqual(p.elementen.map((e) => e.code), ['000996', '000996.1', '000996.1.1', '000996.1.1.1', '000996.2']);
  removeElement(p, wd2.id);
  const wd3 = addElement(p, root.id, { naam: 'Tijdelijke voorzieningen' });
  assert.equal(wd3.code, '000996.3');
  const regel = addBegrotingsregel(p, act.id, { naam: 'rekenen', uren: 40 });
  assert.equal(regel.code, '000996.1.1.1.1');
  assert.equal(addBegrotingsregel(p, act.id, { naam: 'tekenen' }).code, '000996.1.1.1.2');
  assert.throws(() => addElement(p, act.id, { naam: 'te diep' }), /niveau 4/);
});

test('boomhulpen', () => {
  const p = nieuw();
  const wd = addElement(p, p.elementen[0].id, { naam: 'A' });
  const wp = addElement(p, wd.id, { naam: 'B' });
  const a1 = addElement(p, wp.id, { naam: 'C' });
  const a2 = addElement(p, wp.id, { naam: 'D' });
  assert.deepEqual(kinderen(p, wp.id).map((e) => e.id), [a1.id, a2.id]);
  assert.deepEqual(activiteiten(p).map((e) => e.id), [a1.id, a2.id]);
  assert.equal(elementByCode(p, '000996.1.1.2'), a2);
  assert.equal(korteCode(p, '000996.1.1.2'), '1.1.2');
  assert.equal(korteCode(p, '000996'), '');
});

test('review 8: periodeVan rekent zonder de hele periodetabel te bouwen en blijft gelijk aan de tabel', () => {
  const p = nieuw();
  const t = periodes(p);
  for (const x of t) {
    assert.equal(periodeVan(p, x.start), x.nr);
    assert.equal(periodeVan(p, x.einde), x.nr);
  }
  const start = performance.now();
  for (let i = 0; i < 20000; i++) periodeVan(p, '2026-11-15');
  assert.ok(performance.now() - start < 60, 'snel genoeg voor 20.000 regels');
});

test('historische fasecodes volgen de Planningsapp: AF en OF worden FO', async () => {
  const { FASE_HISTORIE } = await import('../src/core/lijsten.js');
  assert.deepEqual(FASE_HISTORIE, { AF: 'FO', OF: 'FO' });
});

test('nieuw project: functies met de standaardomschrijvingen uit het voorbeeld, tarieven leeg (0)', async () => {
  const { createProject } = await import('../src/core/model.js');
  const { STANDAARD_FUNCTIES } = await import('../src/core/lijsten.js');
  const p = createProject({ projectnummer: '001234', startdatum: '2027-01-04' });
  assert.equal(p.functies.length, 15);
  assert.equal(p.functies[0].naam, 'Werkstudent');
  assert.equal(p.functies[11].naam, 'Ontwerpmanager');
  assert.deepEqual(p.functies.map((f) => f.naam), STANDAARD_FUNCTIES);
  assert.ok(p.functies.every((f) => f.tarief === 0));
  p.functies[0].naam = 'Stagiair';
  assert.equal(createProject({ projectnummer: '1', startdatum: '2027-01-04' }).functies[0].naam, 'Werkstudent', 'aanpassen raakt de standaard niet');
});
