import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); await tab(page, 'termijnen'); });
after(async () => browser?.close());
const cel = (code, k) => page.locator(`#termijnen tbody tr[data-code="${code}"] td[data-k=${k}]`).textContent().then((s) => s.trim());

test('Termijnen is een subtab van Inzichten, na Capaciteit', async () => {
  const subs = await page.$$eval('#view-inzichten .subtab', (t) => t.map((x) => x.dataset.sub));
  assert.deepEqual(subs.slice(0, 3), ['budgetbesteding', 'capaciteit', 'termijnen']);
});

test('termijnschema per periode met eerste en laatste periode', async () => {
  assert.equal(await page.locator('#termijnen tbody tr[data-code]').count(), 21, '20 activiteiten + totaal');
  assert.equal(await cel('1.1.1', 'p2'), '4.559');
  assert.equal(await cel('1.1.1', 'eerste'), 'P2');
  assert.equal(await cel('1.1.1', 'laatste'), 'P6');
  assert.equal(await page.locator('#tmgrafiek path.reeks').count(), 1);
});

test('termijnstaat cumulatief: totaal bij de peilperiode, daarna leeg', async () => {
  await page.selectOption('#tm-grootheid', 'ac');
  await page.selectOption('#tm-cumulatief', 'cum');
  assert.equal(await cel('', 'totaal'), '385.099');
  assert.equal(await cel('', 'p12'), '385.099');
  assert.equal(await cel('', 'p13'), '');
});

test('niveau werkpakket', async () => {
  await page.selectOption('#tm-niveau', '3');
  const codes = await page.$$eval('#termijnen tbody tr[data-code]', (t) => t.map((x) => x.dataset.code));
  assert.ok(codes.slice(0, -1).every((c) => c.split('.').length === 2), codes.join());
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
