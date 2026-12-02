import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('Inzichten › Analyse: planning met gereed deel, uitloop en peildatum', async () => {
  await tab(page, 'analyse');
  assert.equal(await page.locator('#an-planning g.an-rij').count(), 12);
  const r = page.locator('#an-planning g.an-rij[data-code="1.3.3"]');
  assert.equal(await r.locator('rect.an-gereed').count(), 1);
  assert.equal(await r.locator('line.an-uitloop').count(), 1, 'loopt achter: uitloop');
  assert.equal(await page.locator('#an-planning g.an-rij[data-code="1.1.1"] line.an-uitloop').count(), 0);
  assert.equal(await page.locator('#an-planning line.an-peil').count(), 1);
  assert.match(await page.textContent('#an-zonder'), /1\.4\.3/);
});

test('resultaat per activiteit: verlies rood, oplopend; uren per functie begroot en geschreven', async () => {
  const waarden = await page.$$eval('#an-resultaat rect[data-waarde]', (r) => r.map((x) => Number(x.dataset.waarde)));
  assert.equal(waarden[0], -15550);
  assert.ok(waarden.every((v, i) => !i || v >= waarden[i - 1]));
  assert.equal(await page.locator('#an-resultaat rect.an-neg').count(), 4);
  assert.equal(await page.locator('#an-functie g.an-rij').count(), 11);
  assert.equal(await page.locator('#an-functie g.an-rij[data-functie="Niet in stafbegroting"] rect.an-geschreven').count(), 1);
});

test('dashboard: prognose met verwacht resultaat inclusief pijplijn', async () => {
  await page.click('.tab[data-tab=dashboard]');
  assert.match(await page.textContent('[data-kpi=pew] [data-k=resultaat]'), /−€ 63\.950 t\.o\.v\. budget/);
  assert.match(await page.textContent('[data-kpi=pew] [data-k=resultaat-pijplijn]'), /−€ 11\.534 incl\. pijplijn/);
});

test('meters: normzones op de meter en een streep dwars op de boog bij 1,0', async () => {
  assert.equal(await page.locator('[data-meter=cpi] path.meter-zone').count(), 3);
  assert.equal(await page.locator('[data-meter=tcpi] path.meter-zone').count(), 2);
  // De streep ligt op de lijn door het middelpunt onder 60° (waarde 1,0 op een schaal 0–1,5).
  const [x1, y1, x2, y2] = await page.$eval('[data-meter=cpi] line.meter-1', (l) => ['x1', 'y1', 'x2', 'y2'].map((k) => Number(l.getAttribute(k))));
  const hoek = (x, y) => Math.atan2(63 - y, x - 60);
  assert.ok(Math.abs(hoek(x1, y1) - Math.PI / 3) < 0.01 && Math.abs(hoek(x2, y2) - Math.PI / 3) < 0.01);
});

test('Wijzigingen staat onder Registraties', async () => {
  assert.equal(await page.locator('.tab[data-tab=wijzigingen]').count(), 0);
  await tab(page, 'wijzigingen');
  assert.equal(await page.locator('#view-administratie #view-wijzigingen #wijzigingen').isVisible(), true);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
