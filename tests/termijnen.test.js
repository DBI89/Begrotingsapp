import { test } from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { laadVbg } from './helpers.js';
import { termijnen, GROOTHEDEN } from '../src/core/termijnen.js';

const WB = XLSX.readFile(new URL('./fixtures/VBG-Kostenvoortgang_v2.2.xlsx', import.meta.url).pathname);

/** Cumulatieve waarden per activiteit (Lv.3) uit een Termijn-blad: { '1.1.1': [P1..P26] }. */
function blad(naam) {
  const rows = XLSX.utils.sheet_to_json(WB.Sheets[naam], { header: 1, range: 8, defval: null });
  const uit = {};
  for (const r of rows) if (r[1] === 'Lv.3') uit[String(r[0]).replace(/^C\./, '')] = r.slice(6, 32).map(Number);
  return uit;
}

for (const g of GROOTHEDEN) {
  test(`${g.blad}: cumulatief per activiteit gelijk aan het werkboek`, () => {
    const { project: p } = laadVbg();
    const t = termijnen(p, { grootheid: g.key, cumulatief: true });
    const wb = blad(g.blad);
    const tot = g.key === 'pv' ? 26 : p.meta.peilperiode;
    assert.equal(t.rijen.length, Object.keys(wb).length);
    for (const r of t.rijen) {
      for (let i = 0; i < tot; i++) {
        assert.ok(Math.abs(r.waarden[i] - wb[r.code][i]) < 0.01, `${g.blad} ${r.code} P${i + 1}: ${r.waarden[i]} ≠ ${wb[r.code][i]}`);
      }
      if (g.key !== 'pv') assert.equal(r.waarden[tot], null, 'na de peilperiode nog geen gegevens');
    }
  });
}

test('per periode = verschil van cumulatief; eerste en laatste periode zoals Termijnen per periode', () => {
  const { project: p } = laadVbg();
  const per = termijnen(p, { grootheid: 'pv' });
  const r = per.rijen.find((x) => x.code === '1.1.1');
  assert.ok(Math.abs(r.waarden[1] - 4559.4) < 0.01);
  assert.ok(Math.abs(r.waarden[2] - 7509.6) < 0.01);
  assert.deepEqual([r.eerste, r.laatste], [2, 6]);
  const r2 = per.rijen.find((x) => x.code === '1.2.1');
  assert.deepEqual([r2.eerste, r2.laatste], [1, 3]);
  const som = per.totaal.waarden.reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(som - 319911.75) < 0.01, 'totaal PV over 26 periodes');
  assert.ok(Math.abs(per.totaal.totaal - 319911.75) < 0.01);
});

test('totalen bij de peilperiode: AC, EV en gefactureerd gelijk aan de stand', () => {
  const { project: p } = laadVbg();
  const ac = termijnen(p, { grootheid: 'ac', cumulatief: true });
  assert.ok(Math.abs(ac.totaal.totaal - 385099.125) < 0.01);
  const ev = termijnen(p, { grootheid: 'ev', cumulatief: true });
  assert.ok(Math.abs(ev.totaal.totaal - 307901.3815) < 0.01);
});

test('niveau werkpakket telt de activiteiten op', () => {
  const { project: p } = laadVbg();
  const act = termijnen(p, { grootheid: 'ac', cumulatief: true });
  const wp = termijnen(p, { grootheid: 'ac', niveau: 3, cumulatief: true });
  const r = wp.rijen.find((x) => x.code === '1.2');
  const som = act.rijen.filter((x) => x.code.startsWith('1.2.')).reduce((s, x) => s + x.waarden[11], 0);
  assert.ok(Math.abs(r.waarden[11] - som) < 0.01);
  assert.ok(wp.rijen.every((x) => x.code.split('.').length === 2));
});
