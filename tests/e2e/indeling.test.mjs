import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('hoofdtabbladen met Registraties en Inzichten', async () => {
  const tabs = await page.$$eval('.tab', (t) => t.map((x) => x.dataset.tab));
  assert.deepEqual(tabs, ['project', 'scope', 'begroting', 'ontwerpbudget', 'registraties', 'facturatie', 'overzicht', 'dashboard', 'inzichten', 'controles']);
  assert.deepEqual(await page.$$eval('#view-registraties .subtab', (t) => t.map((x) => x.dataset.sub)), ['uren', 'voortgang', 'wijzigingen']);
  assert.deepEqual(await page.$$eval('#view-inzichten .subtab', (t) => t.map((x) => x.dataset.sub)), ['budgetbesteding', 'capaciteit', 'termijnen', 'analyse']);
});

test('Registraties opent met Uren; Inzichten met Budgetbesteding', async () => {
  await page.click('.tab[data-tab=registraties]');
  assert.equal(await page.locator('#uren').isVisible(), true);
  await page.click('.tab[data-tab=inzichten]');
  assert.equal(await page.locator('#obb-fase').isVisible(), true);
});

test('doorklikken vanuit Controles opent de juiste subtab', async () => {
  await page.click('.tab[data-tab=controles]');
  await page.click('.controle[data-nr="4"] .kop-c');
  await page.click('.controle[data-nr="4"] .item >> nth=0');
  assert.equal(await page.getAttribute('.tab.on', 'data-tab'), 'registraties');
  assert.equal(await page.getAttribute('#view-registraties .subtab.on', 'data-sub'), 'uren');
  await page.click('.tab[data-tab=controles]');
  await page.click('.controle[data-nr="8"] .kop-c');
  await page.click('.controle[data-nr="8"] .item >> nth=0');
  assert.equal(await page.getAttribute('#view-registraties .subtab.on', 'data-sub'), 'voortgang');
  assert.equal(await page.locator('#voortgang td.sel').count(), 1);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
