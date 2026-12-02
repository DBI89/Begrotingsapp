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

test('alleen afgesloten periodes te kiezen; standaard de laatst afgesloten (10 → 11)', async () => {
  const opties = await page.$$eval('#an-mutperiode option', (o) => o.map((x) => x.value));
  assert.deepEqual(opties, ['11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1'], 'open peilperiode 12 staat er niet bij');
  assert.equal(await cel('totaal', 'dAc'), '€ 33.674', 'gelijk aan het bonverzoek van periode 11');
  assert.equal(await cel('1.3.2', 'verschil'), '+3,7');
  assert.equal(await page.getAttribute('#an-mutaties tr[data-code="1.3.2"] td[data-k=signaal]', 'data-signaal'), 'groen');
  assert.equal(await page.getAttribute('#an-mutaties tr[data-code="1.3.3"] td[data-k=signaal]', 'data-signaal'), 'rood');
});

test('wisselen van periode; meer verdiend dan uitgegeven is groen', async () => {
  const waarden = [];
  for (const nr of ['10', '9', '8', '7']) {
    await page.selectOption('#an-mutperiode', nr);
    const rijen = await page.$$eval('#an-mutaties tbody tr[data-code]:not([data-code=totaal])', (t) => t.map((x) => ({
      v: x.querySelector('td[data-k=verschil]').textContent, s: x.querySelector('td[data-k=signaal]').dataset.signaal })));
    waarden.push(...rijen);
  }
  assert.ok(waarden.some((x) => x.v.startsWith('−')), 'er is een periode met meer verdiend dan uitgegeven');
  for (const x of waarden.filter((y) => y.v.startsWith('−'))) assert.equal(x.s, 'groen', x.v);
});

test('na heropenen van periode 11 is die niet meer te kiezen', async () => {
  await page.evaluate(() => window.__begrotingsapp.store.mutate('x', (p) => { p.periodestanden.pop(); }));
  const opties = await page.$$eval('#an-mutperiode option', (o) => o.map((x) => x.value));
  assert.equal(opties[0], '10');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
