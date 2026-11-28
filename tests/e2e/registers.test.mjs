import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const totaal = (k) => stand(page, `s.stand().elementen[p.elementen[0].id].${k}`);

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
});
after(async () => browser?.close());

test('wijzigingen: nieuwe wijziging krijgt het volgende nummer', async () => {
  await tab(page, 'wijzigingen');
  assert.equal(await page.locator('#wijzigingen tbody tr').count(), 8);
  await page.click('#view-wijzigingen [data-register=nieuw]');
  assert.equal(await stand(page, 'p.wijzigingen.at(-1).nr'), 'W-009');
});

test('status Afgewezen haalt de wijziging uit het gecorrigeerd budget', async () => {
  const voor = await totaal('gecorrigeerd');
  const rij = page.locator('#wijzigingen tbody tr').filter({ has: page.locator('td[data-k=nr]:text-is("W-005")') });
  await rij.locator('td[data-k=status]').click();
  await page.keyboard.press('Enter');
  await page.selectOption('#wijzigingen td.editing select', 'Afgewezen');
  const na = await totaal('gecorrigeerd');
  assert.ok(Math.abs(voor - na - 27023.25) < 0.01, `${voor} → ${na}`);
});

test('facturatie: nieuwe factuur met afboeking verlaagt de prognose einde werk', async () => {
  await tab(page, 'facturatie');
  const voor = await totaal('pew');
  await page.click('#view-facturatie [data-register=nieuw]');
  const n = await page.locator('#facturatie tbody tr').count();
  const laatste = page.locator('#facturatie tbody tr').nth(n - 1);
  await laatste.locator('td[data-k=activiteit]').click();
  await page.keyboard.press('Enter');
  await page.selectOption('#facturatie td.editing select', { label: '1.3.3 Opstellen UO gemaal Zwetterpolder' });
  await laatste.locator('td[data-k=gefactureerd]').click();
  await page.keyboard.type('900');
  await page.keyboard.press('Tab');
  await page.keyboard.type('1000');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.selectOption('#facturatie td.editing select', 'Ja');
  const na = await totaal('pew');
  assert.ok(Math.abs(voor - na - 100) < 0.01, `${voor} → ${na}`);
  assert.match(await laatste.locator('td[data-k=verschil]').textContent(), /−€ 100/);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
