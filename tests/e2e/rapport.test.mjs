import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await page.evaluate(() => { window.__geprint = 0; window.print = () => { window.__geprint++; }; });
  await importeerVbg(page);
});
after(async () => browser?.close());

async function maakRapport(werkpakket) {
  await page.click('[data-action=rapport]');
  if (werkpakket) await page.check(`dialog label:has-text("${werkpakket}") input`);
  await page.click('dialog .d-foot button.primary');
}

test('rapportage: projectdashboard, gekozen werkpakket, overzicht, verantwoording en controles; CONCEPT bij open periode', async () => {
  await maakRapport('Ontwerpen Gemaal Ridderveld de Bijlen');
  assert.equal(await page.evaluate(() => window.__geprint), 1);
  const paginas = page.locator('#print-area .print-page');
  assert.ok(await paginas.count() >= 5, `${await paginas.count()} pagina's`);
  const tekst = await page.textContent('#print-area');
  assert.match(tekst, /Van Boekel - Gemalen/);
  assert.match(tekst, /Ontwerpen Gemaal Ridderveld de Bijlen/);
  assert.match(tekst, /€ 454\.737/);
  assert.match(tekst, /Optimalisaties HHR/);
  assert.match(tekst, /Controles/);
  assert.equal(await page.locator('#print-area > .concept').count(), 1, 'watermerk (herhaalt op elke pagina)');
  assert.equal(await page.locator('#print-area .print-kop:not(:has-text("concept"))').count(), 0, 'elke paginakop zegt concept');
});

test('na afsluiten van de peilperiode geen CONCEPT meer', async () => {
  await page.click('#peil button[data-peil=afsluiten]');
  await page.click('dialog .d-foot button.primary');
  await maakRapport();
  assert.equal(await page.locator('#print-area .concept').count(), 0);
  assert.match(await page.textContent('#print-area'), /afgesloten/);
});

test('afdrukken niet mogelijk: melding, geen fout', async () => {
  await page.evaluate(() => { window.print = () => { throw new Error('geblokkeerd'); }; });
  await maakRapport();
  assert.match(await page.textContent('#toast'), /PDF/);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
