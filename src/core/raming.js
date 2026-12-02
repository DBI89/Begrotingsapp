// Samenvatting begroting en probabilistische raming (overdracht "ramen met bandbreedtes").
// Harde uitgangspunten: BAC verandert niet (T = activiteitbegroting), de risicopost is een aparte post op projectniveau,
// zonder bandbreedte rekent een activiteit met een vaste waarde, en elke doorrekening is reproduceerbaar (seed + invoer).
import { activiteiten, korteCode } from './model.js';
import { begrotingPerElement } from './begroting.js';

export const ZEKERHEIDSNIVEAUS = ['P50', 'P70', 'P85'];
export const STANDAARD = { onvoorzien: 0, risicoPct: 0, risicoBron: null, zekerheid: 'P85', rho: 0.5, trekkingen: 10000, spreiding: {}, doorrekeningen: [] };
export class RamingError extends Error {}

/** De raming-instellingen van een project (met standaardwaarden); muteert niet. */
export function raming(p) {
  return { ...STANDAARD, ...(p.raming || {}), spreiding: { ...(p.raming?.spreiding || {}) }, doorrekeningen: p.raming?.doorrekeningen || [] };
}

/** Zorgt dat p.raming bestaat (binnen een store.mutate gebruiken). */
export function zorgRaming(p) {
  if (!p.raming) p.raming = structuredClone(STANDAARD);
  for (const [k, v] of Object.entries(STANDAARD)) if (!(k in p.raming)) p.raming[k] = structuredClone(v);
  return p.raming;
}

// --- Samenvatting ---------------------------------------------------------------

export function samenvatting(p) {
  const r = raming(p);
  const beoogd = begrotingPerElement(p).get(p.elementen[0].id).budget;
  const onvoorzien = Number(r.onvoorzien) || 0;
  const risicoPct = Number(r.risicoPct) || 0;
  const risico = beoogd * risicoPct;
  return { beoogd, onvoorzien, risicoPct, risico, risicoBron: r.risicoBron, totaal: beoogd + onvoorzien + risico };
}

// --- Invoer per activiteit ----------------------------------------------------------

/**
 * Per activiteit T (activiteitbegroting), L en U. Eigen L/U (import of handmatig) gaat voor; anders de standaardspreiding
 * van de fase; anders geen bandbreedte (vaste waarde, L = U = null).
 */
export function invoerRaming(p) {
  const budget = begrotingPerElement(p);
  const sp = raming(p).spreiding;
  return activiteiten(p).map((a) => {
    const T = budget.get(a.id).budget;
    const eigen = a.bandbreedte && (a.bandbreedte.laag != null || a.bandbreedte.hoog != null) ? a.bandbreedte : null;
    const fase = sp[a.fase];
    let L = null, U = null, bron = null;
    if (eigen) {
      L = eigen.laag ?? T; U = eigen.hoog ?? T; bron = eigen.bron || 'handmatig';
    } else if (fase && (fase.laag != null || fase.hoog != null)) {
      L = T * (1 + (Number(fase.laag) || 0)); U = T * (1 + (Number(fase.hoog) || 0)); bron = 'fase';
    }
    const fouten = [];
    if (L != null && L > T + 0.005) fouten.push('L hoger dan T');
    if (U != null && U < T - 0.005) fouten.push('U lager dan T');
    return { id: a.id, code: korteCode(p, a.code), naam: a.naam, fase: a.fase || '', T, L, U, bron, fouten, datum: eigen?.datum || null };
  });
}

/** Activiteiten die samen 80% van het budget vormen (grootste eerst): daar loont een eigen L/U het meest. */
export function tachtigProcentGroep(invoer) {
  const totaal = invoer.reduce((s, x) => s + x.T, 0);
  const groep = new Set();
  let som = 0;
  for (const x of [...invoer].sort((a, b) => b.T - a.T)) {
    if (som >= 0.8 * totaal - 1e-9 || x.T <= 0) break;
    groep.add(x.id);
    som += x.T;
  }
  return groep;
}

// --- Kansrekening -------------------------------------------------------------------

/** Mulberry32: snelle, reproduceerbare pseudo-random generator op een 32-bits seed. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standaardnormaal via Box-Muller. */
function normaal(r) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

/** Φ(z): verdelingsfunctie van de standaardnormale verdeling (Abramowitz-Stegun 7.1.26, fout < 1,5e-7). */
export function phi(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/**
 * Inverse van de PERT-verdeling op (a, m, b): x = a + (b − a)·Beta⁻¹(u; α, β), α = 1 + 4(m − a)/(b − a), β = 1 + 4(b − m)/(b − a).
 * Numeriek: tabel van de verdelingsfunctie op een fijn rooster, daarna lineair interpoleren.
 */
export function pertInverse(a, m, b, n = 2000) {
  if (!(b - a > 1e-9)) return () => m;
  const al = 1 + (4 * (m - a)) / (b - a), be = 1 + (4 * (b - m)) / (b - a);
  const cdf = new Float64Array(n + 1);
  // Dichtheid op het midden van elk interval (geen problemen bij t = 0 of 1).
  for (let i = 1; i <= n; i++) {
    const t = (i - 0.5) / n;
    cdf[i] = cdf[i - 1] + Math.exp((al - 1) * Math.log(t) + (be - 1) * Math.log(1 - t));
  }
  const tot = cdf[n];
  for (let i = 1; i <= n; i++) cdf[i] /= tot;
  return (u) => {
    let lo = 0, hi = n;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid; else hi = mid; }
    const f = cdf[hi] - cdf[lo] > 0 ? (u - cdf[lo]) / (cdf[hi] - cdf[lo]) : 0;
    return a + (b - a) * ((lo + f) / n);
  };
}

/** Percentiel (0–1) van een oplopend gesorteerde reeks, lineair geïnterpoleerd. */
export function percentiel(gesorteerd, q) {
  const n = gesorteerd.length;
  if (!n) return null;
  const pos = q * (n - 1), i = Math.floor(pos), f = pos - i;
  return i + 1 < n ? gesorteerd[i] + f * (gesorteerd[i + 1] - gesorteerd[i]) : gesorteerd[i];
}

const versieNr = (p) => Math.max(0, ...(p.begrotingsversies || []).map((v) => v.nr || 0));
const sleutel = (invoer, inst) => JSON.stringify([inst.rho, inst.trekkingen, inst.zekerheid, invoer.map((x) => [x.id, Math.round(x.T * 100), x.L == null ? null : Math.round(x.L * 100), x.U == null ? null : Math.round(x.U * 100), x.fase])]);

/**
 * Monte Carlo-doorrekening van de begroting. Fasen zijn intern gecorreleerd via een gedeelde factor (Gaussian copula):
 * z = √ρ·Z_fase + √(1 − ρ)·ε, u = Φ(z), x = PERT⁻¹(u). Geeft een record dat bij het project bewaard kan worden.
 */
export function doorreken(p, { zekerheid = 'P85', rho = 0.5, trekkingen = 10000, seed = 1, datum = null, door = '' } = {}) {
  if (!ZEKERHEIDSNIVEAUS.includes(zekerheid)) throw new RamingError(`Onbekend zekerheidsniveau ${zekerheid}.`);
  if (!(rho >= 0 && rho <= 1)) throw new RamingError('ρ (correlatie binnen een fase) moet tussen 0 en 1 liggen.');
  if (!(Number.isInteger(trekkingen) && trekkingen >= 100 && trekkingen <= 200000)) throw new RamingError('Kies 100 tot 200.000 trekkingen.');
  const invoer = invoerRaming(p);
  const fout = invoer.find((x) => x.fouten.length);
  if (fout) throw new RamingError(`${fout.code} ${fout.naam}: ${fout.fouten.join(' en ')}. Pas L of U aan.`);
  const bac = invoer.reduce((s, x) => s + x.T, 0);
  const posten = invoer.map((x) => ({ ...x, spreiding: x.L != null && x.U - x.L > 0.005, inv: x.L != null ? pertInverse(x.L, x.T, x.U) : null }));
  const fasen = [...new Set(posten.map((x) => x.fase))];
  const faseIdx = new Map(fasen.map((f, i) => [f, i]));
  const r = rng(seed);
  const totaal = new Float64Array(trekkingen);
  const trek = posten.map((x) => (x.spreiding ? new Float64Array(trekkingen) : null));
  const sr = Math.sqrt(rho), sr1 = Math.sqrt(1 - rho);
  const Z = new Float64Array(fasen.length);
  for (let k = 0; k < trekkingen; k++) {
    for (let f = 0; f < fasen.length; f++) Z[f] = normaal(r);
    let som = 0;
    posten.forEach((x, i) => {
      if (!x.spreiding) { som += x.T; return; }
      const z = sr * Z[faseIdx.get(x.fase)] + sr1 * normaal(r);
      const v = x.inv(Math.min(1 - 1e-12, Math.max(1e-12, phi(z))));
      trek[i][k] = v;
      som += v;
    });
    totaal[k] = som;
  }
  const gesorteerd = Float64Array.from(totaal).sort();
  const P = (q) => percentiel(gesorteerd, q);
  const pz = P(Number(zekerheid.slice(1)) / 100);
  const gem = totaal.reduce((s, v) => s + v, 0) / trekkingen;
  const varT = totaal.reduce((s, v) => s + (v - gem) ** 2, 0) / trekkingen;
  // Gevoeligheid: bijdrage aan de variantie van het totaal = cov(post, totaal) / var(totaal); samen 100%.
  const bijdragen = posten.map((x, i) => {
    if (!trek[i] || varT <= 0) return null;
    const gi = trek[i].reduce((s, v) => s + v, 0) / trekkingen;
    let cov = 0;
    for (let k = 0; k < trekkingen; k++) cov += (trek[i][k] - gi) * (totaal[k] - gem);
    return { id: x.id, code: x.code, naam: x.naam, L: x.L, T: x.T, U: x.U, bijdrage: cov / trekkingen / varT };
  }).filter(Boolean).sort((a, b) => b.bijdrage - a.bijdrage);
  // Histogram (40 klassen) en verdelingsfunctie (101 punten) voor de grafieken; bewaard, zodat ze later exact terugkomen.
  const lo = gesorteerd[0], hi = gesorteerd[trekkingen - 1];
  const KL = 40, breedte = (hi - lo) / KL || 1;
  const histogram = Array.from({ length: KL }, (_, i) => ({ van: lo + i * breedte, tot: lo + (i + 1) * breedte, n: 0 }));
  if (hi > lo) for (const v of totaal) histogram[Math.min(KL - 1, Math.floor((v - lo) / breedte))].n++;
  const sCurve = Array.from({ length: 101 }, (_, i) => P(i / 100));
  let binnen = 0;
  for (const v of totaal) if (v <= bac + 0.005) binnen++;
  const inst = { zekerheid, rho, trekkingen };
  return {
    datum, door, seed, ...inst, begrotingsversie: versieNr(p),
    bac, p15: P(0.15), p50: P(0.5), p85: P(0.85), pz, gemiddelde: gem, min: lo, max: hi,
    reserve: Math.max(0, pz - bac), kansBinnenBudget: binnen / trekkingen,
    aantalMetSpreiding: posten.filter((x) => x.spreiding).length,
    top5: bijdragen.slice(0, 5), histogram: hi > lo ? histogram : [], sCurve,
    invoer: invoer.map(({ id, code, naam, fase, T, L, U, bron }) => ({ id, code, naam, fase, T, L, U, bron })),
    sleutel: sleutel(invoer, inst),
  };
}

/** Laatste doorrekening, met de vraag of die nog past bij de huidige begroting, bandbreedtes en begrotingsversie. */
export function laatsteDoorrekening(p) {
  const d = raming(p).doorrekeningen.at(-1) || null;
  if (!d) return null;
  const inst = { zekerheid: d.zekerheid, rho: d.rho, trekkingen: d.trekkingen };
  const redenen = [];
  if (sleutel(invoerRaming(p), inst) !== d.sleutel) redenen.push('begroting of bandbreedtes zijn gewijzigd');
  if (versieNr(p) > d.begrotingsversie) redenen.push(`er is een nieuwere begrotingsversie (${versieNr(p)})`);
  return { ...d, verouderd: redenen.length > 0, redenen };
}

// --- Import van L en U ------------------------------------------------------------------

/**
 * Leest L/U per activiteit uit rijen { code, laag, hoog }. Bedragen in euro; een waarde met "%" (bijv. "−10%" of "+25%")
 * is een afwijking ten opzichte van T. Code mag volledig (000996.1.2.1), kort (1.2.1) of in werkboekvorm (C.1.2.1).
 */
export function importeerBandbreedtes(p, rijen, { datum = null, bestand = '' } = {}) {
  const budget = begrotingPerElement(p);
  const nr = p.meta.projectnummer;
  const perCode = new Map(activiteiten(p).map((a) => [korteCode(p, a.code), a]));
  const verslag = { bijgewerkt: 0, onbekend: [], ongeldig: [] };
  const lees = (v, T) => {
    if (v == null || String(v).trim() === '') return null;
    const t = String(v).trim().replace(/\s/g, '').replace('−', '-').replace(/^€/, '');
    if (t.endsWith('%')) {
      const n = Number(t.slice(0, -1).replace(',', '.'));
      return Number.isFinite(n) ? T * (1 + n / 100) : undefined;
    }
    const n = typeof v === 'number' ? v : Number(t.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  };
  for (const r of rijen) {
    let c = String(r.code ?? '').trim().replace(/^C\./i, '');
    if (!c) continue;
    if (c.startsWith(`${nr}.`)) c = c.slice(nr.length + 1);
    const a = perCode.get(c);
    if (!a) { verslag.onbekend.push(String(r.code)); continue; }
    const T = budget.get(a.id).budget;
    const L = lees(r.laag, T), U = lees(r.hoog, T);
    if (L === undefined || U === undefined || (L != null && L > T + 0.005) || (U != null && U < T - 0.005)) { verslag.ongeldig.push(c); continue; }
    if (L == null && U == null) continue;
    a.bandbreedte = { laag: L, hoog: U, bron: 'import', datum, bestand };
    verslag.bijgewerkt++;
  }
  return verslag;
}
