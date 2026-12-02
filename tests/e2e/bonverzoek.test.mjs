import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => {
  browser = await chromium.launch(); page = await openApp(browser, errors);
  await page.evaluate(() => localStorage.setItem('begrotingsapp:user', 'Test'));
  await importeerVbg(page); await tab(page, 'bonverzoek');
});
after(async () => browser?.close());
const txt = (sel) => page.locator(sel).textContent().then((s) => s.trim());

test('Administratie heeft subtabs Facturen en Bonverzoek', async () => {
  assert.deepEqual(await page.$$eval('#view-administratie .subtab', (t) => t.map((x) => x.dataset.sub)), ['uren', 'voortgang', 'wijzigingen', 'facturen', 'bonverzoek']);
  assert.equal(await page.locator('#view-facturen #facturatie').count(), 1, 'facturenregister in de subtab Facturen');
});

test('bonverzoek periode 11: 74 urenregels, 319,75 uur, € 33.674,38', async () => {
  await page.selectOption('#bon-periode', '11');
  assert.equal(await txt('#bon-kop [data-k=regels]'), '74');
  assert.equal(await txt('#bon-kop [data-k=uren]'), '319,75');
  assert.equal(await txt('#bon-overzicht tr[data-code=totaal] td[data-k=kosten]'), '€ 33.674,38');
  assert.equal(await page.locator('#bon-specificatie tbody tr:not(.totaal)').count(), 74);
  assert.ok(await page.locator('#bon-overzicht tr.groep').count() > 0, 'werkpakketkoppen');
});

test('filter op AFAS-activiteit en alleen activiteiten met uren', async () => {
  const opties = await page.$$eval('#bon-afas option', (o) => o.map((x) => x.value));
  await page.selectOption('#bon-afas', opties[1]);
  const regels = Number(await txt('#bon-kop [data-k=regels]'));
  assert.ok(regels < 74);
  await page.selectOption('#bon-afas', '');
  assert.ok(await page.locator('#bon-alleen').isChecked(), 'standaard alleen activiteiten met uren');
  await page.uncheck('#bon-alleen');
  assert.equal(await page.locator('#bon-overzicht tbody tr[data-code]:not([data-code=totaal])').count(), 20);
  await page.check('#bon-alleen');
  const met = await page.locator('#bon-overzicht tbody tr[data-code]:not([data-code=totaal])').count();
  assert.ok(met > 0 && met < 20, `${met} activiteiten met uren`);
});

test('toelichting en omschrijving zijn uit te zetten in de specificatie', async () => {
  const koppen = () => page.$$eval('#bon-specificatie thead th', (t) => t.map((x) => x.textContent));
  assert.ok((await koppen()).includes('Toelichting'));
  await page.uncheck('#bon-toelichting');
  assert.ok(!(await koppen()).includes('Toelichting'));
  assert.ok((await koppen()).includes('Omschrijving'));
  await page.uncheck('#bon-omschrijving');
  assert.ok(!(await koppen()).includes('Omschrijving'));
  assert.equal(await page.locator('#bon-specificatie td[data-k=omschrijving]').count(), 0);
});

test('PDF: overzicht met ondertekening en specificatie in de afdrukweergave', async () => {
  await page.evaluate(() => { window.print = () => { window.__geprint = document.getElementById('print-area').innerHTML; }; });
  await page.click('#bon-pdf');
  await page.fill('dialog input[name=door]', 'D. Tester');
  await page.click('dialog .d-foot button.primary');
  const html = await page.evaluate(() => window.__geprint || '');
  assert.match(html, /Bonverzoek – specificatie van de uren/);
  assert.doesNotMatch(html, /data-k="omschrijving"/, 'uitgezette kolom ook niet in de PDF');
  assert.match(html, /D\. Tester/);
  assert.match(html, /Akkoord opdrachtgever/);
  assert.equal((html.match(/class="print-page"/g) || []).length, 2);
});

test('doorklikken vanuit Controles naar een factuur opent de subtab Facturen', async () => {
  await page.click('#view-administratie .subtab[data-sub=bonverzoek]');
  await page.evaluate(() => window.__begrotingsapp.store.mutate('x', (p) => { p.facturen[0].teControleren = true; p.facturen[0].opmerking = 'XYZ-controle'; }));
  await page.click('.tab[data-tab=controles]');
  const knop = page.locator('#view-controles button.item', { hasText: 'XYZ-controle' });
  if (!(await knop.isVisible())) await page.locator('#view-controles :text("Te controleren")').first().click().catch(() => {});
  await knop.first().click();
  assert.equal(await page.locator('#view-administratie.on #view-facturen.on').count(), 1);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
