import { test } from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { laadVbg } from './helpers.js';
import { gekoppeldeUren, vervangUren, urenSleutels } from '../src/core/uren.js';
import { leesAfasBestand } from '../src/import/afas.js';
import { berekenControles } from '../src/core/controles.js';

const telSoort = (p) => gekoppeldeUren(p).reduce((m, r) => ({ ...m, [r.soort]: (m[r.soort] || 0) + 1 }), {});

test('review 1: AFAS-import zonder soort uren na de werkboekimport behoudt de soort uren', () => {
  const { project: p } = laadVbg();
  const voor = telSoort(p);
  vervangUren(p, p.uren.regels.map((r) => ({ ...r, soortUren: '', toelichting: '' })), 'afas.csv', '2026-11-28');
  assert.deepEqual(telSoort(p), voor);
  assert.equal(voor.Onbekend, undefined);
});

test('review 2: factuur buiten de periodetabel wordt gemeld (controle 5)', () => {
  const { project: p } = laadVbg();
  const voor = berekenControles(p).find((c) => c.nr === 5).aantal;
  p.facturen.push({ ...p.facturen[0], id: 'x', factuurdatum: '2025-01-01' });
  const c5 = berekenControles(p).find((c) => c.nr === 5);
  assert.equal(c5.aantal, voor + 1);
  assert.ok(c5.items.some((i) => i.factuurId === 'x'));
});

test('review 3: CSV in Windows-1252 (Excel) houdt letters met accenten', () => {
  const tekst = 'Datum;Week;Naam;Fase;Projectfase (werkpakket);Code;Omschrijving;Srt.;Urensoort;Aantal uren;Verkoopprijs;Verkoop BV;Geacc.;Gereed;Soort uren;Toelichting\n05-01-2026;2;Müller;DO;Werkpakket 3;01;Coördinatie;1;N;8;101;808;1;1;Regulier;\n';
  const bytes = Uint8Array.from(tekst, (ch) => ch.charCodeAt(0)); // latin-1
  const { regels } = leesAfasBestand(XLSX, bytes, 'export.csv');
  assert.equal(regels[0].naam, 'Müller');
  assert.equal(regels[0].omschrijving, 'Coördinatie');
});

test('review 4: dezelfde regel uit xlsx (getallen) en csv (tekst) krijgt dezelfde sleutel', () => {
  const basis = { datum: '2026-01-05', naam: 'A', werkpakket: 'Werkpakket 3', omschrijving: 'x' };
  const [a] = urenSleutels([{ ...basis, code: '01', uren: 8.5, verkoopBV: 858.5 }]);
  const [b] = urenSleutels([{ ...basis, code: '1', uren: 8.500000000001, verkoopBV: 858.4999999999 }]);
  assert.equal(a, b);
});
