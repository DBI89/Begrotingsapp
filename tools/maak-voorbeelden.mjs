// Maakt de voorbeeldbestanden uit het VBG-werkboek: het scopebestand en het begrotingsbestand.
// Gebruik: node tools/maak-voorbeelden.mjs
import { readFile, writeFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { importWerkboek } from '../src/import/werkboek.js';
import { sluitImportPeriodes } from '../src/core/periodes.js';
import { exporteerScope } from '../src/core/scope.js';
import { serializeProject } from '../src/core/storage.js';
import { fictieveInzet } from './fictieve-inzet.mjs';

const DATUM = '2026-11-27';
const buf = await readFile(new URL('../tests/fixtures/VBG-Kostenvoortgang_v2.2.xlsx', import.meta.url));
const { project } = importWerkboek(XLSX, buf, { projectnummer: '000996' });
// Vaste id's maken het voorbeeld reproduceerbaar.
let n = 0;
const ids = new Map();
const vast = (id) => { if (!ids.has(id)) ids.set(id, `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`); return ids.get(id); };
project.meta.projectId = vast(project.meta.projectId);
for (const e of project.elementen) { e.id = vast(e.id); e.ouderId = e.ouderId && vast(e.ouderId); }
for (const r of project.begrotingsregels) { r.id = vast(r.id); r.activiteitId = vast(r.activiteitId); }
for (const x of [...project.facturen, ...project.wijzigingen]) x.id = vast(x.id);
project.voortgang = Object.fromEntries(Object.entries(project.voortgang).map(([k, v]) => [vast(k), v]));
project.meta.tellers = Object.fromEntries(Object.entries(project.meta.tellers).map(([k, v]) => [vast(k), v]));
project.uren.geimporteerdOp = DATUM;
// Voorbeeld: fictieve weekinzet per medewerker, zodat de capaciteitstabel te beoordelen is (niet in de werkboekimport).
fictieveInzet(project);
sluitImportPeriodes(project, { datum: DATUM });
await writeFile(new URL('../voorbeelden/vbg-gemalen.scope.json', import.meta.url), `${JSON.stringify(exporteerScope(project, DATUM), null, 2)}\n`);
await writeFile(new URL('../voorbeelden/vbg-gemalen.begroting.json', import.meta.url), serializeProject(project));
console.log('voorbeelden/vbg-gemalen.scope.json en vbg-gemalen.begroting.json');
