// Scopebestand: het gedeelde uitwisselformaat met de Planningsapp en de scopelijst-app (ontwerp §5).
import { createProject, elementById, plaatsElement } from './model.js';

export class ScopeError extends Error {}

export function exporteerScope(p, datum) {
  return {
    format: 'scope', schemaVersion: 1, projectId: p.meta.projectId,
    project: { nummer: p.meta.projectnummer, naam: p.meta.naam, opdrachtgever: p.meta.opdrachtgever },
    fasen: p.fasen.map((f) => f.code),
    elementen: p.elementen.map((e) => {
      const x = { id: e.id, niveau: e.niveau, code: e.code, naam: e.naam, ouder: e.ouderId };
      if (e.niveau === 4) Object.assign(x, { fase: e.fase || '', afasActiviteit: e.afasActiviteit || '' });
      return x;
    }),
    bijgewerkt: datum,
  };
}

function controleer(scope) {
  if (!scope || scope.format !== 'scope' || !Array.isArray(scope.elementen)) throw new ScopeError('Dit is geen scopebestand.');
  if (scope.schemaVersion > 1) throw new ScopeError('Dit scopebestand is gemaakt met een nieuwere versie.');
}

const naarElement = (s) => {
  const el = { id: s.id, niveau: s.niveau, code: s.code, naam: s.naam || '', ouderId: s.ouder ?? null, teller: +String(s.code).split('.').pop() || 0 };
  if (s.niveau === 4) Object.assign(el, { fase: s.fase || '', afasActiviteit: s.afasActiviteit || '' });
  return el;
};

export function nieuwProjectUitScope(scope, meta = {}) {
  controleer(scope);
  const p = createProject({ projectnummer: scope.project.nummer, naam: scope.project.naam, opdrachtgever: scope.project.opdrachtgever || '', ...meta, projectId: scope.projectId });
  p.elementen = scope.elementen.map(naarElement);
  for (const e of p.elementen) if (e.ouderId) p.meta.tellers[e.ouderId] = Math.max(p.meta.tellers[e.ouderId] || 0, e.teller);
  return p;
}

/** Scope bijwerken uit een scopebestand: koppelt op id, dan op code; voegt toe en werkt bij, verwijdert niets. */
export function importeerScope(p, scope, { bestandsnaam, datum }) {
  controleer(scope);
  const ander = scope.projectId ? scope.projectId !== p.meta.projectId : scope.project?.nummer !== p.meta.projectnummer;
  if (ander) {
    throw new ScopeError('Dit scopebestand hoort bij een ander project.');
  }
  let toegevoegd = 0, bijgewerkt = 0;
  const idMap = new Map();
  for (const s of scope.elementen) {
    const bestaand = elementById(p, s.id) || p.elementen.find((e) => e.code === s.code);
    if (bestaand) {
      idMap.set(s.id, bestaand.id);
      const nieuw = naarElement(s);
      const velden = ['naam', ...(s.niveau === 4 ? ['fase', 'afasActiviteit'] : [])];
      if (velden.some((v) => bestaand[v] !== nieuw[v])) { for (const v of velden) bestaand[v] = nieuw[v]; bijgewerkt++; }
    } else {
      const el = naarElement(s);
      el.ouderId = idMap.get(s.ouder) ?? s.ouder;
      if (!elementById(p, el.ouderId)) throw new ScopeError(`Element ${s.code} verwijst naar een onbekend bovenliggend element.`);
      plaatsElement(p, el);
      idMap.set(s.id, el.id);
      p.meta.tellers[el.ouderId] = Math.max(p.meta.tellers[el.ouderId] || 0, el.teller);
      toegevoegd++;
    }
  }
  const inScope = new Set(scope.elementen.map((s) => s.code));
  const verdwenen = p.elementen.filter((e) => !inScope.has(e.code)).map((e) => e.code);
  p.scopeBron = { bestandsnaam, gekoppeldOp: datum, verdwenen };
  return { toegevoegd, bijgewerkt, verdwenen };
}
