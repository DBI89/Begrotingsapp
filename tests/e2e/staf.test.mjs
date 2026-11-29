import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab, stand } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('tabvolgorde: Budgetbesteding na Dashboard; Staf is een subtab van Begroting', async () => {
  const tabs = await page.$$eval('.tab', (t) => t.map((x) => x.dataset.tab));
  assert.deepEqual(tabs, ['project', 'scope', 'begroting', 'ontwerpbudget', 'uren', 'voortgang', 'facturatie', 'wijzigingen', 'overzicht', 'dashboard', 'budgetbesteding', 'capaciteit', 'controles']);
  assert.match(await page.textContent('.tab[data-tab=budgetbesteding]'), /^Budgetbesteding$/);
});

test('staf: 13 medewerkers met functie, tarief, geplande uren en budget', async () => {
  await tab(page, 'begroting'); await page.click('#view-begroting .subtab[data-sub=staf]');
  assert.equal(await page.locator('#staf tbody tr').count(), 13);
  const davy = page.locator('#staf tbody tr').filter({ hasText: 'Davy Bijleveld' });
  assert.equal((await davy.locator('td[data-k=tarief]').textContent()).trim(), '170,00');
  assert.equal((await davy.locator('td[data-k=uren]').textContent()).trim(), '840');
  assert.equal((await davy.locator('td[data-k=budget]').textContent()).trim(), '€ 142.800');
  assert.equal((await davy.locator('td[data-k=w4]').textContent()).trim(), '1,0');
});

test('budgetbesteding: werkpakketten, vakgebied met Overig, activiteiten onderaan', async () => {
  await tab(page, 'budgetbesteding');
  assert.equal(await page.locator('#obb-werkpakket tbody tr:not(.totaal)').count(), 10);
  assert.equal(await page.locator('#obb-activiteit tbody tr:not(.totaal)').count(), 20);
  assert.equal(await page.locator('#obb-vakgebied tbody tr:has-text("Overig (niet in staflijst)")').count(), 1);
  const ids = await page.$$eval('#view-budgetbesteding table', (t) => t.map((x) => x.id));
  assert.deepEqual(ids, ['obb-fase', 'obb-werkpakket', 'obb-vakgebied', 'obb-specialisme', 'obb-activiteit']);
});

test('medewerker toevoegen aan de staflijst verplaatst zijn uren van Overig naar zijn vakgebied', async () => {
  const overigVoor = await page.textContent('#obb-vakgebied tr:has-text("Overig") td.kostenRegulier');
  await tab(page, 'begroting'); await page.click('#view-begroting .subtab[data-sub=staf]');
  await page.click('[data-staf=nieuw]');
  await page.keyboard.type('Toon Hollanders');
  await page.keyboard.press('Enter');
  const n = await page.locator('#staf tbody tr').count();
  const rij = page.locator('#staf tbody tr').nth(n - 1);
  await rij.locator('td[data-k=vakgebied]').click();
  await page.selectOption('#staf td.editing select', 'Betonwerk');
  assert.equal(await stand(page, "p.staf.at(-1).vakgebied"), 'Betonwerk');
  await tab(page, 'budgetbesteding');
  const overigNa = await page.locator('#obb-vakgebied tr:has-text("Overig") td.kostenRegulier').textContent().catch(() => '€ 0');
  assert.notEqual(overigNa, overigVoor);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
