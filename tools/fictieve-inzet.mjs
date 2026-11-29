// Fictieve inschatting van de weekinzet per medewerker, alleen voor het voorbeeldproject (proefversie), om de
// capaciteitstabel te kunnen beoordelen. Profielen: volledig, periodiek of incidenteel, passend bij rol en werkelijke uren.
// Weeknummers zijn projectweken (week 1 = week van de projectstart).

const reeks = (van, tot, fte) => Array.from({ length: tot - van + 1 }, (_, i) => [van + i, fte]);
const losse = (weken, fte) => weken.map((w) => [w, fte]);

export const PROFIELEN = {
  'Davy Bijleveld': { soort: 'periodiek', toelichting: 'ontwerpleider: bestaande inzet, daarna 0,4 FTE tot oplevering', weken: reeks(25, 49, 0.4), aanvullen: true },
  'Lars de Vries': { soort: 'volledig', toelichting: 'constructeur gemalen: volledig in VO/DO, daarna 0,6', weken: [...reeks(2, 30, 1), ...reeks(31, 45, 0.6)] },
  'Sharon Veldman': { soort: 'volledig', toelichting: 'ontwerper gemalen: 0,8 FTE gedurende het ontwerp', weken: reeks(2, 45, 0.8) },
  'Kevin Mikkers': { soort: 'periodiek', toelichting: 'hoofdontwerper: vaste dag per week', weken: reeks(4, 45, 0.2) },
  'Koen van Dijken': { soort: 'periodiek', toelichting: 'geotechneut (werkstudent): twee blokken', weken: [...reeks(5, 20, 0.6), ...reeks(26, 34, 0.6)] },
  'Nikolas Babis': { soort: 'periodiek', toelichting: 'ontwerper: blok DO Ridderveld', weken: reeks(18, 24, 0.4) },
  'Steven Hu': { soort: 'periodiek', toelichting: 'ontwerper (werkstudent): blok UO', weken: reeks(30, 38, 0.4) },
  'Ruud Steenbrink': { soort: 'incidenteel', toelichting: 'specialist geotechniek: review VO en DO', weken: [...losse([2, 3, 4, 5], 0.3), ...losse([9, 10, 11], 0.2)] },
  'Guido Hogendoorn': { soort: 'incidenteel', toelichting: 'specialist constructies: toetsmomenten', weken: losse([2, 5, 6, 10], 0.2) },
  'Pedro da Silva Campos': { soort: 'incidenteel', toelichting: 'specialist geotechniek: second opinion', weken: losse([14, 15], 0.2) },
  'Roderik van der Kamp': { soort: 'incidenteel', toelichting: 'specialist geotechniek: één toets', weken: losse([4], 0.1) },
  'Thomas Terwolbeck': { soort: 'incidenteel', toelichting: 'ontwerper (werkstudent): ondersteuning', weken: losse([40], 0.1) },
  'Rick Bol': { soort: 'incidenteel', toelichting: 'ontwerper bouwplaatsen: inrichtingstekening', weken: losse([33, 34], 0.1) },
};

/** Vult de weekinzet in de staflijst volgens de profielen (bestaande inzet blijft staan). */
export function fictieveInzet(p) {
  for (const s of p.staf) {
    const pr = PROFIELEN[s.naam];
    if (!pr) continue;
    s.inzet = s.inzet || {};
    for (const [wk, fte] of pr.weken) if (!s.inzet[wk]) s.inzet[wk] = fte;
  }
  return p;
}
