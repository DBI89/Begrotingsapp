// Centrale toestand: het project, mutaties met terugdraaien bij fouten, undo/redo en de berekende stand (gememoriseerd).
import { berekenStand } from '../core/voortgang.js';
import { standVoor } from '../core/periodes.js';
import { berekenControles } from '../core/controles.js';

const MAX_UNDO = 30; // elke stap is een volledige kopie van het project

export function createStore(initial) {
  let project = initial;
  let undoStack = [];
  let redoStack = [];
  let readOnly = false;
  let cache = null, cachePeil = null, cacheControles = null;
  const listeners = new Set();
  const notify = (label) => { cache = null; cachePeil = null; cacheControles = null; listeners.forEach((fn) => fn(label)); };

  return {
    get: () => project,
    isReadOnly: () => readOnly,
    setReadOnly(v) { readOnly = !!v; notify('readonly'); },
    set(p) { project = p; undoStack = []; redoStack = []; notify('project'); },
    mutate(label, fn) {
      if (readOnly) throw new Error('Dit bestand is alleen-lezen geopend.');
      const snapshot = JSON.stringify(project);
      try {
        fn(project);
      } catch (e) {
        // Herstelde kopie: schermen moeten opnieuw tekenen, anders bewerken ze nog het weggegooide project.
        project = JSON.parse(snapshot);
        notify('rollback');
        throw e;
      }
      undoStack.push(snapshot);
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      redoStack = [];
      notify(label);
    },
    undo() {
      if (!undoStack.length || readOnly) return false;
      redoStack.push(JSON.stringify(project));
      project = JSON.parse(undoStack.pop());
      notify('undo');
      return true;
    },
    redo() {
      if (!redoStack.length || readOnly) return false;
      undoStack.push(JSON.stringify(project));
      project = JSON.parse(redoStack.pop());
      notify('redo');
      return true;
    },
    /** Peilperiode kiezen is een weergavekeuze: ook in alleen-lezen, zonder undo-stap. */
    bekijkPeriode(nr) { project.meta.peilperiode = nr; notify('peil'); },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Stand zoals getoond: bevroren als de peilperiode is afgesloten, anders herberekend. Eén keer per wijziging. */
    standPeil() {
      if (!cachePeil) cachePeil = standVoor(project, project.meta.peilperiode);
      return cachePeil;
    },
    /** Controles op de getoonde stand; één keer per wijziging berekend. */
    controles() {
      if (!cacheControles) cacheControles = berekenControles(project, this.standPeil().stand);
      return cacheControles;
    },
    /** Stand op de peilperiode; dezelfde tot de volgende wijziging. */
    stand() {
      if (!cache) cache = berekenStand(project, project.meta.peilperiode);
      return cache;
    },
  };
}
