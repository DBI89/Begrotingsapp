import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('6: Ontwerpbudget staat direct na Begroting, Ontwerpbudget besteed daarna', async () => {
  const tabs = await page.$$eval('.tab', (t) => t.map((x) => x.dataset.tab));
  assert.deepEqual(tabs.slice(0, 5), ['project', 'scope', 'begroting', 'ontwerpbudget', 'besteed']);
});

test('1: een keuzecel opent direct bij aanklikken', async () => {
  await tab(page, 'scope');
  const cel = page.locator('#scope tbody tr').filter({ has: page.locator('td[data-k=code]:text-is("1.2.2")') }).locator('td[data-k=fase]');
  await cel.click();
  assert.equal(await page.locator('#scope td.editing select').count(), 1);
  await page.selectOption('#scope td.editing select', 'UO');
  assert.equal(await stand(page, "p.elementen.find((e) => e.code === '000996.1.2.2').fase"), 'UO');
  await page.keyboard.press('Control+z');
});

test('2: detailregel in het overzicht gegroepeerd in kolommen', async () => {
  await tab(page, 'overzicht');
  await page.locator('#overzicht tbody tr.r').filter({ has: page.locator('td[data-k=code]:text-is("1.4.2")') }).click();
  const groepen = await page.$$eval('#overzicht tr.detail .dgroep h4', (h) => h.map((x) => x.textContent));
  assert.deepEqual(groepen, ['Planning en voortgang', 'Kosten en prognose', 'Budget en wijzigingen', 'Facturatie en prestatie', 'Kosten naar soort uren']);
  const soort = await page.textContent('#overzicht tr.detail .dgroep:has(h4:text-is("Kosten naar soort uren"))');
  for (const s of ['Regulier', 'Issue', 'Wijziging intern', 'Wijziging extern']) assert.match(soort, new RegExp(s));
});

test('3: wijziging goedkeuren corrigeert budget en prognose in overzicht en dashboard', async () => {
  await tab(page, 'wijzigingen');
  const rij = page.locator('#wijzigingen tbody tr').filter({ has: page.locator('td[data-k=nr]:text-is("W-005")') });
  await rij.locator('td[data-k=status]').click();
  await page.selectOption('#wijzigingen td.editing select', 'Goedgekeurd');
  await tab(page, 'overzicht');
  const pr = page.locator('#overzicht tbody tr.r[data-niveau="1"]');
  assert.equal((await pr.locator('td[data-k=bac]').textContent()).trim(), '€ 417.811');
  await tab(page, 'dashboard');
  assert.equal((await page.textContent('#view-dashboard [data-kpi=bac] .v')).trim(), '€ 417.811');
  assert.match(await page.textContent('#view-dashboard [data-kpi=bac] .s'), /€ 390\.787 begroot \+ € 27\.023 goedgekeurd/);
});

test('4: grafiek eindigt in de periode van de einddatum van het project', async () => {
  assert.equal(await page.getAttribute('#scurve path.reeks[data-reeks=pv]', 'data-punten'), '13');
});

test('5: werkpakketten naast elkaar tonen de kostenverdeling', async () => {
  const kop = await page.$$eval('#dash-onderdelen thead th', (t) => t.map((x) => x.textContent));
  for (const k of ['Regulier', 'Issue', 'Wijz. intern', 'Wijz. extern']) assert.ok(kop.includes(k), kop.join('|'));
  const rid = await page.textContent('#dash-onderdelen tr:has-text("Ridderveld de Bijlen")');
  assert.match(rid, /€ 28\.851/); // bestede kosten wijziging extern (1.4.1 + 1.4.2), zoals het werkboek
});

test('7: ontwerpbudget besteed: budget, uren, besteed regulier en percentages', async () => {
  await tab(page, 'besteed');
  const kop = await page.$$eval('#obb-fase thead th', (t) => t.map((x) => x.textContent));
  assert.deepEqual(kop, ['Code', 'Omschrijving', 'Budget', 'Netto uren', 'Uren regulier', 'Kosten regulier', 'Issue', 'Wijzigingen']);
  assert.equal((await page.textContent('#obb-fase tr.totaal td.kostenRegulier')).trim(), '€ 280.011');
  assert.match(await page.textContent('#obb-fase tr:has-text("Definitief ontwerp") td.pctWijziging'), /^\d+%$/);
  assert.equal(await page.locator('#obb-vakgebied tbody tr:not(.totaal)').count(), 16);
});


test('telling Controles staat direct na het laden van een project goed', async () => {
  const p2 = await openApp(browser, errors);
  await importeerVbg(p2);
  assert.match(await p2.textContent('.tab[data-tab=controles]'), /Controles \([1-9]\d*\)/);
  await p2.close();
});
test('geen fouten in de console', () => assert.deepEqual(errors, []));
