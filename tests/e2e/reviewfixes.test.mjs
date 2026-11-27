import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const plak = (tekst) => page.evaluate((t) => {
  const dt = new DataTransfer();
  dt.setData('text/plain', t);
  document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
}, tekst);
const rij = (id, kort) => page.locator(`#${id} tbody tr`).filter({ has: page.locator(`td[data-k=code]:text-is("${kort}")`) });

before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.addInitScript(() => {
    localStorage.setItem('begrotingsapp:user', 'Test Gebruiker');
    window.__geschreven = [];
    const maakHandle = (name) => ({
      name, requestPermission: async () => 'granted',
      createWritable: async () => ({ write: async (t) => { window.__geschreven.push({ name, t }); }, close: async () => {} }),
    });
    window.showOpenFilePicker = async () => [maakHandle('x.begroting.json')];
    window.showSaveFilePicker = async ({ suggestedName }) => maakHandle(suggestedName);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(new URL('../../dist/begrotingsapp.html', import.meta.url).href);
  await importeerVbg(page);
});
after(async () => browser?.close());

test('review 1: een wijziging direct na een mislukte actie wordt bewaard', async () => {
  await page.selectOption('#peilperiode', '14');
  await page.click('#peil button[data-peil=afsluiten]');
  await page.click('dialog .d-foot button.primary');
  assert.match(await page.textContent('#toast'), /Sluit eerst periode 12/);
  await tab(page, 'project');
  await page.locator('#functies tbody tr >> nth=13').locator('td[data-k=tarief]').click();
  await page.keyboard.type('77');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, 'p.functies[13].tarief'), 77);
  await page.selectOption('#peilperiode', '12');
});

test('review 3: keuzelijst met het toetsenbord en met een beginletter', async () => {
  await tab(page, 'begroting');
  await rij('begroting', '1.2.1').locator('td[data-k=naam]').click();
  await page.click('[data-begroting=regel]');
  const cel = (k) => rij('begroting', '1.2.1.5').locator(`td[data-k=${k}]`);
  await cel('specialisme').click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, "p.begrotingsregels.find((r) => r.code === '000996.1.2.1.5').specialisme"), 'Installatie ontwerp');
  await cel('vakgebied').click();
  await page.keyboard.type('g');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, "p.begrotingsregels.find((r) => r.code === '000996.1.2.1.5').vakgebied"), 'Grondwerk');
});

test('review 4: plakken over verborgen functiekolommen wordt geweigerd met uitleg', async () => {
  const cel = rij('begroting', '1.2.1.5').locator('td[data-k=uren]');
  await cel.click();
  await plak(`10\t1${'\t'.repeat(14)}\t500\n`);
  assert.match(await page.textContent('#toast'), /Alle 15 functies tonen/);
  assert.equal(await stand(page, "p.begrotingsregels.find((r) => r.code === '000996.1.2.1.5').uren"), 0);
});

test('review 5: gedeeltelijk plakken meldt wat wel en niet is geplakt', async () => {
  await tab(page, 'voortgang');
  await rij('voortgang', '1.3.3').locator('td[data-k=p11]').click();
  await plak('80\t90\tabc\n');
  const t = await page.textContent('#toast');
  assert.match(t, /1 cel geplakt/);
  assert.match(t, /overgeslagen/);
  assert.match(t, /abc/);
});

test('review 7: de lock blijft in het bestand, ook na Ctrl+Z', async () => {
  await page.click('[data-action=save]');
  await page.waitForFunction(() => window.__geschreven.length > 0);
  assert.equal(JSON.parse((await page.evaluate(() => window.__geschreven.at(-1))).t).lock.by, 'Test Gebruiker');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(1300);
  assert.equal(JSON.parse((await page.evaluate(() => window.__geschreven.at(-1))).t).lock?.by, 'Test Gebruiker');
});

test('review 6: importeren over een opgeslagen project vraagt bevestiging', async () => {
  await page.click('[data-action=import]');
  assert.match(await page.textContent('dialog[open] .d-head'), /Huidig project sluiten/);
  await page.click('dialog .d-foot button:not(.primary)');
});

test('review 8: wijziging plus tekenen van de urenlijst (tot het volgende frame) onder 400 ms', async () => {
  await tab(page, 'uren');
  const ms = await page.evaluate(() => new Promise((ok) => {
    const s = window.__begrotingsapp.store;
    const t = performance.now();
    s.mutate('meting', (q) => { q.meta.versie = `m${t}`; });
    requestAnimationFrame(() => setTimeout(() => ok(performance.now() - t), 0));
  }));
  assert.ok(ms < 400, `duurde ${ms} ms`);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
