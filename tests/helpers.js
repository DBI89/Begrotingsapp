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
