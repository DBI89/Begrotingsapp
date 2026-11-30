import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import XLSX from 'xlsx';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
const txt = (sel) => page.locator(sel).textContent().then((s) => s.trim());
const cel = (code, k) => page.locator(`#sv-bandbreedte tbody tr:has(td[data-k=code]:text-is("${code}")) td[data-k=${k}]`);

before(async () => {
  browser = await chromium.launch(); page = await openApp(browser, errors);
  await page.evaluate(() => localStorage.setItem('begrotingsapp:user', 'Test'));
  await importeerVbg(page);
  await tab(page, 'begroting');
  await page.click('#view-begroting .subtab[data-sub=samenvatting]');
});
after(async () => browser?.close());

test('subtab heet Samenvatting begroting; balk met beoogd budget, onvoorzien, risico en totaal', async () => {
  assert.equal(await txt('#view-begroting .subtab[data-sub=samenvatting]'), 'Samenvatting begroting');
  assert.equal(await txt('#sv-balk [data-k=beoogd] .v'), '€ 390.787');
  await page.fill('#sv-onvoorzien', '10.000');
  await page.press('#sv-onvoorzien', 'Tab');
  await page.fill('#sv-risicopct', '5');
  await page.press('#sv-risicopct', 'Tab');
  assert.equal(await txt('#sv-balk [data-k=risicowaarde]'), '€ 19.539');
  assert.equal(await txt('#sv-balk [data-k=totaal] .v'), '€ 420.327');
  assert.equal(await stand(page, 'p.raming.risicoPct'), 0.05);
});

test('zonder bandbreedtes geen doorrekening (geen nullen tonen)', async () => {
  await page.click('#sv-doorreken');
  assert.match(await page.textContent('#toast'), /nog geen bandbreedtes/);
  assert.equal(await page.locator('#sv-uitkomst').count(), 0);
});

test('L en U direct in de cel invullen; L boven T wordt gemeld', async () => {
  await cel('1.1.1', 'L').click();
  await page.keyboard.type('28000');
  await page.keyboard.press('Enter');
  await cel('1.1.1', 'U').click();
  await page.keyboard.type('45000');
  await page.keyboard.press('Enter');
  assert.match(await txt(`#sv-bandbreedte tbody tr:has(td[data-k=code]:text-is("1.1.1")) td[data-k=bron]`), /^handmatig/);
  assert.equal(await stand(page, `p.elementen.find((e) => e.code === '000996.1.1.1').bandbreedte.hoog`), 45000);
  await cel('1.2.1', 'L').click();
  await page.keyboard.type('99999');
  await page.keyboard.press('Enter');
  assert.match(await txt(`#sv-bandbreedte tbody tr:has(td[data-k=code]:text-is("1.2.1")) td[data-k=controle]`), /L hoger dan T/);
  await page.keyboard.press('Control+z');
});

test('L/U importeren uit Excel (euro en procent), daarna in de cel te overschrijven', async () => {
  const pad = join(tmpdir(), `lu-${process.pid}.xlsx`);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Code', 'L %', 'U %'], ['1.2.1', -10, 30], ['C.1.2.2', -0.05, 0.4], ['9.9.9', -10, 10]]), 'Kengetallen');
  XLSX.writeFile(wb, pad);
  const chooser = page.waitForEvent('filechooser');
  await page.click('#sv-import');
  await (await chooser).setFiles(pad);
  await page.waitForSelector('#sv-importverslag');
  assert.match(await page.textContent('#sv-importverslag'), /^2 activiteiten bijgewerkt/);
  assert.match(await page.textContent('dialog[open]'), /9\.9\.9/);
  await page.click('dialog .d-foot button');
  assert.match(await txt(`#sv-bandbreedte tbody tr:has(td[data-k=code]:text-is("1.2.1")) td[data-k=bron]`), /^import/);
  assert.equal(await txt(`#sv-bandbreedte tbody tr:has(td[data-k=code]:text-is("1.2.2")) td[data-k=Up]`), '+40%');
  await cel('1.2.1', 'U').click();
  await page.keyboard.type('40000');
  await page.keyboard.press('Enter');
  assert.match(await txt(`#sv-bandbreedte tbody tr:has(td[data-k=code]:text-is("1.2.1")) td[data-k=bron]`), /^handmatig/);
});

test('risicopot bepalen: Monte Carlo met seed, uitkomst en overnemen in de samenvatting', async () => {
  await page.click('.sv-details summary');
  await page.locator('#sv-fasespreiding tbody tr:has(td[data-k=code]:text-is("UO")) td[data-k=hoog]').click();
  await page.keyboard.type('40%');
  await page.keyboard.press('Enter');
  await page.click('#sv-doorreken');
  await page.selectOption('dialog select[name=trekkingen]', '1000');
  await page.fill('dialog input[name=seed]', '2026');
  await page.click('dialog .d-foot button.primary');
  await page.waitForSelector('#sv-uitkomst');
  const p15 = await txt('#sv-uitkomst [data-k=p15] .v'), p85 = await txt('#sv-uitkomst [data-k=p85] .v');
  const getal = (t) => Number(t.replace(/[€\s.]/g, ''));
  assert.ok(getal(p15) < getal(p85));
  assert.equal(await page.locator('#sv-histogram rect.sv-staaf').count(), 40);
  assert.equal(await page.locator('#sv-top5 tbody tr').count(), 5);
  assert.match(await txt('#sv-herkomst'), /seed 2026/);
  const reserve = await stand(page, 'p.raming.doorrekeningen.at(-1).reserve');
  await page.click('#sv-overnemen');
  assert.match(await txt('#sv-balk [data-k=risico] .s'), /uit doorrekening/);
  const risico = await stand(page, 'p.raming.risicoPct * 390787.25');
  assert.ok(Math.abs(risico - reserve) < 1);
  // Reproduceerbaar: zelfde seed geeft dezelfde uitkomst.
  await page.click('#sv-doorreken');
  await page.selectOption('dialog select[name=trekkingen]', '1000');
  await page.fill('dialog input[name=seed]', '2026');
  await page.click('dialog .d-foot button.primary');
  assert.equal(await txt('#sv-uitkomst [data-k=p85] .v'), p85);
});

test('wijziging van een bandbreedte maakt de doorrekening verouderd (en geeft controle 18)', async () => {
  await cel('1.1.1', 'U').click();
  await page.keyboard.type('50000');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#sv-verouderd').count(), 1);
  const c = await page.evaluate(() => window.__begrotingsapp.store.controles().find((x) => x.nr === 18).aantal);
  assert.equal(c, 1);
});

test('vergelijking met product- en stafbegroting staat eronder', async () => {
  assert.equal(await page.locator('#view-begroting .vgl-blok table').count(), 4);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
