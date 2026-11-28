import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await page.evaluate(() => { window.print = () => {}; });
  await importeerVbg(page);
});
after(async () => browser?.close());

test('review 1: werkpakket toegevoegd na afsluiten – dashboard en PDF werken, ook op een afgesloten peilperiode', async () => {
  await page.evaluate(() => {
    const s = window.__begrotingsapp.store;
    s.mutate('wp', (p) => {
      const wd = p.elementen.find((e) => e.code === '000996.1');
      const id = crypto.randomUUID();
      p.elementen.splice(p.elementen.findIndex((e) => e.code === '000996.2'), 0, { id, niveau: 3, code: '000996.1.6', naam: 'Nieuw werkpakket', ouderId: wd.id, teller: 6 });
    });
  });
  await page.selectOption('#peilperiode', '11');
  await tab(page, 'dashboard');
  assert.match(await page.textContent('#dash-titel'), /Van Boekel/);
  const id = await page.evaluate(() => window.__begrotingsapp.store.get().elementen.find((e) => e.code === '000996.1.6').id);
  await page.selectOption('#dash-keuze', id);
  assert.match(await page.textContent('#view-dashboard'), /bestond nog niet/);
  await page.click('[data-action=rapport]');
  await page.check('dialog label:has-text("Nieuw werkpakket") input');
  await page.click('dialog .d-foot button.primary');
  assert.ok(await page.locator('#print-area .print-page').count() >= 5);
  await page.selectOption('#peilperiode', '12');
});

test('review 3: werkpakketten naast elkaar staan op een eigen doorlopende pagina; dashboardpagina past', async () => {
  await page.click('[data-action=rapport]');
  await page.click('dialog .d-foot button.primary');
  assert.equal(await page.locator('#print-area .print-page.vast #dash-onderdelen').count(), 0);
  assert.equal(await page.locator('#print-area .print-page:not(.vast) #dash-onderdelen').count(), 1);
  // Meten op de afdrukbreedte van A4 liggend (297 mm − 2 × 9 mm marge ≈ 1054 px).
  await page.setViewportSize({ width: 1054, height: 726 });
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.body.classList.add('printing'));
  const maten = await page.evaluate(() => [...document.querySelectorAll('.print-page.vast')].map((s) => s.scrollHeight - s.clientHeight));
  assert.ok(maten.every((x) => x <= 1), `inhoud steekt uit: ${maten}`);
  await page.setViewportSize({ width: 1500, height: 900 });
});

test('review 4: afdruk gebruikt lichte kleuren, ook in donkere modus', async () => {
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const v = await page.evaluate(() => getComputedStyle(document.querySelector('.print-page .tegel')).backgroundColor);
  assert.equal(v, 'rgb(255, 255, 255)');
  await page.emulateMedia({ media: 'screen', colorScheme: 'light' });
  await page.evaluate(() => document.body.classList.remove('printing'));
});

test('review 9: paginakop herhaalt op vervolgpagina’s (in de tabelkop van doorlopende pagina’s)', async () => {
  const t = await page.textContent('#print-area .print-page:not(.vast) table thead');
  assert.match(t, /Van Boekel - Gemalen/);
  assert.match(t, /Periode 12/);
});

test('review 6: werkpakket in het overzicht in- en uitklappen', async () => {
  await tab(page, 'overzicht');
  const zichtbaar = () => page.locator('#overzicht tbody tr.r:visible').count();
  const voor = await zichtbaar();
  await page.click('#overzicht tr.r[data-niveau="3"]:has(td[data-k=code]:text-is("1.4")) .klap');
  assert.equal(await zichtbaar(), voor - 3);
  await page.click('#overzicht tr.r[data-niveau="3"]:has(td[data-k=code]:text-is("1.4")) .klap');
  assert.equal(await zichtbaar(), voor);
});

test('review 12: doorklikken vanuit controle 8 selecteert de kolom van de peilperiode', async () => {
  await tab(page, 'controles');
  await page.click('.controle[data-nr="8"] .kop-c');
  await page.click('.controle[data-nr="8"] .item >> nth=0');
  assert.equal(await page.getAttribute('#voortgang td.sel', 'data-k'), 'p12');
});

test('review 5: Controles-telling volgt na een wijziging', async () => {
  const voor = await page.textContent('.tab[data-tab=controles]');
  await page.evaluate(() => window.__begrotingsapp.store.mutate('x', (p) => { p.wijzigingen.forEach((w) => { w.soort = 'intern'; }); }));
  await page.waitForTimeout(600);
  assert.notEqual(await page.textContent('.tab[data-tab=controles]'), voor);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));

test('review 2: PDF in een ingesloten pagina zonder afdrukrecht geeft een melding', async () => {
  const p2 = await browser.newPage();
  await p2.addInitScript(() => { try { localStorage.setItem('begrotingsapp:user', 'T'); } catch {} });
  const omhulsel = new URL('../../dist/ingesloten.html', import.meta.url);
  writeFileSync(omhulsel, '<!doctype html><iframe id="f" src="begrotingsapp.html" sandbox="allow-scripts allow-same-origin" style="width:1400px;height:900px"></iframe>');
  await p2.goto(omhulsel.href);
  const f = await (await p2.waitForSelector('#f')).contentFrame();
  await f.waitForSelector('[data-action=rapport]');
  await f.click('[data-action=rapport]');
  await f.click('dialog .d-foot button.primary');
  assert.match(await f.textContent('#toast'), /PDF/);
  assert.equal(await f.evaluate(() => document.body.classList.contains('printing')), false);
  await p2.close();
});
