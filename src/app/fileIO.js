// Projectbestand openen en opslaan (File System Access API), automatisch opslaan, browserkopie en lock.
// Aangepast uit planningsapp/src/app/fileIO.js.
import { h, toast, dialog, promptDialog, confirmDialog, parseDateInput } from './ui.js';
import { serializeProject, parseProject, lockStatus, releaseLock } from '../core/storage.js';
import { createProject } from '../core/model.js';
import { berekenStand } from '../core/voortgang.js';

const BACKUP_KEY = 'begrotingsapp:backup';
const USER_KEY = 'begrotingsapp:user';
const TYPES = [{ description: 'Begrotingsbestand', accept: { 'application/json': ['.begroting.json', '.json'] } }];

// mijnLock: de lock die deze sessie op het bestand heeft. Wordt bij elke schrijfactie opnieuw gezet,
// zodat ongedaan maken (dat een oudere kopie van het project terugzet) hem niet uit het bestand haalt.
let mijnLock = null;
let store, handle = null, fileName = '', savedAt = null, saveTimer = null, pending = false, saving = Promise.resolve();
/** Draait de app in het Projectportaal? Dan geen bestanden, browserkopie of lock (los van of opslaan kan). */
let portaalModus = false;
/** In het portaal: (project) => Promise die appstaat en samenvatting bewaart; null = niets bewaren (bijv. laadfout). */
let portaalOpslag = null;
/** In het portaal: (project) => reden of null; een nieuw project met een reden wordt niet overgenomen. */
let portaalControle = null;
const inFrame = () => { try { return window.self !== window.top; } catch { return true; } };
// In een ingesloten pagina blokkeert de browser de bestandskiezer: dan uploaden/downloaden.
const supported = () => typeof window.showOpenFilePicker === 'function' && !inFrame();
const heeftInhoud = (p) => p.elementen.length > 1 || (p.uren?.regels.length ?? 0) > 0;

function ls(fn) { try { return fn(window.localStorage); } catch { return null; } }

export async function userName() {
  let name = ls((s) => s.getItem(USER_KEY));
  if (!name) {
    name = await promptDialog('Wie ben je?', 'Je naam (komt in het bestand, zodat collega\'s zien wie het open heeft en wie een periode afsloot)', '', { required: true });
    if (name) ls((s) => s.setItem(USER_KEY, name));
  }
  return name || 'Onbekend';
}

function updateLabel() {
  const el = document.getElementById('file-state');
  if (!el) return;
  const ro = store.isReadOnly() ? ' · alleen lezen' : '';
  if (portaalModus) { el.textContent = `Projectportaal${savedAt ? ` · opgeslagen ${savedAt}` : ''}${ro}`; return; }
  if (!handle) el.textContent = fileName ? `${fileName} (niet gekoppeld)${ro}` : `Niet opgeslagen${ro}`;
  else el.textContent = `${fileName}${savedAt ? ` · opgeslagen ${savedAt}` : ''}${ro}`;
}

async function writeHandle() {
  if (!handle) return;
  pending = false;
  const p = store.get();
  if (mijnLock && !store.isReadOnly()) p.lock = { ...mijnLock };
  const w = await handle.createWritable();
  await w.write(serializeProject(p));
  await w.close();
  savedAt = new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  updateLabel();
}

function backup() {
  if (portaalModus) return; // in het portaal nooit een browserkopie
  ls((s) => s.setItem(BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), fileName, project: store.get() })));
}

async function writePortaal() {
  // pending pas definitief kwijt na een geslaagde opslag; mislukt het, dan blijft de wijziging openstaan
  // (beforeunload waarschuwt, bewaarNu meldt false).
  pending = false;
  try {
    await portaalOpslag(store.get()); // altijd de actuele stand op het moment van schrijven
  } catch (e) {
    pending = true;
    throw e;
  }
  savedAt = new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  updateLabel();
}

function scheduleSave() {
  if (portaalModus) {
    // zelfde moment als de automatische opslag in een bestand: 1 s na de laatste wijziging
    if (!portaalOpslag || store.isReadOnly()) return;
    clearTimeout(saveTimer);
    pending = true;
    saveTimer = setTimeout(() => {
      saving = saving.then(writePortaal).catch((e) => toast(`Opslaan in het portaal mislukt: ${e.message}`, 6000));
    }, 1000);
    return;
  }
  backup();
  if (!handle || store.isReadOnly()) return;
  clearTimeout(saveTimer);
  pending = true;
  saveTimer = setTimeout(() => {
    saving = saving.then(writeHandle).catch((e) => toast(`Opslaan mislukt: ${e.message}`, 6000));
  }, 1000);
}

export function download(name, text, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
}

export function pickFileFallback(accept) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, style: { display: 'none' } });
    input.addEventListener('change', () => resolve(input.files[0] || null));
    document.body.append(input);
    input.click();
    setTimeout(() => input.remove(), 60000);
  });
}

async function adopt(project, newHandle, name, { forceReadOnly = false } = {}) {
  try { berekenStand(project, project.meta.peilperiode); } catch (e) { throw new Error(`Dit bestand is beschadigd: ${e.message}`); }
  const me = await userName();
  const now = new Date().toISOString();
  let readOnly = forceReadOnly;
  if (!readOnly && lockStatus(project, me, now) === 'other') {
    const choice = await dialog('Bestand is al geopend', h('p', {},
      `Dit bestand is geopend door ${project.lock.by} sinds ${new Date(project.lock.at).toLocaleString('nl-NL')}. `,
      'Werk je tegelijk, dan overschrijven jullie elkaars werk.'), [
      { label: 'Annuleren', value: null },
      { label: 'Alleen lezen', value: 'ro' },
      { label: 'Toch overnemen', value: 'take', primary: true },
    ]);
    if (!choice) return false;
    readOnly = choice === 'ro';
  }
  await releaseCurrent();
  handle = newHandle;
  fileName = name;
  savedAt = null;
  store.set(project);
  store.setReadOnly(readOnly);
  if (!readOnly && handle) {
    mijnLock = { by: me, at: now };
    await writeHandle();
  }
  updateLabel();
  return true;
}

export async function confirmLeaveUnsaved(action) {
  if (portaalModus) return true;
  if (handle || !heeftInhoud(store.get())) return true;
  return confirmDialog('Niet opgeslagen werk', `Het huidige project is niet als bestand opgeslagen. Toch ${action}? Gebruik anders eerst Opslaan.`, `Toch ${action}`);
}

export async function openProject() {
  if (portaalModus) return; // in het portaal: geen eigen bestanden
  try {
    if (!(await confirmLeaveUnsaved('openen'))) return;
    if (supported()) {
      const [fh] = await window.showOpenFilePicker({ types: TYPES });
      const denied = (await fh.requestPermission?.({ mode: 'readwrite' })) === 'denied';
      const text = await (await fh.getFile()).text();
      if (await adopt(parseProject(text), fh, fh.name, { forceReadOnly: denied }) && denied) toast('Geen schrijfrechten: het bestand is alleen-lezen geopend.', 5000);
    } else {
      const f = await pickFileFallback('.json');
      if (!f) return;
      await adopt(parseProject(await f.text()), null, f.name);
      toast('Hier kan de app niet direct terugschrijven naar het bestand. Opslaan maakt een download; gebruik de losse app in Edge of Chrome om direct op SharePoint te bewaren.', 7000);
    }
  } catch (e) {
    if (e.name !== 'AbortError') await dialog('Openen mislukt', h('p', {}, e.message));
  }
}

export async function saveProject({ saveAs = false } = {}) {
  if (portaalModus) { if (portaalOpslag && !store.isReadOnly()) { pending = true; await flushSave(); } return; }
  const p = store.get();
  if (store.isReadOnly()) { toast('Alleen-lezen geopend: opslaan is uitgeschakeld.'); return; }
  const name = `${(`${p.meta.projectnummer} ${p.meta.naam}`.trim() || 'project').replace(/[\\/:*?"<>|]/g, '-')}.begroting.json`;
  try {
    if (supported()) {
      if (!handle || saveAs) {
        const nieuw = await window.showSaveFilePicker({ suggestedName: name, types: TYPES });
        await releaseCurrent(); // Opslaan als: het oude bestand vrijgeven
        handle = nieuw;
        fileName = handle.name;
        mijnLock = { by: await userName(), at: new Date().toISOString() };
      }
      await writeHandle();
      toast('Opgeslagen.');
    } else {
      download(name, serializeProject(p));
      fileName = name;
      updateLabel();
    }
  } catch (e) {
    if (e.name !== 'AbortError') await dialog('Opslaan mislukt', h('p', {}, e.message));
  }
}

/** Dialoog voor een nieuw project: projectnummer, naam en startdatum zijn verplicht. */
export async function vraagProjectgegevens(titel = 'Nieuw project', vooraf = {}) {
  const nr = h('input', { name: 'projectnummer', value: vooraf.projectnummer || '', placeholder: 'bijv. 000996' });
  const naam = h('input', { name: 'naam', value: vooraf.naam || '' });
  const start = h('input', { name: 'startdatum', value: '', placeholder: 'dd-mm-jjjj' });
  const body = h('div', { class: 'form' },
    h('label', {}, 'Projectnummer', nr), h('label', {}, 'Projectnaam', naam), h('label', {}, 'Startdatum project', start));
  const ok = () => {
    if (!nr.value.trim() || !naam.value.trim()) { toast('Projectnummer en naam zijn verplicht.'); return false; }
    if (!parseDateInput(start.value)) { toast('Vul een geldige startdatum in (dd-mm-jjjj).'); start.focus(); return false; }
    return true;
  };
  const res = await dialog(titel, body, [{ label: 'Annuleren', value: null }, { label: 'Aanmaken', value: 'ok', primary: true, validate: ok }]);
  if (res !== 'ok') return null;
  return { projectnummer: nr.value.trim(), naam: naam.value.trim(), startdatum: parseDateInput(start.value) };
}

export async function newProject() {
  if (portaalModus) return;
  if (!(await confirmLeaveUnsaved('een nieuw project beginnen'))) return;
  const g = await vraagProjectgegevens();
  if (!g) return;
  await releaseCurrent();
  handle = null;
  fileName = '';
  store.set(createProject(g));
  store.setReadOnly(false);
  updateLabel();
}

/** Na een import: het project is nieuw en nog niet aan een bestand gekoppeld. Geeft false als het niet is overgenomen. */
export async function adoptNew(project, name = '') {
  const reden = portaalModus && portaalControle ? portaalControle(project) : null;
  if (reden) { toast(`${reden} De import is niet uitgevoerd.`, 8000); return false; }
  await releaseCurrent();
  handle = null;
  fileName = name;
  savedAt = null;
  store.set(project);
  store.setReadOnly(false);
  updateLabel();
  return true;
}

async function releaseCurrent() {
  if (handle && !store.isReadOnly()) {
    clearTimeout(saveTimer);
    mijnLock = null;
    releaseLock(store.get());
    // via de opslagketen, zodat een lopende automatische opslag niet ná het vrijgeven schrijft
    saving = saving.catch(() => {}).then(writeHandle);
    await saving.catch(() => {});
  }
  mijnLock = null;
}

/** Vóór een import: bevestiging als er een project open is (opgeslagen of niet). */
export async function confirmVervangen(action) {
  if (portaalModus) {
    if (store.isReadOnly()) { toast('Alleen-lezen geopend: importeren is uitgeschakeld.'); return false; }
    return confirmDialog('Begroting vervangen', 'Importeren maakt een nieuwe begroting en vervangt die in het Projectportaal. De scope uit het portaal wordt daarna weer gekoppeld.', 'Vervangen');
  }
  if (!handle) return confirmLeaveUnsaved(action);
  return confirmDialog('Huidig project sluiten', `Importeren maakt een nieuw project. Het huidige project is opgeslagen in ${fileName} en wordt gesloten.`, 'Doorgaan');
}

export async function offerRestore() {
  if (portaalModus) return false;
  const raw = ls((s) => s.getItem(BACKUP_KEY));
  if (!raw) return false;
  let data;
  try { data = JSON.parse(raw); } catch { return false; }
  if (!data?.project || !heeftInhoud(data.project)) return false;
  if (/^Voorbeeld/.test(data.fileName || '')) return false; // proefversie: het voorbeeld laadt vanzelf opnieuw
  let project;
  try { project = parseProject(JSON.stringify(data.project)); } catch { return false; }
  const when = new Date(data.savedAt).toLocaleString('nl-NL');
  const ok = await confirmDialog('Laatste werk herstellen?', `Er staat een kopie in deze browser van "${project.meta.naam || 'project'}" (${when}). Wil je daarmee verder? Koppel daarna een bestand via Opslaan.`, 'Herstellen');
  if (ok) {
    project.lock = null;
    await adoptNew(project, data.fileName || '');
  }
  return ok;
}

/** Proefversie: laad het VBG-voorbeeld als er nog niets geladen is (alleen via http, niet als los bestand). */
export async function loadSample() {
  if (portaalModus || heeftInhoud(store.get()) || !location.protocol.startsWith('http')) return;
  try {
    const r = await fetch('voorbeeld.begroting.json');
    if (!r.ok) return;
    await adoptNew(parseProject(await r.text()), 'Voorbeeld (proefversie)');
    toast('Proefversie: het voorbeeldproject Van Boekel – Gemalen is geladen (periode 1–11 afgesloten, peilperiode 12).', 6000);
  } catch { /* geen voorbeeld beschikbaar */ }
}

function flushSave() {
  if (!pending || (portaalModus ? !portaalOpslag : !handle) || store.isReadOnly()) return saving;
  clearTimeout(saveTimer);
  saving = saving.then(portaalModus ? writePortaal : writeHandle).catch((e) => toast(`Opslaan mislukt: ${e.message}`, 6000));
  return saving;
}

/**
 * Projectportaal: aanroepen vóór het eerste store.set. Vanaf nu bewaart elke wijziging (na 1 s) via `opslag(project)`
 * in plaats van in een bestand (opslag null = niets bewaren, bijv. na een laadfout). Geen bestand, browserkopie of lock.
 */
export function startPortaalModus(opslag, { controleer = null } = {}) {
  portaalModus = true;
  portaalOpslag = opslag;
  portaalControle = controleer;
  clearTimeout(saveTimer);
  pending = false;
  handle = null;
  fileName = '';
  savedAt = null;
  mijnLock = null;
  updateLabel();
}

/** Draait de app in het Projectportaal? */
export const inPortaal = () => portaalModus;

/** In het portaal één opslag inplannen (na 1 s), bijv. na de start: appstaat en samenvatting volgen de actuele stand. */
export function planPortaalOpslag() { if (portaalModus) scheduleSave(); }

/** Openstaande wijzigingen direct bewaren (bijv. vóór teruggaan naar het portaal). */
export async function bewaarNu() {
  await flushSave();
  return !pending;
}

/** Openstaande wijzigingen bewust laten vallen (gebruiker kiest "toch teruggaan"): geen waarschuwing bij weggaan. */
export function vergeetOpenstaand() {
  clearTimeout(saveTimer);
  pending = false;
}

export function mountFileIO(theStore) {
  store = theStore;
  store.subscribe((label) => {
    if (label === 'readonly') { updateLabel(); return; }
    if (label === 'project') { backup(); updateLabel(); return; } // backup() doet niets in het portaal
    scheduleSave();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  window.addEventListener('pagehide', () => {
    if (handle && !store.isReadOnly()) { clearTimeout(saveTimer); mijnLock = null; releaseLock(store.get()); writeHandle(); }
  });
  window.addEventListener('beforeunload', (e) => {
    if (pending || (!handle && !portaalModus && heeftInhoud(store.get()))) { e.preventDefault(); e.returnValue = ''; }
  });
  updateLabel();
}
