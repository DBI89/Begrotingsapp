import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGetal, parseProcent, fmtGetal, fmtEuro, fmtProcent, fmtKpi } from '../src/app/invoer.js';

test('parseGetal accepteert Nederlandse en Engelse notatie', () => {
  assert.equal(parseGetal('1.234,5'), 1234.5);
  assert.equal(parseGetal('1234,5'), 1234.5);
  assert.equal(parseGetal('1234.5'), 1234.5);
  assert.equal(parseGetal(' 12 '), 12);
  assert.equal(parseGetal('-3,25'), -3.25);
  assert.equal(parseGetal('€ 1.000'), 1000);
  assert.equal(parseGetal(''), null);
  assert.equal(parseGetal('abc'), undefined);
});

test('parseProcent: 75, 75% en 0,75 betekenen 75%', () => {
  assert.equal(parseProcent('75'), 0.75);
  assert.equal(parseProcent('75%'), 0.75);
  assert.equal(parseProcent('0,75'), 0.75);
  assert.equal(parseProcent('100'), 1);
  assert.equal(parseProcent('1'), 0.01);
  assert.equal(parseProcent('120'), 1.2);
  assert.equal(parseProcent(''), null);
  assert.equal(parseProcent('x'), undefined);
});

test('weergave in nl-NL', () => {
  assert.equal(fmtEuro(390787.25), '€ 390.787');
  assert.equal(fmtEuro(-6449.35), '−€ 6.449');
  assert.equal(fmtEuro(null), '');
  assert.equal(fmtGetal(2729.135, 1), '2.729,1');
  assert.equal(fmtProcent(0.7879), '79%');
  assert.equal(fmtProcent(null), '');
  assert.equal(fmtKpi(0.7995), '0,80');
  assert.equal(fmtKpi(14.5717), '14,57');
  assert.equal(fmtKpi(null), '–');
});
