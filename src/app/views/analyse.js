// Subtab Analyse onder Inzichten: planning per activiteit (gepland, gereed, verwachte uitloop), resultaat per activiteit
// (budget + pijplijn − prognose einde werk) en uren per functie (begroot naast geschreven). Inline SVG, zonder bibliotheek.
import { h, whenVisible, fmtDate } from '../ui.js';
import { planningPerActiviteit, resultaatPerActiviteit, urenPerFunctie } from '../../core/analyse.js';
import { peildatum } from '../../core/model.js';
import { toMs } from '../../core/dates.js';
import { fmtEuro, fmtGetal, fmtProcent } from '../invoer.js';
import { nietteAs, legenda } from '../grafiek.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kinderen) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  for (const c of kinderen.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const titel = (t) => s('title', {}, t);
const MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const kEuro = (n) => `${n < 0 ? '−' : ''}€ ${Math.abs(n) >= 1000 ? `${fmtGetal(Math.abs(n) / 1000, 0)}k` : fmtGetal(Math.abs(n), 0)}`;
const afkap = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** Balkenplanning: geplande looptijd (licht), gereed deel (gevuld), verwachte uitloop (rode stippellijn met ruit), peildatum. */
export function planningGrafiek(p) {
  const alle = planningPerActiviteit(p);
  const rijen = alle.filter((r) => r.geldig);
  const zonder = alle.filter((r) => !r.geldig);
  const peil = peildatum(p);
  if (!rijen.length) return { svg: h('p', { class: 'muted' }, 'Nog geen activiteiten met een geldige planning (start en eind gepland).'), zonder };
  const L = 300, R = 24, T = 26, RIJ = 26, B = 22;
  const W = 1100, H = T + rijen.length * RIJ + B;
  const datums = rijen.flatMap((r) => [r.start, r.eind, r.verwachtEind]).filter(Boolean).concat(peil);
  const d0 = new Date(`${datums.reduce((a, b) => (a < b ? a : b))}T00:00:00Z`);
  const d1 = new Date(`${datums.reduce((a, b) => (a > b ? a : b))}T00:00:00Z`);
  const van = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1);
  const tot = Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth() + 1, 1);
  const x = (iso) => L + ((W - L - R) * (toMs(iso) - van)) / (tot - van);
  const xMs = (ms) => L + ((W - L - R) * (ms - van)) / (tot - van);
  const svg = s('svg', { id: 'an-planning', viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg an-svg', role: 'img', 'aria-label': 'Planning per activiteit' });
  // Maanden: rasterlijn en label (jaartal bij januari en bij de eerste maand).
  for (let jaar = new Date(van).getUTCFullYear(), m = new Date(van).getUTCMonth(), eerste = true; Date.UTC(jaar, m, 1) < tot; m++, eerste = false) {
    if (m === 12) { m = 0; jaar++; }
    const xm = xMs(Date.UTC(jaar, m, 1));
    svg.append(s('line', { x1: xm, x2: xm, y1: T - 6, y2: H - B, class: 'raster' }),
      s('text', { x: xm + 4, y: T - 10, class: 'as' }, `${MAAND[m]}${m === 0 || eerste ? ` ${String(jaar).slice(2)}` : ''}`));
  }
  rijen.forEach((r, i) => {
    const y = T + i * RIJ + RIJ / 2;
    const x1 = x(r.start), x2 = x(r.eind) + (W - L - R) * 86400000 / (tot - van);
    const gereed = Math.max(0, Math.min(1, r.procent || 0));
    const tip = `${r.code} ${r.naam}\nGepland: ${fmtDate(r.start)} t/m ${fmtDate(r.eind)}\nGereed: ${r.procent == null ? '–' : fmtProcent(r.procent)}`
      + (r.verwachtEind ? `\nVerwacht gereed: ${fmtDate(r.verwachtEind)} (SPI ${fmtGetal(r.spi, 2)})` : '');
    const g = s('g', { class: 'an-rij', 'data-code': r.code }, titel(tip),
      s('text', { x: L - 10, y: y + 4, 'text-anchor': 'end', class: 'an-label' }, afkap(`${r.code}  ${r.naam}`, 44)),
      s('rect', { x: x1, y: y - 7, width: Math.max(2, x2 - x1), height: 14, rx: 3, class: 'an-gepland' }),
      gereed > 0 ? s('rect', { x: x1, y: y - 7, width: Math.max(2, (x2 - x1) * gereed), height: 14, rx: 3, class: 'an-gereed' }) : null);
    if (r.verwachtEind) {
      const xv = x(r.verwachtEind) + (W - L - R) * 86400000 / (tot - van);
      g.append(s('line', { x1: x2, x2: xv, y1: y, y2: y, class: 'an-uitloop' }),
        s('path', { d: `M${xv} ${y - 5} L${xv + 5} ${y} L${xv} ${y + 5} L${xv - 5} ${y} Z`, class: 'an-ruit' }));
    }
    svg.append(g);
  });
  const xp = x(peil) + (W - L - R) * 86400000 / (tot - van);
  svg.append(s('line', { x1: xp, x2: xp, y1: T - 6, y2: H - B + 4, class: 'an-peil' }),
    s('text', { x: xp + 4, y: H - 6, class: 'as' }, `peildatum ${fmtDate(peil)}`));
  return { svg: h('div', { class: 'grafiek' }, svg), zonder };
}

/** Divergerende balken rond € 0: negatief = verwacht verlies (rood), positief = verwacht resultaat (blauw). */
export function resultaatGrafiek(p) {
  const rijen = resultaatPerActiviteit(p);
  if (!rijen.length) return h('p', { class: 'muted' }, 'Nog geen activiteiten met kosten of afwijking.');
  // Tussen label en tekengebied ruimte voor de waarde bij een negatieve balk.
  const LABEL = 230, L = LABEL + 58, R = 58, T = 6, RIJ = 26, B = 24, W = 640;
  const H = T + rijen.length * RIJ + B;
  const min = Math.min(0, ...rijen.map((r) => r.resultaat)), max = Math.max(0, ...rijen.map((r) => r.resultaat));
  const as = nietteAs(Math.max(-min, max), 3);
  const lo = min < 0 ? -as.max : 0, hi = max > 0 ? as.max : 0;
  const breed = W - L - R;
  const x = (v) => L + (breed * (v - lo)) / (hi - lo || 1);
  const svg = s('svg', { id: 'an-resultaat', viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg an-svg', role: 'img', 'aria-label': 'Resultaat per activiteit' });
  for (let v = lo; v <= hi + 1e-9; v += as.stap) {
    svg.append(s('line', { x1: x(v), x2: x(v), y1: T, y2: H - B, class: v === 0 ? 'an-nul' : 'raster' }),
      s('text', { x: x(v), y: H - 6, 'text-anchor': 'middle', class: 'as' }, kEuro(v)));
  }
  rijen.forEach((r, i) => {
    const y = T + i * RIJ + RIJ / 2;
    const neg = r.resultaat < -0.5;
    const xa = x(Math.min(0, r.resultaat)), xb = x(Math.max(0, r.resultaat));
    svg.append(s('g', { class: 'an-rij', 'data-code': r.code }, titel(`${r.code} ${r.naam}\nBudget + pijplijn ${fmtEuro(r.gecorrigeerd)} − prognose ${fmtEuro(r.pew)} = ${fmtEuro(r.resultaat)}`),
      s('text', { x: LABEL - 8, y: y + 4, 'text-anchor': 'end', class: 'an-label' }, afkap(r.naam, 32)),
      s('rect', { x: xa, y: y - 8, width: Math.max(1.5, xb - xa), height: 16, rx: 2, class: neg ? 'an-neg' : 'an-pos', 'data-waarde': Math.round(r.resultaat) }),
      s('text', { x: neg ? xa - 6 : xb + 6, y: y + 4, 'text-anchor': neg ? 'end' : 'start', class: 'an-waarde' }, kEuro(r.resultaat))));
  });
  return h('div', { class: 'grafiek' }, svg);
}

/** Per functie twee balken: begroot (FTE-mix × uren) en geschreven (urenregistratie t/m de peilperiode). */
export function functieGrafiek(p) {
  const rijen = urenPerFunctie(p);
  if (!rijen.length) return h('p', { class: 'muted' }, 'Nog geen begrote of geschreven uren per functie.');
  const L = 160, R = 56, T = 6, RIJ = 34, B = 24, W = 640;
  const H = T + rijen.length * RIJ + B;
  const as = nietteAs(Math.max(...rijen.flatMap((r) => [r.begroot, r.geschreven])), 5);
  const x = (v) => L + ((W - L - R) * v) / as.max;
  const svg = s('svg', { id: 'an-functie', viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg an-svg', role: 'img', 'aria-label': 'Uren per functie' });
  for (let v = 0; v <= as.max + 1e-9; v += as.stap) {
    svg.append(s('line', { x1: x(v), x2: x(v), y1: T, y2: H - B, class: 'raster' }), s('text', { x: x(v), y: H - 6, 'text-anchor': 'middle', class: 'as' }, fmtGetal(v, 0)));
  }
  rijen.forEach((r, i) => {
    const y = T + i * RIJ;
    const balk = (v, dy, klasse) => [s('rect', { x: L, y: y + dy, width: Math.max(v > 0 ? 1.5 : 0, x(v) - L), height: 11, rx: 2, class: klasse }),
      v > 0 ? s('text', { x: x(v) + 5, y: y + dy + 9.5, class: 'an-waarde klein' }, fmtGetal(v, 0)) : null];
    svg.append(s('g', { class: 'an-rij', 'data-functie': r.naam }, titel(`${r.volledig}\nBegroot ${fmtGetal(r.begroot, 0)} uur · geschreven ${fmtGetal(r.geschreven, 0)} uur`),
      s('text', { x: L - 10, y: y + 16, 'text-anchor': 'end', class: 'an-label' }, afkap(r.naam, 22)),
      balk(r.begroot, 4, 'an-begroot'), balk(r.geschreven, 17, 'an-geschreven')));
  });
  return h('div', { class: 'grafiek' }, svg);
}

export function mountAnalyse(view, store) {
  const pad = h('div', { class: 'pad', style: { maxWidth: '1400px', display: 'flex', flexDirection: 'column', gap: '14px' } });
  view.append(pad);
  const render = whenVisible(view, () => {
    const p = store.get();
    const plan = planningGrafiek(p);
    pad.replaceChildren(
      h('div', { class: 'kaart' }, h('h3', {}, 'Planning per activiteit'),
        h('p', { class: 'muted klein' }, 'Balk = geplande looptijd, gevulde deel = % gereed bij de peilperiode. Een rode stippellijn toont de verwachte uitloop: start + geplande duur ÷ SPI, alleen bij activiteiten die lopen en achterlopen.'),
        legenda([{ label: 'Geplande looptijd', kleur: 'var(--an-gepland)' }, { label: 'Gereed', kleur: 'var(--r-ev)' }, { label: 'Verwachte uitloop', kleur: 'var(--bad)' }]),
        plan.svg,
        plan.zonder.length ? h('p', { class: 'muted klein', id: 'an-zonder' }, `Zonder geldige planning (geen start/eind, of eind vóór start): ${plan.zonder.map((r) => r.code).join(', ')}.`) : null),
      h('div', { class: 'an-grid' },
        h('div', { class: 'kaart' }, h('h3', {}, 'Resultaat per activiteit'),
          h('p', { class: 'muted klein' }, 'Budget + pijplijn − prognose einde werk. Rood = verwacht verlies. Alleen activiteiten met kosten of een afwijking.'),
          resultaatGrafiek(p)),
        h('div', { class: 'kaart' }, h('h3', {}, 'Uren per functie'),
          h('p', { class: 'muted klein' }, 'Begroot = uren × FTE-mix uit de begroting (hele project); geschreven = urenregistratie t/m de peilperiode, functie via de staflijst.'),
          legenda([{ label: 'Begroot', kleur: 'var(--r-pv)' }, { label: 'Geschreven', kleur: 'var(--r-ac)' }]),
          functieGrafiek(p))));
  });
  store.subscribe(render);
  render();
}
