// AFAS-urenexport (xlsx of csv) inlezen tot urenregels (ontwerp §10.2).
import { serialToIso, parseNlDatum } from '../core/dates.js';

/** Velden in de volgorde van de export (kolom A–P) met de kopnamen waaraan ze herkend worden. */
const VELDEN = [
  ['datum', /^datum$/], ['week', /^week$/], ['naam', /^naam$/], ['fase', /^fase$/],
  ['werkpakket', /^(projectfase|activiteit)/], ['code', /^code$/], ['omschrijving', /^omschrijving$/],
  ['srt', /^srt\.?$/], ['urensoort', /^urensoort$/], ['uren', /^aantal uren$/], ['verkoopprijs', /^verkoopprijs$/],
  ['verkoopBV', /^verkoop bv$/], ['geacc', /^geacc\.?$/], ['gereed', /^gereed$/], ['soortUren', /^soort uren$/],
  ['toelichting', /^toelichting$/],
];
const GETALLEN = new Set(['week', 'uren', 'verkoopprijs', 'verkoopBV', 'geacc', 'gereed']);

function getal(v) {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').trim();
  if (!t) return 0;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : NaN;
}

function datum(v) {
  if (typeof v === 'number') return v > 0 ? serialToIso(v) : null;
  return parseNlDatum(v);
}

function kolommen(kop) {
  const namen = kop.map((h) => String(h ?? '').trim().toLowerCase());
  if (!namen.includes('datum')) return null;
  const map = {};
  for (const [veld, re] of VELDEN) {
    const i = namen.findIndex((n) => re.test(n));
    if (i >= 0) map[veld] = i;
  }
  return map;
}

/** Rijen (array van arrays) naar urenregels. Een kopregel wordt herkend aan "Datum"; anders kolom A–P. */
export function parseAfasRijen(rijen) {
  const waarschuwingen = [];
  let map = rijen.length ? kolommen(rijen[0]) : null;
  const data = map ? rijen.slice(1) : rijen;
  if (!map) map = Object.fromEntries(VELDEN.map(([veld], i) => [veld, i]));
  const regels = [];
  data.forEach((rij, i) => {
    if (!rij || rij.every((v) => v === '' || v == null)) return;
    const nr = i + 1 + (data === rijen ? 0 : 1);
    const r = {};
    for (const [veld] of VELDEN) {
      const v = map[veld] == null ? '' : rij[map[veld]];
      if (veld === 'datum') r.datum = datum(v);
      else if (GETALLEN.has(veld)) r[veld] = getal(v);
      else r[veld] = v == null ? '' : String(v).trim();
    }
    if (!r.datum) waarschuwingen.push(`Rij ${nr}: datum "${rij[map.datum] ?? ''}" is ongeldig.`);
    for (const veld of GETALLEN) {
      if (Number.isNaN(r[veld])) { waarschuwingen.push(`Rij ${nr}: "${veld}" is geen getal.`); r[veld] = 0; }
    }
    regels.push(r);
  });
  return { regels, waarschuwingen };
}

// Overgenomen uit planningsapp/src/import/wbs.js (rowsFromCsv).
export function rowsFromCsv(text) {
  const clean = String(text).replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(field.trim()); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field.trim()); field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field.trim());
  if (row.some((v) => v !== '')) rows.push(row);
  return rows;
}

/** UTF-8 als dat geldig is, anders Windows-1252 (zo slaat een Nederlandse Excel een CSV op). */
function decodeer(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** Een geüpload bestand (csv of xlsx) inlezen. */
export function leesAfasBestand(XLSX, data, bestandsnaam) {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  if (/\.csv$|\.txt$/i.test(bestandsnaam)) return parseAfasRijen(rowsFromCsv(decodeer(bytes)));
  const wb = XLSX.read(bytes, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return parseAfasRijen(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false }));
}
