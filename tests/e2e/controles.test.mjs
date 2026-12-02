import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('ontwerpbudget: vier tabellen met volledige lijsten en totalen', async () => {
  await tab(page, 'ontwerpbudget');
  assert.equal((await page.textContent('#ob-vakgebied tr.totaal td.budget')).trim(), '€ 276.866');
  assert.equal((await page.locator('#ob-vakgebied tr:has-text("Betonwerk") td.budget').textContent()).trim(), '€ 136.877');
  assert.equal(await page.locator('#ob-vakgebied tbody tr:not(.totaal)').count(), 16);
  assert.equal(await page.locator('#ob-fase tbody tr:not(.totaal)').count(), 7);
  assert.equal((await page.textContent('#ob-fase tr.totaal td.budget')).trim(), '€ 390.787');
  assert.equal(await page.locator('#ob-werkpakket tbody tr:not(.totaal)').count(), 10);
});

test('tabblad Controles toont het aantal controles met actie', async () => {
  assert.match(await page.textContent('.tab[data-tab=controles]'), /Controles \(\d+\)/);
});

test('controle 4: doorklikken naar de urenregel, filter springt op Alle', async () => {
  await tab(page, 'uren');
  await page.selectOption('#uren-filter', 'zonder');
  await tab(page, 'controles');
  await page.click('.controle[data-nr="4"] .kop-c');
  assert.equal(await page.locator('.controle[data-nr="4"] .item').count(), 2);
  await page.click('.controle[data-nr="4"] .item >> nth=0');
  assert.equal(await page.getAttribute('.tab.on', 'data-tab'), 'administratie');
  assert.equal(await page.getAttribute('#view-administratie .subtab.on', 'data-sub'), 'uren');
  assert.equal(await page.inputValue('#uren-filter'), 'alle');
  const verwacht = await stand(page, `(() => { const k = new Set(p.elementen.filter((e) => e.niveau === 4).map((e) => (e.afasActiviteit || '').trim().toLowerCase()).filter(Boolean)); const r = p.uren.regels.find((x) => !k.has(String(x.werkpakket).trim().toLowerCase())); return r.datum.split('-').reverse().join('-'); })()`);
  const rij = page.locator('#uren td.sel').locator('xpath=..');
  assert.equal((await rij.locator('td[data-k=datum]').textContent()).trim(), verwacht);
});

test('controle 1: doorklikken opent de activiteit in het overzicht', async () => {
  await tab(page, 'controles');
  await page.click('.controle[data-nr="1"] .kop-c');
  await page.click('.controle[data-nr="1"] .item >> nth=0');
  assert.equal(await page.getAttribute('.tab.on', 'data-tab'), 'overzicht');
  assert.equal(await page.locator('#overzicht tr.detail').count(), 1);
});

test('controle 11: doorklikken naar de wijziging', async () => {
  await tab(page, 'controles');
  await page.click('.controle[data-nr="11"] .kop-c');
  await page.click('.controle[data-nr="11"] .item >> nth=2');
  assert.equal(await page.getAttribute('.tab.on', 'data-tab'), 'administratie');
  assert.equal(await page.getAttribute('#view-administratie .subtab.on', 'data-sub'), 'wijzigingen');
  const rij = page.locator('#wijzigingen td.sel').locator('xpath=..');
  assert.equal((await rij.locator('td[data-k=nr]').textContent()).trim(), 'W-003');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
