// Productbegroting (niveau 2, werkboekblad "Begroting - Producten") en vergelijking van de drie begrotingen.
// De activiteitbegroting is leidend; product- en stafbegroting geven inzicht in verschillen.
import { newId, elementById } from './model.js';
import { ontwerpbudget, begrotingPerElement } from './begroting.js';
import { stafPlanning } from './staf.js';

const tarief = (p, functieId) => Number(p.functies.find((f) => f.id === functieId)?.tarief) || 0;

export function nieuwProduct(velden = {}) {
  return {
    id: newId(), documentnummer: '', titel: '', vakgebied: '', specialisme: '', fase: '', activiteitId: null,
    aantal: 0, inzet: 0, opsteller: { functieId: '', fte: 0 }, controleur: { functieId: '', fte: 0 }, factorRedo: 0, ...velden,
  };
}

/** Uren en kosten van opsteller en controleur; budget = productie × factor redo (0 of leeg telt als 1). */
export function productBerekening(p, pr) {
  const basis = (Number(pr.aantal) || 0) * (Number(pr.inzet) || 0);
  const urenOpsteller = basis * (Number(pr.opsteller?.fte) || 0);
  const urenControleur = basis * (Number(pr.controleur?.fte) || 0);
  const kostenOpsteller = urenOpsteller * tarief(p, pr.opsteller?.functieId);
  const kostenControleur = urenControleur * tarief(p, pr.controleur?.functieId);
  const kostenProductie = kostenOpsteller + kostenControleur;
  const factor = Number(pr.factorRedo) || 1;
  return { urenOpsteller, urenControleur, kostenOpsteller, kostenControleur, kostenProductie, uren: (urenOpsteller + urenControleur) * factor, budget: kostenProductie * factor };
}

/**
 * Per fase, werkpakket, vakgebied en specialisme het budget volgens de activiteit-, product- en stafbegroting.
 * Staf heeft geen fase en geen werkpakket (null).
 */
export function vergelijkBegrotingen(p) {
  const ob = ontwerpbudget(p);
  const perEl = begrotingPerElement(p);
  const producten = (p.producten || []).map((pr) => ({ pr, b: productBerekening(p, pr) }));
  const staf = (p.staf || []).map((s) => ({ s, b: stafPlanning(p, s) }));
  const som = (lijst) => lijst.reduce((x, y) => x + y.b.budget, 0);
  const rij = (basis, activiteit, product, stafBudget) => ({
    code: basis.code, naam: basis.naam, activiteit, product, staf: stafBudget,
    verschilProduct: product - activiteit, verschilStaf: stafBudget == null ? null : stafBudget - activiteit,
  });
  const wpVan = (activiteitId) => elementById(p, elementById(p, activiteitId)?.ouderId)?.id;
  return {
    fase: ob.fase.map((r) => rij(r, r.budget, som(producten.filter((x) => x.pr.fase === r.code)), null)),
    werkpakket: p.elementen.filter((e) => e.niveau === 3).map((e) => rij(e, perEl.get(e.id).budget,
      som(producten.filter((x) => x.pr.activiteitId && wpVan(x.pr.activiteitId) === e.id)), null)),
    vakgebied: ob.vakgebied.map((r) => rij(r, r.budget, som(producten.filter((x) => x.pr.vakgebied === r.naam)), som(staf.filter((x) => x.s.vakgebied === r.naam)))),
    specialisme: ob.specialisme.map((r) => rij(r, r.budget, som(producten.filter((x) => x.pr.specialisme === r.naam)), som(staf.filter((x) => x.s.specialisme === r.naam)))),
    totaal: { activiteit: perEl.get(p.elementen[0].id).budget, product: som(producten), staf: som(staf) },
  };
}
