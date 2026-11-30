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

/** Medewerker bij een naam uit de urenregistratie (hoofdletter- en spatieongevoelig, zoals Excel). */
export function stafVoorNaam(p, naam) {
  const k = norm(naam);
  return (p.staf || []).find((s) => norm(s.naam) === k) || null;
}

export function stafPlanning(p, lid) {
  const tarief = Number(p.functies.find((f) => f.id === lid.functieId)?.tarief) || 0;
  const uren = Object.values(lid.inzet || {}).reduce((s, fte) => s + (Number(fte) || 0) * 40, 0);
  return { tarief, uren, budget: uren * tarief };
}

export function nieuwStaflid(velden = {}) {
  return { id: newId(), naam: '', rol: '', functieId: '', bedrijf: '', vakgebied: '', specialisme: '', inzet: {}, ...velden };
}
