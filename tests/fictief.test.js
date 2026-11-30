import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laadVbg } from './helpers.js';
import { fictieveInzet, PROFIELEN } from '../tools/fictieve-inzet.mjs';
import { stafPlanning } from '../src/core/staf.js';

test('fictieve inzet: elke medewerker een profiel (volledig, periodiek of incidenteel)', () => {
  const { project: p } = laadVbg();
  fictieveInzet(p);
  for (const s of p.staf) assert.ok(PROFIELEN[s.naam], `${s.naam} heeft een profiel`);
  const fte = (naam, wk) => p.staf.find((s) => s.naam === naam).inzet[wk] || 0;
  assert.equal(fte('Lars de Vries', 10), 1, 'volledig');
  assert.equal(fte('Sharon Veldman', 20), 0.8, 'volledig');
  assert.equal(fte('Kevin Mikkers', 20), 0.2, 'periodiek');
  assert.equal(fte('Davy Bijleveld', 10), 1, 'bestaande inzet blijft');
  assert.equal(fte('Davy Bijleveld', 30), 0.4, 'aanvulling na de bestaande inzet');
  const incidenteel = p.staf.filter((s) => PROFIELEN[s.naam].soort === 'incidenteel');
  for (const s of incidenteel) assert.ok(Object.keys(s.inzet).length <= 8, `${s.naam} hooguit enkele weken`);
  const uren = p.staf.reduce((x, s) => x + stafPlanning(p, s).uren, 0);
  assert.ok(uren > 3000 && uren < 6000, `totaal gepland ${uren} uur ligt in de orde van de werkelijk geschreven uren`);
});
