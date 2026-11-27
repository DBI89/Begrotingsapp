// Gedeelde testhulpen.
import assert from 'node:assert/strict';

/** Gelijk tot op de halve cent; null/undefined alleen gelijk aan null/undefined. */
export function bijna(actual, expected, msg = '') {
  if (expected == null || actual == null) {
    assert.equal(actual ?? null, expected ?? null, msg);
    return;
  }
  assert.ok(Math.abs(actual - expected) < 0.005, `${msg}: verwacht ${expected}, kreeg ${actual}`);
}

import { readFileSync } from 'node:fs';
import XLSX from 'xlsx';
import { importWerkboek } from '../src/import/werkboek.js';

let cache = null;
/** Het VBG-werkboek v2.2, eenmalig geïmporteerd. Geeft steeds een verse kopie van het project. */
export function laadVbg() {
  if (!cache) {
    const buf = readFileSync(new URL('./fixtures/VBG-Kostenvoortgang_v2.2.xlsx', import.meta.url));
    cache = importWerkboek(XLSX, buf, { projectnummer: '000996' });
  }
  return { project: structuredClone(cache.project), rapport: cache.rapport };
}

export const verwacht = JSON.parse(readFileSync(new URL('./fixtures/vbg-verwacht.json', import.meta.url), 'utf8'));
