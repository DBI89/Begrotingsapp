import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const cel = (r, k) => page.locator(`#functies tbody tr >> nth=${r}`).locator(`td[data-k=${k}]`);
const tarieven = (van, tot) => stand(page, `p.functies.slice(${van}, ${tot}).map((f) => f.tarief)`);

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'project');
});
after(async () => browser?.close());

/** Kopiëren/plakken via echte clipboard-events (zonder systeemklembord). */
const kopieer = (soort = 'copy') => page.evaluate((soort) => {
  const dt = new DataTransfer();
  document.querySelector('#functies').dispatchEvent(new ClipboardEvent(soort, { clipboardData: dt, bubbles: true, cancelable: true }));
  return dt.getData('text/plain');
}, soort);
const plak = (tekst) => page.evaluate((tekst) => {
  const dt = new DataTransfer();
  dt.setData('text/plain', tekst);
  document.querySelector('#functies').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, tekst);

test('blok selecteren met Shift+klik en kopiëren als tabgescheiden tekst', async () => {
  const [a, b] = await tarieven(0, 2);
  await cel(0, 'naam').click();
  await cel(1, 'tarief').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('#functies td.inblok').count(), 4);
  const tekst = await kopieer();
  const regels = tekst.split('\n').map((r) => r.split('\t'));
  assert.equal(regels.length, 2);
  assert.equal(regels[0][1], String(a).replace('.', ','));
  assert.equal(regels[1][1], String(b).replace('.', ','));
});

test('één waarde plakken op een blok vult het hele blok', async () => {
  await cel(8, 'tarief').click();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await plak('77');
  assert.deepEqual(await tarieven(8, 11), [77, 77, 77]);
});

test('vulgreep slepen voert de waarde door naar de cellen eronder (één stap ongedaan maken)', async () => {
  await cel(8, 'tarief').click();
  await page.keyboard.type('88');
  await page.keyboard.press('Enter');
  await cel(8, 'tarief').click();
  const greep = page.locator('#functies .vulgreep');
  assert.equal(await greep.count(), 1);
  const g = await greep.boundingBox();
  const doel = await cel(11, 'tarief').boundingBox();
  await page.mouse.move(g.x + 3, g.y + 3);
  await page.mouse.down();
  await page.mouse.move(doel.x + 10, doel.y + 8, { steps: 5 });
  assert.equal(await page.locator('#functies td.vuldoel').count(), 3);
  await page.mouse.up();
  assert.deepEqual(await tarieven(8, 12), [88, 88, 88, 88]);
  const voor = await stand(page, 'p.functies[11].tarief');
  await page.keyboard.press('Control+z');
  assert.deepEqual((await tarieven(8, 11)), [88, 77, 77], 'één stap terug: alle doorgevoerde cellen');
  assert.equal(voor, 88);
});

test('Ctrl+D voert de bovenste rij van het blok omlaag door', async () => {
  await cel(8, 'tarief').click();
  await page.keyboard.type('91');
  await page.keyboard.press('Enter');
  await cel(8, 'tarief').click();
  await cel(10, 'tarief').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+d');
  assert.deepEqual(await tarieven(8, 11), [91, 91, 91]);
});

test('knippen kopieert en maakt het blok leeg', async () => {
  await cel(9, 'tarief').click();
  await cel(10, 'tarief').click({ modifiers: ['Shift'] });
  assert.equal(await kopieer('cut'), '91\n91');
  const [x, y] = await tarieven(9, 11);
  assert.ok(!x && !y);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
