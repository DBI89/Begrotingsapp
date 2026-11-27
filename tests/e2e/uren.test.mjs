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
  assert.match(await page.textContent('#view-uren .kop'), /1\.033 regels/);
  assert.ok(await rijen().count() < 400, 'lange lijst: alleen de rijen in beeld worden getekend');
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
  assert.equal(await stand(page, 'p.uren.regels.length'), 1033);
  const ms = await page.evaluate(() => {
    const s = window.__begrotingsapp.store;
    const t = performance.now();
    s.mutate('meting', (q) => { q.meta.versie = 'meting'; });
    return performance.now() - t;
  });
  assert.ok(ms < 400, `duurde ${ms} ms`);
});

test('naar onderen scrollen toont de laatste regel; pijltje omlaag volgt de selectie', async () => {
  await page.selectOption('#uren-filter', 'alle');
  await page.locator('#uren').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#uren td[data-r="1032"]').count() > 0, true);
  await page.locator('#uren').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(100);
  await page.locator('#uren td[data-r="0"][data-k=naam]').click();
  for (let i = 0; i < 120; i++) await page.keyboard.press('ArrowDown');
  assert.match(await page.locator('#uren td[data-r="120"][data-k=naam]').getAttribute('class'), /sel/);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
