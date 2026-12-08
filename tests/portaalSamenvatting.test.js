// Samenvatting "kosten" voor het Projectportaal (docs/samenvattingen.md van het portaal) en de koppeling met de portaalscope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseProject } from '../src/core/storage.js';
import { berekenStand } from '../src/core/voortgang.js';
import { exporteerScope } from '../src/core/scope.js';
import { maakSamenvatting, bewaarInPortaal } from '../src/core/portaalSamenvatting.js';
import { projectUitScope, koppelScope, elementenBinnenFilter, PORTAAL_BRON, waaromNietKoppelbaar } from '../src/core/portaalProject.js';
import { laadVbg } from './helpers.js';

const TEKST = readFileSync(new URL('../voorbeelden/vbg-gemalen.begroting.json', import.meta.url), 'utf8');
const SCOPE = JSON.parse(readFileSync(new URL('../voorbeelden/vbg-gemalen.scope.json', import.meta.url), 'utf8'));
const vbg = () => parseProject(TEKST);
const NU = new Date('2026-12-08T10:00:00Z');

test('samenvatting heeft het kosten-formaat: app, bijgewerkt, peilperiode, perWbs en wijzigingen', () => {
  const p = vbg();
  const s = maakSamenvatting(p, null, { nu: NU });
  assert.deepEqual(Object.keys(s).sort(), ['app', 'bijgewerkt', 'peilperiode', 'perWbs', 'wijzigingen']);
  assert.equal(s.app, 'kosten');
  assert.equal(s.bijgewerkt, '2026-12-08T10:00:00.000Z');
  assert.equal(s.peilperiode, p.meta.peilperiode);
  for (const r of s.perWbs) {
    assert.deepEqual(Object.keys(r).sort(), ['ac', 'bac', 'ev', 'wbsCode']);
    for (const k of ['bac', 'ac', 'ev']) assert.ok(Number.isFinite(r[k]), `${r.wbsCode} ${k}`);
  }
  for (const w of s.wijzigingen) assert.deepEqual(Object.keys(w).sort(), ['bedrag', 'nr', 'status', 'wbsCode']);
  JSON.parse(JSON.stringify(s)); // serialiseerbaar
});

test('VBG-voorbeeld: 8 wijzigingen met status Pijplijn, met wbsCode en bedrag', () => {
  const p = vbg();
  const s = maakSamenvatting(p, null, { nu: NU });
  assert.equal(s.wijzigingen.length, 8);
  assert.ok(s.wijzigingen.every((w) => w.status === 'Pijplijn'));
  assert.deepEqual(s.wijzigingen[0], { nr: 'W-001', wbsCode: '000996.1.2.2', status: 'Pijplijn', bedrag: 5468.75 });
});

test('VBG-voorbeeld: één regel per activiteit; Σbac gelijk aan het projecttotaal van berekenStand; codes bestaan', () => {
  const p = vbg();
  const s = maakSamenvatting(p, null, { nu: NU });
  const acts = p.elementen.filter((e) => e.niveau === 4);
  assert.equal(s.perWbs.length, acts.length);
  const stand = berekenStand(p, p.meta.peilperiode);
  const totaal = stand.elementen[p.elementen.find((e) => e.niveau === 1).id];
  const som = (k) => s.perWbs.reduce((t, r) => t + r[k], 0);
  assert.ok(Math.abs(som('bac') - totaal.bac) < 0.005, `${som('bac')} ≠ ${totaal.bac}`);
  assert.ok(Math.abs(som('ac') - totaal.ac) < 0.005);
  assert.ok(Math.abs(som('ev') - totaal.ev) < 0.005);
  const codes = new Set(p.elementen.map((e) => e.code));
  for (const r of s.perWbs) assert.ok(codes.has(r.wbsCode), r.wbsCode);
  const r = s.perWbs.find((x) => x.wbsCode === '000996.1.2.2');
  const a = acts.find((e) => e.code === '000996.1.2.2');
  assert.deepEqual(r, { wbsCode: a.code, bac: stand.activiteiten[a.id].bac, ac: stand.activiteiten[a.id].ac, ev: stand.activiteiten[a.id].ev });
});

test('wijziging zonder activiteit krijgt wbsCode null; bedrag altijd een getal', () => {
  const p = vbg();
  p.wijzigingen.push({ id: 'w9', nr: 'W-009', datum: null, activiteitCode: '', omschrijving: '<b>x</b>', soort: '', status: 'Goedgekeurd', bedrag: '', opmerking: '' });
  const s = maakSamenvatting(p, null, { nu: NU });
  assert.deepEqual(s.wijzigingen.at(-1), { nr: 'W-009', wbsCode: null, status: 'Goedgekeurd', bedrag: 0 });
});

test('leeg project uit een scope: perWbs met nullen, geen wijzigingen, geen NaN', () => {
  const p = projectUitScope(SCOPE, '2026-12-08');
  const s = maakSamenvatting(p, null, { nu: NU });
  assert.equal(s.perWbs.length, SCOPE.elementen.filter((e) => e.niveau === 4).length);
  assert.ok(s.perWbs.every((r) => r.bac === 0 && r.ac === 0 && r.ev === 0));
  assert.deepEqual(s.wijzigingen, []);
});

test('projectUitScope: elementen, ids en projectId uit de scope; startdatum uit de scope of de gegeven datum', () => {
  const p = projectUitScope(SCOPE, '2026-12-08');
  assert.equal(p.meta.projectId, SCOPE.projectId);
  assert.equal(p.meta.projectnummer, '000996');
  assert.equal(p.meta.startdatum, '2026-12-08');
  assert.deepEqual(p.elementen.map((e) => e.id), SCOPE.elementen.map((e) => e.id));
  assert.equal(p.scopeBron.bestandsnaam, PORTAAL_BRON);
  const q = projectUitScope({ ...SCOPE, project: { ...SCOPE.project, start: '2026-02-02' } }, '2026-12-08');
  assert.equal(q.meta.startdatum, '2026-02-02');
  parseProject(JSON.stringify(q)); // geldig projectbestand
});

test('koppelScope: bij elke start opnieuw koppelen geeft geen dubbele elementen en maakt de scope alleen-lezen', () => {
  const p = vbg();
  const r1 = koppelScope(p, SCOPE, '2026-12-08');
  assert.equal(r1.toegevoegd, 0);
  koppelScope(p, SCOPE, '2026-12-09');
  assert.equal(p.elementen.length, 34);
  assert.equal(new Set(p.elementen.map((e) => e.code)).size, 34);
  assert.deepEqual(p.scopeBron, { bestandsnaam: PORTAAL_BRON, gekoppeldOp: '2026-12-09', verdwenen: [] });
});

test('koppelScope na een werkboekimport (ander projectId, zelfde projectnummer): neemt het projectId van het portaal over', () => {
  const { project: p } = laadVbg();
  assert.notEqual(p.meta.projectId, SCOPE.projectId);
  const scope = { ...SCOPE, elementen: [...SCOPE.elementen, { id: 'nieuw-1', niveau: 4, code: '000996.1.2.9', naam: 'Uit het portaal', ouder: SCOPE.elementen.find((e) => e.code === '000996.1.2').id, fase: 'VO', afasActiviteit: '' }] };
  const r = koppelScope(p, scope, '2026-12-08');
  assert.equal(p.meta.projectId, SCOPE.projectId);
  assert.equal(r.toegevoegd, 1);
  assert.equal(p.elementen.length, 35);
  assert.equal(new Set(p.elementen.map((e) => e.code)).size, 35);
  // nogmaals: niets dubbel
  koppelScope(p, scope, '2026-12-08');
  assert.equal(p.elementen.length, 35);
});

test('koppelScope weigert een project met een ander projectnummer', () => {
  const p = vbg();
  p.meta.projectId = 'ander';
  p.meta.projectnummer = '000123';
  assert.throws(() => koppelScope(p, SCOPE, '2026-12-08'), /ander project/);
});

test('elementenBinnenFilter: het element met de code en alles eronder; niets erboven of ernaast', () => {
  const p = vbg();
  const ids = elementenBinnenFilter(p, new Set(['000996.1.2']));
  const codes = p.elementen.filter((e) => ids.has(e.id)).map((e) => e.code);
  assert.ok(codes.includes('000996.1.2'));
  assert.ok(codes.includes('000996.1.2.2'));
  assert.ok(codes.length > 2);
  for (const c of codes) assert.ok(c === '000996.1.2' || c.startsWith('000996.1.2.'), c);
  assert.equal(elementenBinnenFilter(p, new Set()).size, 0);
  // geen verwarring tussen 000996.1.2 en 000996.1.20
  assert.equal(elementenBinnenFilter({ elementen: [{ id: 'x', code: '000996.1.20' }] }, new Set(['000996.1.2'])).size, 0);
});

test('exporteerScope van een gekoppeld project blijft de scope van het portaal', () => {
  const p = projectUitScope(SCOPE, '2026-12-08');
  assert.deepEqual(exporteerScope(p, 'x').elementen.map((e) => e.code), SCOPE.elementen.map((e) => e.code));
});

test('rekenfout: geen samenvatting (null) in plaats van nullen', () => {
  const p = vbg();
  p.meta.peilperiode = 999; // buiten de periodetabel: berekenStand faalt
  assert.equal(maakSamenvatting(p, null, { nu: NU }), null);
});

test('bewaarInPortaal: appstaat altijd; samenvatting alleen als die te berekenen is', async () => {
  const log = [];
  const portaal = { bewaarAppStaat: async (t) => log.push(['staat', t.length > 0]), bewaarSamenvatting: async (s) => log.push(['sam', s.app]) };
  assert.equal(await bewaarInPortaal(portaal, vbg()), true);
  assert.deepEqual(log, [['staat', true], ['sam', 'kosten']]);
  log.length = 0;
  const kapot = vbg();
  kapot.meta.peilperiode = 999;
  assert.equal(await bewaarInPortaal(portaal, kapot), false);
  assert.deepEqual(log, [['staat', true]]);
});

test('waaromNietKoppelbaar: ander projectnummer geweigerd, zelfde nummer (ander projectId) en eigen project toegestaan', () => {
  assert.equal(waaromNietKoppelbaar(vbg(), SCOPE), null);
  const { project: w } = laadVbg();
  assert.equal(waaromNietKoppelbaar(w, SCOPE), null);
  const ander = vbg();
  ander.meta.projectId = 'x';
  ander.meta.projectnummer = '000123';
  assert.match(waaromNietKoppelbaar(ander, SCOPE), /000123.*000996/);
});
