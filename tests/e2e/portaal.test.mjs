// Browsertests koppeling met het Projectportaal: de app draait als apps/kosten.html met een geïnjecteerde context
// en geheugenadapter (window.__portaalTestAdapter), en één keer zonder context (los, zoals nu).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium, WERKBOEK } from './helpers.mjs';

const APP = new URL('../../dist/begrotingsapp.html', import.meta.url);
const SCOPE = JSON.parse(readFileSync(new URL('../../voorbeelden/vbg-gemalen.scope.json', import.meta.url), 'utf8'));
const BEGROTING = readFileSync(new URL('../../voorbeelden/vbg-gemalen.begroting.json', import.meta.url), 'utf8');

// Projectstructuur 000996 (zoals uitScope van het portaal die maakt) met objecten; 000996.1.2 hoort bij Voorofsepolder.
const PID = SCOPE.projectId;
const obj = (id, code, naam, ouderId = null) => ({ id, code, naam, objecttype: 'Gemaal', niveau: ouderId ? 2 : 1, ouderId, uri: null });
const V = obj('obj-v', 'GV', 'Gemaal <i>Voorofsepolder</i>');
const VPK = obj('obj-v-pk', 'GV.PK', 'Pompkelder', V.id);
const D = obj('obj-d', 'GD', 'Gemaal Doespolder');
const structuur = {
  format: 'projectstructuur', schemaVersion: 1, projectId: PID,
  project: { nummer: '000996', naam: 'Van Boekel - Gemalen', opdrachtgever: 'Waterschap', start: '2025-12-29', eind: null },
  fasen: [...SCOPE.fasen], objecten: [V, VPK, D],
  wbs: SCOPE.elementen.map((e) => ({ ...e, objectIds: e.code === '000996.1.2' ? [V.id] : e.code === '000996.1.1' ? [D.id] : [] })),
  team: [{ id: 't1', naam: 'Anna de Vries', organisatie: 'Van Boekel', rol: 'Projectleider', email: '' }],
  bijgewerkt: '2026-12-08T00:00:00Z',
};
const STRUCTUUR = { [`projecten/${PID}`]: structuur };
const MET_BEGROTING = { ...STRUCTUUR, [`projecten/${PID}/appstaat/kosten-0`]: { deel: 0, totaal: 1, rev: 'r1', tekst: BEGROTING } };
const SAM = `projecten/${PID}/samenvattingen/kosten`;
const STAAT = `projecten/${PID}/appstaat/kosten`; // wijzer naar de actuele versie (Ruling 24)
const OUD_STAAT = `projecten/${PID}/appstaat/kosten-0`; // oud formaat, wordt nog gelezen

// Vóór de scripts van de app: context in sessionStorage en een geheugenadapter (inhoud zichtbaar als window.__docs).
function injecteer({ docs, context }) {
  localStorage.setItem('begrotingsapp:user', 'Test Gebruiker');
  if (context) sessionStorage.setItem('portaal:context', JSON.stringify(context));
  const map = new Map(Object.entries(docs).map(([k, v]) => [k, JSON.stringify(v)]));
  window.__docs = map;
  window.__portaalTestAdapter = {
    async lees(p) { return map.has(p) ? JSON.parse(map.get(p)) : null; },
    async schrijf(p, d) {
      if (window.__faalSchrijf) throw new Error('opslag weg');
      map.set(p, JSON.stringify(d));
      window.__meld?.(p);
    },
    async verwijder(p) { map.delete(p); },
    async lijst(c) {
      const diepte = c.split('/').length + 1;
      return [...map.keys()].filter((k) => k.startsWith(c + '/') && k.split('/').length === diepte)
        .map((k) => ({ id: k.split('/').pop(), data: JSON.parse(map.get(k)) }));
    },
  };
}

let browser, server, basis;
before(async () => {
  server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    if (req.url.startsWith('/apps/kosten.html')) { res.end(readFileSync(APP)); return; }
    if (req.url.startsWith('/index.html')) { res.end('<!doctype html><title>Projectportaal</title><p>portaal</p>'); return; }
    res.statusCode = 404;
    res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open({ docs = STRUCTUUR, objectId = null, context = true, hash = '' } = {}) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const fouten = [];
  page.on('pageerror', (e) => fouten.push(e.message));
  await page.addInitScript(injecteer, { docs, context: context ? { projectId: PID, objectId } : null });
  await page.goto(`${basis}/apps/kosten.html${hash}`);
  return { page, fouten };
}
const state = (page) => page.evaluate(() => window.__begrotingsapp.store.get());
const docs = (page) => page.evaluate(() => Object.fromEntries([...window.__docs].map(([k, v]) => [k, JSON.parse(v)])));
const backupKopie = (page) => page.evaluate(() => localStorage.getItem('begrotingsapp:backup'));
const wachtOpProject = (page) => page.waitForFunction(() => window.__begrotingsapp.store.get().meta.projectnummer === '000996');
const wachtOpOpslag = (page) => page.waitForFunction((pad) => window.__docs.has(pad), SAM, { timeout: 5000 });
const codesVan = (page, sel) => page.$$eval(sel, (rijen) => {
  const p = window.__begrotingsapp.store.get();
  return rijen.map((tr) => p.elementen.find((e) => e.id === tr.dataset.id)?.code);
});
async function tab(page, naam) {
  if (naam === 'scope') { await page.click('.tab[data-tab=project]'); return page.click('#knop-scope'); }
  if (naam === 'voortgang') { await page.click('.tab[data-tab=administratie]'); return page.click('#view-administratie .subtab[data-sub=voortgang]'); }
  return page.click(`.tab[data-tab=${naam}]`);
}

test('met context, nog geen appstaat: nieuw project uit de structuur, geen bestandsdialoog, scope alleen-lezen, knop "← Portaal"', async () => {
  const { page, fouten } = await open();
  await wachtOpProject(page);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('dialog[open]').count(), 0, 'geen dialoog (bestand, herstellen of naam)');
  const p = await state(page);
  assert.equal(p.meta.projectId, PID);
  assert.equal(p.meta.naam, 'Van Boekel - Gemalen');
  assert.equal(p.meta.startdatum, '2025-12-29');
  assert.equal(p.elementen.length, 34);
  assert.equal(p.scopeBron.bestandsnaam, 'Projectportaal');
  for (const a of ['new', 'open', 'save']) assert.equal(await page.locator(`[data-action=${a}]`).isVisible(), false, a);
  assert.equal(await page.locator('[data-action=import]').isVisible(), true);
  assert.match(await page.textContent('#file-state'), /^Projectportaal/);
  // scope-tab alleen-lezen: niveau 1–4 niet te wijzigen, geen "bijwerken uit bestand"
  await tab(page, 'scope');
  assert.match(await page.textContent('#view-scope .banner-info'), /Projectportaal/);
  assert.equal(await page.locator('[data-scope=bijwerken]').isVisible(), false);
  await page.locator('#scope td[data-k=code]:text-is("1.2")').click();
  await page.click('[data-scope=activiteit]');
  assert.equal((await state(page)).elementen.length, 34);
  await page.getByRole('button', { name: '← Portaal' }).click();
  await page.waitForURL(`${basis}/index.html#start`);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('met appstaat en filter Voorofsepolder: overzicht en voortgang tonen alleen 000996.1.2.*; ✕ heft het filter op', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING, objectId: V.id });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await tab(page, 'overzicht');
  const balk = page.locator('#view-overzicht .filterbalk');
  await balk.waitFor();
  assert.equal((await balk.innerText()).replace(/\s+/g, ' ').trim(), 'Gefilterd op Gemaal <i>Voorofsepolder</i> ✕');
  assert.equal(await balk.locator('i').count(), 0); // tekst, geen markup
  const codes = await codesVan(page, '#overzicht tbody tr.r:not([hidden])');
  assert.ok(codes.includes('000996.1.2'));
  assert.ok(codes.includes('000996.1.2.2'));
  for (const c of codes) assert.ok(c === '000996.1.2' || c.startsWith('000996.1.2.'), c);

  await tab(page, 'voortgang');
  await page.locator('#view-voortgang .filterbalk').waitFor();
  const namen = await page.locator('#voortgang tbody td[data-k=code]').allTextContents();
  assert.ok(namen.length > 1);
  for (const c of namen) assert.ok(c === '1.2' || c.startsWith('1.2.'), c);

  await tab(page, 'overzicht');
  await balk.getByRole('button', { name: '✕' }).click();
  assert.equal(await page.locator('.filterbalk').count(), 0);
  assert.equal((await codesVan(page, '#overzicht tbody tr.r:not([hidden])')).length, 34);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('na een wijziging: na 1 s appstaat en samenvatting in het portaal (uit de actuele stand); opnieuw openen geeft hetzelfde', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await wachtOpOpslag(page); // de opslag bij de start
  await page.evaluate(() => window.__begrotingsapp.store.mutate('wijziging', (p) => { p.wijzigingen[0].status = 'Goedgekeurd'; }));
  assert.equal((await docs(page))[SAM].wijzigingen[0].status, 'Pijplijn', 'debounce: nog niet direct');
  await page.evaluate(() => window.__begrotingsapp.store.mutate('wijziging', (p) => { p.wijzigingen[1].bedrag = 1234; }));
  await page.waitForFunction((pad) => JSON.parse(window.__docs.get(pad)).wijzigingen[1].bedrag === 1234, SAM, { timeout: 5000 });
  const opgeslagen = await docs(page);
  const sam = opgeslagen[SAM];
  assert.equal(sam.app, 'kosten');
  assert.equal(sam.peilperiode, 12);
  assert.equal(sam.wijzigingen.length, 8);
  assert.equal(sam.wijzigingen[0].status, 'Goedgekeurd');
  assert.equal(sam.wijzigingen[1].bedrag, 1234, 'samenvatting uit de stand op het moment van schrijven');
  assert.equal(sam.perWbs.length, SCOPE.elementen.filter((e) => e.niveau === 4).length);
  assert.ok(opgeslagen[STAAT]);
  assert.match(await page.textContent('#file-state'), /opgeslagen/);
  assert.equal(await backupKopie(page), null);
  assert.deepEqual(fouten, []);
  await page.close();

  const tweede = await open({ docs: opgeslagen });
  await tweede.page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  const p = await state(tweede.page);
  assert.equal(p.wijzigingen[1].bedrag, 1234);
  assert.equal(p.elementen.length, 34);
  assert.deepEqual(tweede.fouten, []);
  await tweede.page.close();
});

test('portaalmodus schrijft geen browserkopie (begrotingsapp:backup), ook niet na een wijziging of peilperiode', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  assert.equal(await backupKopie(page), null);
  await page.evaluate(() => window.__begrotingsapp.store.mutate('naam', (p) => { p.meta.omschrijving = 'x'; }));
  await page.evaluate(() => window.__begrotingsapp.store.bekijkPeriode(11));
  await wachtOpOpslag(page);
  assert.equal(await backupKopie(page), null);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('appstaat niet te laden: alleen lezen, portaallabel, geen browserkopie, geen bestandsacties, niets overschreven', async () => {
  const kapot = { ...STRUCTUUR, [OUD_STAAT]: { deel: 0, totaal: 1, rev: 'r1', tekst: 'kapot' } };
  const { page, fouten } = await open({ docs: kapot });
  await page.waitForSelector('dialog[open] .d-head:has-text("Begroting niet geladen")');
  await page.click('dialog[open] .d-foot button');
  assert.equal(await page.evaluate(() => window.__begrotingsapp.store.isReadOnly()), true);
  assert.match(await page.textContent('#file-state'), /^Projectportaal.*alleen lezen/);
  assert.match(await page.textContent('#banner'), /portaal/);
  assert.equal(await backupKopie(page), null);
  for (const a of ['new', 'open', 'save']) assert.equal(await page.locator(`[data-action=${a}]`).isVisible(), false, a);
  let kiezer = false;
  page.on('filechooser', () => { kiezer = true; });
  await page.keyboard.press('Control+o');
  await page.keyboard.press('Control+s');
  await page.evaluate(() => window.__begrotingsapp.store.bekijkPeriode(11));
  await page.waitForTimeout(1300);
  assert.equal(kiezer, false);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.deepEqual(await docs(page), kapot);
  assert.equal(await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; }), false);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('werkboekimport in het portaal: scope meteen weer gekoppeld en bewaard; opnieuw openen geeft geen dubbele WBS-regels', async () => {
  const { page, fouten } = await open();
  await wachtOpProject(page);
  await page.click('[data-action=import]');
  await page.waitForSelector('dialog[open] .d-head:has-text("Begroting vervangen")');
  await page.click('dialog[open] .d-foot button.primary');
  const kiezer = page.waitForEvent('filechooser');
  await page.click('dialog .opt >> nth=0');
  await (await kiezer).setFiles(WERKBOEK);
  await page.fill('dialog input[name=projectnummer]', '000996');
  await page.click('dialog .d-foot button.primary');
  await page.waitForSelector('dialog[open] .d-head:has-text("Import gereed")');
  await page.click('dialog .d-foot button');
  await page.waitForFunction((pid) => {
    const p = window.__begrotingsapp.store.get();
    return p.meta.projectId === pid && p.scopeBron?.bestandsnaam === 'Projectportaal' && p.begrotingsregels.length > 0;
  }, PID, { timeout: 5000 });
  // bewaard in het portaal (de appstaat is in delen opgeslagen): de gekoppelde begroting met regels
  await page.waitForFunction((pid) => {
    const w = window.__docs.get(`projecten/${pid}/appstaat/kosten`);
    if (!w) return false;
    const { rev, totaal } = JSON.parse(w);
    const delen = [...window.__docs].filter(([k]) => k.startsWith(`projecten/${pid}/appstaat/kosten-${rev}-`)).map(([, v]) => JSON.parse(v));
    if (delen.length !== totaal) return false;
    const p = JSON.parse(delen.sort((a, b) => a.deel - b.deel).map((d) => d.tekst).join(''));
    return p.meta.projectId === pid && p.scopeBron?.bestandsnaam === 'Projectportaal' && p.begrotingsregels.length > 0;
  }, PID, { timeout: 5000 });
  const na = await state(page);
  const opgeslagen = await docs(page);
  assert.equal(await backupKopie(page), null);
  assert.deepEqual(fouten, []);
  await page.close();

  const tweede = await open({ docs: opgeslagen });
  await tweede.page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await tweede.page.waitForTimeout(300);
  const p = await state(tweede.page);
  assert.equal(p.elementen.length, na.elementen.length);
  assert.equal(new Set(p.elementen.map((e) => e.code)).size, p.elementen.length);
  assert.equal(p.elementen.length, 34);
  assert.equal(p.begrotingsregels.length, na.begrotingsregels.length);
  assert.equal(await tweede.page.locator('dialog[open]').count(), 0);
  assert.deepEqual(tweede.fouten, []);
  await tweede.page.close();
});

test('bij de start zonder wijziging: appstaat en samenvatting kosten in het portaal (nog geen appstaat)', async () => {
  const { page, fouten } = await open();
  await wachtOpProject(page);
  await wachtOpOpslag(page);
  const d = await docs(page);
  assert.equal(d[SAM].app, 'kosten');
  assert.equal(d[SAM].perWbs.length, SCOPE.elementen.filter((e) => e.niveau === 4).length);
  assert.ok(d[STAAT]);
  assert.equal(await backupKopie(page), null);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('import met een ander projectnummer: geweigerd vóór vervangen; store en portaal ongewijzigd', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await wachtOpOpslag(page);
  await page.waitForTimeout(300);
  const voor = await docs(page);
  const p0 = await state(page);
  await page.click('[data-action=import]');
  await page.waitForSelector('dialog[open] .d-head:has-text("Begroting vervangen")');
  await page.click('dialog[open] .d-foot button.primary');
  const kiezer = page.waitForEvent('filechooser');
  await page.click('dialog .opt >> nth=0');
  await (await kiezer).setFiles(WERKBOEK);
  await page.fill('dialog input[name=projectnummer]', '000123');
  await page.click('dialog .d-foot button.primary');
  await page.waitForSelector('text=/hoort bij project 000123/');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('dialog[open]').count(), 0, 'geen "Import gereed"');
  const p = await state(page);
  assert.equal(p.meta.projectnummer, '000996');
  assert.equal(p.meta.projectId, PID);
  assert.equal(JSON.stringify(p), JSON.stringify(p0));
  assert.deepEqual(await docs(page), voor);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('zonder context: de app opent zoals nu (bestandsknoppen, geen portaalknop, niets naar de adapter)', async () => {
  const { page, fouten } = await open({ context: false });
  await page.waitForSelector('#view-project');
  await page.waitForTimeout(500);
  for (const a of ['new', 'open', 'save', 'import']) assert.equal(await page.locator(`[data-action=${a}]`).isVisible(), true, a);
  assert.equal(await page.getByRole('button', { name: '← Portaal' }).count(), 0);
  assert.equal(await page.locator('.filterbalk').count(), 0);
  await page.evaluate(() => window.__begrotingsapp.store.mutate('naam', (p) => { p.meta.naam = 'Los'; }));
  await page.waitForTimeout(1300);
  assert.deepEqual(Object.keys(await docs(page)), [`projecten/${PID}`]);
  assert.match(await page.textContent('#file-state'), /Niet opgeslagen/);
  assert.ok(await backupKopie(page), 'losse app bewaart wel een browserkopie');
  assert.deepEqual(fouten, []);
  await page.close();
});

// ---------- Eindreview ----------

const waarschuwtBijWeggaan = (page) => page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
async function laatOpslaanMislukken(page) {
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await wachtOpOpslag(page);
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.__faalSchrijf = true; });
  await page.evaluate(() => window.__begrotingsapp.store.mutate('wijziging', (p) => { p.wijzigingen[1].bedrag = 4321; }));
  await page.getByRole('button', { name: '← Portaal' }).click();
  await page.waitForSelector('dialog[open] .d-head:has-text("Niet opgeslagen")');
}

test('item 1: opslaan mislukt → "← Portaal" blijft met "Niet opgeslagen"; opnieuw proberen bewaart en gaat terug', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING });
  const geschreven = [];
  await page.exposeFunction('__meld', (p) => { geschreven.push(p); });
  await laatOpslaanMislukken(page);
  assert.equal(page.url(), `${basis}/apps/kosten.html`);
  assert.equal(await waarschuwtBijWeggaan(page), true, 'beforeunload waarschuwt nog');
  await page.click('dialog[open] .d-foot >> text=Opnieuw proberen');
  await page.waitForSelector('dialog[open] .d-head:has-text("Niet opgeslagen")');
  assert.equal(page.url(), `${basis}/apps/kosten.html`);
  await page.evaluate(() => { window.__faalSchrijf = false; });
  geschreven.length = 0;
  await Promise.all([page.waitForURL(`${basis}/index.html#start`), page.click('dialog[open] .d-foot >> text=Opnieuw proberen')]);
  assert.ok(geschreven.includes(STAAT), geschreven.join(','));
  assert.deepEqual(fouten, []);
  await page.close();
});

test('item 1: opslaan mislukt → "Toch teruggaan" gaat zonder opslaan terug', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING });
  await laatOpslaanMislukken(page);
  await Promise.all([page.waitForURL(`${basis}/index.html#start`), page.click('dialog[open] .d-foot >> text=Toch teruggaan')]);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('item 5 en 10: met objectfilter start de app op Overzicht (filter zichtbaar); "← Portaal" gaat naar het object', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING, objectId: V.id });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await page.locator('#view-overzicht .filterbalk').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.tab.on').getAttribute('data-tab'), 'overzicht');
  assert.equal(await page.locator('#view-overzicht').evaluate((v) => v.classList.contains('on')), true);
  await Promise.all([page.waitForURL(`${basis}/index.html#object-${V.id}`), page.getByRole('button', { name: '← Portaal' }).click()]);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('item 5: zonder objectfilter blijft de starttab zoals nu', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await page.waitForTimeout(300);
  const los = await open({ context: false });
  await los.page.waitForTimeout(800);
  assert.equal(await page.locator('.tab.on').getAttribute('data-tab'), await los.page.locator('.tab.on').getAttribute('data-tab'));
  assert.deepEqual([...fouten, ...los.fouten], []);
  await page.close(); await los.page.close();
});

test('item 3: context alleen in de hash → portaalmodus', async () => {
  const { page, fouten } = await open({ docs: MET_BEGROTING, context: false, hash: `#p-${PID}` });
  await wachtOpProject(page);
  assert.match(await page.textContent('#file-state'), /^Projectportaal/);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('item 3: context maar portaal niet bereikbaar → melding, geen voorbeeld of browserkopie', async () => {
  const { page, fouten } = await open({ docs: {} });
  const melding = page.locator('[role=alertdialog]', { hasText: 'Projectportaal niet bereikbaar' });
  await melding.waitFor();
  await page.waitForTimeout(500);
  const p = await state(page);
  assert.equal(p.meta.projectnummer, '000000', 'geen voorbeeldproject');
  assert.equal(await page.locator('dialog[open]').count(), 0, 'geen herstelvraag');
  assert.equal(await backupKopie(page), null);
  assert.deepEqual(await docs(page), {});
  assert.equal(await melding.getByRole('button', { name: 'Opnieuw proberen' }).count(), 1);
  await Promise.all([page.waitForURL(`${basis}/index.html#start`), melding.getByRole('button', { name: '← Portaal' }).click()]);
  assert.deepEqual(fouten, []);
  await page.close();
});

test('staf gekoppeld aan Projectorganisatie: op naam gekoppeld en bijgewerkt (AFAS-naam bewaard), nieuw persoon zonder functiegroep, organisatie en inactief niet; naam/rol/bedrijf alleen-lezen, geen "+ Medewerker"', async () => {
  const team = [
    { id: 'p-davy', naam: 'D. Bijleveld-Jansen', rol: 'Integraal ontwerpleider', organisatie: 'Nobleo', soort: 'persoon' },
    { id: 'p-ruud', naam: 'ruud steenbrink ', rol: 'Constructeur', organisatie: 'Nobleo' },
    { id: 'p-nieuw', naam: 'Nina Nieuw', rol: 'Tekenaar', organisatie: 'Van Boekel', soort: 'persoon' },
    { id: 'p-ws', naam: 'Waterschap', rol: 'Opdrachtgever', soort: 'organisatie' },
    { id: 'p-weg', naam: 'Olaf Oud', rol: 'Adviseur', actief: false },
  ];
  // Davy staat in de begroting onder zijn AFAS-naam; eerst op naam koppelen, dan hernoemen in het portaal.
  const eerst = { ...MET_BEGROTING, [`projecten/${PID}`]: { ...structuur, team: [{ ...team[0], naam: 'Davy Bijleveld' }, ...team.slice(1)] } };
  const { page, fouten } = await open({ docs: eerst });
  await page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  await wachtOpOpslag(page);
  let p = await state(page);
  assert.equal(p.staf.length, 14, '13 + Nina; geen Waterschap, geen Olaf');
  assert.equal(p.staf.find((s) => s.naam === 'Davy Bijleveld').portaalId, 'p-davy');
  const ruud = p.staf.find((s) => s.portaalId === 'p-ruud');
  assert.equal(ruud.naam, 'ruud steenbrink');
  assert.equal(ruud.afasNaam, undefined, 'alleen hoofdletters anders: AFAS-uren vallen er nog op');
  assert.equal(ruud.rol, 'Constructeur');
  assert.equal(ruud.functieId, 'Functie 11', 'functiegroep blijft lokaal');
  const nina = p.staf.find((s) => s.portaalId === 'p-nieuw');
  assert.deepEqual([nina.naam, nina.rol, nina.bedrijf, nina.functieId], ['Nina Nieuw', 'Tekenaar', 'Van Boekel', '']);

  await page.click('.tab[data-tab=begroting]'); await page.click('#view-begroting .subtab[data-sub=staf]');
  assert.equal(await page.locator('[data-staf=nieuw]').isVisible(), false);
  assert.match(await page.locator('.toolbar:has([data-staf=verwijderen]) .hint').textContent(), /beheerd in Projectorganisatie \(Projectportaal\)/);
  assert.match(await page.locator('[data-staf=zonder-functie]').textContent(), /functiegroep invullen/);
  const ninaRij = page.locator('#staf tbody tr').filter({ hasText: 'Nina Nieuw' });
  assert.match(await ninaRij.locator('td[data-k=functie]').getAttribute('class'), /functie-leeg/);
  for (const k of ['naam', 'rol', 'bedrijf']) assert.match(await ninaRij.locator(`td[data-k=${k}]`).getAttribute('class'), /\bro\b/, k);
  assert.doesNotMatch(await ninaRij.locator('td[data-k=functie]').getAttribute('class'), /\bro\b/);
  assert.match(await page.locator('#staf thead th', { hasText: 'Naam' }).first().getAttribute('title'), /beheerd in Projectorganisatie \(Projectportaal\)/);
  // Functiegroep invullen kan hier.
  await page.evaluate(() => window.__begrotingsapp.store.mutate('functie', (q) => { q.staf.find((s) => s.portaalId === 'p-nieuw').functieId = 'Functie 03'; }));
  await page.waitForFunction(() => !document.querySelector('[data-staf=zonder-functie]'));
  // Verwijderen van een gekoppeld lid wordt geweigerd.
  await ninaRij.locator('td[data-k=rol]').click();
  await page.click('[data-staf=verwijderen]');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.equal((await state(page)).staf.length, 14);
  await page.waitForFunction(() => /opgeslagen/.test(document.querySelector('#file-state')?.textContent || ''));
  await page.waitForTimeout(1500); // debounce: de opslag na de functiewijziging
  const opgeslagen = await docs(page);
  assert.deepEqual(fouten, []);
  await page.close();

  // Tweede start: Davy hernoemd in Projectorganisatie, Nina verdwenen. AFAS-naam bewaard, niemand verwijderd.
  opgeslagen[`projecten/${PID}`] = { ...structuur, team: team.filter((l) => l.id !== 'p-nieuw') };
  const tweede = await open({ docs: opgeslagen });
  await tweede.page.waitForFunction(() => window.__begrotingsapp.store.get().begrotingsregels.length > 0);
  p = await state(tweede.page);
  assert.equal(p.staf.length, 14);
  const davy = p.staf.find((s) => s.portaalId === 'p-davy');
  assert.deepEqual([davy.naam, davy.afasNaam, davy.rol, davy.functieId], ['D. Bijleveld-Jansen', 'Davy Bijleveld', 'Integraal ontwerpleider', 'Functie 12']);
  assert.equal(p.staf.find((s) => s.portaalId === 'p-nieuw').functieId, 'Functie 03');
  // De AFAS-uren van Davy blijven bij hem: in Capaciteit geen rij "Davy Bijleveld" buiten de staf, wel werkelijke uren bij hem.
  assert.ok(p.uren.regels.some((r) => r.naam === 'Davy Bijleveld'));
  await tweede.page.click('.tab[data-tab=inzichten]'); await tweede.page.click('#view-inzichten .subtab[data-sub=capaciteit]');
  await tweede.page.locator('#capaciteit tbody tr').first().waitFor();
  assert.equal(await tweede.page.locator('#capaciteit tbody tr[data-naam="Davy Bijleveld"]').count(), 0);
  assert.ok(await tweede.page.locator('#capaciteit tbody tr[data-soort=werkelijk][data-naam="D. Bijleveld-Jansen"]').count() > 0);
  await tweede.page.click('.tab[data-tab=begroting]'); await tweede.page.click('#view-begroting .subtab[data-sub=staf]');
  const davyRij = tweede.page.locator('#staf tbody tr').filter({ hasText: 'D. Bijleveld-Jansen' });
  assert.equal((await davyRij.locator('td[data-k=afasNaam]').textContent()).trim(), 'Davy Bijleveld');
  // Nina is uit Projectorganisatie verdwenen: zichtbaar met de tag "niet meer in Projectorganisatie", Davy niet.
  const ninaTwee = tweede.page.locator('#staf tbody tr').filter({ hasText: 'Nina Nieuw' });
  assert.match(await ninaTwee.locator('td[data-k=naam]').getAttribute('class'), /niet-in-portaal/);
  assert.equal(await ninaTwee.locator('td[data-k=naam]').evaluate((td) => getComputedStyle(td, '::after').content), '"niet meer in Projectorganisatie"');
  assert.doesNotMatch(await davyRij.locator('td[data-k=naam]').getAttribute('class'), /niet-in-portaal/);
  assert.deepEqual(tweede.fouten, []);
  await tweede.page.close();
});

test('staf zonder portaalcontext: "+ Medewerker" zichtbaar, geen AFAS-naamkolom', async () => {
  const { page, fouten } = await open({ context: false });
  await page.waitForFunction(() => !!window.__begrotingsapp?.store.get());
  await page.click('.tab[data-tab=begroting]'); await page.click('#view-begroting .subtab[data-sub=staf]');
  assert.equal(await page.locator('[data-staf=nieuw]').isVisible(), true);
  assert.equal(await page.locator('#staf thead th', { hasText: 'AFAS-naam' }).count(), 0);
  assert.deepEqual(fouten, []);
  await page.close();
});
