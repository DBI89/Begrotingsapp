import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('projectformulier: Tab houdt de focus en "2,5" periodes wordt geweigerd', async () => {
  await tab(page, 'project');
  const veld = (label) => page.locator(`#view-project .form label:has-text("${label}") input`);
  await veld('Opdrachtgever').fill('HH Rijnland');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.closest('label')?.textContent.trim().startsWith('Contractvorm')), true);
  assert.equal(await stand(page, 'p.meta.opdrachtgever'), 'HH Rijnland');
  await veld('Aantal periodes').fill('2,5');
  await page.keyboard.press('Tab');
  assert.match(await page.textContent('#toast'), /geheel getal/);
  assert.equal(await stand(page, 'p.meta.aantalPeriodes'), 26);
});

test('0,5% bewerken en Enter blijft 0,5%', async () => {
  await tab(page, 'voortgang');
  await page.evaluate(() => {
    const s = window.__begrotingsapp.store;
    s.mutate('x', (p) => { const a = p.elementen.find((e) => e.code === '000996.2.4.2'); p.voortgang[a.id].procent[12] = 0.005; });
  });
  const cel = page.locator('#voortgang tbody tr').filter({ has: page.locator('td[data-k=code]:text-is("2.4.2")') }).locator('td[data-k=p12]');
  await cel.click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, "p.voortgang[p.elementen.find((e) => e.code === '000996.2.4.2').id].procent[12]"), 0.005);
});

test('alleen-lezen: banner, uitgeschakeld formulier, juiste melding bij Ctrl+Z en Verwijderen', async () => {
  await page.evaluate(() => window.__begrotingsapp.store.setReadOnly(true));
  assert.match(await page.textContent('#banner'), /Alleen lezen/);
  await tab(page, 'project');
  assert.equal(await page.locator('#view-project .form label:has-text("Projectnaam") input').isDisabled(), true);
  await page.locator('#functies td[data-k=naam] >> nth=0').click();
  await page.keyboard.press('Control+z');
  assert.match(await page.textContent('#toast'), /alleen-lezen/i);
  await tab(page, 'wijzigingen');
  await page.locator('#wijzigingen td[data-k=nr] >> nth=0').click();
  await page.click('#view-wijzigingen [data-register=verwijderen]');
  assert.equal(await page.locator('dialog[open]').count(), 0, 'geen bevestigingsvraag');
  assert.match(await page.textContent('#toast'), /alleen-lezen/i);
  await page.evaluate(() => window.__begrotingsapp.store.setReadOnly(false));
  assert.equal(await page.locator('#banner').isHidden(), true);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
