// Invoer en weergave van getallen, bedragen, procenten en KPI's in nl-NL (puur, zonder DOM).

const NF = new Map();
const nl = (n, dec) => {
  if (!NF.has(dec)) NF.set(dec, new Intl.NumberFormat('nl-NL', { minimumFractionDigits: dec, maximumFractionDigits: dec }));
  return NF.get(dec).format(n);
};

/** '1.234,5', '1234,5', '1234.5', '€ 1.000' → getal; leeg → null; ongeldig → undefined. */
export function parseGetal(s) {
  let t = String(s ?? '').replace(/[€\s ]/g, '').replace(/−/g, '-');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // punt als duizendtal: 1.000, 12.500.000
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return undefined;
  return Number(t);
}

/** '75', '75%' en '0,75' → 0,75. Met % of zonder decimaalteken: procenten; met decimaalteken en ≤ 1: fractie. */
export function parseProcent(s) {
  const t = String(s ?? '').trim();
  if (!t) return null;
  const metTeken = t.endsWith('%');
  const n = parseGetal(metTeken ? t.slice(0, -1) : t);
  if (n == null) return n === null ? null : undefined;
  if (!metTeken && /[.,]/.test(t) && n <= 1) return n;
  return n / 100;
}

export function fmtGetal(n, dec = 0) {
  return n == null || Number.isNaN(n) ? '' : nl(n, dec);
}

export function fmtEuro(n) {
  if (n == null || Number.isNaN(n)) return '';
  const r = Math.round(Math.round(n * 100) / 100); // eerst op centen, zodat x,4999999 als x,50 telt
  return `${r < 0 ? '−' : ''}€ ${nl(Math.abs(r), 0)}`;
}

export function fmtProcent(n) {
  return n == null || Number.isNaN(n) ? '' : `${nl(Math.round(n * 100), 0)}%`;
}

export function fmtKpi(n) {
  return n == null || Number.isNaN(n) ? '–' : nl(n, 2);
}
