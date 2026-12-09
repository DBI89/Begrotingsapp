// Opstarten binnen het Projectportaal: begroting uit de appstaat (of nieuw uit de structuur), scope gekoppeld aan het
// portaal (niveau 1–4 alleen-lezen), opslaan via de client, bestandsknoppen weg, knop "← Portaal" en het filter op een object.
import { h, toast, dialog } from './ui.js';
import { lokaleDatum } from '../core/dates.js';
import { parseProject } from '../core/storage.js';
import { berekenStand } from '../core/voortgang.js';
import { projectUitScope, koppelScope, koppelTeam, waaromNietKoppelbaar } from '../core/portaalProject.js';
import { bewaarInPortaal } from '../core/portaalSamenvatting.js';
import { naarScope } from '../portaal/portaalClient.js';
import { startPortaalModus, bewaarNu, planPortaalOpslag, vergeetOpenstaand } from './fileIO.js';
import { toonTab } from './navigatie.js';
import { zetPortaalFilter } from './portaalFilter.js';

/**
 * Vóór "← Portaal": openstaande wijzigingen bewaren. Mislukt dat, dan een dialoog in de pagina (alert/confirm zijn in
 * het artifactvenster geblokkeerd): opnieuw proberen of toch teruggaan. Geeft true als de app terug mag.
 */
async function bewaarTerug() {
  while (!(await bewaarNu())) {
    const keuze = await dialog('Niet opgeslagen', h('p', {}, 'De laatste wijzigingen zijn niet in het Projectportaal opgeslagen. Ga je toch terug, dan gaan ze verloren.'), [
      { label: 'Blijven', value: null },
      { label: 'Toch teruggaan', value: 'terug', danger: true },
      { label: 'Opnieuw proberen', value: 'opnieuw', primary: true },
    ]);
    if (keuze === 'terug') { vergeetOpenstaand(); return true; }
    if (keuze !== 'opnieuw') return false;
  }
  return true;
}

/** @param {object} portaal resultaat van verbindPortaal  @param {object} store */
export async function startInPortaal(portaal, store) {
  const s = portaal.structuur;
  const scope = naarScope(s);
  const datum = lokaleDatum();
  let project, laadFout = null;
  try {
    const tekst = await portaal.laadAppStaat();
    project = tekst ? parseProject(tekst) : projectUitScope(scope, datum);
    berekenStand(project, project.meta.peilperiode); // beschadigd bestand: zelfde controle als bij openen
  } catch (e) {
    laadFout = e;
    try { project = projectUitScope(scope, datum); } catch { project = store.get(); }
  }
  project.lock = null;
  let scopeFout = null;
  if (!laadFout) { try { koppelScope(project, scope, datum); } catch (e) { scopeFout = e; } }
  // Staf aan het team in Projectorganisatie koppelen (naam, rol, bedrijf); niet bij een project van een ander portaalproject.
  if (!laadFout && !scopeFout) koppelTeam(project, s.team);

  // Bestandsknoppen weg, terug naar het portaal.
  for (const a of ['new', 'open', 'save']) {
    const b = document.querySelector(`[data-action=${a}]`);
    if (b) { b.hidden = true; b.style.display = 'none'; } // .btn zet display, dus ook via style
  }
  const terug = h('button', { class: 'btn', title: 'Terug naar het Projectportaal', onclick: async () => {
    terug.disabled = true;
    try {
      if (!(await bewaarTerug())) return;
    } finally {
      terug.disabled = false;
    }
    portaal.terugNaarPortaal();
  } }, '← Portaal');
  document.querySelector('header.top .actions')?.prepend(terug);

  // Portaalmodus vóór het eerste store.set: geen browserkopie, bestand of lock. Bij een laadfout niets bewaren,
  // zodat de begroting in het portaal niet overschreven wordt.
  // Een import van een ander project wordt geweigerd vóór hij de begroting vervangt.
  startPortaalModus(laadFout ? null : async (p) => {
    if (!(await bewaarInPortaal(portaal, p))) toast('De samenvatting voor het portaal kon niet worden berekend en is niet bijgewerkt.', 6000);
  }, { controleer: (p) => waaromNietKoppelbaar(p, scope) });
  if (laadFout) store.setReadOnly(true);
  store.set(project);
  if (laadFout) {
    await dialog('Begroting niet geladen', h('p', {}, `De begroting in het portaal kan niet worden geladen: ${laadFout.message} Wijzigen is uitgeschakeld.`));
  } else {
    if (scopeFout) toast(`De scope uit het portaal is niet gekoppeld: ${scopeFout.message}`, 8000);
    // Eén opslag na de start: de (opnieuw gekoppelde) begroting en een actuele samenvatting staan dan in het portaal.
    planPortaalOpslag();
  }

  // Een nieuw project (werkboek- of scope-import) direct weer aan de scope van het portaal koppelen en bewaren,
  // zodat een volgende start op id/code koppelt en geen dubbele WBS-regels maakt.
  store.subscribe((label) => {
    if (label !== 'project') return;
    queueMicrotask(() => {
      if (store.isReadOnly()) return;
      try {
        store.mutate('scope uit het portaal', (p) => { koppelScope(p, scope, lokaleDatum()); koppelTeam(p, s.team); });
      } catch (e) {
        toast(`De scope uit het portaal is niet gekoppeld: ${e.message}`, 8000);
      }
    });
  });

  // Filter op het gekozen object (met onderliggende objecten).
  if (portaal.objectId != null) {
    const object = s.objecten.find((o) => o.id === portaal.objectId);
    const codes = portaal.wbsCodesBinnenFilter() || new Set();
    zetPortaalFilter({ naam: object ? String(object.naam || object.code || '') : 'onbekend object', codes });
    // Het filter is te zien op Overzicht (en Voortgang), niet op Project: daar beginnen.
    toonTab('overzicht');
  }
}
