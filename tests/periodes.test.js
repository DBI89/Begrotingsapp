import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, verwacht, bijna } from './helpers.js';
import {
  sluitPeriode, sluitImportPeriodes, heropenPeriode, standVoor, historie, afwijkingen, PeriodeError,
} from '../src/core/periodes.js';
import { gekoppeldeUren } from '../src/core/uren.js';

const geimporteerd = () => {
  const { project: p } = laadVbg();
  sluitImportPeriodes(p, { datum: '2026-11-27' });
  return p;
};

test('na de import zijn periode 1 t/m 11 afgesloten als "overgenomen uit werkboek"', () => {
  const p = geimporteerd();
  assert.deepEqual(p.periodestanden.map((s) => s.nr), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.ok(p.periodestanden.every((s) => s.bron === 'import' && s.door === 'overgenomen uit werkboek'));
  assert.equal(standVoor(p, 11).bevroren, true);
  assert.equal(standVoor(p, 12).bevroren, false);
});

test('historie periode 1–12 gelijk aan blad Historie; na de peilperiode alleen PV', () => {
  const p = geimporteerd();
  const h = historie(p);
  assert.equal(h.length, 26);
  for (const exp of verwacht.historie.filter((x) => x.nr <= 12)) {
    const r = h[exp.nr - 1];
    for (const k of ['pv', 'ev', 'ac', 'gefactureerd']) bijna(r[k], exp[k], `periode ${exp.nr} ${k}`);
  }
  bijna(h[12].pv, verwacht.historie[12].pv, 'pv periode 13');
  assert.deepEqual([h[12].ev, h[12].ac, h[12].cpi], [null, null, null]);
  assert.equal(h[10].bevroren, true);
  assert.equal(h[11].bevroren, false);
});

test('afsluiten alleen voor de peilperiode en op volgorde', () => {
  const p = geimporteerd();
  const s = sluitPeriode(p, { door: 'D. Ontwerpleider', datum: '2026-11-30' });
  assert.equal(s.nr, 12);
  assert.equal(s.bron, 'app');
  bijna(s.elementen[p.elementen[0].id].pew, 454737.4935, 'bevroren PEW');
  assert.throws(() => sluitPeriode(p, { door: 'x', datum: '2026-11-30' }), (e) => e instanceof PeriodeError && /al afgesloten/.test(e.message));
  const { project: q } = laadVbg();
  assert.throws(() => sluitPeriode(q, { door: 'x', datum: '2026-11-30' }), /eerst periode 1/);
});

test('heropenen vraagt een reden en geldt alleen voor de laatst afgesloten periode', () => {
  const p = geimporteerd();
  assert.throws(() => heropenPeriode(p, { door: 'x', datum: '2026-11-30', reden: '  ' }), /Geef een reden op/);
  heropenPeriode(p, { door: 'x', datum: '2026-11-30', reden: 'AFAS-correctie periode 11' });
  assert.equal(p.periodestanden.length, 10);
  assert.equal(p.meta.heropeningen[0].nr, 11);
  assert.equal(p.meta.heropeningen[0].reden, 'AFAS-correctie periode 11');
});

test('afwijking tussen bevroren stand en herberekening wordt gevonden', () => {
  const p = geimporteerd();
  assert.deepEqual(afwijkingen(p), []);
  const i = gekoppeldeUren(p).findIndex((r) => r.teltMee && r.activiteitId && r.periode === 3);
  p.uren.regels[i].verkoopBV += 100;
  const a = afwijkingen(p);
  assert.ok(a.length >= 1);
  assert.ok(a.some((x) => x.nr === 3 && x.veld === 'ac' && Math.abs(x.actueel - x.bevroren - 100) < 0.005));
});

test('review 1: historie voor een element dat na het afsluiten is toegevoegd geeft lege waarden, geen fout', async () => {
  const { addElement } = await import('../src/core/model.js');
  const p = geimporteerd();
  const wd = p.elementen.find((e) => e.code === '000996.1');
  const nieuw = addElement(p, wd.id, { naam: 'Nieuw werkpakket' });
  const h = historie(p, nieuw.id);
  assert.equal(h[0].ev, null);
  assert.equal(h[0].pv, null);
  assert.equal(h[11].ev, 0, 'open peilperiode: herberekend, zonder activiteiten 0');
});
