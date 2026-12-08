// Opstart van de Begrotingsapp: store, balk, tabbladen, bestanden en schermen.
import { createProject } from '../core/model.js';
import { lokaleDatum } from '../core/dates.js';
import { createStore } from './store.js';
import { toast } from './ui.js';
import { mountFileIO, openProject, saveProject, newProject, offerRestore, loadSample } from './fileIO.js';
import { mountBalk } from './balk.js';
import { startImport } from './importView.js';
import { mountProject } from './views/project.js';
import { mountScope } from './views/scope.js';
import { mountBegroting } from './views/begroting.js';
import { mountUren } from './views/uren.js';
import { mountVoortgang } from './views/voortgang.js';
import { mountFacturatie, mountWijzigingen } from './views/registers.js';
import { mountOverzicht } from './views/overzicht.js';
import { mountDashboard } from './views/dashboard.js';
import { maakRapportage, mountRapport } from './rapport.js';
import { toonTab, registreer, registreerOnder } from './navigatie.js';
import { mountOntwerpbudget } from './views/ontwerpbudget.js';
import { mountBesteed } from './views/besteed.js';
import { mountStaf } from './views/staf.js';
import { mountProducten } from './views/producten.js';
import { mountVersies } from './views/versies.js';
import { mountSamenvatting } from './views/samenvatting.js';
import { mountSubtabs } from './subtabs.js';
import { mountCapaciteit } from './views/capaciteit.js';
import { mountTermijnen } from './views/termijnen.js';
import { mountBonverzoek } from './views/bonverzoek.js';
import { mountAnalyse } from './views/analyse.js';
import { mountControles } from './views/controles.js';
import { verbindPortaal, heeftPortaalContext, toonPortaalOnbereikbaar } from '../portaal/portaalClient.js';
import { startInPortaal } from './portaal.js';
import { inPortaal } from './fileIO.js';

const store = createStore(createProject({ projectnummer: '000000', naam: 'Nieuw project', startdatum: lokaleDatum() }));
window.__begrotingsapp = { store };

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => toonTab(t.dataset.tab)));

const actions = { new: newProject, open: openProject, save: () => saveProject(), import: startImport, rapport: () => maakRapportage(store) };
document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.action]()));

document.addEventListener('keydown', (e) => {
  const inVeld = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveProject({ saveAs: e.shiftKey }); }
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openProject(); }
  else if (!inVeld && (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
    e.preventDefault();
    if (store.isReadOnly()) toast('Alleen-lezen geopend: ongedaan maken is uitgeschakeld.');
    else if (!store.undo()) toast('Niets om ongedaan te maken.');
  }
  else if (!inVeld && (e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); store.redo(); }
});

function renderBanner() {
  const b = document.getElementById('banner');
  b.hidden = !store.isReadOnly();
  if (store.isReadOnly() && inPortaal()) { b.textContent = 'Alleen lezen. De begroting in het portaal kon niet worden geladen; wijzigen en opslaan zijn uitgeschakeld. Peilperiode kiezen kan wel.'; return; }
  b.textContent = store.isReadOnly() ? 'Alleen lezen. Iemand anders heeft dit bestand open, of je koos voor alleen lezen. Wijzigen en opslaan zijn uitgeschakeld; peilperiode kiezen kan wel.' : '';
}
store.subscribe(renderBanner);
renderBanner();
// Subtabbladen eerst aanmaken: de schermen hieronder mounten in view-uren, view-voortgang, enz.
mountSubtabs(document.getElementById('view-administratie'), [
  ['uren', 'Uren (AFAS)'], ['voortgang', 'Voortgang invoeren'], ['wijzigingen', 'Wijzigingen'], ['facturen', 'Facturen'], ['bonverzoek', 'Bonverzoek'],
]);
mountSubtabs(document.getElementById('view-inzichten'), [['analyse', 'Analyse'], ['budgetbesteding', 'Budgetbesteding'], ['capaciteit', 'Capaciteit'], ['termijnen', 'Termijnen']]);
// Scope heeft geen eigen tabblad meer: te openen via Project › Koppelingen; het tabblad Project blijft dan gemarkeerd.
registreerOnder('scope', 'project');
mountFileIO(store);
mountRapport();
mountBalk(store);
mountProject(document.getElementById('view-project'), store);
mountScope(document.getElementById('view-scope'), store);
// Begroting met subtabbladen: activiteit (leidend), versies, product, staf en de samenvatting (met raming en vergelijking).
const sub = mountSubtabs(document.getElementById('view-begroting'), [
  ['activiteit', 'Activiteitbegroting'], ['product', 'Productbegroting'], ['staf', 'Stafbegroting'], ['samenvatting', 'Samenvatting begroting'], ['versies', 'Versies'],
]);
mountBegroting(sub.activiteit, store);
mountProducten(sub.product, store);
mountVersies(sub.versies, store);
mountSamenvatting(sub.samenvatting, store);
mountUren(document.getElementById('view-uren'), store);
mountVoortgang(document.getElementById('view-voortgang'), store);
mountFacturatie(document.getElementById('view-facturen'), store);
mountBonverzoek(document.getElementById('view-bonverzoek'), store);
mountWijzigingen(document.getElementById('view-wijzigingen'), store);
const overzicht = mountOverzicht(document.getElementById('view-overzicht'), store);
const dashboard = mountDashboard(document.getElementById('view-dashboard'), store);
mountOntwerpbudget(document.getElementById('view-ontwerpbudget'), store);
mountBesteed(document.getElementById('view-budgetbesteding'), store);
mountStaf(sub.staf, store);
mountCapaciteit(document.getElementById('view-capaciteit'), store);
mountTermijnen(document.getElementById('view-termijnen'), store);
mountAnalyse(document.getElementById('view-analyse'), store);
mountControles(document.getElementById('view-controles'), store);
registreer('overzicht', ({ activiteitId }) => activiteitId && overzicht.openActiviteit(activiteitId));
// Binnen het Projectportaal (context + structuur): begroting uit het portaal. Anders (null): zoals altijd, los bestand.
verbindPortaal({ app: 'kosten' }).catch(() => null).then((portaal) => {
  if (portaal) return startInPortaal(portaal, store);
  // Vanuit het portaal geopend, maar het portaal is niet bereikbaar: niet terugvallen op voorbeeld of browserkopie.
  if (heeftPortaalContext()) { toonPortaalOnbereikbaar(); return; }
  return offerRestore().then((hersteld) => { if (!hersteld) loadSample(); });
});
