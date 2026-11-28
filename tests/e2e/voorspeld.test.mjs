import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, openApp, importeerVbg, tab } from './helpers.mjs';

let browser, page;
const errors = [];
before(async () => { browser = await chromium.launch(); page = await openApp(browser, errors); await importeerVbg(page); });
after(async () => browser?.close());

test('gekoppelde planning met rondes: kolom % volgens planning en controle 15', async () => {
  const planning = {
    activities: [
      { id: 'a', level: 4, kind: 'task', wbsCode: '000996.1.1.1', duration: 40 },
      { id: 't1', level: 6, kind: 'task', duration: 10 },
      { id: 't2', level: 6, kind: 'task', duration: 30 },
    ],
    baselines: [{ nr: 1, entries: { a: { start: '2026-02-02', end: '2026-03-27', duration: 40 }, t1: { duration: 10 }, t2: { duration: 30 } } }],
    rounds: [{ date: '2026-11-20', entries: { t1: { pct: 100 }, t2: { pct: 0 } } }],
  };
  await tab(page, 'project');
  const chooser = page.waitForEvent('filechooser');
  await page.click('text=Planningsbestand koppelen…');
  await (await chooser).setFiles({ name: 'vbg.planning.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(planning)) });
  await page.click('dialog .d-foot button');
  await tab(page, 'voortgang');
  const cel = page.locator('#voortgang tbody tr').filter({ has: page.locator('td[data-k=code]:text-is("1.1.1")') }).locator('td[data-k=plan]');
  assert.equal((await cel.textContent()).trim(), '25%');
  assert.match(await cel.getAttribute('class'), /ro/);
  await tab(page, 'controles');
  await page.click('.controle[data-nr="15"] .kop-c');
  assert.match(await page.textContent('.controle[data-nr="15"] .items'), /ingevuld 100%, volgens planning 25%/);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
