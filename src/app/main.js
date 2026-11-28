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

const store = createStore(createProject({ projectnummer: '000000', naam: 'Nieuw project', startdatum: lokaleDatum() }));
window.__begrotingsapp = { store };

function showTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === `view-${name}`));
  document.dispatchEvent(new Event('viewshown'));
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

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
  b.textContent = store.isReadOnly() ? 'Alleen lezen. Iemand anders heeft dit bestand open, of je koos voor alleen lezen. Wijzigen en opslaan zijn uitgeschakeld; peilperiode kiezen kan wel.' : '';
}
store.subscribe(renderBanner);
renderBanner();
mountFileIO(store);
mountRapport();
mountBalk(store);
mountProject(document.getElementById('view-project'), store);
mountScope(document.getElementById('view-scope'), store);
mountBegroting(document.getElementById('view-begroting'), store);
mountUren(document.getElementById('view-uren'), store);
mountVoortgang(document.getElementById('view-voortgang'), store);
mountFacturatie(document.getElementById('view-facturatie'), store);
mountWijzigingen(document.getElementById('view-wijzigingen'), store);
const overzicht = mountOverzicht(document.getElementById('view-overzicht'), store);
const dashboard = mountDashboard(document.getElementById('view-dashboard'), store);
offerRestore().then((hersteld) => { if (!hersteld) loadSample(); });
