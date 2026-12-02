import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

/** Per tabel de linkerposities en breedtes van de kolommen in de kop. */
const kolommen = (sel) => page.$$eval(sel, (tabellen) => tabellen.map((t) => [...t.querySelectorAll('thead tr:last-child th')]
  .map((th) => { const r = th.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; })));

async function controleer(sel, eersteBedrag) {
  const k = await kolommen(sel);
  assert.ok(k.length >= 4, `${k.length} tabellen`);
  // Tabellen in dezelfde kolom van het raster: kolommen recht onder elkaar; alle tabellen: dezelfde kolombreedtes.
  for (const t of k.slice(1)) {
    const zelfde = k.find((x) => x[0][0] === t[0][0]);
    assert.deepEqual(t, zelfde, 'kolommen staan recht onder elkaar');
    assert.deepEqual(t.map((x) => x[1]), k[0].map((x) => x[1]), 'zelfde kolombreedtes');
  }
  const breedtes = k[0].slice(eersteBedrag).map((x) => x[1]);
  assert.ok(Math.max(...breedtes) - Math.min(...breedtes) <= 1, `bedragkolommen even breed: ${breedtes}`);
}

test('1: Vergelijking – kolommen uitgelijnd, bedragkolommen even breed', async () => {
  await tab(page, 'begroting');
  await page.click('#view-begroting .subtab[data-sub=samenvatting]');
  await controleer('#view-begroting .sub-samenvatting .vgl-blok table', 2);
});

test('2: Budgetbesteding – kolommen uitgelijnd, bedragkolommen even breed', async () => {
  await tab(page, 'budgetbesteding');
  await controleer('#view-budgetbesteding table', 2);
});

test('Ontwerpbudget en Vergelijking: twee tabellen naast elkaar op een breed scherm', async () => {
  await tab(page, 'ontwerpbudget');
  const lefts = await page.$$eval('#view-ontwerpbudget table', (t) => [...new Set(t.map((x) => Math.round(x.getBoundingClientRect().left)))]);
  assert.equal(lefts.length, 2, 'twee kolommen');
  await tab(page, 'begroting');
  await page.click('#view-begroting .subtab[data-sub=samenvatting]');
  const l2 = await page.$$eval('#view-begroting .sub-samenvatting .vgl-blok table', (t) => [...new Set(t.map((x) => Math.round(x.getBoundingClientRect().left)))]);
  assert.equal(l2.length, 2, 'twee kolommen');
});

test('3: Ontwerpbudget per werkpakket; kolommen uitgelijnd', async () => {
  await tab(page, 'ontwerpbudget');
  assert.equal(await page.locator('#ob-werkdomein').count(), 0);
  assert.equal(await page.locator('#ob-werkpakket tbody tr:not(.totaal)').count(), 10);
  await controleer('#view-ontwerpbudget table', 2);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
