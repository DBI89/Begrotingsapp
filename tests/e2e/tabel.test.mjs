import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const cel = (r, k) => page.locator(`#functies tbody tr >> nth=${r}`).locator(`td[data-k=${k}]`);

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'project');
});
after(async () => browser?.close());

test('typen in een getalcel en Enter slaat de waarde op', async () => {
  await cel(13, 'tarief').click();
  await page.keyboard.type('99,5');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, 'p.functies[13].tarief'), 99.5);
  assert.match(await cel(13, 'tarief').textContent(), /99,50/);
});

test('ongeldige invoer geeft een melding en laat de waarde staan', async () => {
  await cel(13, 'tarief').click();
  await page.keyboard.type('abc');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#toast'), /Ongeldige waarde/);
  assert.equal(await stand(page, 'p.functies[13].tarief'), 99.5);
});

test('Escape annuleert, Tab gaat naar rechts, pijltjes verplaatsen', async () => {
  await cel(2, 'naam').click();
  await page.keyboard.type('Weg');
  await page.keyboard.press('Escape');
  assert.match(await stand(page, 'p.functies[2].naam'), /^Jr\. Adviseur/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.type('130');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, 'p.functies[3].tarief'), 130);
});

test('plakken uit Excel vult het blok in één stap; Ctrl+Z herstelt alles', async () => {
  await cel(0, 'tarief').click();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', '100\tX\n110\n');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  });
  assert.deepEqual(await stand(page, '[p.functies[0].tarief, p.functies[1].tarief]'), [100, 110]);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await stand(page, '[p.functies[0].tarief, p.functies[1].tarief]'), [54, 88]);
});

test('niet-bewerkbare kolom wordt niet gewijzigd', async () => {
  await cel(0, 'id').click();
  await page.keyboard.type('x');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, 'p.functies[0].id'), 'Functie 01');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
