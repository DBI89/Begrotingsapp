// Begroting binnen het Projectportaal: een project uit de scope van het portaal, bij elke start opnieuw aan die scope
// koppelen (niveau 1–4 alleen-lezen, zoals bij een gekoppeld scopebestand) en het filter op een object.
import { nieuwProjectUitScope, importeerScope, ScopeError } from './scope.js';
import { nieuwStaflid, zelfdeNaam } from './staf.js';

/** Bestandsnaam in scopeBron: de scope komt uit het Projectportaal. */
export const PORTAAL_BRON = 'Projectportaal';

/** Nieuw project uit de scope van het portaal (nog geen appstaat). */
export function projectUitScope(scope, datum) {
  const p = nieuwProjectUitScope(scope, { startdatum: scope.project?.start || datum });
  p.scopeBron = { bestandsnaam: PORTAAL_BRON, gekoppeldOp: datum, verdwenen: [] };
  return p;
}

/** Reden waarom een project niet aan de scope van het portaal te koppelen is (ander projectnummer), of null. */
export function waaromNietKoppelbaar(p, scope) {
  if (!scope.projectId || p.meta.projectId === scope.projectId) return null;
  const nr = String(p.meta.projectnummer), portaalNr = String(scope.project?.nummer);
  return nr === portaalNr ? null : `Dit project hoort bij project ${nr}, het portaal bij ${portaalNr}: een ander project.`;
}

/**
 * Project (opnieuw) aan de scope van het portaal koppelen: op id, dan op code; voegt toe en werkt bij, verwijdert niets.
 * Na een import (ander projectId, zelfde projectnummer) neemt het project het projectId van het portaal over.
 */
export function koppelScope(p, scope, datum) {
  const reden = waaromNietKoppelbaar(p, scope);
  if (reden) throw new ScopeError(reden);
  if (scope.projectId) p.meta.projectId = scope.projectId;
  return importeerScope(p, scope, { bestandsnaam: PORTAAL_BRON, datum });
}

/** Ids van de elementen binnen het filter: het element met een van de codes en alles eronder. */
export function elementenBinnenFilter(p, codes) {
  const lijst = [...codes];
  const ids = new Set();
  for (const e of p.elementen) {
    const c = String(e.code);
    if (lijst.some((f) => c === f || c.startsWith(`${f}.`))) ids.add(e.id);
  }
  return ids;
}

/**
 * Staf koppelen aan het team uit Projectorganisatie (portaal.structuur.team), bij elke start in portaalmodus.
 * Koppelt op portaalId, daarna éénmalig op naam (hoofdletterongevoelig, getrimd) voor wie nog niet gekoppeld is.
 * Naam, rol en bedrijf (= organisatie) komen uit het portaal; functiegroep, vakgebied, specialisme en inzet blijven lokaal.
 * Nieuwe personen (soort 'persoon' of zonder soort, niet inactief) worden staflid met een lege functiegroep; organisaties
 * niet. Niemand wordt verwijderd: aan stafleden hangen uren en budget. Een gekoppeld lid dat inactief is of uit het
 * portaal verdwenen is, blijft staan (niet bijgewerkt), krijgt nietInPortaal: true en telt in nietActief; weer actief
 * haalt die markering weg. Op naam koppelen kijkt ook naar de AFAS-naam.
 * Wijzigt de naam zó dat de AFAS-uren niet meer op het staflid vallen, dan blijft de oude naam bewaard als afasNaam.
 * @returns {{toegevoegd: number, bijgewerkt: number, nietActief: number}}
 */
export function koppelTeam(p, team) {
  const res = { toegevoegd: 0, bijgewerkt: 0, nietActief: 0 };
  const tekst = (v) => (v == null ? '' : String(v).trim());
  const idVan = (l) => (l.id == null || l.id === '' ? null : String(l.id));
  const leden = (Array.isArray(team) ? team : []).filter((l) => l && typeof l === 'object' && l.soort !== 'organisatie');
  if (!leden.some((l) => tekst(l.naam))) return res;
  if (!Array.isArray(p.staf)) p.staf = [];
  const gezien = new Set(leden.map(idVan).filter(Boolean));
  const geclaimd = new Set();
  const naamKey = (n) => tekst(n).toLowerCase();

  for (const l of leden) {
    const id = idVan(l), naam = tekst(l.naam);
    let s = id ? p.staf.find((x) => x.portaalId === id) : null;
    if (!s && naam) s = p.staf.find((x) => !x.portaalId && !geclaimd.has(x) && (naamKey(x.naam) === naamKey(naam) || (!!x.afasNaam && naamKey(x.afasNaam) === naamKey(naam))));
    let nieuwGekoppeld = false;
    if (s) { geclaimd.add(s); if (id && s.portaalId !== id) { s.portaalId = id; nieuwGekoppeld = true; } }
    if (l.actief === false) { if (s) { s.nietInPortaal = true; res.nietActief++; } if (nieuwGekoppeld) res.bijgewerkt++; continue; }
    if (s) delete s.nietInPortaal;
    if (!naam) { if (nieuwGekoppeld) res.bijgewerkt++; continue; } // portaallid zonder naam: lokale naam blijft
    const velden = { naam, rol: tekst(l.rol), bedrijf: tekst(l.organisatie) };
    if (!s) {
      s = nieuwStaflid({ ...velden, functieId: '' });
      if (id) s.portaalId = id;
      p.staf.push(s);
      geclaimd.add(s);
      res.toegevoegd++;
      continue;
    }
    const veranderd = Object.keys(velden).some((k) => (s[k] ?? '') !== velden[k]);
    if (!veranderd) { if (nieuwGekoppeld) res.bijgewerkt++; continue; }
    if (!zelfdeNaam(s.naam, naam) && !s.afasNaam && tekst(s.naam)) s.afasNaam = s.naam;
    Object.assign(s, velden);
    if (s.afasNaam && zelfdeNaam(s.afasNaam, s.naam)) delete s.afasNaam;
    res.bijgewerkt++;
  }
  for (const s of p.staf) if (s.portaalId && !gezien.has(s.portaalId) && !geclaimd.has(s)) { s.nietInPortaal = true; res.nietActief++; }
  return res;
}
