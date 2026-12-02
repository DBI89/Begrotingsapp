import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
const sub = (naam) => page.click(`#view-begroting .subtab[data-sub=${naam}]`);
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); await tab(page, 'begroting'); });
after(async () => browser?.close());

test('Begroting heeft subtabbladen; activiteit is de eerste en staat open; Staf is geen hoofdtab meer', async () => {
  const subs = await page.$$eval('#view-begroting .subtab', (t) => t.map((x) => x.dataset.sub));
  assert.deepEqual(subs, ['activiteit', 'product', 'staf', 'samenvatting', 'versies']);
  assert.match(await page.getAttribute('#view-begroting .subtab.on', 'data-sub'), /activiteit/);
  assert.equal(await page.locator('#begroting').isVisible(), true);
  assert.equal(await page.locator('.tab[data-tab=staf]').count(), 0);
});

test('productbegroting: 8 documenten, budget en berekende kolommen', async () => {
  await sub('product');
  assert.equal(await page.locator('#producten tbody tr').count(), 8);
  const r = page.locator('#producten tbody tr').first();
  assert.equal((await r.locator('td[data-k=budget]').textContent()).trim(), '€ 3.499');
  assert.equal((await r.locator('td[data-k=urenOpsteller]').textContent()).trim(), '24,0');
  assert.match(await page.textContent('#view-begroting .sub-product .kop'), /€ 3\.499/);
});

test('product toevoegen en invullen herberekent het budget', async () => {
  await page.click('[data-product=nieuw]');
  await page.keyboard.type('DO Wapeningstekening');
  await page.keyboard.press('Enter');
  const rij = page.locator('#producten tbody tr').last();
  await rij.locator('td[data-k=aantal]').click();
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await rij.locator('td[data-k=functieOpsteller]').click();
  await page.selectOption('#producten td.editing select', { label: 'Project ingenieur' });
  await rij.locator('td[data-k=fteOpsteller]').click();
  await page.keyboard.type('1');
  await page.keyboard.press('Enter');
  assert.equal((await rij.locator('td[data-k=budget]').textContent()).trim(), '€ 3.520'); // 4 × 10 × 1 × € 88
  assert.equal(await stand(page, 'p.producten.length'), 9);
});

test('staf als subtab', async () => {
  await sub('staf');
  assert.equal(await page.locator('#staf tbody tr').count(), 13);
});

test('vergelijking: per categorie de drie begrotingen naast elkaar', async () => {
  await sub('samenvatting');
  const mg = page.locator('#vgl-vakgebied tbody tr').filter({ hasText: 'Management/Coördinatie' });
  assert.equal((await mg.locator('td.activiteit').textContent()).trim(), '€ 77.469');
  assert.equal((await mg.locator('td.staf').textContent()).trim(), '€ 142.800');
  assert.equal((await mg.locator('td.verschilStaf').textContent()).trim(), '€ 65.331');
  const ids = await page.$$eval('#view-begroting .sub-samenvatting .vgl-blok table', (t) => t.map((x) => x.id));
  assert.deepEqual(ids, ['vgl-fase', 'vgl-werkpakket', 'vgl-vakgebied', 'vgl-specialisme']);
  assert.equal((await page.locator('#vgl-fase tbody tr').filter({ hasText: 'Voorlopig ontwerp' }).locator('td.staf').textContent()).trim(), '–');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
