import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const rij = (kort) => page.locator('#begroting tbody tr').filter({ has: page.locator(`td[data-k=code]:text-is("${kort}")`) });
const cel = (kort, k) => rij(kort).locator(`td[data-k=${k}]`);

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'begroting');
});
after(async () => browser?.close());

test('projectregel en kop tonen het totaal budget', async () => {
  assert.equal((await cel('000996', 'budget').textContent()).trim(), '€ 390.787');
  assert.match(await page.textContent('#view-begroting .kop'), /€ 390\.787/);
  assert.equal(await page.locator('#begroting tbody tr').count(), 34 + 123);
});

test('uren van een begrotingsregel wijzigen herberekent regel en totalen', async () => {
  await cel('1.2.1.1', 'uren').click();
  await page.keyboard.type('200');
  await page.keyboard.press('Enter');
  assert.equal((await cel('1.2.1.1', 'budget').textContent()).trim(), '€ 23.020');
  assert.equal((await cel('000996', 'budget').textContent()).trim(), '€ 402.297');
  assert.equal((await cel('1.2.1', 'budget').textContent()).trim(), '€ 41.150');
});

test('+ Begrotingsregel onder een activiteit en plakken in uren en Functie 01', async () => {
  await cel('1.2.1', 'naam').click();
  await page.click('[data-begroting=regel]');
  assert.equal(await cel('1.2.1.5', 'code').count(), 1);
  await cel('1.2.1.5', 'uren').click();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '2\t1\n');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  });
  assert.equal((await cel('1.2.1.5', 'budget').textContent()).trim(), '€ 108');
  assert.equal(await stand(page, "p.begrotingsregels.find((r) => r.code === '000996.1.2.1.5').fase"), 'VO');
});

test('vakgebied kiezen uit de lijst', async () => {
  await cel('1.2.1.5', 'vakgebied').click();
  await page.keyboard.press('Enter');
  await page.selectOption('#begroting td.editing select', 'Betonwerk');
  assert.equal(await stand(page, "p.begrotingsregels.find((r) => r.code === '000996.1.2.1.5').vakgebied"), 'Betonwerk');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
