// Overgenomen uit planningsapp/src/core/dates.js (roundLabel weggelaten), aangevuld met parseNlDatum.
// Datumrekenen op ISO-strings (YYYY-MM-DD), altijd in UTC zodat er nooit een dag verspringt.

const DAY = 86400000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toMs(iso) {
  const m = ISO_RE.exec(iso);
  if (!m) throw new Error(`Ongeldige datum: ${iso}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}

export function fromMs(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  return fromMs(toMs(iso) + n * DAY);
}

export function weekday(iso) {
  const d = new Date(toMs(iso)).getUTCDay();
  return d === 0 ? 7 : d;
}

export function compareIso(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function serialToIso(serial) {
  return fromMs(Date.UTC(1899, 11, 30) + Math.floor(serial) * DAY);
}

export function isIsoDate(s) {
  if (typeof s !== 'string') return false;
  const m = ISO_RE.exec(s);
  if (!m) return false;
  return fromMs(Date.UTC(+m[1], +m[2] - 1, +m[3])) === s;
}

export function todayIso() {
  const d = new Date();
  return fromMs(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function maxIso(...dates) {
  return dates.filter(Boolean).reduce((a, b) => (a === null || b > a ? b : a), null);
}

export function minIso(...dates) {
  return dates.filter(Boolean).reduce((a, b) => (a === null || b < a ? b : a), null);
}

/** ISO-weeknummer (week met de eerste donderdag is week 1). */
export function isoWeek(iso) {
  const d = new Date(toMs(iso));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
}

/** ISO-jaar van de week (rond de jaarwisseling kan dat afwijken van het kalenderjaar). */
export function isoWeekYear(iso) {
  const d = new Date(toMs(iso));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return d.getUTCFullYear();
}

const NL_RE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;

/** Datum uit een export: dd-mm-jjjj, d/m/jjjj, dd.mm.jjjj of ISO. Ongeldig of leeg → null. */
export function parseNlDatum(s) {
  const t = String(s ?? '').trim();
  if (isIsoDate(t)) return t;
  const m = NL_RE.exec(t);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isIsoDate(iso) ? iso : null;
}

/** Kalenderdag van een moment in de lokale tijd (NL), als ISO-datum. Voor "vandaag" bij vastleggen, nooit in berekeningen. */
export function lokaleDatum(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
