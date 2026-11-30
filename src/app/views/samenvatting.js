// Subtab Samenvatting begroting (voorheen Vergelijking): samenvattingsbalk (beoogd budget, post onvoorzien, risicopost,
// totaal), bandbreedte per activiteit (L, T, U), standaardspreiding per fase, probabilistische raming (Monte Carlo) en
// daaronder de vergelijking met product- en stafbegroting.
import * as XLSX from 'xlsx';
import { h, whenVisible, toast, dialog, fmtDate } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { registreer } from '../navigatie.js';
import { elementById } from '../../core/model.js';
import { FASEN } from '../../core/lijsten.js';
import { lokaleDatum } from '../../core/dates.js';
import {
  samenvatting, invoerRaming, tachtigProcentGroep, doorreken, laatsteDoorrekening, importeerBandbreedtes, zorgRaming, raming,
  ZEKERHEIDSNIVEAUS, RamingError,
} from '../../core/raming.js';
import { fmtEuro, fmtProcent, fmtGetal, parseGetal, parseProcent } from '../invoer.js';
import { pickFileFallback, userName } from '../fileIO.js';
import { nietteAs } from '../grafiek.js';
import { mountVergelijking } from './vergelijking.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kinderen) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  for (const c of kinderen.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const kEuro = (n) => `€ ${fmtGetal(n / 1000, 0)}k`;
const BRON = { import: 'import', handmatig: 'handmatig', fase: 'standaard fase' };

/** Histogram van de totale kosten met BAC, P50 en het zekerheidsniveau als verticale lijnen. */
function histogram(d) {
  const W = 520, H = 220, L = 44, R = 12, T = 44, B = 26;
  const max = Math.max(...d.histogram.map((x) => x.n), 1);
  const lo = d.histogram[0].van, hi = d.histogram.at(-1).tot;
  const x = (v) => L + ((W - L - R) * (v - lo)) / (hi - lo);
  const y = (n) => T + (H - T - B) * (1 - n / max);
  const svg = s('svg', { id: 'sv-histogram', viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg', role: 'img', 'aria-label': 'Histogram totale kosten' });
  for (const k of d.histogram) svg.append(s('rect', { x: x(k.van) + 0.5, y: y(k.n), width: Math.max(0.5, x(k.tot) - x(k.van) - 1), height: H - B - y(k.n), class: 'sv-staaf' },
    s('title', {}, `${fmtEuro(k.van)} – ${fmtEuro(k.tot)}: ${fmtProcent(k.n / d.trekkingen)} van de trekkingen`)));
  const as = nietteAs(hi - lo, 4);
  for (let v = Math.ceil(lo / as.stap) * as.stap; v <= hi; v += as.stap) svg.append(s('text', { x: x(v), y: H - 8, 'text-anchor': 'middle', class: 'as' }, kEuro(v)));
  markeringen(svg, d, x, T, H - B, lo, hi);
  return h('div', { class: 'grafiek' }, svg);
}

function markeringen(svg, d, x, y1, y2, lo, hi) {
  const lijnen = [{ v: d.bac, label: 'BAC', k: 'bac' }, { v: d.p50, label: 'P50', k: 'p50' }, { v: d.pz, label: d.zekerheid, k: 'pz' }]
    .filter((m, i, a) => m.v >= lo && m.v <= hi && (m.k !== 'p50' || d.zekerheid !== 'P50') && a.findIndex((z) => z.k === m.k) === i);
  // Labels boven het tekengebied, getrapt zodat dicht bij elkaar liggende lijnen leesbaar blijven.
  lijnen.forEach((m, i) => svg.append(s('line', { x1: x(m.v), x2: x(m.v), y1: y1 - 4 - i * 12, y2, class: `sv-mark sv-${m.k}` }),
    s('text', { x: x(m.v), y: y1 - 6 - i * 12, 'text-anchor': 'middle', class: 'as sv-marklabel' }, m.label)));
}

/** Verdelingsfunctie: kans dat de kosten onder een bedrag blijven. */
function sCurve(d) {
  const W = 520, H = 220, L = 44, R = 12, T = 44, B = 26;
  const lo = d.sCurve[0], hi = d.sCurve[100];
  const x = (v) => L + ((W - L - R) * (v - lo)) / (hi - lo || 1);
  const y = (q) => T + (H - T - B) * (1 - q);
  const svg = s('svg', { id: 'sv-scurve', viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg', role: 'img', 'aria-label': 'Kans dat de kosten onder een bedrag blijven' });
  for (const q of [0, 0.25, 0.5, 0.75, 1]) svg.append(s('line', { x1: L, x2: W - R, y1: y(q), y2: y(q), class: 'raster' }), s('text', { x: L - 6, y: y(q) + 4, 'text-anchor': 'end', class: 'as' }, fmtProcent(q)));
  const as = nietteAs(hi - lo, 4);
  for (let v = Math.ceil(lo / as.stap) * as.stap; v <= hi; v += as.stap) svg.append(s('text', { x: x(v), y: H - 8, 'text-anchor': 'middle', class: 'as' }, kEuro(v)));
  svg.append(s('path', { d: d.sCurve.map((v, i) => `${i ? 'L' : 'M'}${x(v).toFixed(1)} ${y(i / 100).toFixed(1)}`).join(' '), class: 'reeks', stroke: 'var(--r-fac)' }));
  markeringen(svg, d, x, T, H - B, lo, hi);
  return h('div', { class: 'grafiek' }, svg);
}

export function mountSamenvatting(view, store) {
  const wijzig = (label, fn) => { try { store.mutate(label, fn); return true; } catch (e) { toast(e.message, 5000); return false; } };
  const balk = h('div', { class: 'tegels sv-balk', id: 'sv-balk' });
  const lt = h('div', { class: 'sv-totalen muted klein', id: 'sv-totalen' });
  const tabelWrap = h('div', { class: 'sv-tabel' });
  const spreidingWrap = h('div', { class: 'sv-spreiding' });
  const resultaat = h('div', { class: 'sv-resultaat', id: 'sv-resultaat' });
  const vergelijking = h('div', { class: 'vgl-blok' });
  const pad = h('div', { class: 'pad', style: { maxWidth: 'none', display: 'flex', flexDirection: 'column', gap: '14px' } },
    balk,
    h('div', { class: 'kaart' },
      h('div', { class: 'sv-kop' }, h('h3', {}, 'Bandbreedte per activiteit'),
        h('div', { class: 'knoppen' },
          h('button', { class: 'btn sm', id: 'sv-import', onclick: () => importeer() }, 'L/U importeren…'),
          h('button', { class: 'btn sm primary', id: 'sv-doorreken', onclick: () => risicopot() }, 'Risicopot bepalen…'))),
      h('p', { class: 'muted klein' }, 'T = activiteitbegroting (meest waarschijnlijk). L (laag) en U (hoog) komen uit historische gegevens via de import, of vul ze hier zelf in: een ingevulde waarde gaat altijd voor. '
        + 'Zonder eigen L/U geldt de standaardspreiding van de fase; zonder beide rekent de activiteit met een vaste waarde. ● = samen 80% van het budget: daar loont een goede bandbreedte het meest.'),
      tabelWrap, lt,
      h('details', { class: 'sv-details' }, h('summary', {}, 'Standaardspreiding per fase'),
        h('p', { class: 'muted klein' }, 'Laag en hoog als afwijking van T, bijv. −10% en +30%. Leeg = geen standaardspreiding voor die fase. Startwaarden stelt de werkgroep vast.'),
        spreidingWrap)),
    resultaat,
    h('div', {}, h('h2', { class: 'sv-h2' }, 'Vergelijking met product- en stafbegroting'), vergelijking));
  view.append(pad);
  mountVergelijking(vergelijking, store);

  // --- Bandbreedtetabel ---
  const rijen = () => {
    const inv = invoerRaming(store.get());
    const groep = tachtigProcentGroep(inv);
    return inv.map((x) => ({ ...x, tachtig: groep.has(x.id) }));
  };
  const zetLU = (veld) => (rij, v, p) => {
    const a = elementById(p, rij.id);
    const oud = a.bandbreedte && (a.bandbreedte.laag != null || a.bandbreedte.hoog != null) ? a.bandbreedte : { laag: rij.L, hoog: rij.U };
    const nieuw = { laag: oud.laag ?? null, hoog: oud.hoog ?? null, [veld]: v, bron: 'handmatig', datum: lokaleDatum() };
    if (nieuw.laag == null && nieuw.hoog == null) delete a.bandbreedte;
    else a.bandbreedte = nieuw;
  };
  const afgeleid = (r) => (r.bron === 'fase' ? 'afgeleid' : '');
  const tabel = mountTabel(tabelWrap, {
    store, id: 'sv-bandbreedte', rijen,
    rijKlasse: (r) => (r.fouten.length ? 'fout' : ''),
    kolommen: [
      { key: 'tachtig', label: '80%', titel: 'Hoort bij de activiteiten die samen 80% van het budget vormen', soort: 'berekend', waarde: (r) => (r.tachtig ? '●' : '') },
      { key: 'code', label: 'Code', soort: 'berekend', waarde: (r) => r.code },
      { key: 'naam', label: 'Activiteit', soort: 'berekend', breedte: 300, waarde: (r) => r.naam },
      { key: 'fase', label: 'Fase', soort: 'berekend', waarde: (r) => r.fase },
      { key: 'L', label: 'L (laag)', soort: 'euro', waarde: (r) => r.L, zet: zetLU('laag'), klasse: afgeleid },
      { key: 'T', label: 'T (begroting)', soort: 'euro', waarde: (r) => r.T },
      { key: 'U', label: 'U (hoog)', soort: 'euro', waarde: (r) => r.U, zet: zetLU('hoog'), klasse: afgeleid },
      { key: 'Lp', label: 'L t.o.v. T', soort: 'berekend', waarde: (r) => (r.L == null || !r.T ? '' : `${r.L < r.T ? '−' : '+'}${fmtProcent(Math.abs(r.L / r.T - 1))}`) },
      { key: 'Up', label: 'U t.o.v. T', soort: 'berekend', waarde: (r) => (r.U == null || !r.T ? '' : `${r.U < r.T ? '−' : '+'}${fmtProcent(Math.abs(r.U / r.T - 1))}`) },
      { key: 'bron', label: 'Bron', soort: 'berekend', waarde: (r) => (r.bron ? `${BRON[r.bron]}${r.datum && r.bron !== 'fase' ? ` ${fmtDate(r.datum)}` : ''}` : '—') },
      { key: 'controle', label: 'Controle', soort: 'berekend', breedte: 160, waarde: (r) => r.fouten.join('; '), klasse: (r) => (r.fouten.length ? 'neg' : '') },
    ],
  });

  const spreiding = mountTabel(spreidingWrap, {
    store, id: 'sv-fasespreiding',
    rijen: () => { const sp = raming(store.get()).spreiding; return FASEN.map((f) => ({ ...f, ...(sp[f.code] || {}) })); },
    kolommen: [
      { key: 'code', label: 'Fase', soort: 'berekend', waarde: (r) => r.code },
      { key: 'naam', label: 'Naam', soort: 'berekend', breedte: 200, waarde: (r) => r.naam },
      ...['laag', 'hoog'].map((k) => ({ key: k, label: k === 'laag' ? 'Laag (t.o.v. T)' : 'Hoog (t.o.v. T)', soort: 'procent', waarde: (r) => r[k] ?? null,
        zet: (r, v, p) => {
          const sp = zorgRaming(p).spreiding;
          if (k === 'laag' && v != null && v > 0) throw new Error('Laag moet 0% of lager zijn.');
          if (k === 'hoog' && v != null && v < 0) throw new Error('Hoog moet 0% of hoger zijn.');
          const x = { ...(sp[r.code] || {}), [k]: v };
          if (x.laag == null && x.hoog == null) delete sp[r.code]; else sp[r.code] = x;
        } })),
    ],
  });

  // --- Samenvattingsbalk ---
  function tekenBalk(p) {
    const sv = samenvatting(p);
    const ro = store.isReadOnly();
    const onv = h('input', { class: 'sv-invoer', id: 'sv-onvoorzien', value: sv.onvoorzien ? fmtGetal(sv.onvoorzien, 0) : '', placeholder: '€ 0', disabled: ro,
      onchange: (e) => {
        const v = parseGetal(e.target.value);
        if (v === undefined) { toast('Ongeldig bedrag voor de post onvoorzien.'); tekenBalk(store.get()); return; }
        wijzig('onvoorzien', (q) => { zorgRaming(q).onvoorzien = v || 0; });
      } });
    const pct = h('input', { class: 'sv-invoer', id: 'sv-risicopct', value: sv.risicoPct ? fmtGetal(sv.risicoPct * 100, 2).replace(/,?0+$/, '') : '', placeholder: '0', disabled: ro,
      onchange: (e) => {
        const v = parseProcent(e.target.value.includes('%') ? e.target.value : `${e.target.value}%`);
        if (v === undefined || (v != null && v < 0)) { toast('Ongeldig risicopercentage.'); tekenBalk(store.get()); return; }
        wijzig('risico', (q) => { const r = zorgRaming(q); r.risicoPct = v || 0; r.risicoBron = null; });
      } });
    const bron = sv.risicoBron?.soort === 'doorrekening'
      ? `uit doorrekening ${fmtDate(sv.risicoBron.datum)} (${sv.risicoBron.zekerheid})` : 'handmatig ingevuld';
    balk.replaceChildren(
      h('div', { class: 'tegel', 'data-k': 'beoogd' }, h('span', { class: 'l' }, 'Beoogd budget'), h('span', { class: 'v' }, fmtEuro(sv.beoogd)), h('span', { class: 's' }, 'activiteitbegroting (T)')),
      h('div', { class: 'tegel', 'data-k': 'onvoorzien' }, h('span', { class: 'l' }, 'Post onvoorzien'), h('label', { class: 'v sv-veld' }, '€ ', onv), h('span', { class: 's' }, 'vast bedrag')),
      h('div', { class: 'tegel', 'data-k': 'risico' }, h('span', { class: 'l' }, 'Risicopost'), h('label', { class: 'v sv-veld' }, pct, ' %'),
        h('span', { class: 's' }, h('b', { 'data-k': 'risicowaarde' }, fmtEuro(sv.risico)), ` · ${sv.risicoPct ? bron : 'percentage van het beoogd budget'}`)),
      h('div', { class: 'tegel sv-totaal', 'data-k': 'totaal' }, h('span', { class: 'l' }, 'Totaal begroting'), h('span', { class: 'v' }, fmtEuro(sv.totaal)), h('span', { class: 's' }, 'beoogd + onvoorzien + risico')));
  }

  // --- Resultaat van de laatste doorrekening ---
  function tekenResultaat(p) {
    const d = laatsteDoorrekening(p);
    const inv = invoerRaming(p);
    if (!d) {
      resultaat.replaceChildren(h('div', { class: 'kaart' }, h('h3', {}, 'Probabilistische raming'),
        h('p', { class: 'muted' }, inv.some((x) => x.L != null)
          ? 'Nog geen doorrekening. Kies "Risicopot bepalen…" om met een Monte Carlo-analyse de bandbreedte van het project en een onderbouwde risicopost te bepalen.'
          : 'Nog geen bandbreedtes: vul L en U in (of importeer ze), of stel een standaardspreiding per fase in. Daarna kun je de risicopot bepalen.')));
      return;
    }
    const sv = samenvatting(p);
    const k = (label, waarde, sub, attr = {}) => h('div', { class: 'tegel', ...attr }, h('span', { class: 'l' }, label), h('span', { class: 'v' }, waarde), h('span', { class: 's' }, sub));
    const overgenomen = sv.risicoBron?.soort === 'doorrekening' && sv.risicoBron.seed === d.seed && Math.abs(sv.risico - d.reserve) < 1;
    resultaat.replaceChildren(h('div', { class: 'kaart' },
      h('div', { class: 'sv-kop' }, h('h3', {}, `Probabilistische raming · ${d.zekerheid}`),
        h('div', { class: 'knoppen' }, h('button', { class: 'btn sm primary', id: 'sv-overnemen', disabled: store.isReadOnly() || overgenomen,
          onclick: () => wijzig('risico uit doorrekening', (q) => {
            const r = zorgRaming(q);
            r.risicoPct = sv.beoogd ? d.reserve / sv.beoogd : 0;
            r.risicoBron = { soort: 'doorrekening', datum: d.datum, zekerheid: d.zekerheid, seed: d.seed, reserve: d.reserve };
          }) }, overgenomen ? 'Overgenomen in de samenvatting' : 'Overnemen als risicopost'))),
      d.verouderd ? h('p', { class: 'callout klein', id: 'sv-verouderd' }, `Deze doorrekening is verouderd: ${d.redenen.join('; ')}. Bepaal de risicopot opnieuw.`) : null,
      h('div', { class: 'tegels', id: 'sv-uitkomst' },
        k('P15', fmtEuro(d.p15), '15% kans op lagere kosten', { 'data-k': 'p15' }),
        k('P50', fmtEuro(d.p50), 'mediaan', { 'data-k': 'p50' }),
        k('P85', fmtEuro(d.p85), '85% kans op lagere kosten', { 'data-k': 'p85' }),
        k(`Risicopot (${d.zekerheid})`, fmtEuro(d.reserve), `${d.zekerheid} ${fmtEuro(d.pz)} − beoogd ${fmtEuro(d.bac)}`, { 'data-k': 'reserve' }),
        k('Kans binnen beoogd budget', fmtProcent(d.kansBinnenBudget), 'zonder risicopost', { 'data-k': 'kans' })),
      h('div', { class: 'an-grid' },
        h('div', {}, h('h4', {}, 'Verdeling van de totale kosten'), d.histogram.length ? histogram(d) : h('p', { class: 'muted' }, 'Geen spreiding.')),
        h('div', {}, h('h4', {}, 'Kans dat de kosten onder een bedrag blijven'), d.histogram.length ? sCurve(d) : null)),
      h('h4', {}, 'Grootste bijdrage aan de spreiding (top 5)'),
      d.top5.length ? h('table', { class: 'tb geen-sticky', id: 'sv-top5' }, h('thead', {}, h('tr', {}, ['Code', 'Activiteit', 'L', 'T', 'U', 'Bijdrage'].map((t, i) => h('th', { class: i >= 2 ? 'num' : '' }, t)))),
        h('tbody', {}, d.top5.map((x) => h('tr', {}, h('td', { class: 'code' }, x.code), h('td', {}, x.naam), h('td', { class: 'num' }, fmtEuro(x.L)), h('td', { class: 'num' }, fmtEuro(x.T)),
          h('td', { class: 'num' }, fmtEuro(x.U)), h('td', { class: 'num' }, fmtProcent(x.bijdrage)))))) : h('p', { class: 'muted' }, 'Geen activiteiten met spreiding.'),
      h('p', { class: 'muted klein', id: 'sv-herkomst' }, `Doorgerekend op ${fmtDate(d.datum)}${d.door ? ` door ${d.door}` : ''}: ${fmtGetal(d.trekkingen, 0)} trekkingen, seed ${d.seed}, ρ ${fmtGetal(d.rho, 2)} binnen een fase, `
        + `${d.aantalMetSpreiding} van ${d.invoer.length} activiteiten met spreiding${d.begrotingsversie ? `, bij begrotingsversie ${d.begrotingsversie}` : ''}. Met dezelfde seed en invoer komt exact dezelfde uitkomst.`)));
  }

  const render = whenVisible(view, () => {
    const p = store.get();
    tekenBalk(p);
    tabel.teken();
    spreiding.teken();
    const inv = invoerRaming(p);
    const som = (k) => inv.reduce((t, x) => t + (x[k] ?? x.T), 0);
    lt.textContent = `Totaal: L ${fmtEuro(som('L'))} · T ${fmtEuro(som('T'))} · U ${fmtEuro(som('U'))} (zonder bandbreedte telt T mee). De som van L en U is géén bandbreedte van het project: die volgt uit de doorrekening.`;
    tekenResultaat(p);
  });
  store.subscribe(render);
  render();
  registreer('samenvatting', ({ activiteitId }) => {
    render();
    const i = rijen().findIndex((r) => r.id === activiteitId);
    if (i >= 0) { tabel.kies(i, 4); tabel.wrap.focus(); }
  });

  // --- Risicopot bepalen (Monte Carlo) ---
  async function risicopot() {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    const p = store.get();
    const inv = invoerRaming(p);
    if (!inv.some((x) => x.L != null && x.U - x.L > 0.005)) { toast('Er zijn nog geen bandbreedtes: vul L en U in of stel een standaardspreiding per fase in.', 6000); return; }
    const r = raming(p);
    const vorige = laatsteDoorrekening(p);
    const zek = h('select', { name: 'zekerheid' }, ZEKERHEIDSNIVEAUS.map((z) => h('option', { value: z, selected: z === (r.zekerheid || 'P85') }, z)));
    const rho = h('input', { name: 'rho', value: fmtGetal(r.rho ?? 0.5, 2) });
    const trek = h('select', { name: 'trekkingen' }, [1000, 10000, 50000].map((n) => h('option', { value: n, selected: n === (r.trekkingen || 10000) }, fmtGetal(n, 0))));
    const seed = h('input', { name: 'seed', value: String(Math.floor(Math.random() * 1e9)) });
    const res = await dialog('Risicopot bepalen (Monte Carlo)', h('div', { class: 'form' },
      h('p', {}, 'Per activiteit een PERT-verdeling op L, T en U. Activiteiten binnen dezelfde fase bewegen deels samen (correlatie ρ), anders wordt de spreiding te klein. '
        + 'De risicopot is het verschil tussen het gekozen zekerheidsniveau en het beoogd budget. BAC, EV en de prognoses veranderen niet.'),
      h('label', {}, 'Zekerheidsniveau', zek),
      h('label', {}, 'Correlatie binnen een fase (ρ, 0–1)', rho),
      h('label', {}, 'Aantal trekkingen', trek),
      h('label', {}, 'Seed (zelfde seed en invoer = zelfde uitkomst)', seed),
      vorige ? h('p', { class: 'muted klein' }, `Vorige doorrekening: seed ${vorige.seed}, ${vorige.zekerheid}, ρ ${fmtGetal(vorige.rho, 2)}.`) : null), [
      { label: 'Annuleren', value: null },
      { label: 'Doorrekenen', value: 'ok', primary: true },
    ]);
    if (res !== 'ok') return;
    const instellingen = { zekerheid: zek.value, rho: parseGetal(rho.value), trekkingen: Number(trek.value), seed: Math.floor(Number(seed.value)) >>> 0 };
    if (!(instellingen.rho >= 0 && instellingen.rho <= 1)) { toast('ρ moet tussen 0 en 1 liggen.'); return; }
    const door = await userName();
    let d;
    try { d = doorreken(store.get(), { ...instellingen, datum: lokaleDatum(), door }); } catch (e) { toast(e instanceof RamingError ? e.message : `Doorrekenen mislukt: ${e.message}`, 6000); return; }
    wijzig('doorrekening', (q) => {
      const rr = zorgRaming(q);
      Object.assign(rr, { zekerheid: instellingen.zekerheid, rho: instellingen.rho, trekkingen: instellingen.trekkingen });
      rr.doorrekeningen.push(d);
      if (rr.doorrekeningen.length > 5) rr.doorrekeningen.splice(0, rr.doorrekeningen.length - 5);
    });
    toast(`Doorgerekend: ${d.zekerheid} ${fmtEuro(d.pz)}, risicopot ${fmtEuro(d.reserve)}. Neem hem over in de samenvatting met "Overnemen als risicopost".`, 6000);
  }

  // --- Import L/U ---
  async function importeer() {
    if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
    const f = await pickFileFallback('.xlsx,.xls,.csv');
    if (!f) return;
    let rijenIn;
    try {
      const wb = XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' });
      const ruw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true });
      const kopIdx = ruw.findIndex((r) => r.some((c) => /^(code|cbs)/i.test(String(c ?? '').trim())));
      if (kopIdx < 0) throw new Error('Geen kolom "Code" gevonden.');
      const kop = ruw[kopIdx].map((c) => String(c ?? '').trim().toLowerCase());
      const kol = (re) => kop.findIndex((c) => re.test(c));
      const ci = kol(/^(code|cbs)/), li = kol(/^(l|laag|low)\b/), ui = kol(/^(u|hoog|high)\b/);
      if (li < 0 || ui < 0) throw new Error('Geen kolommen "L"/"Laag" en "U"/"Hoog" gevonden.');
      // Kolomkop met % : waarden zijn afwijkingen t.o.v. T (−0,1 of −10 = −10%).
      const pct = (i) => kop[i].includes('%');
      const waarde = (v, i) => (v == null || v === '' || !pct(i) || String(v).includes('%') ? v : `${Math.abs(Number(v)) <= 1.5 ? Number(v) * 100 : Number(v)}%`);
      rijenIn = ruw.slice(kopIdx + 1).filter((r) => r[ci] != null && r[ci] !== '').map((r) => ({ code: r[ci], laag: waarde(r[li], li), hoog: waarde(r[ui], ui) }));
    } catch (e) {
      await dialog('Importeren mislukt', h('div', {}, h('p', {}, e.message),
        h('p', { class: 'muted' }, 'Verwacht: een werkblad met de kolommen Code, L (of Laag) en U (of Hoog). Bedragen in euro, of met % in de kolomkop als afwijking van T (bijv. −10 en 25).')));
      return;
    }
    let verslag;
    if (!wijzig('L/U importeren', (q) => { verslag = importeerBandbreedtes(q, rijenIn, { datum: lokaleDatum(), bestand: f.name }); })) return;
    await dialog('L/U geïmporteerd', h('div', {},
      h('p', { id: 'sv-importverslag' }, `${verslag.bijgewerkt} activiteiten bijgewerkt uit ${f.name}.`),
      verslag.onbekend.length ? h('p', {}, `Onbekende codes (overgeslagen): ${verslag.onbekend.join(', ')}.`) : null,
      verslag.ongeldig.length ? h('p', {}, `Ongeldig (L boven T, U onder T of geen getal; overgeslagen): ${verslag.ongeldig.join(', ')}.`) : null,
      h('p', { class: 'muted' }, 'Een waarde in de tabel kun je daarna altijd zelf overschrijven.')));
  }
}
