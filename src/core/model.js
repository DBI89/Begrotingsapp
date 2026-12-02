// Gegevensmodel: project met een geordende, platte lijst elementen (niveau 1–4) en begrotingsregels (niveau 5).
// De code van een element wordt bij aanmaken vastgelegd en verschuift nooit (ontwerp §5.2, §7.1).
import { addDays, toMs } from './dates.js';
import { FASEN, AANTAL_FUNCTIES, STANDAARD_FUNCTIES } from './lijsten.js';

export const MAX_NIVEAU_ELEMENT = 4;

export function newId() {
  return globalThis.crypto.randomUUID();
}

export function createProject(meta = {}) {
  if (!meta.projectnummer) throw new Error('Een project heeft een projectnummer nodig.');
  const m = {
    projectId: newId(), projectnummer: String(meta.projectnummer), naam: '', omschrijving: '', opdrachtgever: '',
    contractvorm: '', startdatum: null, einddatum: null, periodelengte: 4, aantalPeriodes: 26, peilperiode: 1, versie: '',
    versiedatum: null, tellers: {}, heropeningen: [], ...meta,
  };
  m.projectnummer = String(m.projectnummer);
  const project = {
    id: newId(), niveau: 1, code: m.projectnummer, naam: m.naam, ouderId: null, teller: 0,
  };
  return {
    format: 'begroting', schemaVersion: 1, meta: m,
    fasen: FASEN.map((f) => ({ code: f.code, naam: f.naam, start: null, eind: null })),
    functies: Array.from({ length: AANTAL_FUNCTIES }, (_, i) => ({ id: functieId(i + 1), naam: STANDAARD_FUNCTIES[i] || '', tarief: 0 })),
    elementen: [project], begrotingsregels: [], staf: [], producten: [], begrotingsversies: [], voortgang: {}, uren: null, urenAanvullingen: {},
    facturen: [], wijzigingen: [], periodestanden: [], scopeBron: null, planningBron: null, lock: null,
  };
}

export function functieId(n) {
  return `Functie ${String(n).padStart(2, '0')}`;
}

// --- Periodes ---------------------------------------------------------------

export function periodes(p) {
  const { startdatum, periodelengte, aantalPeriodes } = p.meta;
  const dagen = periodelengte * 7;
  return Array.from({ length: aantalPeriodes }, (_, i) => {
    const start = addDays(startdatum, i * dagen);
    return { nr: i + 1, start, einde: addDays(start, dagen - 1) };
  });
}

/** Periodenummer van een datum, of null als de datum buiten de periodetabel valt. */
export function periodeVan(p, iso) {
  if (!iso || !p.meta.startdatum) return null;
  const dagen = Math.round((toMs(iso) - toMs(p.meta.startdatum)) / 86400000);
  if (dagen < 0) return null;
  const nr = Math.floor(dagen / (p.meta.periodelengte * 7)) + 1;
  return nr <= p.meta.aantalPeriodes ? nr : null;
}

export function peildatum(p, nr = p.meta.peilperiode) {
  if (nr <= 0) return addDays(p.meta.startdatum, -1);
  return periodes(p)[nr - 1].einde;
}

// --- Elementen en codes -----------------------------------------------------

export const projectElement = (p) => p.elementen.find((e) => e.niveau === 1);
export const elementById = (p, id) => p.elementen.find((e) => e.id === id) || null;
export const elementByCode = (p, code) => p.elementen.find((e) => e.code === code) || null;
export const kinderen = (p, id) => p.elementen.filter((e) => e.ouderId === id);
export const activiteiten = (p) => p.elementen.filter((e) => e.niveau === MAX_NIVEAU_ELEMENT);
export const regelsVan = (p, activiteitId) => p.begrotingsregels.filter((r) => r.activiteitId === activiteitId);

/** Code zonder projectnummer, zoals in tabellen getoond. */
export function korteCode(p, code) {
  const nr = p.meta.projectnummer;
  if (code === nr) return '';
  return code.startsWith(`${nr}.`) ? code.slice(nr.length + 1) : code;
}

function volgendeTeller(p, ouderId, bestaande) {
  const max = Math.max(p.meta.tellers[ouderId] || 0, ...bestaande.map((x) => x.teller || 0));
  p.meta.tellers[ouderId] = max + 1;
  return max + 1;
}

function nakomelingIds(p, id) {
  const ids = new Set([id]);
  for (const e of p.elementen) if (ids.has(e.ouderId)) ids.add(e.id);
  return ids;
}

export function addElement(p, ouderId, velden = {}) {
  const ouder = elementById(p, ouderId);
  if (!ouder) throw new Error('Bovenliggend element bestaat niet.');
  if (ouder.niveau >= MAX_NIVEAU_ELEMENT) throw new Error('Onder een activiteit (niveau 4) komen begrotingsregels, geen elementen.');
  const teller = volgendeTeller(p, ouderId, kinderen(p, ouderId));
  const el = {
    id: newId(), niveau: ouder.niveau + 1, naam: '', ...velden, code: `${ouder.code}.${teller}`, ouderId, teller,
  };
  if (el.niveau === MAX_NIVEAU_ELEMENT) Object.assign(el, { fase: el.fase || '', afasActiviteit: el.afasActiviteit || '' });
  return plaatsElement(p, el);
}

/** Zet een element als laatste onder zijn ouder in de documentvolgorde (na alle nakomelingen van de ouder). */
export function plaatsElement(p, el) {
  const familie = nakomelingIds(p, el.ouderId);
  let i = p.elementen.length - 1;
  while (i >= 0 && !familie.has(p.elementen[i].id)) i--;
  p.elementen.splice(i + 1, 0, el);
  return el;
}

/** Verwijdert een element met alle onderliggende elementen en begrotingsregels. De tellers blijven staan. */
export function removeElement(p, id) {
  const ids = nakomelingIds(p, id);
  p.elementen = p.elementen.filter((e) => !ids.has(e.id));
  p.begrotingsregels = p.begrotingsregels.filter((r) => !ids.has(r.activiteitId));
  for (const x of ids) delete p.voortgang[x];
}

export function addBegrotingsregel(p, activiteitId, velden = {}) {
  const act = elementById(p, activiteitId);
  if (!act || act.niveau !== MAX_NIVEAU_ELEMENT) throw new Error('Een begrotingsregel hoort onder een activiteit.');
  const teller = volgendeTeller(p, activiteitId, regelsVan(p, activiteitId));
  const regel = {
    id: newId(), naam: '', fase: act.fase || '', vakgebied: '', specialisme: '', uren: 0, fracties: {},
    specifiekBudget: 0, toelichting: '', ...velden, activiteitId, code: `${act.code}.${teller}`, teller,
  };
  p.begrotingsregels.push(regel);
  return regel;
}
