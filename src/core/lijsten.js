// Vaste lijsten uit de begrippenlijst (overdracht §5).

export const FASEN = [
  { code: 'FO', naam: 'Fase overstijgend' },
  { code: 'SO', naam: 'Structuurontwerp' },
  { code: 'VO', naam: 'Voorlopig ontwerp' },
  { code: 'DO', naam: 'Definitief ontwerp' },
  { code: 'UO', naam: 'Uitvoeringsontwerp' },
  { code: 'SE', naam: 'Site engineering' },
  { code: 'AB', naam: 'As-built' },
];
export const FASE_CODES = FASEN.map((f) => f.code);
/** Historische fasecodes in oude werkboeken. */
export const FASE_HISTORIE = { AF: 'FO', OF: 'FO' }; // zoals de Planningsapp (leidend voor de fase-indeling)

const lijst = (prefix, namen) => namen.map((naam, i) => ({ code: `${prefix}.${String(i + 1).padStart(2, '0')}`, naam }));

export const VAKGEBIEDEN = lijst('WG', [
  'Management/Coördinatie', 'Conditioneringswerk', 'Sloopwerk', 'Hulpwerk', 'Betonwerk', 'Staalwerk',
  'Funderingswerk', 'Bemalingswerk', 'Grondwerk', 'Saneringswerk', 'Baggerwerk', 'Kust- en oeverwerk',
  'Verhardingswerk', 'Wegenwerk', 'Installatiewerk', 'Kabel & Leidingwerk',
]);

export const SPECIALISMEN = lijst('SP', [
  'Integraal ontwerp', 'Installatie ontwerp', 'Ondergrondse infraontwerp', 'Geotechnisch ontwerp',
  'Constructief ontwerp', 'Wegontwerp', 'Verhardingsontwerp', 'Waterhuishoudkundig ontwerp',
  'Kust- en Oeverontwerp', 'Morfologisch ontwerp', '(Geo)Hydrologisch ontwerp', 'Spoorontwerp',
  'Maritiem ontwerp', 'Bouwkundig ontwerp', 'Bouwfysisch ontwerp', 'Buitenruimte ontwerp',
]);

export const SOORT_UREN = ['Regulier', 'Issue', 'Wijziging intern', 'Wijziging extern'];
/** Soort uren voor regels zonder soort. */
export const SOORT_ONBEKEND = 'Onbekend';
export const SOORTEN_MET_ONBEKEND = [...SOORT_UREN, SOORT_ONBEKEND];

export const STATUS_WIJZIGING = ['Pijplijn', 'Goedgekeurd', 'Afgewezen'];
export const SOORT_WIJZIGING = ['intern', 'extern'];

export const NIVEAUS = ['', 'Project', 'Werkdomein', 'Werkpakket', 'Activiteit', 'Begrotingsregel'];
export const AANTAL_FUNCTIES = 15;
/** Standaardomschrijvingen van de functies (uit het VBG-voorbeeld) voor een nieuw project; per project te bewerken. Tarieven vul je zelf in. */
export const STANDAARD_FUNCTIES = [
  'Werkstudent',
  'Project ingenieur',
  'Jr. Adviseur | Jr. Constructeur | Jr. Ontwerper | Jr. Geotechnisch adviseur | Jr. Ontwerp coördinator | Jr. 4D BIM-Werkvoorbereider',
  'Adviseur | Ontwerper | Ontwerp coördinator | 4D BIM-Werkvoorbereider',
  'Sr. Ontwerper | Sr. 4D BIM-Werkvoorbereider',
  'Constructeur | Geotechnisch adviseur | Sr. Ontwerp coördinator (HBO +8jr)',
  'Sr. Adviseur | Hoofdontwerper',
  'Sr. Constructeur | Sr. Ontwerp coördinator (HBO +12jr)',
  'Ontwerpleider | Verkeersmanager | Verkeersveiligheidsauditor',
  'Specialist',
  'Hoofdconstructeur | Sr. Geotechnisch adviseur | Sr. Ontwerpleider',
  'Ontwerpmanager',
  'Registerontwerper | Raadgevend ingenieur | Sr. Ontwerpmanager',
  '',
  ''
];
