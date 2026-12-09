// Importeren: VBG-werkboek (nieuw project) of scopebestand (nieuw project uit de scope).
import { lokaleDatum } from '../core/dates.js';
import * as XLSX from 'xlsx';
import { h, dialog, toast } from './ui.js';
import { pickFileFallback, confirmVervangen, adoptNew, vraagProjectgegevens } from './fileIO.js';
import { importWerkboek } from '../import/werkboek.js';
import { sluitImportPeriodes } from '../core/periodes.js';
import { nieuwProjectUitScope } from '../core/scope.js';

const vandaag = () => lokaleDatum();

async function vraagProjectnummer() {
  const nr = h('input', { name: 'projectnummer', placeholder: 'bijv. 000996' });
  const res = await dialog('Projectnummer', h('label', {}, 'Projectnummer (komt vooraan in elke code, bijv. 000996.1.2.2)', nr), [
    { label: 'Annuleren', value: null },
    { label: 'Importeren', value: 'ok', primary: true, validate: () => nr.value.trim() !== '' || (toast('Het projectnummer is verplicht.'), false) },
  ]);
  return res === 'ok' ? nr.value.trim() : null;
}

async function importeerWerkboekBestand() {
  const f = await pickFileFallback('.xlsx,.xlsm');
  if (!f) return;
  const projectnummer = await vraagProjectnummer();
  if (!projectnummer) return;
  try {
    const { project, rapport } = importWerkboek(XLSX, new Uint8Array(await f.arrayBuffer()), { projectnummer });
    project.uren.geimporteerdOp = vandaag();
    sluitImportPeriodes(project, { datum: vandaag() });
    if (!(await adoptNew(project, ''))) return; // geweigerd (bijv. ander project dan in het portaal)
    const tel = (n) => project.elementen.filter((e) => e.niveau === n).length;
    await dialog('Import gereed', h('div', {},
      h('p', {}, `${project.meta.naam}: ${tel(2)} werkdomeinen, ${tel(3)} werkpakketten, ${tel(4)} activiteiten, ${project.begrotingsregels.length} begrotingsregels, `,
        `${project.uren.regels.length} urenregels, ${project.facturen.length} facturen en ${project.wijzigingen.length} wijzigingen.`),
      h('p', {}, `Periode 1 t/m ${project.meta.peilperiode - 1} zijn afgesloten als "overgenomen uit werkboek". Peilperiode ${project.meta.peilperiode} staat open.`),
      rapport.waarschuwingen.length ? h('pre', {}, rapport.waarschuwingen.join('\n')) : null,
      h('p', { class: 'muted' }, 'Het project is nog niet opgeslagen. Gebruik Opslaan om het projectbestand te maken.')));
  } catch (e) {
    await dialog('Importeren mislukt', h('p', {}, e.message));
  }
}

async function importeerScopeBestand() {
  const f = await pickFileFallback('.json');
  if (!f) return;
  try {
    const scope = JSON.parse(await f.text());
    const g = await vraagProjectgegevens('Nieuw project uit scope', { projectnummer: scope.project?.nummer, naam: scope.project?.naam });
    if (!g) return;
    const p = nieuwProjectUitScope(scope, { startdatum: g.startdatum, naam: g.naam });
    p.scopeBron = { bestandsnaam: f.name, gekoppeldOp: vandaag(), verdwenen: [] };
    if (!(await adoptNew(p, ''))) return;
    toast(`Project gemaakt uit ${f.name}: ${p.elementen.length - 1} elementen.`, 5000);
  } catch (e) {
    await dialog('Importeren mislukt', h('p', {}, e.message));
  }
}

export async function startImport() {
  if (!(await confirmVervangen('importeren'))) return;
  const keuze = await new Promise((resolve) => {
    const opt = (value, titel, tekst) => h('button', { class: 'opt', onclick: () => { document.getElementById('dialog').close(); resolve(value); } }, h('div', {}, h('b', {}, titel), tekst));
    dialog('Importeren', h('div', {},
      opt('werkboek', 'VBG-werkboek (.xlsx)', 'Een werkboek VBG-Kostenvoortgang v2.2 wordt een nieuw project met begroting, voortgang, uren, facturen en wijzigingen.'),
      opt('scope', 'Scopebestand (.scope.json)', 'Een nieuw project met de structuur (werkdomeinen, werkpakketten, activiteiten) uit de scopelijst.')),
    [{ label: 'Annuleren', value: null }]).then(() => resolve(null));
  });
  if (keuze === 'werkboek') await importeerWerkboekBestand();
  if (keuze === 'scope') await importeerScopeBestand();
}
