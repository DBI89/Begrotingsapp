import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); });
after(async () => browser?.close());

test('nieuw project via de dialoog', async () => {
  await page.click('[data-action=new]');
  await page.fill('dialog input[name=projectnummer]', '001234');
  await page.fill('dialog input[name=naam]', 'Testproject');
  await page.fill('dialog input[name=startdatum]', '05-01-2026');
  await page.click('dialog .d-foot button.primary');
  assert.match(await page.textContent('#project-name'), /Testproject · 001234/);
  assert.equal(await stand(page, 'p.meta.startdatum'), '2026-01-05');
});

test('VBG-werkboek importeren: peilperiode 12 open, periodes 1–11 afgesloten', async () => {
  await importeerVbg(page);
  assert.match(await page.textContent('#project-name'), /Van Boekel - Gemalen · 000996/);
  assert.equal(await page.inputValue('#peilperiode'), '12');
  assert.equal((await page.textContent('#peil .pill')).trim(), 'open');
  assert.equal(await stand(page, 'p.periodestanden.length'), 11);
});

test('peilperiode op een afgesloten periode toont Heropenen', async () => {
  await page.selectOption('#peilperiode', '11');
  assert.equal((await page.textContent('#peil .pill')).trim(), 'afgesloten');
  assert.equal(await page.locator('#peil button[data-peil=heropenen]').count(), 1);
  await page.selectOption('#peilperiode', '12');
  assert.equal(await page.locator('#peil button[data-peil=afsluiten]').count(), 1);
});

test('periode 12 afsluiten en ongedaan maken', async () => {
  await page.click('#peil button[data-peil=afsluiten]');
  await page.click('dialog .d-foot button.primary');
  assert.equal((await page.textContent('#peil .pill')).trim(), 'afgesloten');
  assert.equal(await stand(page, 'p.periodestanden.at(-1).door'), 'Test Gebruiker');
  await page.keyboard.press('Control+z');
  assert.equal((await page.textContent('#peil .pill')).trim(), 'open');
});

test('heropenen vraagt een reden', async () => {
  await page.selectOption('#peilperiode', '11');
  await page.click('#peil button[data-peil=heropenen]');
  await page.click('dialog .d-foot button.primary');
  assert.equal(await page.locator('dialog[open]').count(), 1, 'zonder reden blijft de dialoog open');
  await page.fill('dialog textarea[name=reden]', 'AFAS-correctie');
  await page.click('dialog .d-foot button.primary');
  assert.equal((await page.textContent('#peil .pill')).trim(), 'open');
  assert.equal(await stand(page, 'p.meta.heropeningen[0].reden'), 'AFAS-correctie');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
