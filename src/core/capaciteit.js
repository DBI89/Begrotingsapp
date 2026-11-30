// Capaciteit (niveau 2): geplande inzet uit de staflijst (FTE × 40) naast de werkelijk geschreven uren per medewerker per week.
// Werkelijk = alle urenregels van die medewerker met een datum in die week (zoals werkboekblad Capaciteit, zonder filter op geaccordeerd).
import { toMs } from './dates.js';
import { weken, stafVoorNaam } from './staf.js';

const DAG = 86400000;

export function capaciteit(p) {
  const w = weken(p);
  const n = w.length;
  const start = toMs(w[0].maandag);
  const weekIndex = (iso) => { if (!iso) return -1; const i = Math.floor((toMs(iso) - start) / (7 * DAG)); return i >= 0 && i < n ? i : -1; };
  const rij = (naam, inStaf) => ({ naam, inStaf, gepland: new Array(n).fill(0), werkelijk: new Array(n).fill(0), totaalGepland: 0, totaalWerkelijk: 0 });
  const medewerkers = (p.staf || []).map((s) => {
    const r = rij(s.naam, true);
    for (const [wk, fte] of Object.entries(s.inzet || {})) if (wk - 1 < n) r.gepland[wk - 1] += (Number(fte) || 0) * 40;
    return r;
  });
  const perStaf = new Map((p.staf || []).map((s, i) => [s.id, medewerkers[i]]));
  const buiten = new Map();
  for (const u of p.uren?.regels || []) {
    const i = weekIndex(u.datum);
    if (i < 0) continue;
    const lid = stafVoorNaam(p, u.naam);
    let r = lid && perStaf.get(lid.id);
    if (!r) {
      const k = String(u.naam).trim();
      if (!buiten.has(k)) buiten.set(k, rij(k, false));
      r = buiten.get(k);
    }
    r.werkelijk[i] += u.uren;
  }
  const alle = [...medewerkers, ...[...buiten.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'))];
  for (const r of alle) { r.totaalGepland = r.gepland.reduce((s, x) => s + x, 0); r.totaalWerkelijk = r.werkelijk.reduce((s, x) => s + x, 0); }
  const totaal = { gepland: new Array(n).fill(0), werkelijk: new Array(n).fill(0) };
  for (const r of alle) for (let i = 0; i < n; i++) { totaal.gepland[i] += r.gepland[i]; totaal.werkelijk[i] += r.werkelijk[i]; }
  return { weken: w, medewerkers: alle, totaal };
}
