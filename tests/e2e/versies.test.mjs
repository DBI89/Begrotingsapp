import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => {
  browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page);
  await tab(page, 'begroting'); await page.click('#view-begroting .subtab[data-sub=versies]');
});
after(async () => browser?.close());

test('versie 1 uit het werkboek naast de actuele begroting', async () => {
  assert.equal(await page.locator('#versies tbody tr:not(.totaal)').count(), 20);
  const kop = await page.$$eval('#versies thead th', (t) => t.map((x) => x.textContent));
  assert.ok(kop.includes('Versie 1 (23-11-2026)'), kop.join('|'));
  assert.equal((await page.textContent('#versies tr.totaal td.v1')).trim(), '€ 390.787');
  assert.equal((await page.textContent('#versies tr.totaal td.actueel')).trim(), '€ 390.787');
});

test('versie vastleggen vraagt een omschrijving en voegt een kolom toe', async () => {
  await page.click('[data-versie=vastleggen]');
  await page.click('dialog .d-foot button.primary');
  assert.equal(await page.locator('dialog[open]').count(), 1, 'zonder omschrijving blijft de dialoog open');
  await page.fill('dialog input[name=omschrijving]', 'Na herziening DO');
  await page.click('dialog .d-foot button.primary');
  const kop = await page.$$eval('#versies thead th', (t) => t.map((x) => x.textContent));
  assert.ok(kop.some((k) => /^Versie 2/.test(k)), kop.join('|'));
  assert.equal(await stand(page, 'p.begrotingsversies.at(-1).omschrijving'), 'Na herziening DO');
});

test('een gewijzigde begroting toont het verschil met versie 1', async () => {
  await page.evaluate(() => window.__begrotingsapp.store.mutate('x', (p) => { p.begrotingsregels.find((r) => r.code === '000996.1.2.1.1').uren = 200; }));
  const r = page.locator('#versies tbody tr').filter({ has: page.locator('td.code:text-is("1.2.1")') });
  assert.equal((await r.locator('td.verschil').textContent()).trim(), '€ 11.510');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
