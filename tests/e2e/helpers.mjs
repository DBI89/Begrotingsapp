// Gedeelde hulpen voor de e2e-tests op de gebouwde app (npm run build && npm run e2e).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
export const APP = new URL('../../dist/begrotingsapp.html', import.meta.url).href;
export const WERKBOEK = fileURLToPath(new URL('../fixtures/VBG-Kostenvoortgang_v2.2.xlsx', import.meta.url));

/** Nieuwe pagina met een vaste gebruikersnaam; verzamelt fouten in errors. */
export async function openApp(browser, errors) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await page.addInitScript(() => localStorage.setItem('begrotingsapp:user', 'Test Gebruiker'));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(APP);
  return page;
}

/** Importeert het VBG-werkboek met projectnummer 000996 en sluit het rapport. */
export async function importeerVbg(page) {
  await page.click('[data-action=import]');
  const chooser = page.waitForEvent('filechooser');
  await page.click('dialog .opt >> nth=0');
  await (await chooser).setFiles(WERKBOEK);
  await page.fill('dialog input[name=projectnummer]', '000996');
  await page.click('dialog .d-foot button.primary');
  await page.waitForSelector('dialog[open] .d-head:has-text("Import gereed")');
  await page.click('dialog .d-foot button');
}

/** Subtabbladen en hun hoofdtab: een test opent ze via de hoofdtab. */
const SUBTAB = { uren: 'administratie', voortgang: 'administratie', wijzigingen: 'administratie', facturen: 'administratie', bonverzoek: 'administratie', budgetbesteding: 'inzichten', capaciteit: 'inzichten', termijnen: 'inzichten', analyse: 'inzichten' };
export async function tab(page, naam) {
  // Scope heeft geen eigen tabblad: via de knop onder Project › Koppelingen.
  if (naam === 'scope') { await page.click('.tab[data-tab=project]'); return page.click('#knop-scope'); }
  const ouder = SUBTAB[naam];
  if (!ouder) return page.click(`.tab[data-tab=${naam}]`);
  await page.click(`.tab[data-tab=${ouder}]`);
  return page.click(`#view-${ouder} .subtab[data-sub=${naam}]`);
}
export const stand = (page, expr) => page.evaluate(`(() => { const s = window.__begrotingsapp.store; const p = s.get(); return (${expr}); })()`);
