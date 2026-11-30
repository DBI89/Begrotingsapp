// Begroting: budget per begrotingsregel en per element, ontwerpbudget (ontwerp §7.2).
import { FASEN, VAKGEBIEDEN, SPECIALISMEN } from './lijsten.js';
import { activiteiten, elementById } from './model.js';

const tarieven = (p) => new Map(p.functies.map((f) => [f.id, Number(f.tarief) || 0]));

function som(obj, fn) {
  return Object.entries(obj || {}).reduce((s, [k, v]) => s + (Number(v) || 0) * fn(k), 0);
}

export function regelBudget(p, regel, t = tarieven(p)) {
  return (Number(regel.uren) || 0) * som(regel.fracties, (id) => t.get(id) || 0) + (Number(regel.specifiekBudget) || 0);
}

export function regelNettoUren(p, regel) {
  return (Number(regel.uren) || 0) * som(regel.fracties, () => 1);
}

/** Budget, netto uren en netto FTE voor elk element (niveau 1–4): som van de onderliggende regels. */
export function begrotingPerElement(p) {
  const t = tarieven(p);
  const uit = new Map(p.elementen.map((e) => [e.id, { budget: 0, nettoUren: 0, nettoFte: 0 }]));
  for (const r of p.begrotingsregels) {
    const b = regelBudget(p, r, t);
    const u = regelNettoUren(p, r);
    for (let e = elementById(p, r.activiteitId); e; e = elementById(p, e.ouderId)) {
      const x = uit.get(e.id);
      x.budget += b;
      x.nettoUren += u;
      x.nettoFte = x.nettoUren / 40;
    }
  }
  return uit;
}

/** Ontwerpbudget per fase (van de activiteit), werkdomein, vakgebied en specialisme (van de regel). */
export function ontwerpbudget(p) {
  const t = tarieven(p);
  const perElement = begrotingPerElement(p);
  const totaal = perElement.get(p.elementen[0].id).budget;
  const rij = (code, naam, budget, nettoUren) => ({ code, naam, budget, nettoUren, aandeel: totaal ? budget / totaal : null });

  const fase = FASEN.map((f) => {
    const acts = activiteiten(p).filter((a) => a.fase === f.code).map((a) => perElement.get(a.id));
    return rij(f.code, f.naam, acts.reduce((s, x) => s + x.budget, 0), acts.reduce((s, x) => s + x.nettoUren, 0));
  });
  const perNiveau = (n) => p.elementen.filter((e) => e.niveau === n).map((e) => {
    const x = perElement.get(e.id);
    return rij(e.code, e.naam, x.budget, x.nettoUren);
  });
  const werkdomein = perNiveau(2);
  const werkpakket = perNiveau(3);
  const perVeld = (lijst, veld) => lijst.map((v) => {
    const regels = p.begrotingsregels.filter((r) => r[veld] === v.naam);
    return rij(v.code, v.naam, regels.reduce((s, r) => s + regelBudget(p, r, t), 0), regels.reduce((s, r) => s + regelNettoUren(p, r), 0));
  });
  return { fase, werkdomein, werkpakket, vakgebied: perVeld(VAKGEBIEDEN, 'vakgebied'), specialisme: perVeld(SPECIALISMEN, 'specialisme') };
}

/** Aantal activiteiten plus begrotingsregels per fase. */
export function fasenRegels(p) {
  const uit = {};
  for (const x of [...activiteiten(p), ...p.begrotingsregels]) if (x.fase) uit[x.fase] = (uit[x.fase] || 0) + 1;
  return uit;
}
