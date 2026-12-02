import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const cel = (code, k) => page.locator(`#an-mutaties tbody tr[data-code="${code}"] td[data-k=${k}]`).textContent().then((s) => s.trim());
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('Analyse: planning en het vak EV/AC per periode naast elkaar', async () => {
  await tab(page, 'analyse');
  const [a, b] = await page.$$eval('.an-top > .kaart', (k) => k.map((x) => x.getBoundingClientRect()));
  assert.ok(Math.abs(a.top - b.top) < 2 && b.left > a.right - 1, 'naast elkaar');
  assert.ok(a.width < 900, 'planning is kleiner dan de volle breedte');
});

test('peilperiode 12: toename EV per activiteit in euro en % van het budget, met signaal', async () => {
  assert.match(await page.textContent('#an-mutatiekaart h3'), /periode 11 → 12/);
  assert.equal(await cel('1.3.3', 'dEv'), '€ 8.514');
  assert.equal(await cel('1.3.3', 'pEv'), '40,0%');
  assert.equal(await cel('1.3.3', 'dAc'), '€ 0');
  assert.equal(await page.getAttribute('#an-mutaties tr[data-code="1.3.3"] td[data-k=signaal]', 'data-signaal'), 'rood');
  assert.equal(await page.getAttribute('#an-mutaties tr[data-code="1.3.2"] td[data-k=signaal]', 'data-signaal'), 'oranje', 'precies 5 procentpunt = oranje');
  assert.equal(await page.getAttribute('#an-mutaties tr[data-code="2.1.1"] td[data-k=signaal]', 'data-signaal'), 'oranje');
  assert.equal(await page.locator('#an-mutaties tr[data-code="1.3.3"] svg.sig-meter line.naald').count(), 1);
});

test('peilperiode 11: toename AC (gelijk aan het bonverzoek van periode 11) en groen onder 5 procentpunt', async () => {
  await page.selectOption('#peilperiode', '11');
  await tab(page, 'analyse');
  assert.equal(await cel('totaal', 'dAc'), '€ 33.674');
  assert.equal(await cel('1.3.2', 'verschil'), '+3,7');
  assert.equal(await page.getAttribute('#an-mutaties tr[data-code="1.3.2"] td[data-k=signaal]', 'data-signaal'), 'groen');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
