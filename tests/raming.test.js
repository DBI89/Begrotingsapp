import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg, bijna } from './helpers.js';
import { doorreken, invoerRaming, importeerBandbreedtes, pertInverse, samenvatting, laatsteDoorrekening, zorgRaming, tachtigProcentGroep, RamingError } from '../src/core/raming.js';
import { activiteiten } from '../src/core/model.js';
import { berekenStand } from '../src/core/voortgang.js';

const metSpreiding = (p, laag = -0.1, hoog = 0.3) => { zorgRaming(p); for (const f of ['FO', 'SO', 'VO', 'DO', 'UO', 'SE', 'AB']) p.raming.spreiding[f] = { laag, hoog }; return p; };

test('samenvatting: beoogd budget + onvoorzien + risico (percentage van beoogd)', () => {
  const { project: p } = laadVbg();
  zorgRaming(p);
  p.raming.onvoorzien = 10000;
  p.raming.risicoPct = 0.05;
  const s = samenvatting(p);
  bijna(Math.round(s.beoogd), 390787, 'beoogd');
  bijna(s.risico, s.beoogd * 0.05);
  bijna(s.totaal, s.beoogd + 10000 + s.beoogd * 0.05);
});

test('PERT-inverse: grenzen, mediaan en vaste waarde', () => {
  const f = pertInverse(80, 100, 160);
  bijna(f(0), 80); bijna(f(1), 160);
  assert.ok(f(0.5) > 100 && f(0.5) < 120, 'rechtsscheef: mediaan boven de modus');
  assert.equal(pertInverse(100, 100, 100)(0.3), 100);
});

test('acceptatie 1: zonder spreiding P15 = P50 = P85 = BAC en reserve 0', () => {
  const { project: p } = laadVbg();
  const d = doorreken(p, { trekkingen: 500, seed: 3 });
  for (const k of ['p15', 'p50', 'p85', 'pz']) bijna(d[k], d.bac, k);
  assert.equal(d.reserve, 0);
  assert.equal(d.aantalMetSpreiding, 0);
});

test('acceptatie 2 en 3: volgorde P15 ≤ P50 ≤ P85 en reproduceerbaar met dezelfde seed', () => {
  const p = metSpreiding(laadVbg().project);
  const a = doorreken(p, { trekkingen: 4000, seed: 42 });
  const b = doorreken(p, { trekkingen: 4000, seed: 42 });
  assert.ok(a.p15 <= a.p50 && a.p50 <= a.p85);
  assert.deepEqual([a.p15, a.p50, a.p85, a.reserve], [b.p15, b.p50, b.p85, b.reserve]);
  const c = doorreken(p, { trekkingen: 4000, seed: 43 });
  assert.notEqual(a.p50, c.p50);
  assert.ok(a.reserve > 0 && a.pz === a.p85);
  bijna(a.top5.reduce((s, x) => s + x.bijdrage, 0) <= 1.0001 ? 1 : 0, 1);
});

test('acceptatie 4: met ρ = 0,5 een bredere band dan met ρ = 0', () => {
  const p = metSpreiding(laadVbg().project);
  const met = doorreken(p, { trekkingen: 6000, seed: 7, rho: 0.5 });
  const zonder = doorreken(p, { trekkingen: 6000, seed: 7, rho: 0 });
  assert.ok(met.p85 - met.p15 > zonder.p85 - zonder.p15);
});

test('acceptatie 7: BAC, EV, CPI en prognose einde werk onaangetast door L/U', () => {
  const p = laadVbg().project;
  const voor = berekenStand(p).elementen[p.elementen[0].id];
  metSpreiding(p);
  activiteiten(p)[0].bandbreedte = { laag: 20000, hoog: 60000, bron: 'handmatig' };
  p.raming.doorrekeningen.push(doorreken(p, { trekkingen: 300, seed: 1 }));
  const g = berekenStand(p).elementen[p.elementen[0].id];
  for (const k of ['bac', 'ev', 'ac', 'cpi', 'pew']) assert.equal(g[k], voor[k], k);
  assert.equal(Math.round(g.bac), 390787); assert.equal(Math.round(g.pew), 454737);
  assert.equal(Math.round(g.cpi * 100) / 100, 0.8);
});

test('eigen L/U gaat voor de fasespreiding; L > T wordt geweigerd', () => {
  const p = metSpreiding(laadVbg().project);
  const a = activiteiten(p)[0];
  a.bandbreedte = { laag: 30000, hoog: 40000, bron: 'handmatig' };
  const x = invoerRaming(p).find((r) => r.id === a.id);
  assert.deepEqual([x.L, x.U, x.bron], [30000, 40000, 'handmatig']);
  a.bandbreedte = { laag: 40000, hoog: 50000 };
  assert.throws(() => doorreken(p, { trekkingen: 200 }), RamingError);
});

test('import: euro of percentage, korte, volledige of werkboekcode; onbekend en ongeldig gemeld', () => {
  const { project: p } = laadVbg();
  const v = importeerBandbreedtes(p, [
    { code: 'C.1.1.1', laag: 28000, hoog: 45000 },
    { code: '000996.1.2.1', laag: '-10%', hoog: '+25%' },
    { code: '9.9.9', laag: 1, hoog: 2 },
    { code: '1.2.2', laag: 99999999, hoog: 1 },
  ], { datum: '2026-11-30', bestand: 'kengetallen.xlsx' });
  assert.deepEqual([v.bijgewerkt, v.onbekend, v.ongeldig], [2, ['9.9.9'], ['1.2.2']]);
  const r = invoerRaming(p).find((x) => x.code === '1.2.1');
  bijna(r.L, r.T * 0.9); bijna(r.U, r.T * 1.25);
  assert.equal(r.bron, 'import');
});

test('laatste doorrekening verouderd na wijziging van een bandbreedte; 80%-groep', () => {
  const p = metSpreiding(laadVbg().project);
  p.raming.doorrekeningen.push(doorreken(p, { trekkingen: 200, seed: 5 }));
  assert.equal(laatsteDoorrekening(p).verouderd, false);
  activiteiten(p)[1].bandbreedte = { laag: 20000, hoog: 40000 };
  assert.equal(laatsteDoorrekening(p).verouderd, true);
  const groep = tachtigProcentGroep(invoerRaming(p));
  const inv = invoerRaming(p);
  const som = inv.filter((x) => groep.has(x.id)).reduce((s, x) => s + x.T, 0);
  assert.ok(som >= 0.8 * inv.reduce((s, x) => s + x.T, 0));
});
