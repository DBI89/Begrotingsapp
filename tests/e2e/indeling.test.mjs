import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('hoofdtabbladen met Registraties en Inzichten', async () => {
  const tabs = await page.$$eval('.tab', (t) => t.map((x) => x.dataset.tab));
  assert.deepEqual(tabs, ['project', 'begroting', 'ontwerpbudget', 'administratie', 'overzicht', 'dashboard', 'inzichten', 'controles']);
  assert.deepEqual(await page.$$eval('#view-administratie .subtab', (t) => t.map((x) => x.dataset.sub)), ['uren', 'voortgang', 'wijzigingen', 'facturen', 'bonverzoek']);
  assert.equal(await page.textContent('.tab[data-tab=administratie]'), 'Administratie');
  assert.deepEqual(await page.$$eval('#view-inzichten .subtab', (t) => t.map((x) => x.dataset.sub)), ['analyse', 'budgetbesteding', 'capaciteit', 'termijnen']);
  assert.deepEqual(await page.$$eval('#view-begroting .subtab', (t) => t.map((x) => x.dataset.sub)), ['activiteit', 'product', 'staf', 'samenvatting', 'versies']);
});

test('Administratie opent met Uren; Inzichten met Analyse', async () => {
  await page.click('.tab[data-tab=administratie]');
  assert.equal(await page.locator('#uren').isVisible(), true);
  await page.click('.tab[data-tab=inzichten]');
  assert.equal(await page.locator('#an-planning').isVisible(), true);
});

test('Scope via een knop onder Project › Koppelingen; Project blijft gemarkeerd; terug met ← Project', async () => {
  await page.click('.tab[data-tab=project]');
  await page.click('#knop-scope');
  assert.equal(await page.locator('#view-scope').isVisible(), true);
  assert.equal(await page.getAttribute('.tab.on', 'data-tab'), 'project');
  await page.click('#scope-terug');
  assert.equal(await page.locator('#view-project').isVisible(), true);
});

test('Ontwerpbudget toont bovenin de samenvatting van de begroting', async () => {
  await page.evaluate(() => window.__begrotingsapp.store.mutate('x', (p) => { p.raming = { onvoorzien: 10000, risicoPct: 0.05 }; }));
  await page.click('.tab[data-tab=ontwerpbudget]');
  const t = (k) => page.textContent(`#ob-samenvatting [data-k=${k}] .v`);
  assert.equal(await t('beoogd'), '€ 390.787');
  assert.equal(await t('onvoorzien'), '€ 10.000');
  assert.equal(await t('risico'), '€ 19.539');
  assert.equal(await t('totaal'), '€ 420.327');
  await page.click('#ob-naar-samenvatting');
  assert.equal(await page.getAttribute('#view-begroting .subtab.on', 'data-sub'), 'samenvatting');
});

test('doorklikken vanuit Controles opent de juiste subtab', async () => {
  await page.click('.tab[data-tab=controles]');
  await page.click('.controle[data-nr="4"] .kop-c');
  await page.click('.controle[data-nr="4"] .item >> nth=0');
  assert.equal(await page.getAttribute('.tab.on', 'data-tab'), 'administratie');
  assert.equal(await page.getAttribute('#view-administratie .subtab.on', 'data-sub'), 'uren');
  await page.click('.tab[data-tab=controles]');
  await page.click('.controle[data-nr="8"] .kop-c');
  await page.click('.controle[data-nr="8"] .item >> nth=0');
  assert.equal(await page.getAttribute('#view-administratie .subtab.on', 'data-sub'), 'voortgang');
  assert.equal(await page.locator('#voortgang td.sel').count(), 1);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
