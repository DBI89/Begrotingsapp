import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, openApp, importeerVbg, stand, tab } from './helpers.mjs';

let browser, page;
const errors = [];
const codeCel = (kort) => page.locator(`#scope td[data-k=code]:text-is("${kort}")`);

before(async () => {
  browser = await chromium.launch();
  page = await openApp(browser, errors);
  await importeerVbg(page);
  await tab(page, 'scope');
});
after(async () => browser?.close());

test('boom toont project, werkdomeinen, werkpakketten en activiteiten met korte codes', async () => {
  assert.equal(await page.locator('#scope tbody tr').count(), 34);
  assert.equal(await codeCel('1.2.2').count(), 1);
});

test('+ Activiteit onder een werkpakket krijgt het volgende nummer; naam typen', async () => {
  await codeCel('1.2').click();
  await page.click('[data-scope=activiteit]');
  assert.ok(await stand(page, "p.elementen.some((e) => e.code === '000996.1.2.4')"));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('Opstellen as-built Voorofsepolder');
  await page.keyboard.press('Enter');
  assert.equal(await stand(page, "p.elementen.find((e) => e.code === '000996.1.2.4').naam"), 'Opstellen as-built Voorofsepolder');
});

test('verwijderen vraagt bevestiging', async () => {
  await codeCel('1.2.4').click();
  await page.click('[data-scope=verwijderen]');
  await page.click('dialog .d-foot button.primary');
  assert.equal(await stand(page, "p.elementen.some((e) => e.code === '000996.1.2.4')"), false);
  await codeCel('1.2').click();
  await page.click('[data-scope=activiteit]');
  assert.ok(await stand(page, "p.elementen.some((e) => e.code === '000996.1.2.5')"), 'verwijderd nummer wordt niet hergebruikt');
});

test('scope exporteren levert een scopebestand', async () => {
  const dl = page.waitForEvent('download');
  await page.click('[data-scope=exporteren]');
  const d = await dl;
  assert.equal(d.suggestedFilename(), '000996.scope.json');
  const s = JSON.parse(await readFile(await d.path(), 'utf8'));
  assert.equal(s.format, 'scope');
  assert.equal(s.elementen.length, 35);
});

test('geen fouten in de console', () => assert.deepEqual(errors, []));
