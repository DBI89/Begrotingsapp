// Staf (werkboekblad "Begroting - Staf"): medewerkers met functie, vakgebied en specialisme, en geplande inzet per week.
import { addDays, weekday, isoWeek } from './dates.js';
import { newId } from './model.js';

const norm = (s) => String(s ?? '').trim().toLowerCase().split(/\s+/).join(' ');

/** Weken vanaf de maandag van de week van de projectstart; aantal = aantal periodes × periodelengte. */
export function weken(p) {
  const maandag = addDays(p.meta.startdatum, 1 - weekday(p.meta.startdatum));
  return Array.from({ length: p.meta.aantalPeriodes * p.meta.periodelengte }, (_, i) => {
    const d = addDays(maandag, 7 * i);
    return { nr: i + 1, maandag: d, isoWeek: isoWeek(d) };
  });
}

/** Naam vergelijken zoals Excel: hoofdletter- en spatieongevoelig. */
export const zelfdeNaam = (a, b) => norm(a) === norm(b);

/**
 * Medewerker bij een naam uit de urenregistratie (hoofdletter- en spatieongevoelig, zoals Excel). Eerst op de AFAS-naam
 * (afasNaam: de naam in AFAS als de naam in de app daarvan afwijkt, bijv. na een naamswijziging uit het portaal), dan op naam.
 */
export function stafVoorNaam(p, naam) {
  const k = norm(naam);
  const staf = p.staf || [];
  return staf.find((s) => s.afasNaam && norm(s.afasNaam) === k) || staf.find((s) => norm(s.naam) === k) || null;
}

export function stafPlanning(p, lid) {
  const tarief = Number(p.functies.find((f) => f.id === lid.functieId)?.tarief) || 0;
  const uren = Object.values(lid.inzet || {}).reduce((s, fte) => s + (Number(fte) || 0) * 40, 0);
  return { tarief, uren, budget: uren * tarief };
}

/**
 * Nieuw staflid. Optioneel: portaalId (id van het teamlid in Projectorganisatie; naam, rol en bedrijf komen dan uit het
 * portaal), afasNaam (naam in de AFAS-uren als die afwijkt van naam) en nietInPortaal (gekoppeld lid is inactief of
 * niet meer in Projectorganisatie).
 */
export function nieuwStaflid(velden = {}) {
  return { id: newId(), naam: '', rol: '', functieId: '', bedrijf: '', vakgebied: '', specialisme: '', inzet: {}, ...velden };
}
