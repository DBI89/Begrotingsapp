import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const rijen = () => page.locator('#uren tbody tr');

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'uren');
});
after(async () => browser?.close());

test('alle 1.033 urenregels; filter "Niet gekoppeld" geeft er 2', async () => {
  assert.equal(await rijen().count(), 1033);
  assert.match(await page.textContent('#view-uren .kop'), /1\.033 regels/);
  await page.selectOption('#uren-filter', 'los');
  assert.equal(await rijen().count(), 2);
  await page.selectOption('#uren-filter', 'alle');
});

test('soort uren aanpassen blijft staan na het inlezen van een nieuwe AFAS-export', async () => {
  await rijen().nth(0).locator('td[data-k=soort]').click();
  await page.keyboard.press('Enter');
  await page.selectOption('#uren td.editing select', 'Issue');
  assert.equal((await rijen().nth(0).locator('td[data-k=soort]').textContent()).trim(), 'Issue');
  const csv = await stand(page, `(() => {
    const r = p.uren.regels[0];
    const d = r.datum.split('-').reverse().join('-');
    const kop = 'Datum;Week;Naam;Fase;Projectfase (werkpakket);Code;Omschrijving;Srt.;Urensoort;Aantal uren;Verkoopprijs;Verkoop BV;Geacc.;Gereed;Soort uren;Toelichting';
    return kop + '\\n' + [d, r.week, r.naam, r.fase, r.werkpakket, r.code, r.omschrijving, r.srt, r.urensoort, String(r.uren).replace('.', ','), r.verkoopprijs, String(r.verkoopBV).replace('.', ','), 1, 1, '', ''].join(';') + '\\n';
  })()`);
  const chooser = page.waitForEvent('filechooser');
  await page.click('[data-uren=inlezen]');
  await (await chooser).setFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await page.waitForSelector('dialog[open] .d-head:has-text("AFAS-export ingelezen")');
  await page.click('dialog .d-foot button');
  assert.equal(await rijen().count(), 1);
  assert.equal((await rijen().nth(0).locator('td[data-k=soort]').textContent()).trim(), 'Issue');
  assert.equal(await stand(page, 'p.uren.bestandsnaam'), 'export.csv');
});

test('een wijziging plus hertekenen van 1.033 regels blijft onder 400 ms', async () => {
  await page.keyboard.press('Control+z'); // terug naar de werkboekuren
  await page.keyboard.press('Control+z');
  assert.equal(await rijen().count(), 1033);
  const ms = await page.evaluate(() => {
    const s = window.__begrotingsapp.store;
    const t = performance.now();
    s.mutate('meting', (q) => { q.meta.versie = 'meting'; });
    return performance.now() - t;
  });
  assert.ok(ms < 400, `duurde ${ms} ms`);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
