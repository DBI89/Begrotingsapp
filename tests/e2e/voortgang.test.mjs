import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const cel = (kort, k) => page.locator('#voortgang tbody tr').filter({ has: page.locator(`td[data-k=code]:text-is("${kort}")`) }).locator(`td[data-k=${k}]`);
const act = (kort) => `p.elementen.find((e) => e.code === '000996.${kort}')`;

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'voortgang');
});
after(async () => browser?.close());

test('rij per activiteit, gegroepeerd per werkpakket; doorgevulde waarden zichtbaar', async () => {
  assert.equal(await page.locator('#voortgang tbody tr.groep').count(), 10);
  assert.equal(await page.locator('#voortgang tbody tr:not(.groep)').count(), 20);
  assert.equal((await cel('1.1.1', 'p13').textContent()).trim(), '100%');
  assert.match(await cel('1.1.1', 'p13').getAttribute('class'), /vul/);
});

test('% gereed in de peilperiode invullen verhoogt de verdiende waarde', async () => {
  const voor = await stand(page, `s.stand().activiteiten[${act('1.3.3')}.id].ev`);
  await cel('1.3.3', 'p12').click();
  await page.keyboard.type('90');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, `p.voortgang[${act('1.3.3')}.id].procent[12]`), 0.9);
  const na = await stand(page, `s.stand().activiteiten[${act('1.3.3')}.id].ev`);
  assert.ok(Math.abs(na - voor - 0.05 * 21285.6) < 0.01, `${voor} → ${na}`);
});

test('een afgesloten periode is niet te bewerken', async () => {
  const voor = await stand(page, `p.voortgang[${act('1.3.3')}.id].procent[11] ?? null`);
  await cel('1.3.3', 'p11').click();
  await page.keyboard.type('50');
  assert.match(await page.textContent('#toast'), /niet te bewerken/);
  assert.equal(await stand(page, `p.voortgang[${act('1.3.3')}.id].procent[11] ?? null`), voor);
});

test('meer dan 100% geeft een waarschuwing maar wordt opgeslagen', async () => {
  await cel('1.3.3', 'p12').click();
  await page.keyboard.type('120');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#toast'), /boven 100%/);
  assert.equal(await stand(page, `p.voortgang[${act('1.3.3')}.id].procent[12]`), 1.2);
});

test('bevinding en planningsdatum invullen', async () => {
  await cel('2.4.2', 'sg').click();
  await page.keyboard.type('01-02-2027');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, `p.voortgang[${act('2.4.2')}.id].startGepland`), '2027-02-01');
  await cel('2.4.2', 'bevinding').click();
  await page.keyboard.type('Wacht op revisietekeningen');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, `p.voortgang[${act('2.4.2')}.id].bevinding`), 'Wacht op revisietekeningen');
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
