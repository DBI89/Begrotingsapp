import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); await tab(page, 'capaciteit'); });
after(async () => browser?.close());
const rij = (naam, soort) => page.locator(`#capaciteit tbody tr[data-soort=${soort}][data-naam="${naam}"]`);

test('Capaciteit is een subtab van Inzichten, na Budgetbesteding', async () => {
  const subs = await page.$$eval('#view-inzichten .subtab', (t) => t.map((x) => x.dataset.sub));
  assert.equal(subs[subs.indexOf('budgetbesteding') + 1], 'capaciteit');
});

test('grafiek totaal gepland en werkelijk per week', async () => {
  assert.equal(await page.locator('#capgrafiek path.reeks').count(), 2);
});

test('tabel: per medewerker gepland en werkelijk, weken tot de einddatum van het project', async () => {
  assert.equal(await page.locator('#capaciteit tbody tr[data-soort=gepland]').count(), 15);
  assert.equal((await rij('Davy Bijleveld', 'gepland').locator('td[data-k=totaal]').textContent()).trim(), '840');
  assert.equal((await rij('Davy Bijleveld', 'werkelijk').locator('td[data-k=totaal]').textContent()).trim(), '478');
  assert.equal((await rij('Ruud Steenbrink', 'werkelijk').locator('td[data-k=w2]').textContent()).trim(), '3');
  assert.equal(await page.locator('#capaciteit thead th[data-week]').count(), 52, 'P1–P13 × 4 weken');
});

test('werkelijk boven gepland is gemarkeerd; medewerkers buiten de staflijst herkenbaar', async () => {
  assert.match(await rij('Ruud Steenbrink', 'werkelijk').locator('td[data-k=w2]').getAttribute('class'), /boven/);
  assert.match(await rij('Toon Hollanders', 'gepland').locator('td[data-k=naam]').getAttribute('class'), /buiten/);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
