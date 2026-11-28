// Rooktest op de proefversie (npm run artifact): via http geladen laadt de app het VBG-voorbeeld.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from './helpers.mjs';

let browser, server, page;
const errors = [];
const DIR = new URL('../../dist-artifact/', import.meta.url);

before(async () => {
  server = createServer(async (req, res) => {
    const naam = req.url === '/' ? 'begrotingsapp.html' : req.url.slice(1);
    try {
      const body = await readFile(new URL(naam, DIR));
      res.writeHead(200, { 'content-type': naam.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/json' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  }).listen(0);
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/`);
});
after(async () => { await browser?.close(); server?.close(); });

test('het voorbeeld wordt geladen en de begroting toont het totaal', async () => {
  await page.waitForFunction(() => window.__begrotingsapp?.store.get().meta.projectnummer === '000996');
  await page.click('.tab[data-tab=begroting]');
  assert.match(await page.textContent('#view-begroting .kop'), /€ 390\.787/);
  assert.equal((await page.textContent('#peil .pill')).trim(), 'open');
  assert.deepEqual(errors, []);
});

test('na herladen wordt het voorbeeld niet als "laatste werk" aangeboden', async () => {
  await page.reload();
  await page.waitForTimeout(800);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.equal(await page.evaluate(() => window.__begrotingsapp.store.get().meta.projectnummer), '000996');
});
