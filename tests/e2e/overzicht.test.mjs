import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const rij = (kort) => page.locator('#overzicht tbody tr.r').filter({ has: page.locator(`td[data-k=code]:text-is("${kort}")`) });
const zichtbaar = () => page.locator('#overzicht tbody tr.r:visible');

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'overzicht');
});
after(async () => browser?.close());

test('projectregel bovenaan met gewogen totaal en normkleur', async () => {
  const pr = page.locator('#overzicht tbody tr.r[data-niveau="1"]');
  assert.equal((await pr.locator('td[data-k=pew]').textContent()).trim(), '€ 454.737');
  assert.equal((await pr.locator('td[data-k=cpi]').textContent()).trim(), '0,80');
  assert.match(await pr.locator('td[data-k=cpi]').getAttribute('class'), /k-rood/);
  assert.match(await page.textContent('#overzicht-stand'), /Peilperiode 12 · herberekend/);
});

test('activiteit uitklappen toont alle overige grootheden en de verantwoording', async () => {
  await rij('1.4.2').click();
  const d = page.locator('#overzicht tr.detail:visible');
  assert.equal(await d.count(), 1);
  const t = await d.textContent();
  assert.match(t, /Correctie afboeking\s*−€ 10\.240/);
  assert.match(t, /Wijziging extern\s*€ 27\.023/);
  assert.match(t, /Optimalisaties HHR/);
  await rij('1.4.2').click();
  assert.equal(await page.locator('#overzicht tr.detail:visible').count(), 0);
});

test('alleen werkpakketten: project, werkdomeinen en werkpakketten', async () => {
  await page.click('[data-overzicht=werkpakketten]');
  assert.equal(await zichtbaar().count(), 14);
  await page.click('[data-overzicht=werkpakketten]');
  assert.equal(await zichtbaar().count(), 34);
});

test('afgesloten peilperiode toont de bevroren stand, ook na een latere urencorrectie', async () => {
  await page.selectOption('#peilperiode', '11');
  assert.match(await page.textContent('#overzicht-stand'), /Peilperiode 11 · afgesloten/);
  const pr = page.locator('#overzicht tbody tr.r[data-niveau="1"] td[data-k=ac]');
  const voor = (await pr.textContent()).trim();
  await page.evaluate(() => window.__begrotingsapp.store.mutate('correctie', (p) => {
    const r = p.uren.regels.find((x) => x.geacc === 1 && x.gereed === 1 && x.datum >= '2026-02-23' && x.datum <= '2026-03-22' && x.werkpakket === 'Werkpakket 3');
    r.verkoopBV += 1000;
  }));
  assert.equal((await pr.textContent()).trim(), voor);
  await page.selectOption('#peilperiode', '12');
  assert.notEqual((await page.locator('#overzicht tbody tr.r[data-niveau="1"] td[data-k=ac]').textContent()).trim(), voor);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
