import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
const tegel = (k) => page.locator(`#view-dashboard [data-kpi=${k}] .v`);

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'dashboard');
});
after(async () => browser?.close());

test('kerncijfers van het project', async () => {
  assert.match(await page.textContent('#dash-titel'), /Van Boekel - Gemalen/);
  assert.equal((await tegel('bac').textContent()).trim(), '€ 390.787');
  assert.equal((await tegel('pew').textContent()).trim(), '€ 454.737');
  assert.equal((await tegel('ac').textContent()).trim(), '€ 385.099');
});

test('S-curve met vier reeksen; EV tot en met de peilperiode, PV tot de periode van de einddatum (P13)', async () => {
  assert.equal(await page.locator('#scurve path.reeks').count(), 4);
  assert.equal(await page.locator('#scurve path.reeks[data-reeks=ev]').getAttribute('data-punten'), '12');
  assert.equal(await page.locator('#scurve path.reeks[data-reeks=pv]').getAttribute('data-punten'), '13');
  assert.equal(await page.locator('#cpispi path.reeks').count(), 2);
});

test('hover toont de waarden van de periode', async () => {
  const box = await page.locator('#scurve').boundingBox();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
  assert.match(await page.textContent('#view-dashboard .tip'), /Periode \d+/);
});

test('CPI/SPI-tooltip toont de echte waarde, ook boven de afgekapte as', async () => {
  const box = await page.locator('#cpispi').boundingBox();
  await page.locator('#cpispi rect').hover({ position: { x: 2, y: box.height * 0.4 } }); // linkerrand van het plotvlak = periode 1
  assert.match(await page.locator('#view-dashboard .grafiek:has(#cpispi) .tip').textContent(), /SPI: 4,89/);
});

test('top 5 en kosten naar soort uren', async () => {
  const t = await page.textContent('#dash-top');
  assert.match(t, /1\.4\.2.*−€ 20\.901/s);
  assert.equal(await page.locator('#dash-top .brow').count(), 5);
  assert.match(await page.textContent('#dash-soort'), /Wijziging extern/);
});

test('klik op een werkpakket in de tabel kiest dat werkpakket', async () => {
  await page.click('#dash-onderdelen tr:has-text("Ontwerpen Gemaal Ridderveld de Bijlen")');
  assert.match(await page.textContent('#dash-titel'), /Ontwerpen Gemaal Ridderveld de Bijlen/);
  assert.equal((await tegel('bac').textContent()).trim(), '€ 83.536');
});

test('werkpakket zonder kosten: meters leeg, geen fouten', async () => {
  const id = await stand(page, "p.elementen.find((e) => e.code === '000996.2.3').id");
  await page.selectOption('#dash-keuze', id);
  assert.equal((await page.textContent('#view-dashboard [data-meter=cpi] .w')).trim(), '–');
  assert.equal(await page.locator('#dash-top .brow').count(), 0);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
