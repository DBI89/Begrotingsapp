// Projectbestand (.begroting.json): serialiseren en valideren (ontwerp §7.1).
import { isIsoDate } from './dates.js';

export class ProjectFileError extends Error {}

export const SCHEMA_VERSION = 1;
const LIJSTEN = ['fasen', 'functies', 'elementen', 'begrotingsregels', 'facturen', 'wijzigingen', 'periodestanden'];

export function serializeProject(p) {
  return JSON.stringify(p, null, 1);
}

export function parseProject(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new ProjectFileError('Dit is geen begrotingsbestand.'); }
  if (!d || typeof d !== 'object' || d.format !== 'begroting' || typeof d.schemaVersion !== 'number') {
    throw new ProjectFileError('Dit is geen begrotingsbestand.');
  }
  if (d.schemaVersion > SCHEMA_VERSION) throw new ProjectFileError('Dit bestand is gemaakt met een nieuwere versie van de begrotingsapp.');
  const probleem = vindProbleem(d);
  if (probleem) throw new ProjectFileError(`Dit bestand is beschadigd: ${probleem}.`);
  if (!Array.isArray(d.staf)) d.staf = []; // bestanden van vóór niveau 2
  if (!Array.isArray(d.producten)) d.producten = [];
  if (!Array.isArray(d.begrotingsversies)) d.begrotingsversies = [];
  return d;
}

const optDatum = (v) => v == null || isIsoDate(v);

function vindProbleem(d) {
  if (!d.meta || typeof d.meta !== 'object') return 'de projectgegevens ontbreken';
  for (const k of LIJSTEN) if (!Array.isArray(d[k])) return `"${k}" is geen lijst`;
  if (!d.voortgang || typeof d.voortgang !== 'object') return 'de voortgang ontbreekt';
  if (!isIsoDate(d.meta.startdatum)) return 'de startdatum van het project ontbreekt of is ongeldig';
  if (!d.meta.projectnummer) return 'het projectnummer ontbreekt';
  const ids = new Set();
  for (const [i, e] of d.elementen.entries()) {
    const at = `element ${i + 1}`;
    if (!e || typeof e.id !== 'string') return `${at} heeft geen id`;
    if (ids.has(e.id)) return `${at} heeft een dubbel id`;
    ids.add(e.id);
    if (!Number.isInteger(e.niveau) || e.niveau < 1 || e.niveau > 4) return `${at} heeft een ongeldig niveau`;
    if (e.niveau === 1 ? e.ouderId != null : !ids.has(e.ouderId)) return `${at} verwijst naar een onbekend bovenliggend element`;
  }
  if (d.elementen.filter((e) => e.niveau === 1).length !== 1) return 'er moet precies één projectelement zijn';
  const acts = new Set(d.elementen.filter((e) => e.niveau === 4).map((e) => e.id));
  for (const [i, r] of d.begrotingsregels.entries()) {
    if (!r || typeof r.id !== 'string' || ids.has(r.id)) return `begrotingsregel ${i + 1} heeft geen of een dubbel id`;
    ids.add(r.id);
    if (!acts.has(r.activiteitId)) return `begrotingsregel ${i + 1} hoort niet bij een activiteit`;
  }
  for (const [id, v] of Object.entries(d.voortgang)) {
    if (!v || typeof v !== 'object') return `voortgang van ${id} is ongeldig`;
    for (const k of ['startGepland', 'eindGepland', 'startWerkelijk', 'eindVerwacht']) if (!optDatum(v[k])) return `voortgang heeft een ongeldige datum (${k})`;
  }
  for (const f of d.facturen) if (!optDatum(f.factuurdatum)) return 'een factuur heeft een ongeldige datum';
  for (const s of d.periodestanden) if (!Number.isInteger(s.nr) || !s.activiteiten || !s.elementen) return 'een afgesloten periode is ongeldig';
  if (d.uren != null && !Array.isArray(d.uren.regels)) return 'de urenregels zijn ongeldig';
  return null;
}

// "Wie heeft het open"-markering, zoals in de Planningsapp (verloopt na 12 uur).
const STALE_MS = 12 * 3600 * 1000;

export function lockStatus(p, me, nowIso) {
  if (!p.lock) return 'free';
  if (p.lock.by === me) return 'mine';
  return Date.parse(nowIso) - Date.parse(p.lock.at) > STALE_MS ? 'stale' : 'other';
}

export function takeLock(p, me, nowIso) {
  p.lock = { by: me, at: nowIso };
}

export function releaseLock(p) {
  p.lock = null;
}
