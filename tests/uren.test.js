import { test } from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { laadVbg, bijna } from './helpers.js';
import { gekoppeldeUren, urenSleutels, vervangUren, zetAanvulling } from '../src/core/uren.js';
import { parseAfasRijen, leesAfasBestand } from '../src/import/afas.js';
import { elementByCode } from '../src/core/model.js';

test('VBG: 2 regels zonder activiteit (€ 1.036,75), niets buiten de periodetabel', () => {
  const { project: p } = laadVbg();
  const g = gekoppeldeUren(p);
  const los = g.filter((r) => !r.activiteitId);
  assert.equal(los.length, 2);
  bijna(los.reduce((s, r) => s + r.verkoopBV, 0), 1036.75, 'bedrag');
  assert.equal(g.filter((r) => r.periode === null).length, 0);
});

test('gedeelde AFAS-activiteit gaat naar de eerste activiteit in documentvolgorde', () => {
  const { project: p } = laadVbg();
  const g = gekoppeldeUren(p).filter((r) => r.werkpakket === 'Werkpakket 18');
  assert.ok(g.length > 0);
  assert.ok(g.every((r) => r.activiteitId === elementByCode(p, '000996.2.2.1').id));
});

test('koppeling is ongevoelig voor hoofdletters en spaties; telt mee = geaccordeerd én gereed', () => {
  const { project: p } = laadVbg();
  const basis = { ...p.uren.regels[0] };
  vervangUren(p, [
    { ...basis, werkpakket: '  werkpakket 3 ' },
    { ...basis, gereed: 0 },
  ], 'test.csv', '2026-11-27');
  const [a, b] = gekoppeldeUren(p);
  assert.equal(a.activiteitId, elementByCode(p, '000996.1.2.2').id);
  assert.equal(a.teltMee, true);
  assert.equal(b.teltMee, false);
  assert.equal(a.periode, 1);
});

test('CSV met Nederlandse datum en decimale komma', () => {
  const kop = 'Datum;Week;Naam;Fase;Projectfase (werkpakket);Code;Omschrijving;Srt.;Urensoort;Aantal uren;Verkoopprijs;Verkoop BV;Geacc.;Gereed;Soort uren;Toelichting';
  const tekst = `${kop}\n05-01-2026;2;Lars De Vries;DO;Werkpakket 3;01;Directe uren;1;Normale uren;8,5;101;858,5;1;1;Regulier;\n`;
  const { regels, waarschuwingen } = leesAfasBestand(XLSX, new TextEncoder().encode(tekst), 'export.csv');
  assert.deepEqual(waarschuwingen, []);
  assert.equal(regels.length, 1);
  assert.equal(regels[0].datum, '2026-01-05');
  assert.equal(regels[0].uren, 8.5);
  assert.equal(regels[0].verkoopBV, 858.5);
  assert.equal(regels[0].code, '01');
  assert.equal(regels[0].werkpakket, 'Werkpakket 3');
});

test('kolommen zonder kopregel worden op positie A–P gelezen; ongeldige datum geeft een waarschuwing', () => {
  const r = parseAfasRijen([[46027, 2, 'A', 'DO', 'Werkpakket 3', '01', 'x', '1', 'N', 4, 100, 400, 1, 1, '', ''],
    ['31-02-2026', 2, 'B', 'DO', 'Werkpakket 3', '01', 'x', '1', 'N', 4, 100, 400, 1, 1, '', '']]);
  assert.equal(r.regels[0].datum, '2026-01-05');
  assert.equal(r.regels[1].datum, null);
  assert.equal(r.waarschuwingen.length, 1);
  assert.match(r.waarschuwingen[0], /rij 2/i);
});

test('handmatige soort uren blijft bewaard bij een nieuwe import; identieke regels krijgen eigen sleutels', () => {
  const { project: p } = laadVbg();
  const basis = { ...p.uren.regels[0], soortUren: '' };
  p.uren = null; // begin zonder eerdere import, zodat alleen de handmatige aanvulling meetelt
  const ander = { ...basis, naam: 'Iemand anders', uren: 2, verkoopBV: 200 };
  vervangUren(p, [basis, basis, ander], 'week1.csv', '2026-11-27');
  const s = urenSleutels(p.uren.regels);
  assert.equal(new Set(s).size, 3);
  zetAanvulling(p, s[1], { soortUren: 'Issue', toelichting: 'herstel' });
  vervangUren(p, [basis, basis, { ...ander, uren: 3, verkoopBV: 300 }], 'week2.csv', '2026-11-28');
  const g = gekoppeldeUren(p);
  assert.deepEqual(g.map((r) => r.soort), ['Onbekend', 'Issue', 'Onbekend']);
  assert.equal(g[1].toelichting, 'herstel');
  assert.equal(p.uren.bestandsnaam, 'week2.csv');
});

test('een toelichting uit de AFAS-export is leeg te maken; aanvulling bewaart alleen ingevulde velden', () => {
  const { project: p } = laadVbg();
  const r = { ...p.uren.regels[0], soortUren: 'Regulier', toelichting: 'uit AFAS' };
  p.uren = null;
  vervangUren(p, [r], 'a.csv', '2026-11-28');
  const [k] = urenSleutels(p.uren.regels);
  zetAanvulling(p, k, { soortUren: '', toelichting: '' });
  assert.equal(gekoppeldeUren(p)[0].toelichting, '');
  assert.equal(gekoppeldeUren(p)[0].soort, 'Regulier', 'lege soort valt terug op de soort uit AFAS');
  vervangUren(p, [{ ...r, toelichting: '' }], 'b.csv', '2026-11-29');
  const p2 = laadVbg().project;
  p2.uren = null;
  vervangUren(p2, [{ ...r, toelichting: '' }], 'a.csv', '2026-11-28');
  vervangUren(p2, [{ ...r, toelichting: 'nieuw uit AFAS', soortUren: '' }], 'b.csv', '2026-11-29');
  assert.equal(gekoppeldeUren(p2)[0].toelichting, 'nieuw uit AFAS', 'een overgenomen lege toelichting verbergt geen nieuwe');
  assert.equal(gekoppeldeUren(p2)[0].soort, 'Regulier');
});
