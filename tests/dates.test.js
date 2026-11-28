// Overgenomen uit planningsapp/tests/dates.test.js, aangevuld met parseNlDatum.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekday, compareIso, serialToIso, isIsoDate, parseNlDatum } from '../src/core/dates.js';

test('addDays telt kalenderdagen, ook over zomertijdovergangen', () => {
  assert.equal(addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(addDays('2026-10-24', 2), '2026-10-26');
  assert.equal(addDays('2026-03-02', -1), '2026-03-01');
});

test('weekday geeft maandag=1 tot zondag=7', () => {
  assert.equal(weekday('2026-02-06'), 5);
  assert.equal(weekday('2026-02-08'), 7);
});

test('compareIso vergelijkt datums', () => {
  assert.equal(compareIso('2026-01-01', '2026-01-02'), -1);
  assert.equal(compareIso('2026-01-02', '2026-01-02'), 0);
  assert.equal(compareIso('2026-01-03', '2026-01-02'), 1);
});

test('serialToIso zet Excel-serienummers om zonder tijdzoneverschuiving', () => {
  assert.equal(serialToIso(46059), '2026-02-06');
  assert.equal(serialToIso(45658), '2025-01-01');
});

test('isIsoDate controleert geldige datums', () => {
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate('2026-02-28'), true);
  assert.equal(isIsoDate('28-02-2026'), false);
});

test('parseNlDatum leest Nederlandse en ISO-datums', () => {
  assert.equal(parseNlDatum('05-01-2026'), '2026-01-05');
  assert.equal(parseNlDatum('5/1/2026'), '2026-01-05');
  assert.equal(parseNlDatum('2026-01-05'), '2026-01-05');
  assert.equal(parseNlDatum(' 05-01-2026 '), '2026-01-05');
  assert.equal(parseNlDatum('31-02-2026'), null);
  assert.equal(parseNlDatum(''), null);
  assert.equal(parseNlDatum('morgen'), null);
});

test('lokaleDatum gebruikt de lokale kalenderdag, niet UTC', async () => {
  const { lokaleDatum } = await import('../src/core/dates.js');
  assert.equal(lokaleDatum(new Date(2026, 10, 28, 0, 30)), '2026-11-28');
  assert.equal(lokaleDatum(new Date(2026, 0, 1, 23, 59)), '2026-01-01');
});
