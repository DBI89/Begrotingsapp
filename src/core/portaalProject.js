// Begroting binnen het Projectportaal: een project uit de scope van het portaal, bij elke start opnieuw aan die scope
// koppelen (niveau 1–4 alleen-lezen, zoals bij een gekoppeld scopebestand) en het filter op een object.
import { nieuwProjectUitScope, importeerScope, ScopeError } from './scope.js';

/** Bestandsnaam in scopeBron: de scope komt uit het Projectportaal. */
export const PORTAAL_BRON = 'Projectportaal';

/** Nieuw project uit de scope van het portaal (nog geen appstaat). */
export function projectUitScope(scope, datum) {
  const p = nieuwProjectUitScope(scope, { startdatum: scope.project?.start || datum });
  p.scopeBron = { bestandsnaam: PORTAAL_BRON, gekoppeldOp: datum, verdwenen: [] };
  return p;
}

/**
 * Project (opnieuw) aan de scope van het portaal koppelen: op id, dan op code; voegt toe en werkt bij, verwijdert niets.
 * Na een import (ander projectId, zelfde projectnummer) neemt het project het projectId van het portaal over.
 */
export function koppelScope(p, scope, datum) {
  if (scope.projectId && p.meta.projectId !== scope.projectId) {
    if (String(p.meta.projectnummer) !== String(scope.project?.nummer)) throw new ScopeError('Dit project hoort bij een ander project dan het portaal.');
    p.meta.projectId = scope.projectId;
  }
  return importeerScope(p, scope, { bestandsnaam: PORTAAL_BRON, datum });
}

/** Ids van de elementen binnen het filter: het element met een van de codes en alles eronder. */
export function elementenBinnenFilter(p, codes) {
  const lijst = [...codes];
  const ids = new Set();
  for (const e of p.elementen) {
    const c = String(e.code);
    if (lijst.some((f) => c === f || c.startsWith(`${f}.`))) ids.add(e.id);
  }
  return ids;
}
