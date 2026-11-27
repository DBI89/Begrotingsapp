// Opstart van de Begrotingsapp: store, balk, tabbladen, bestanden en schermen.
import { createProject } from '../core/model.js';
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

const store = createStore(createProject({ projectnummer: '000000', naam: 'Nieuw project', startdatum: new Date().toISOString().slice(0, 10) }));
window.__begrotingsapp = { store };

function showTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.id === `view-${name}`));
  document.dispatchEvent(new Event('viewshown'));
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

const actions = { new: newProject, open: openProject, save: () => saveProject(), import: startImport };
document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => actions[b.dataset.action]()));

document.addEventListener('keydown', (e) => {
  const inVeld = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveProject({ saveAs: e.shiftKey }); }
  else if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openProject(); }
  else if (!inVeld && (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (!store.undo()) toast('Niets om ongedaan te maken.'); }
  else if (!inVeld && (e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); store.redo(); }
});

mountFileIO(store);
mountBalk(store);
mountProject(document.getElementById('view-project'), store);
mountScope(document.getElementById('view-scope'), store);
mountBegroting(document.getElementById('view-begroting'), store);
mountUren(document.getElementById('view-uren'), store);
mountVoortgang(document.getElementById('view-voortgang'), store);
mountFacturatie(document.getElementById('view-facturatie'), store);
mountWijzigingen(document.getElementById('view-wijzigingen'), store);
offerRestore().then((hersteld) => { if (!hersteld) loadSample(); });
