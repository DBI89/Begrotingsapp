import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg } from './helpers.js';
import { exporteerScope, importeerScope, nieuwProjectUitScope } from '../src/core/scope.js';
import { elementByCode } from '../src/core/model.js';

const { project: p } = laadVbg();

test('export volgt het afgesproken formaat', () => {
  const s = exporteerScope(p, '2026-11-27');
  assert.equal(s.format, 'scope');
  assert.equal(s.schemaVersion, 1);
  assert.equal(s.projectId, p.meta.projectId);
  assert.equal(s.project.nummer, '000996');
  assert.equal(s.elementen.length, 34);
  const a = s.elementen.find((e) => e.code === '000996.1.2.2');
  assert.deepEqual(Object.keys(a).sort(), ['afasActiviteit', 'code', 'fase', 'id', 'naam', 'niveau', 'ouder']);
  assert.equal(s.elementen[0].ouder, null);
  assert.equal(s.elementen[1].ouder, s.elementen[0].id);
  assert.equal(s.bijgewerkt, '2026-11-27');
});

test('nieuw project uit een scope heeft dezelfde elementen, codes en ids', () => {
  const s = exporteerScope(p, '2026-11-27');
  const q = nieuwProjectUitScope(s, { startdatum: '2025-12-29' });
  assert.deepEqual(q.elementen.map((e) => [e.id, e.code, e.niveau]), p.elementen.map((e) => [e.id, e.code, e.niveau]));
  assert.equal(q.meta.projectId, p.meta.projectId);
  assert.equal(q.begrotingsregels.length, 0);
});

test('scope bijwerken: naam bijgewerkt, nieuw element toegevoegd, verdwenen element blijft staan', () => {
  const q = structuredClone(p);
  const s = exporteerScope(p, '2026-11-27');
  s.elementen.find((e) => e.code === '000996.1.2.2').naam = 'Opstellen DO Voorofsepolder (herzien)';
  const wp = s.elementen.find((e) => e.code === '000996.1.2');
  s.elementen.push({ id: 'nieuw-id', niveau: 4, code: '000996.1.2.4', naam: 'Nieuwe activiteit', ouder: wp.id, fase: 'UO', afasActiviteit: 'Werkpakket 99' });
  s.elementen = s.elementen.filter((e) => e.code !== '000996.3.1.1');
  const r = importeerScope(q, s, { bestandsnaam: 'vbg.scope.json', datum: '2026-11-28' });
  assert.equal(r.bijgewerkt, 1);
  assert.equal(r.toegevoegd, 1);
  assert.deepEqual(r.verdwenen, ['000996.3.1.1']);
  assert.equal(elementByCode(q, '000996.1.2.2').naam, 'Opstellen DO Voorofsepolder (herzien)');
  assert.ok(elementByCode(q, '000996.3.1.1'), 'element met begroting blijft bestaan');
  const nieuw = elementByCode(q, '000996.1.2.4');
  assert.equal(q.elementen.indexOf(nieuw), q.elementen.indexOf(elementByCode(q, '000996.1.2.3')) + 1);
  assert.deepEqual(q.scopeBron, { bestandsnaam: 'vbg.scope.json', gekoppeldOp: '2026-11-28', verdwenen: ['000996.3.1.1'] });
});

test('scope van een ander project wordt geweigerd', () => {
  const s = { ...exporteerScope(p, '2026-11-27'), projectId: 'ander' };
  assert.throws(() => importeerScope(structuredClone(p), s, { bestandsnaam: 'x', datum: '2026-11-28' }), /ander project/);
});
