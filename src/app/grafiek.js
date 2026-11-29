// Grafieken als inline SVG zonder bibliotheek: lijngrafiek met hover (crosshair + tooltip), meter en balken.
// Kleuren komen uit CSS-tokens (--r-pv, --r-ev, --r-ac, --r-fac; gevalideerd voor licht en donker).
import { h } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kinderen) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  for (const c of kinderen.flat()) if (c != null) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

/** Ronde bovengrens en stapgrootte voor een as vanaf 0. */
export function nietteAs(max, stappen = 4) {
  if (!(max > 0)) return { max: 1, stap: 0.25 };
  const ruw = max / stappen;
  const macht = 10 ** Math.floor(Math.log10(ruw));
  const stap = [1, 2, 2.5, 5, 10].map((f) => f * macht).find((x) => x >= ruw);
  return { max: stap * Math.ceil(max / stap), stap };
}

/**
 * Lijngrafiek per periode.
 * @param {{id:string, perioden:number[], reeksen:{key:string,label:string,kleur:string,waarden:(number|null)[],stippelVanaf?:number}[],
 *   fmtY:(n:number)=>string, fmtAs:(n:number)=>string, referenties?:{y:number,label:string}[], yMin?:number, yMax?:number,
 *   hover?:boolean, hoogte?:number}} o
 */
export function lijnGrafiek(o) {
  const W = 640, H = o.hoogte || 240, L = 54, R = 64, T = 12, B = 26;
  const alle = o.reeksen.flatMap((r) => r.waarden).filter((v) => v != null);
  const yMin = o.yMin ?? 0;
  // yVast: de as eindigt precies op yMax (afgekapte reeksen); anders een ronde bovengrens.
  const as = o.yVast ? { max: o.yMax - yMin, stap: o.stap } : nietteAs(Math.max(o.yMax ?? 0, ...alle, ...(o.referenties || []).map((r) => r.y)) - yMin);
  const yMax = yMin + as.max;
  const n = o.perioden.length;
  const x = (i) => L + ((W - L - R) * i) / Math.max(1, n - 1);
  const y = (v) => T + (H - T - B) * (1 - (v - yMin) / (yMax - yMin));
  const svg = s('svg', { id: o.id, viewBox: `0 0 ${W} ${H}`, class: 'grafiek-svg', role: 'img', 'aria-label': o.reeksen.map((r) => r.label).join(', ') });
  for (let v = yMin; v <= yMax + 1e-9; v += as.stap) {
    svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'raster' }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'as' }, o.fmtAs(v)));
  }
  const elk = Math.max(1, Math.ceil(n / 13));
  const xLabel = o.xLabel || ((p) => `P${p}`);
  o.perioden.forEach((p, i) => { if (i % elk === 0) svg.append(s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', class: 'as' }, xLabel(p))); });
  for (const r of o.referenties || []) {
    svg.append(s('line', { x1: L, x2: W - R, y1: y(r.y), y2: y(r.y), class: 'referentie' }), r.label ? s('text', { x: r.rechts ? W - R : L + 4, y: y(r.y) - 4, 'text-anchor': r.rechts ? 'end' : 'start', class: 'as' }, r.label) : null);
  }
  const labels = [];
  for (const r of o.reeksen) {
    const pts = r.waarden.map((v, i) => (v == null ? null : [x(i), y(v), i])).filter(Boolean);
    const vast = pts.filter((pt) => r.stippelVanaf == null || pt[2] <= r.stippelVanaf);
    // Nieuw M-commando na een ontbrekende waarde, zodat een gat niet met een rechte lijn wordt overbrugd.
    const pad = (lijst) => lijst.map((pt, i) => `${i && pt[2] === lijst[i - 1][2] + 1 ? 'L' : 'M'}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(' ');
    svg.append(s('path', { d: pad(vast), class: 'reeks', 'data-reeks': r.key, 'data-punten': pts.length, stroke: r.kleur }));
    if (r.stippelVanaf != null) {
      const los = pts.filter((pt) => pt[2] >= r.stippelVanaf);
      if (los.length > 1) svg.append(s('path', { d: pad(los), class: 'reeks-stippel', stroke: r.kleur }));
    }
    const eind = pts.at(-1);
    if (eind) {
      svg.append(s('circle', { cx: eind[0], cy: eind[1], r: 4, fill: r.kleur, class: 'eindpunt' }));
      labels.push({ x: eind[0] + 7, y: eind[1] + 4, tekst: r.kort || r.label });
    }
  }
  // Eindlabels die op dezelfde hoogte vallen, uit elkaar schuiven (minstens 12 px).
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    if (Math.abs(labels[i].x - labels[i - 1].x) < 40 && labels[i].y - labels[i - 1].y < 12) labels[i].y = labels[i - 1].y + 12;
  }
  for (const l of labels) svg.append(s('text', { x: l.x, y: l.y, class: 'eindlabel' }, l.tekst));
  const wrap = h('div', { class: 'grafiek' }, svg);
  if (o.hover !== false) {
    const lijn = s('line', { y1: T, y2: H - B, class: 'crosshair', visibility: 'hidden' });
    const vlak = s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
    svg.append(lijn, vlak);
    const tip = h('div', { class: 'tip', hidden: true });
    wrap.append(tip);
    vlak.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const vx = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((vx - L) / (W - L - R)) * (n - 1))));
      lijn.setAttribute('x1', x(i)); lijn.setAttribute('x2', x(i)); lijn.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.replaceChildren(h('b', {}, o.tipKop ? o.tipKop(o.perioden[i]) : `Periode ${o.perioden[i]}`), ...o.reeksen.map((rk) => h('div', {},
        h('i', { style: { background: rk.kleur } }), `${rk.label}: `, h('span', {}, (rk.echt || rk.waarden)[i] == null ? '–' : o.fmtY((rk.echt || rk.waarden)[i])))));
      const px = (x(i) / W) * r.width;
      tip.style.left = `${px > r.width * 0.6 ? px - tip.offsetWidth - 12 : px + 12}px`;
    });
    vlak.addEventListener('mouseleave', () => { tip.hidden = true; lijn.setAttribute('visibility', 'hidden'); });
  }
  return wrap;
}

export function legenda(reeksen) {
  return h('div', { class: 'legenda' }, reeksen.map((r) => h('span', {}, h('i', { style: { background: r.kleur } }), r.label)));
}

/** Halve-cirkelmeter 0–1,5 met normkleur; waarde als tekst (nooit alleen kleur). */
export function meter(sleutel, label, waarde, tekst, kleurKlasse) {
  const W = 120, H = 70, cx = 60, cy = 62, r = 48;
  const deel = waarde == null ? 0 : Math.max(0, Math.min(1, waarde / 1.5));
  const hoek = Math.PI * (1 - deel);
  const px = cx + r * Math.cos(hoek), py = cy - r * Math.sin(hoek);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'meter-svg', 'aria-hidden': 'true' },
    s('path', { d: `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`, class: 'meter-bg' }),
    waarde == null ? null : s('path', { d: `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${px.toFixed(1)} ${py.toFixed(1)}`, class: `meter-w k-${kleurKlasse || 'leeg'}` }),
    s('line', { x1: cx + r * Math.cos(Math.PI / 3), y1: cy - r * Math.sin(Math.PI / 3) - 6, x2: cx + r * Math.cos(Math.PI / 3), y2: cy - r * Math.sin(Math.PI / 3) + 6, class: 'meter-1' }));
  return h('div', { class: 'meter', 'data-meter': sleutel }, svg, h('div', { class: `w k-${kleurKlasse || 'leeg'}` }, tekst), h('div', { class: 'l' }, label));
}

/** Horizontale balken met label en waarde. */
export function balken(rijen, { kleur = 'var(--r-ac)', fmt }) {
  const max = Math.max(1e-9, ...rijen.map((r) => Math.abs(r.waarde)));
  return rijen.map((r) => h('div', { class: 'brow', title: r.titel || null },
    h('span', { class: 'bl' }, r.label), h('span', { class: 'num' }, fmt(r.waarde)),
    h('div', { class: 'btrack' }, h('b', { style: { width: `${(Math.abs(r.waarde) / max) * 100}%`, background: r.kleur || kleur } }))));
}
