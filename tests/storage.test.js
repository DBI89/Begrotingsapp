import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg } from './helpers.js';
import { serializeProject, parseProject, ProjectFileError } from '../src/core/storage.js';
import { sluitImportPeriodes } from '../src/core/periodes.js';

test('opslaan en weer openen geeft hetzelfde project', () => {
  const { project: p } = laadVbg();
  sluitImportPeriodes(p, { datum: '2026-11-27' });
  assert.deepEqual(parseProject(serializeProject(p)), p);
});

test('geen of verkeerd bestand geeft een duidelijke melding', () => {
  assert.throws(() => parseProject('geen json'), (e) => e instanceof ProjectFileError && e.message === 'Dit is geen begrotingsbestand.');
  assert.throws(() => parseProject('{}'), /Dit is geen begrotingsbestand\./);
  assert.throws(() => parseProject(JSON.stringify({ format: 'begroting', schemaVersion: 2 })), /nieuwere versie van de begrotingsapp/);
});

test('beschadigd bestand: de melding noemt het probleem', () => {
  const { project: p } = laadVbg();
  const kapot = (fn) => { const q = structuredClone(p); fn(q); return serializeProject(q); };
  assert.throws(() => parseProject(kapot((q) => { q.elementen[3].id = q.elementen[2].id; })), /beschadigd: .*dubbel id/);
  assert.throws(() => parseProject(kapot((q) => { q.meta.startdatum = '29-12-2025'; })), /beschadigd: .*startdatum/);
  assert.throws(() => parseProject(kapot((q) => { q.elementen[5].ouderId = 'weg'; })), /beschadigd: .*bovenliggend/);
  assert.throws(() => parseProject(kapot((q) => { q.begrotingsregels[0].activiteitId = 'weg'; })), /beschadigd: .*begrotingsregel/);
  assert.throws(() => parseProject(kapot((q) => { q.elementen[2].niveau = 7; })), /beschadigd: .*niveau/);
});

test('lock: vrij, eigen, van een ander en verlopen', async () => {
  const { lockStatus, takeLock, releaseLock } = await import('../src/core/storage.js');
  const { project: p } = laadVbg();
  assert.equal(lockStatus(p, 'A', '2026-11-27T10:00:00Z'), 'free');
  takeLock(p, 'A', '2026-11-27T10:00:00Z');
  assert.equal(lockStatus(p, 'A', '2026-11-27T11:00:00Z'), 'mine');
  assert.equal(lockStatus(p, 'B', '2026-11-27T11:00:00Z'), 'other');
  assert.equal(lockStatus(p, 'B', '2026-11-28T11:00:00Z'), 'stale');
  releaseLock(p);
  assert.equal(p.lock, null);
});
