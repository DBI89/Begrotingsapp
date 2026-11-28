// Urenregels uit AFAS koppelen aan activiteiten en periodes; handmatige aanvullingen (ontwerp §10.2).
import { activiteiten, periodeVan } from './model.js';
import { SOORT_UREN, SOORT_ONBEKEND } from './lijsten.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

// Sleutelvelden gelijk maken tussen xlsx (getallen) en csv (tekst): code zonder voorloopnullen, bedragen afgerond.
const codeSleutel = (c) => String(c ?? '').trim().replace(/^0+(?=\d)/, '');
const bedrag = (n) => (Number(n) || 0).toFixed(4);

/** Vaste sleutel per regel; gelijke regels krijgen een volgnummer (#2, #3, …). */
export function urenSleutels(regels) {
  const gezien = new Map();
  return regels.map((r) => {
    const basis = [r.datum, r.naam, r.werkpakket, codeSleutel(r.code), r.omschrijving, bedrag(r.uren), bedrag(r.verkoopBV)].join('|');
    const n = (gezien.get(basis) || 0) + 1;
    gezien.set(basis, n);
    return n === 1 ? basis : `${basis}#${n}`;
  });
}

/** Koppeltabel AFAS-activiteit → activiteit-id: de eerste activiteit in documentvolgorde wint. */
export function afasKoppeling(p) {
  const map = new Map();
  for (const a of activiteiten(p)) {
    const k = norm(a.afasActiviteit);
    if (k && !map.has(k)) map.set(k, a.id);
  }
  return map;
}

export function gekoppeldeUren(p) {
  if (!p.uren) return [];
  const koppeling = afasKoppeling(p);
  const sleutels = urenSleutels(p.uren.regels);
  return p.uren.regels.map((r, i) => {
    const sleutel = sleutels[i];
    const aanv = p.urenAanvullingen[sleutel] || {};
    const eigen = SOORT_UREN.includes(r.soortUren) ? r.soortUren : null;
    return {
      ...r, sleutel,
      activiteitId: koppeling.get(norm(r.werkpakket)) || null,
      periode: periodeVan(p, r.datum),
      teltMee: r.geacc === 1 && r.gereed === 1,
      soort: (SOORT_UREN.includes(aanv.soortUren) ? aanv.soortUren : null) || eigen || SOORT_ONBEKEND,
      toelichting: 'toelichting' in aanv ? aanv.toelichting : (r.toelichting || ''),
    };
  });
}

/** Een nieuwe export vervangt de vorige volledig; aanvullingen blijven bewaard op sleutel. */
export function vervangUren(p, regels, bestandsnaam, datum) {
  // Soort uren en toelichting die op de vorige regels stonden (uit het werkboek of een eerdere export)
  // blijven bewaard als aanvulling, zodat een export zonder die kolommen ze niet wist.
  if (p.uren) {
    const oud = p.uren.regels;
    urenSleutels(oud).forEach((k, i) => {
      const r = oud[i];
      if (!p.urenAanvullingen[k] && (r.soortUren || r.toelichting)) {
        // alleen ingevulde velden: een lege toelichting mag een nieuwe uit AFAS niet verbergen
        p.urenAanvullingen[k] = { soortUren: r.soortUren || '', ...(r.toelichting ? { toelichting: r.toelichting } : {}) };
      }
    });
  }
  p.uren = { bestandsnaam, geimporteerdOp: datum, regels };
}

/** Handmatige aanvulling; een lege toelichting wordt bewaard, zodat een toelichting uit AFAS leeg te maken is. */
export function zetAanvulling(p, sleutel, { soortUren = '', toelichting }) {
  p.urenAanvullingen[sleutel] = { soortUren, ...(toelichting !== undefined ? { toelichting } : {}) };
}
