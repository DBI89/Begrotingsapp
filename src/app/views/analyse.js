// Subtab Analyse onder Inzichten: planning per activiteit (gepland, gereed, verwachte uitloop), resultaat per activiteit
// (budget + pijplijn − prognose einde werk) en uren per functie (begroot naast geschreven). Inline SVG, zonder bibliotheek.
import { h, whenVisible, fmtDate } from '../ui.js';
import { planningPerActiviteit, resultaatPerActiviteit, urenPerFunctie, periodeMutaties, afgeslotenPeriodes } from '../../core/analyse.js';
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
  const L = 220, R = 18, T = 26, RIJ = 26, B = 22;
  const W = 720, H = T + rijen.length * RIJ + B;
  const datums = rijen.flatMap((r) => [r.start, r.eind, r.verwachtEind]).filter(Boolean).concat(peil);
  const d0 = new Date(`${datums.reduce((a, b) => (a < b ? a : b))}T00:00:00Z`);
  const d1 = new Date(`${datums.reduce((a, b) => (a > b ? a : b))}T00:00:00Z`);
  const van = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1);
  const tot = Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth() + 1, 1);
  const x = (iso) => L + ((W - L - R) * (toMs(iso) - van)) / (tot - van);
  const xMs = (ms) => L + ((W - L - R) * (ms - van)) / (tot - van);
  const svg = s('svg', { id: 'an-planning', viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg an-svg', role: 'img', 'aria-label': 'Planning per activiteit' });
  // Maanden: rasterlijn en label (jaartal bij januari en bij de eerste maand).
  // Bij een smal vak niet elke maand een label: stap zo dat labels niet overlappen.
  const maanden = Math.round((tot - van) / (30.44 * 86400000));
  const stap = Math.max(1, Math.ceil((maanden * 40) / (W - L - R)));
  for (let jaar = new Date(van).getUTCFullYear(), m = new Date(van).getUTCMonth(), i = 0; Date.UTC(jaar, m, 1) < tot; m++, i++) {
    if (m === 12) { m = 0; jaar++; }
    const xm = xMs(Date.UTC(jaar, m, 1));
    svg.append(s('line', { x1: xm, x2: xm, y1: T - 6, y2: H - B, class: 'raster' }));
    if (i % stap === 0) svg.append(s('text', { x: xm + 3, y: T - 10, class: 'as' }, `${MAAND[m]}${m === 0 || i === 0 ? ` ${String(jaar).slice(2)}` : ''}`));
  }
  rijen.forEach((r, i) => {
    const y = T + i * RIJ + RIJ / 2;
    const x1 = x(r.start), x2 = x(r.eind) + (W - L - R) * 86400000 / (tot - van);
    const gereed = Math.max(0, Math.min(1, r.procent || 0));
    const tip = `${r.code} ${r.naam}\nGepland: ${fmtDate(r.start)} t/m ${fmtDate(r.eind)}\nGereed: ${r.procent == null ? '–' : fmtProcent(r.procent)}`
      + (r.verwachtEind ? `\nVerwacht gereed: ${fmtDate(r.verwachtEind)} (SPI ${fmtGetal(r.spi, 2)})` : '');
    const g = s('g', { class: 'an-rij', 'data-code': r.code }, titel(tip),
      s('text', { x: L - 10, y: y + 4, 'text-anchor': 'end', class: 'an-label' }, afkap(`${r.code}  ${r.naam}`, 30)),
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

/** Kleine signaleringsmeter: 0–12 procentpunt meer kosten dan verdiend, zones groen t/m 5, oranje t/m 8, rood daarboven; naald op de waarde (minder kosten = 0). */
function signaalMeter(verschil, signaal) {
  const W = 52, H = 30, cx = 26, cy = 27, r = 20, MAX = 0.12;
  const punt = (v, rr) => { const a = Math.PI * (1 - Math.max(0, Math.min(1, v / MAX))); return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)]; };
  const boog = (a, b) => { const [x1, y1] = punt(a, r), [x2, y2] = punt(b, r); return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; };
  const v = Math.max(0, verschil ?? 0);
  const [nx, ny] = punt(v, r + 2);
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sig-meter', role: 'img', 'aria-label': `signaal ${signaal}` },
    s('path', { d: boog(0, 0.05), class: 'z-groen' }), s('path', { d: boog(0.05, 0.08), class: 'z-oranje' }), s('path', { d: boog(0.08, MAX), class: 'z-rood' }),
    s('line', { x1: cx, y1: cy, x2: nx.toFixed(2), y2: ny.toFixed(2), class: 'naald' }), s('circle', { cx, cy, r: 2.5, class: 'naald-as' }));
}

/** Tabel: toename EV en AC per activiteit t.o.v. de vorige periode, met signaal op het verschil. */
export function mutatieTabel(p, nr) {
  const m = periodeMutaties(p, nr);
  const pct = (v) => (v == null ? '–' : `${v < 0 ? '−' : ''}${fmtGetal(Math.abs(v) * 100, 1)}%`);
  const pp = (v) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtGetal(Math.abs(v) * 100, 1)}`);
  const rij = (r, totaal = false) => h('tr', { class: totaal ? 'totaal' : '', 'data-code': r.code || 'totaal' },
    h('td', { class: 'code' }, r.code), h('td', { title: r.naam }, r.naam),
    h('td', { class: 'num scheid', 'data-k': 'dEv' }, fmtEuro(r.dEv)), h('td', { class: 'num', 'data-k': 'pEv' }, pct(r.pEv)),
    h('td', { class: 'num scheid', 'data-k': 'dAc' }, fmtEuro(r.dAc)), h('td', { class: 'num', 'data-k': 'pAc' }, pct(r.pAc)),
    h('td', { class: `num scheid k-${r.signaal || 'leeg'}`, 'data-k': 'verschil' }, pp(r.verschil)),
    h('td', { class: 'sig-cel', 'data-k': 'signaal', 'data-signaal': r.signaal || '', title: r.signaal ? `${r.signaal}: verschil ${pp(r.verschil)} procentpunt` : 'geen budget' }, r.signaal ? signaalMeter(r.verschil, r.signaal) : ''));
  return h('div', {},
    m.rijen.length ? null : h('p', { class: 'muted' }, `Geen veranderingen in EV of AC in periode ${m.nr}.`),
    h('div', { class: 'tabel-wrap', style: { maxHeight: 'none' } }, h('table', { class: 'tb geen-sticky mutaties', id: 'an-mutaties' },
      h('thead', {},
        h('tr', {}, h('th', { colspan: 2 }), h('th', { colspan: 2, class: 'num scheid' }, 'Toename EV'), h('th', { colspan: 2, class: 'num scheid' }, 'Toename AC'), h('th', { colspan: 2, class: 'scheid' }, 'Signaal')),
        h('tr', {}, ['Code', 'Activiteit'].map((t) => h('th', {}, t)),
          h('th', { class: 'num scheid' }, '€'), h('th', { class: 'num', title: '% van het budget van de activiteit' }, '% budget'),
          h('th', { class: 'num scheid' }, '€'), h('th', { class: 'num', title: '% van het budget van de activiteit' }, '% budget'),
          h('th', { class: 'num scheid', title: 'AC% − EV%, in procentpunten' }, 'Verschil'), h('th', {}, ''))),
      h('tbody', {}, m.rijen.map((r) => rij(r)), rij(m.totaal, true)))));
}

export function mountAnalyse(view, store) {
  let mutPeriode = null; // gekozen afgesloten periode; null = de laatst afgesloten
  const pad = h('div', { class: 'pad', style: { maxWidth: '1400px', display: 'flex', flexDirection: 'column', gap: '14px' } });
  view.append(pad);
  // Alleen afgesloten periodes: een open periode geeft een scheef beeld (uren of voortgang nog niet compleet).
  function mutatieKaart(p) {
    const afgesloten = afgeslotenPeriodes(p);
    if (!afgesloten.includes(mutPeriode)) mutPeriode = afgesloten.at(-1) ?? null;
    const kop = (nr) => (nr === 1 ? 'Start → periode 1' : `Periode ${nr - 1} → ${nr}`);
    const keuze = h('select', { id: 'an-mutperiode', disabled: !afgesloten.length, onchange: (e) => { mutPeriode = Number(e.target.value); render(); } },
      [...afgesloten].reverse().map((nr) => h('option', { value: nr, selected: nr === mutPeriode }, kop(nr))));
    return h('div', { class: 'kaart', id: 'an-mutatiekaart' },
      h('div', { class: 'sv-kop' }, h('h3', {}, 'Toename EV en AC per periode'), h('label', { class: 'toggle' }, 'Periode ', keuze)),
      h('p', { class: 'muted klein' }, 'Toename van de verdiende waarde (EV) en de kosten (AC) ten opzichte van de vorige periode, in euro en als % van het budget van de activiteit. '
        + 'Alleen afgesloten periodes. Signaal als er meer kosten gemaakt zijn dan verdiend (AC% − EV%): groen t/m 5 procentpunt, oranje t/m 8, rood daarboven. Alleen activiteiten met een verandering.'),
      mutPeriode == null ? h('p', { class: 'muted', id: 'an-geen-afgesloten' }, 'Nog geen afgesloten periodes. Sluit een periode af om de toename te zien.') : mutatieTabel(p, mutPeriode));
  }

  const render = whenVisible(view, () => {
    const p = store.get();
    const plan = planningGrafiek(p);
    pad.replaceChildren(
      h('div', { class: 'an-top' },
      h('div', { class: 'kaart' }, h('h3', {}, 'Planning per activiteit'),
        h('p', { class: 'muted klein' }, 'Balk = geplande looptijd, gevulde deel = % gereed bij de peilperiode. Een rode stippellijn toont de verwachte uitloop: start + geplande duur ÷ SPI, alleen bij activiteiten die lopen en achterlopen.'),
        legenda([{ label: 'Geplande looptijd', kleur: 'var(--an-gepland)' }, { label: 'Gereed', kleur: 'var(--r-ev)' }, { label: 'Verwachte uitloop', kleur: 'var(--bad)' }]),
        plan.svg,
        plan.zonder.length ? h('p', { class: 'muted klein', id: 'an-zonder' }, `Zonder geldige planning (geen start/eind, of eind vóór start): ${plan.zonder.map((r) => r.code).join(', ')}.`) : null),
      mutatieKaart(p)),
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
