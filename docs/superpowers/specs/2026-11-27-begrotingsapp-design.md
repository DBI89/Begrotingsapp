# Begrotingsapp (kostenvoortgang), eerste versie: ontwerp

Status: concept, ter goedkeuring door de ontwerpleider.
Bronnen: overdracht "Kostenvoortgang-app (eerste aanzet)", werkboek `VBG-Kostenvoortgang v2.2.xlsx` (functionele referentie en testdata), repository `DBI89/planningsapp` (opzet en conventies), schetsen https://claude.ai/artifact/ABQgbPtmpcsZv8ot8vfarr.

## 1. Waarom

Projectleiders bewaken de kosten nu elk op hun eigen manier: eenvoudige sheets, MS Project met Power BI, of het uitgebreide werkboek. De uren staan altijd in AFAS. De app vervangt het werkboek VBG-Kostenvoortgang door één werkwijze, met minder handwerk en zuivere data per project. Op termijn levert dat kengetallen voor nieuwe begrotingen.

Het verhaal richting management: het oude dashboard toonde voor Van Boekel – Gemalen een prognose van € 371k, de juiste berekening geeft € 455k. De app moet die juiste berekening standaard maken: gewogen totalen, het laatst ingevulde % doorvullen en correcties uit facturatie meenemen.

Gebruiker: de **ontwerpleider / ontwerpcoördinator**. Die beheert ook de planning in de Planningsapp. Lezers: dezelfde persoon, en het **management** via een PDF per periode. De controller kijkt in deze versie per project in de projectmap.

## 2. Doelen (eerste versie)

1. Project instellen: gegevens, startdatum, periodelengte, peilperiode, fasen en functies met tarieven.
2. Scope (niveau 1–4: project, werkdomein, werkpakket, activiteit) vastleggen in een **scopebestand**: het gedeelde uitwisselformaat met de Planningsapp en de toekomstige scopelijst-app (§5).
3. Begroting per activiteit met begrotingsregels (niveau 5), met verdeling over functies en een specifiek budget.
4. Import van de AFAS-urenexport (CSV/Excel), met koppelresultaat en aanvulling van de soort uren.
5. Voortgang per periode: % gereed, toelichting, bevinding, maatregel en planningsdatums per activiteit.
6. Facturatie (met afboeking als correctie) en een wijzigingsregister.
7. **Periode afsluiten**: de stand bevriezen. Heropenen kan alleen met een reden.
8. Voortgangsoverzicht per activiteit (variant B, §8.6) met subtotalen per werkpakket en werkdomein.
9. Dashboard voor project, werkdomein of werkpakket (§8.7).
10. Ontwerpbudget per fase, werkdomein, vakgebied en specialisme.
11. Controlepaneel (§9).
12. PDF-rapportage per periode voor het management (§8.9).
13. Import van het VBG-werkboek v2.2, zodat het testproject en lopende werkboeken zonder overtypen in de app komen.
14. De acceptatietest (§11) slaagt.

## 3. Niet-doelen (nu)

- Een server, inloggen of centrale opslag (dat wordt optie B, later; §4.3 houdt die weg open).
- Een overzicht van meerdere projecten voor de controller.
- Een rechtstreekse koppeling met AFAS (de eerste versie werkt met een bestand uploaden).
- De scopelijst-app zelf.
- Niveau 2: begrotingsversies vastzetten en vergelijken, productbegroting, stafbegroting met capaciteit per week, het bonverzoek als scherm en PDF (wel de berekening, §7.6), termijnbladen, kosten per functie, de koppeling met de geplande uren van medewerkers.
- Externe kosten apart, het objecttype (NEN 2660/OTL), de aansluitcontrole met het projectresultaat in AFAS.

## 4. Randvoorwaarden

### 4.1 Opzet zoals de Planningsapp
- Eén zelfstandig HTML-bestand (`dist/begrotingsapp.html`). Het draait in Edge en Chrome zonder server.
- Vanilla JS met ES-modules en geen UI-framework. Bundelen met esbuild 0.28.x. SheetJS (`xlsx` 0.18.5) wordt via npm meegebundeld.
- Rekenlogica als pure modules zonder DOM (`src/core`, `src/import`), getest met `node --test`. De UI (`src/app`) muteert een centrale store en rendert opnieuw. Rooktests met Playwright (voorgeïnstalleerd).
- Eén projectbestand per project. Openen en opslaan via de File System Access API, met automatisch opslaan na 1 s, een reservekopie in `localStorage`, een "wie heeft het open"-markering (lock, verloopt na 12 uur) en uploaden/downloaden als terugvaloptie in een ingesloten pagina. Dit volgt `planningsapp/src/app/fileIO.js` en `src/core/storage.js`.
- Een proefversie voor Claude (`build-artifact.mjs`) met het VBG-project als voorbeeld.
- Huisstijl: de kleurtokens en de letter van de Planningsapp (`src/app/styles.css`: navy `#004168`, blauw `#0077BC`, mint `#38D6B2`, leisteen `#454D59`, licht `#F6F6FB`; DM Sans met systeemfallback; licht en donker thema).
- De algemene onderdelen (datumrekenen, dialoogvensters, toasts, fileIO, stijl) worden **gekopieerd** uit de Planningsapp en niet gedeeld (gekozen route A, zie §6). Bovenaan elk gekopieerd bestand staat een regel met de herkomst.

### 4.2 Rekenregels en taal
- Alle UI-teksten en begrippen zijn Nederlands, volgens de begrippenlijst in de overdracht (§4–§5).
- Datums worden intern altijd als ISO-string `YYYY-MM-DD` opgeslagen, nooit als `Date`, en nooit omgerekend via de lokale tijdzone.
- **Peildatum = einde van de peilperiode.** "Vandaag" wordt nooit in een berekening gebruikt.
- **Totalen zijn altijd gewogen.** CPI, SPI, TCPI en % gereed van een totaal komen uit de opgetelde EV, AC, PV en BAC, nooit uit een gemiddelde van regels.
- Een ontbrekende KPI toont "–", nooit 1 of 0.
- Bedragen worden in euro's zonder afronding opgeslagen en pas bij weergave afgerond (op hele euro's in tabellen, twee decimalen in invoervelden).
- Bij twijfel geldt de formule in het werkboek.

### 4.3 Klaar voor centrale opslag (optie B)
- Het bestand is genormaliseerd: lijsten van records met een vaste `id` (UUID), verwijzingen via id, geen afgeleide waarden. De enige uitzondering zijn de bevroren periodestanden. Elke lijst moet één op één een tabel kunnen worden.
- Alle opslag loopt via één module (`src/core/storage.js` en `src/app/fileIO.js`). De rest van de app weet niet dat het een bestand is.
- Het project heeft een vaste `projectId` (UUID) en een `projectnummer`. Die staan in het scopebestand en in het begrotingsbestand, zodat bestanden later te verzamelen zijn.

## 5. Gedeelde kern: het scopebestand

### 5.1 Niveaus en begrippen

Alle apps (scopelijst, planning, begroting) gebruiken **dezelfde niveau-indeling**, met het project als bovenste element. Het project is daarmee onderdeel van de boom en van elke code, zodat gegevens van meerdere projecten zonder omrekenen samen te voegen zijn.

| Niveau | Scope / Planningsapp | Begrotingsapp | Bron |
|---|---|---|---|
| 1 | Project | Project | scope |
| 2 | Werkdomein | Werkdomein (werkboek: Lv.1 Onderdeel) | scope |
| 3 | Werkpakket | Werkpakket (werkboek: Lv.2) | scope |
| 4 | Hoofdactiviteit | **Activiteit** = AFAS-activiteit (werkboek: Lv.3) | scope |
| 5 | Subactiviteit | Begrotingsregel (werkboek: Lv.4) | per app, niet gedeeld |
| 6 | Taak | – | alleen planning |

- De koppeling met AFAS loopt via de activiteit (niveau 4). AFAS wordt hierop aangepast. Tot die tijd heet de kolom in de export "Projectfase (werkpakket)" met waarden zoals "Werkpakket 3". De app spreekt overal van **AFAS-activiteit** (het veld waarop uren in AFAS geboekt worden).
- Er is precies één element op niveau 1: het project zelf. Het draagt het projectnummer en de projecttotalen.

### 5.2 Code

- **Code = projectnummer + tellers per niveau**, zonder voorvoegsel: `000996` (project), `000996.1` (werkdomein), `000996.1.2` (werkpakket), `000996.1.2.2` (activiteit), `000996.1.2.2.3` (begrotingsregel).
- De code is daarmee uniek over alle projecten. In scope, planning (`wbsCode`), begroting en straks AFAS is het dezelfde code.
- In tabellen toont de app de **korte code** zonder projectnummer (`1.2.2`); het projectnummer staat in de kop. Opgeslagen, geëxporteerd en gekoppeld wordt altijd de volledige code.
- Het projectnummer is verplicht (tekst, voorloopnullen blijven staan) en ligt vast zodra de scope elementen heeft. Wijzigen kan daarna alleen via een expliciete actie die alle codes in één keer omzet.
- Van Boekel – Gemalen heeft projectnummer **000996**. Bij de import van het werkboek wordt `C.x.y.z` → `000996.x.y.z`.

### 5.3 Formaat (`<project>.scope.json`)

```json
{
  "format": "scope",
  "schemaVersion": 1,
  "projectId": "uuid",
  "project": { "nummer": "000996", "naam": "Van Boekel - Gemalen", "opdrachtgever": "..." },
  "fasen": ["FO","SO","VO","DO","UO","SE","AB"],
  "elementen": [
    { "id": "uuid-p", "niveau": 1, "code": "000996", "naam": "Van Boekel - Gemalen", "ouder": null },
    { "id": "uuid-a", "niveau": 2, "code": "000996.1", "naam": "Ontwerpen Gemalen", "ouder": "uuid-p" },
    { "id": "uuid-b", "niveau": 3, "code": "000996.1.2", "naam": "Ontwerpen Gemaal Voorofsepolder", "ouder": "uuid-a" },
    { "id": "uuid-c", "niveau": 4, "code": "000996.1.2.2", "naam": "Opstellen DO gemaal Voorofsepolder", "ouder": "uuid-b",
      "fase": "DO", "afasActiviteit": "Werkpakket 3" }
  ],
  "bijgewerkt": "2026-11-27"
}
```

- `niveau` is gelijk aan het niveau in de Planningsapp; er wordt niet omgerekend.
- `code` wordt bij aanmaken vastgelegd en daarna niet meer herberekend (§7.1).
- De volgorde van de lijst is de documentvolgorde.
- Vakgebied en specialisme horen niet bij de scope. Ze staan op de begrotingsregel.

### 5.4 Wie schrijft het
- **Nu:** de Begrotingsapp. Het tabblad Scope maakt en bewerkt niveau 1–4 en kan het scopebestand exporteren en importeren.
- **Later:** de scopelijst-app schrijft dit bestand. Is een scopebestand **gekoppeld**, dan is niveau 1–4 in de Begrotingsapp alleen-lezen. "Scope bijwerken" leest het bestand opnieuw in: het koppelt op `id` (en als dat niet lukt op `code`), voegt nieuwe elementen toe, werkt namen, fase en AFAS-activiteit bij, en meldt verdwenen elementen als controle. Er wordt niets automatisch verwijderd als er al begroting, uren of voortgang aan hangt.
- De Planningsapp kan dit bestand straks inlezen via zijn bestaande WBS-import (`src/import/wbs.js` koppelt al op `wbsCode`; het niveau neemt hij één op één over). Let op: de huidige VBG-planning gebruikt eigen codes (`ACT.1`, `ACT.1.1`), die bij het inlezen van de scope worden vervangen door de scopecodes. Dat werk valt buiten deze app. Het formaat en een voorbeeldbestand (`voorbeelden/vbg-gemalen.scope.json`) zijn de afspraak.

## 6. Aanpak

Gekozen route: **A. Een eigen repository (`DBI89/begrotingsapp`) naast de Planningsapp.** De algemene code is gekopieerd en de gedeelde kern is een beschreven formaat met een voorbeeldbestand.

Overwogen alternatieven:
- **B. Een tweede app in de planningsapp-repo.** Daar staat de gedeelde code echt maar één keer. Afgewezen omdat er tegelijk in een andere chat aan die repo wordt gewerkt (botsingen) en omdat de herindeling het lopende werk verstoort.
- **C. Nu al een suite-repo** waar de Planningsapp naartoe verhuist. Dat sluit het best aan op centrale opslag, maar de verhuizing kost nu werk. Dit wordt het moment bij de overstap naar optie B.

Opslag: **één bestand per project (optie A)**, met de opbouw van §4.3 zodat centrale opslag in Microsoft 365 (optie B) later mogelijk is. De planning en de begroting hebben elk een eigen bestand. Ze delen het scopebestand, en de Begrotingsapp leest het planningsbestand alleen (§7.4). Eén gezamenlijk bestand is afgewezen, omdat beide apps dan elkaars formaat moeten begrijpen en de bomen onder niveau 4 verschillen.

## 7. Gegevensmodel en rekenregels

### 7.1 Projectbestand (`<project>.begroting.json`)

`schemaVersion: 1`, `format: "begroting"`. De velden:

| Onderdeel | Velden |
|---|---|
| `meta` | projectId, projectnummer (= code van niveau 1), einddatum (optioneel; grafieken lopen tot de periode van deze datum), naam, omschrijving, opdrachtgever, contractvorm (`regie`/`vaste prijs`), startdatum, periodelengte (weken, standaard 4), aantal periodes (standaard 26), peilperiode, versie, versiedatum |
| `fasen` | code, naam, start en eind (handmatig, optioneel). Vaste lijst FO SO VO DO UO SE AB |
| `functies` | id ("Functie 01"…"Functie 15"), naam, tarief €/u. 15 posities, lege toegestaan |
| `scope` | elementen zoals in §5.3 (niveau 1–4), plus `scopeBron` (null of `{bestandsnaam, gekoppeldOp}`) |
| `begrotingsregels` | id, activiteitId (niveau 4), code (niveau 5, vastgelegd), volgorde, naam, fase, vakgebied, specialisme, uren, fracties `{functieId: getal}`, specifiekBudget, toelichting |
| `voortgang` | per activiteitId: `{ procent: {periodeNr: 0..1}, toelichting, bevinding, maatregel, eigenaar, startGepland, eindGepland, startWerkelijk, eindVerwacht }` |
| `uren` | de laatste AFAS-import: `{bestandsnaam, geimporteerdOp, regels:[…]}`, met per regel de 16 AFAS-kolommen (A–P) plus `sleutel` |
| `urenAanvullingen` | per `sleutel`: soortUren, toelichting (blijft bewaard bij een nieuwe import) |
| `facturen` | id, ontvangstbon, werkorder, factuurdatum, omschrijving, activiteitCode, gefactureerd, afasBedrag, afboekingAlsCorrectie (bool), opmerking, teControleren (bool) |
| `wijzigingen` | id, nr ("W-001"), datum, activiteitCode, omschrijving, soort (`intern`/`extern`/leeg), status (`Pijplijn`/`Goedgekeurd`/`Afgewezen`/leeg), bedrag, opmerking |
| `periodestanden` | per afgesloten periode: `{nr, peildatum, afgeslotenOp, door, bron: 'app'|'import', reden?, heropeningen:[{op, door, reden}], activiteiten:{id: {…alle grootheden uit §7.3}}, totaal:{…}}` |
| `planningBron` | null of `{bestandsnaam, baselineNr, gelezenOp, datums:{activiteitCode:{start,eind}}}` (§7.4) |
| `lock`, `revision` | zoals de Planningsapp |

Afgeleid en dus niet opgeslagen: de periodetabel, de peildatum, de vorige periode, budgetten, alle voortgangsgrootheden van open periodes, de status per activiteit en alle controles.

**Periodetabel:** start(n) = projectstart + (n−1)·lengte·7 en einde(n) = start(n) + lengte·7 − 1. Een urenregel en een factuur vallen in periode n als start(n) ≤ datum ≤ einde(n). Een datum vóór de projectstart of na het einde van de laatste periode valt **buiten de periodetabel**: telt niet mee en wordt gemeld (controle 5). *Bewuste afwijking van het werkboek* (dat zulke datums in de laatste periode zet); in VBG komt het niet voor. Het aantal periodes is instelbaar, zodat de tabel verlengd kan worden.

**Code:** projectnummer [+ `.` teller niveau 2] [+ `.` teller niveau 3] [+ `.` teller niveau 4] [+ `.` teller niveau 5] (§5.2). Tellers lopen in documentvolgorde en beginnen opnieuw onder een nieuwe ouder. Een code wordt **bij aanmaken vastgelegd** en verschuift nooit. Een nieuw element komt altijd als laatste onder zijn ouder en krijgt het volgende vrije nummer. Verwijderde nummers worden niet opnieuw uitgegeven. Verplaatsen kan alleen binnen dezelfde ouder en verandert alleen de volgorde, niet de code.

### 7.2 Begroting
- Budget begrotingsregel (niveau 5) = uren × Σ(fractie functie × tarief functie) + specifiek budget.
- Netto uren begrotingsregel = uren × Σ(fracties). Netto FTE = netto uren / 40.
- Niveau 1–4 = de som van de directe kinderen; het projecttotaal staat op het projectelement (niveau 1).
- Ontwerpbudget per fase (fase van de **activiteit**, niveau 4), per werkdomein (niveau 2), per vakgebied en per specialisme (vakgebied en specialisme van de **begrotingsregels**; regels zonder vakgebied tellen daar niet mee, zoals in het werkboek). Volledige lijsten, ook met € 0. Een begrotingsregel krijgt standaard de fase van zijn activiteit.

### 7.3 Voortgang per activiteit (niveau 4), op peilperiode p met peildatum d

| Grootheid | Regel |
|---|---|
| BAC (werkbudget) | budget van de activiteit uit de begroting **plus goedgekeurde wijzigingen** (besluit 28-11-2026). Het oorspronkelijke budget blijft apart zichtbaar (`bacOorspronkelijk`); wijzigingen in de pijplijn tellen niet in BAC |
| % gereed | de laatst ingevulde waarde t/m periode p (doorvullen). Leeg als er nooit iets is ingevuld |
| % vorige periode | idem t/m p−1 |
| AC | Σ Verkoop BV van urenregels met deze activiteit, periode ≤ p, Geacc. = 1 én Gereed = 1 |
| AC vorige / deze periode | idem t/m p−1, en het verschil |
| PV | BAC × max(0, min(1, (min(eind, d) − start + 1) / (eind − start + 1))) in kalenderdagen, met start/eind gepland. 0 zonder geldige planning (ontbrekend, of eind vóór start) |
| % gepland | PV / BAC |
| EV | BAC × % gereed |
| ETC | BAC − EV |
| Prognose (EAC2) | AC + ETC |
| Correctie | Σ (gefactureerd − AFAS) van alle facturen van deze activiteit met afboeking = ja, **zonder periodefilter** (zoals werkboek 3.Voortgang kolom U) |
| Prognose einde werk (PEW) | EAC2 + correctie |
| Delta einde werk | BAC − PEW (negatief = overschrijding) |
| Wijzigingen | Σ bedrag met status ≠ Afgewezen (dus Pijplijn, Goedgekeurd én leeg tellen mee, zoals werkboek kolom X; een lege status meldt controle 11) |
| Gecorrigeerd budget | oorspronkelijk budget + alle wijzigingen behalve afgewezen (= werkbudget + pijplijn). Delta gecorrigeerd = gecorrigeerd budget − PEW |
| Gefactureerd | Σ facturen t/m periode p. Delta facturatie = gefactureerd − AC |
| CPI | EV / AC, leeg als AC = 0 |
| SPI | EV / PV, leeg als PV = 0 |
| TCPI | (BAC − EV) / (BAC − AC), leeg als BAC − AC ≤ 0 |
| EAC1 | BAC / CPI. EAC3 = AC + (BAC − EV)/(CPI × SPI). Leeg als een deler ontbreekt |
| Kosten naar soort uren | AC gesplitst naar Regulier / Issue / Wijziging intern / Wijziging extern. Regels zonder soort vallen onder "Onbekend" |
| Status | Niet gestart (geen % en AC = 0) · In productie (% > 0 of AC > 0, en % < 100) · Afgerond (% = 100) |

- **Subtotalen** (werkpakket, werkdomein, project, en elke selectie op het dashboard): tel BAC, PV, EV, AC, ETC, EAC2, correctie, PEW, wijzigingen, gefactureerd en soort uren op. Bereken daarna de KPI's en het % gereed (= EV/BAC) en % gepland (= PV/BAC).
- **Normen:** CPI en SPI zijn rood < 0,90, oranje 0,90–0,95 en groen ≥ 0,95. TCPI > 1,10 betekent "niet haalbaar".
- Dit zijn de regels uit de overdracht (§6). Bij een verschil met de formules op blad 3.Voortgang van het werkboek geldt het werkboek. De bouwer controleert per grootheid tegen de berekende waarden van dat blad (§11).

### 7.4 Planning
- In de eerste versie vul je per activiteit in op Voortgang invoeren: start gepland, eind gepland, werkelijke start en verwacht einde.
- **Optioneel planningsbestand koppelen:** de app leest een `.planning.json` alleen. Voor elke Planningsapp-activiteit op niveau 4 waarvan `wbsCode` gelijk is aan de volledige code van een activiteit, neemt de app start en eind uit de **laatste baseline** (`baselines[-1].entries[id]`, opgeslagen datums, er is geen herberekening nodig) over als start en eind gepland. Werkelijke start en verwacht einde blijven handmatig. Overgenomen datums zijn in de tabel gemarkeerd en zijn niet te bewerken zolang de koppeling actief is. "Planning bijwerken" leest het bestand opnieuw. Het bestand wordt nooit geschreven.
- De fasedatums ("start/eind uit planning") zijn de vroegste start en het laatste eind van de activiteiten in die fase.

### 7.4a Voortgang: afspraak tussen planning en begroting
- **Planning:** % gereed per **taak** (voortgangsrondes in de Planningsapp), voor de tijd.
- **Begroting:** % gereed per **activiteit** per periode (Voortgang invoeren), voor de kosten. Dit blijft handmatig en leidend voor EV, omdat het verloop over een activiteit niet lineair is; de ontwerpleider werkt met vaste stappen in % gereed.
- **Voorspelde voortgang (fase 3 of later, informatief):** met een gekoppeld planningsbestand toont de begroting per activiteit ook "% volgens planning": het gewogen gemiddelde van % gereed van de taken onder de hoofdactiviteit met dezelfde code, uit de laatste voortgangsronde met datum ≤ peildatum. Gewicht = duur van de taak in werkdagen uit de laatste baseline (zonder baseline: de duur van de taak); mijlpalen tellen niet mee; alleen de onderste taken (zonder onderliggende regels) tellen. Telt niet mee in EV. Een verschil van meer dan 10 procentpunt met het ingevulde % gereed wordt gemeld als controle. Gelezen velden: `activities` (volgorde, `level`, `kind`, `wbsCode`, `duration`), `baselines[-1].entries[id].duration`, `rounds[].date` en `rounds[].entries[id].pct` (0–100).

### 7.5 Periode afsluiten
- "Periode p afsluiten" kan alleen voor de peilperiode, en alleen als alle eerdere periodes al afgesloten zijn. De app bewaart dan per activiteit en voor het totaal alle grootheden uit §7.3, met datum en naam.
- De rekenkern kan alle grootheden van §7.3 voor **elke** periode n berekenen (met peildatum einde(n) en de huidige gegevens), zoals de werkboekbladen Historie en Termijn*. Een periode die niet is afgesloten wordt zo live berekend en heet "herberekend"; een afgesloten periode toont altijd de bevroren stand.
- Afgesloten periodes zijn de bron voor de historie, de S-curve, het CPI/SPI-verloop en de PDF van die periode; voor niet-afgesloten periodes vult de herberekening de reeks aan (in de grafiek met een ander lijnpatroon). Op het overzicht en het dashboard toont een afgesloten peilperiode de bevroren stand, met het label "afgesloten".
- Na het afsluiten blijven invoer en import gewoon mogelijk. Wijkt de actuele herberekening van een afgesloten periode af van de bevroren stand (bijvoorbeeld door een AFAS-correctie), dan meldt de app dat als controle, met het verschil per activiteit.
- **Heropenen** vraagt een niet-lege reden. De periode wordt dan weer actueel berekend. Bij opnieuw afsluiten komt er een nieuwe stand, en de heropening blijft in de geschiedenis staan. Alleen de laatst afgesloten periode kan heropend worden.

### 7.6 Bonverzoek (alleen de berekening)
De functie `bonverzoek(project, periode, afasActiviteit?)` geeft per activiteit de uren en kosten per soort uren, plus de specificatie van alle urenregels in die periode met Telt mee = 1, gesorteerd op activiteit, soort uren en datum. Het scherm en de PDF komen in niveau 2. De functie is er nu al, omdat de acceptatietest erop toetst.

## 8. Schermen

Opbouw zoals schets 1. Een balk met de app-naam, het project, de keuze van de peilperiode (met de peildatum en het label "afgesloten"), de knop "Periode afsluiten / heropenen" en de bestandsstatus. Daaronder de tabbladen in de volgorde van de werkwijze:

**Project · Scope · Begroting · Uren (AFAS) · Voortgang invoeren · Facturatie · Wijzigingen · Overzicht · Dashboard · Ontwerpbudget · Controles (aantal)**

De tabellen werken als in de Planningsapp: Excel-achtig, met inline bewerken, toetsenbordnavigatie, plakken uit Excel waar dat zinvol is en ongedaan maken.

1. **Project:** gegevens, startdatum, periodelengte, aantal periodes, periodetabel (alleen-lezen), fasen met handmatige en afgeleide datums, functies met tarieven, en koppelingen (scopebestand, planningsbestand).
2. **Scope:** de boom niveau 1–4 met code, naam, fase en AFAS-activiteit. Toevoegen gebeurt altijd als laatste onder de ouder. Exporteren/importeren van het scopebestand en koppelen ("bron: scopelijst"). Alleen-lezen zolang een scopebestand gekoppeld is.
3. **Begroting:** de boom niveau 1–5 met per begrotingsregel uren, fracties per functie (kolommen met functienaam en tarief in de kop), specifiek budget, fase, vakgebied, specialisme en toelichting. Netto uren, FTE en budget staan per regel en als subtotaal per niveau. Het projectelement (bovenste regel) toont het totaal budget en de totale netto uren. De niveaus zijn zichtbaar te onderscheiden.
4. **Uren (AFAS):** bestand uploaden (CSV met `;` of `,`, of xlsx). Kolommen worden herkend op kopnaam, anders op positie A–P. Een nieuwe import **vervangt** de vorige volledig. Daarna verschijnt het koppelresultaat: aantal regels, gekoppeld, niet gekoppeld met bedrag, buiten de periodetabel, en telt niet mee. De tabel toont alle regels met de afgeleide kolommen (activiteit, code, periode, telt mee) en filters. De soort uren is in te vullen als die in de export leeg is. Die aanvulling blijft bewaard via de `sleutel` (§10.2).
5. **Voortgang invoeren:** één rij per activiteit, gegroepeerd per werkpakket. Links de planning (vier datums), daarna een kolom per periode met % gereed. Doorgevulde waarden staan grijs, ingevulde zwart. De peilperiode is gemarkeerd, afgesloten periodes zijn op slot. Rechts toelichting, bevindingen, beheersmaatregelen en eigenaar. Invoer in procenten (75 → 0,75). Een waarde boven 100 of een daling ten opzichte van de vorige periode geeft een waarschuwing, geen blokkade.
6. **Overzicht (variant B, schets 2B):** de kolommen code (kort), activiteit (met fase), status (pil), % gereed, BAC, AC, EV, prognose einde werk, delta, CPI, SPI en controle (aantal meldingen). De werkpakketregels (niveau 3) en werkdomeinregels (niveau 2) tonen gewogen subtotalen en zijn in en uit te klappen ("alleen werkpakketten" is één klik). Een activiteit klapt open met: planning, verwacht einde, % vorige periode, kosten deze periode, PV, correctie, wijzigingen, gecorrigeerd budget, delta gecorrigeerd, gefactureerd, delta facturatie, ETC, TCPI, EAC1, EAC3, kosten per soort uren, en de bevinding en maatregel. Het projectelement (niveau 1) staat bovenaan met het gewogen projecttotaal. CPI en SPI kleuren volgens de norm.
7. **Dashboard (schets 3):** bovenaan een keuze **Hele project / Werkdomein / Werkpakket**. Alle onderdelen rekenen met de gekozen selectie:
   - kerncijfers: BAC (+ wijzigingen), AC (% van BAC), EV (% gereed), PEW (delta), gefactureerd (delta met kosten);
   - S-curve: PV, EV, AC en gefactureerd per periode, met een stippellijn voor het budget. Afgesloten periodes tonen de bevroren stand; de actuele peilperiode wordt berekend als die nog niet is afgesloten. Na de peilperiode loopt alleen PV door;
   - CPI/SPI-verloop per periode;
   - meters voor CPI en SPI, plus TCPI met de toelichting "niet haalbaar" als die boven 1,10 ligt;
   - top 5 overschrijdingen (delta einde werk);
   - kosten naar soort uren;
   - bij "Hele project" en "Werkdomein" een tabel **werkpakketten naast elkaar** (BAC, PEW, delta, CPI, SPI). Klik je op een regel, dan springt het dashboard naar dat werkpakket.
8. **Facturatie, Wijzigingen:** tabellen zoals de bladen, met de activiteit gekozen op code (keuzelijst met naam) en de afgeleide kolommen (activiteit, periode, verschil met AFAS).
9. **Rapportage (PDF):** de knop "Rapportage periode p (PDF)…" maakt een afdrukweergave, A4 liggend, en de browser maakt er een PDF van (net als de deltachart-PDF van de Planningsapp; in een ingesloten pagina met een toast als uitleg). Inhoud:
   - kop met project, projectnummer, opdrachtgever, periode, peildatum, en de status afgesloten of concept;
   - het dashboard voor het hele project;
   - optioneel één pagina per gekozen werkpakket;
   - het overzicht per werkpakket en per activiteit (sturingskolommen);
   - de bevindingen en maatregelen van de activiteiten die er een hebben;
   - een samenvatting van de open controles.

   Is de periode niet afgesloten, dan staat er **CONCEPT** op elke pagina.
10. **Ontwerpbudget:** vier tabellen (per fase, per werkdomein, per vakgebied WG.01–WG.16, per specialisme SP.01–SP.16), met volledige lijsten, ook met € 0.
11. **Controles:** de lijst uit §9 met aantal, status (OK/Actie), waar je het oplost en doorklikken naar de betreffende regels.

## 9. Controles

1. Meldingen per activiteit, exact volgens werkboek 3.Voortgang kolom AM (in deze volgorde, gescheiden door "; "): **Einddatum voor start** (beide gepland ingevuld, eind < start) · **Datums ontbreken** (BAC > 0 en start of eind gepland leeg) · **Kosten maar geen % gereed** (AC > 0 en nooit een % ingevuld) · **Einddatum verstreken, niet afgerond** (eind gepland < d en % < 100) · **Kosten boven budget** (BAC > 0 en AC > BAC). Het aantal = activiteiten met minstens één melding (VBG: 17).
2. AFAS-activiteit gekoppeld aan meer dan één activiteit. In VBG gaat dat om Werkpakket 18–20 (site engineering en as-built). De uren gaan dan naar de **eerste** activiteit met die code in documentvolgorde, zoals het werkboek doet.
3. Activiteit zonder AFAS-activiteit.
4. Urenregels zonder activiteit, met het bedrag.
5. Urenregels en facturen buiten de periodetabel.
6. Scope: elementen die uit het gekoppelde scopebestand verdwenen zijn, of codes die ten opzichte van het scopebestand verschillen. (Dit vervangt "CBS-nummering verschoven t.o.v. begrotingsversie 1"; codes verschuiven in de app niet meer.)
7. Voortgang: activiteit zonder voortgangsregel (geïmporteerd), of een onbekende of dubbele code bij de import.
8. Planning: einddatum vóór start.
9. Facturen zonder geldige activiteitcode; facturen gemarkeerd om te controleren.
10. Begroting: dubbele codes; activiteit zonder fase.
11. Wijzigingen zonder soort of status.
12. Afgesloten periode wijkt af van de actuele herberekening (§7.5).
13. Urenregels zonder soort uren.
14. Urenregels die meetellen met uren > 0 maar Verkoop BV = 0 (in VBG 32 regels; 33 regels hebben Verkoop BV = 0, waarvan 1 niet meetelt). Dit is een signaal; de berekening blijft Verkoop BV volgen.

## 10. Import

### 10.1 VBG-werkboek v2.2
Dit is een eenmalige import die een nieuw project maakt. Gelezen worden:
- 0.Projectinformatie: gegevens, startdatum, periodelengte, peilperiode, fasedatums en functies.
- 1.Begroting - Activiteit: Lv.1–Lv.4 worden niveau 2–5; het project wordt als niveau 1 toegevoegd met het projectnummer dat de gebruiker bij de import opgeeft (VBG: 000996). Codes `C.x…` worden `<projectnummer>.x…`, met behoud van de werkboeknummering; fase, vakgebied, specialisme, werkpakket → AFAS-activiteit, uren, fracties, specifiek budget en toelichting.
- Voortgang - Invoer: vier datums, % per periode (alleen ingevulde cellen, geen doorgevulde), bevindingen, maatregelen, toelichting en eigenaar.
- Voortgang - Registratie: kolommen A–P.
- Facturatie: inclusief afboeking en de markering "te controleren".
- Wijzigingen.

De fasen AF en OF worden omgezet naar FO (zoals de Planningsapp; de fase-indeling van de planning is leidend). **Na de import sluit de app periodes 1 t/m p−1 (p = peilperiode van het werkboek) in één keer af**, met de markering "overgenomen uit werkboek" en de importdatum. De bevroren stand is de herberekening op het moment van import (gelijk aan blad Historie). Periode p blijft open; die sluit de gebruiker zelf af. Een latere afwijking (bijv. AFAS-correctie) verschijnt als controle 12. De gelezen waarden komen uit de **berekende waarden** (`data_only`-equivalent: SheetJS leest de opgeslagen resultaten). Formules worden niet nagerekend.

### 10.2 AFAS-urenexport
- Kolommen: Datum · Week · Naam · Fase · Projectfase (werkpakket) · Code · Omschrijving · Srt. · Urensoort · Aantal uren · Verkoopprijs · Verkoop BV · Geacc. · Gereed · Soort uren · Toelichting.
- Koppeling: de kolom "Projectfase (werkpakket)", of straks "Activiteit", wordt vergeleken met `afasActiviteit` van een activiteit, zonder verschil tussen hoofd- en kleine letters en na het weghalen van spaties aan begin en eind.
- `sleutel` = datum|naam|werkpakket|code|omschrijving|uren|verkoopBV, plus een volgnummer bij gelijke regels. Die sleutel houdt de handmatige aanvulling van de soort uren vast over imports heen. Aanvullingen waarvan de regel niet meer bestaat, worden bewaard maar niet getoond.
- Datums uit Excel (serienummer) en uit CSV (`dd-mm-jjjj` of ISO) worden omgezet naar ISO zonder tijdzone. Getallen met een decimale komma worden ondersteund.

## 11. Acceptatietest (Van Boekel – Gemalen, peilperiode 12)

Na de import van het werkboek v2.2:

| Controlegetal | Verwacht |
|---|---|
| BAC totaal | € 390.787,25 |
| AC | € 385.099,13 |
| EV | € 307.901,38 |
| PV | € 311.616,13 |
| Prognose einde werk | € 454.737,49 |
| CPI / SPI / TCPI (gewogen) | 0,800 / 0,988 / 14,57 |
| Ontwerpbudget per vakgebied en per specialisme, totaal | € 276.866 (o.a. Betonwerk € 136.877, Management/Coördinatie € 77.469, Funderingswerk € 45.646) |
| Bonverzoek periode 11 | 74 urenregels, 319,75 uur, € 33.674 |
| Activiteiten per fase (activiteiten plus begrotingsregels) | UO 41, AB 31, DO 27, VO 26, SE 14, FO 4 |
| Per activiteit | alle grootheden van blad 3.Voortgang (kolommen J t/m AI) gelijk tot op de cent |
| Historie periode 1–12 | PV, EV, AC en gefactureerd gelijk aan blad Historie (periodes 1–11 als bevroren stand "overgenomen uit werkboek", periode 12 herberekend) |
| Controles | de aantallen gelijk aan blad Controles, voor de controles die in beide voorkomen |

De bouwer zet de verwachte waarden in een fixture (gegenereerd uit het werkboek) en toetst ertegen met `node --test`. Het werkboek komt als `tests/fixtures/VBG-Kostenvoortgang_v2.2.xlsx` in de repository.

## 12. Anti-doelen

- Cijfers die afwijken van het werkboek zonder dat die afwijking benoemd en verklaard is.
- KPI's die als 1 of 0 verschijnen bij ontbrekende gegevens, of een totaal dat een gemiddelde van regels is.
- Een berekening die "vandaag" gebruikt.
- Codes die verschuiven als je een regel toevoegt of verwijdert.
- Een PDF die iets anders toont dan wat er bij het afsluiten is vastgelegd.
- Een opbouw die centrale opslag later onmogelijk maakt (afgeleide data opslaan, verwijzen op rijpositie).

## 13. Open punten (na deze versie)

Objecttype per activiteit (NEN 2660/OTL); import van activiteiten en documentenlijst; aansluitcontrole met AFAS; veldtypes in AFAS voor soort uren en wijzigingsnummer; inlezen van het scopebestand in de Planningsapp; de scopelijst-app; centrale opslag en kengetallen over projecten heen; niveau 2 (zie §3).

## 14. Keuzes van de ontwerper (ter controle)

Niet expliciet besproken, door de ontwerper ingevuld:
- Code met projectnummer vooraan en zonder voorvoegsel (`000996.1.2.2`), in tabellen kort getoond (`1.2.2`). Bij de werkboekimport worden ook de codes op Facturatie en Wijzigingen omgezet.
- Bestandsnamen `.begroting.json` en `.scope.json`; app-naam "Begrotingsapp" (naar de repository), schermtitel "Kostenvoortgang".
- AFAS-import vervangt steeds de vorige import volledig; handmatige soort uren blijft bewaard via een regelsleutel.
- Planningsbestand koppelen: start/eind gepland uit de laatste baseline van de Planningsapp; werkelijke start en verwacht einde blijven handmatig.
- Gedeelde AFAS-activiteit: uren naar de eerste activiteit in documentvolgorde (zoals het werkboek).
- Correctie uit afboekingen zonder periodefilter, wijzigingen met lege status tellen mee (beide zoals het werkboek).
- Datums buiten de periodetabel tellen niet mee (afwijking van het werkboek).
- Nieuwe controles 12–14 (afgesloten periode wijkt af, urenregels zonder soort, uren zonder verkoopbedrag).
- Bonverzoek in deze versie alleen als berekening (getoetst in de acceptatietest), scherm en PDF in niveau 2.
- Ontwerpbudget hoort bij de eerste versie (staat in de acceptatietest).
- Algemene code gekopieerd uit de Planningsapp, niet gedeeld.

## 15. Aan de bouwer

- Bestandsindeling, modulegrenzen en de UI-details binnen de beschreven schermen.
- De keuze tussen A4 en A3 per PDF-pagina, als A4 liggend te krap blijkt voor het overzicht.
- De precieze kleuren van de pillen, meters en grafieklijnen binnen de huisstijltokens.

## 16. Aanpassingen na fase 3 (28-11-2026)

1. Keuzecellen openen hun lijst direct bij aanklikken.
2. Detailregel in het overzicht in logische groepen: planning en voortgang · kosten en prognose · budget en wijzigingen · facturatie en prestatie · kosten naar soort uren.
3. Goedgekeurde wijzigingen verhogen het werkbudget (BAC) en daarmee EV, ETC, prognose en delta (zie §7.3).
4. Grafieken op het dashboard lopen tot en met de periode van de einddatum van het project (of de peilperiode als die later valt).
5. "Werkpakketten naast elkaar" toont ook de bestede kosten per soort uren.
6. Tabvolgorde: Project · Scope · Begroting · Ontwerpbudget · Ontwerpbudget besteed · Uren · Voortgang · Facturatie · Wijzigingen · Overzicht · Dashboard · Controles.
7. Nieuw tabblad "Ontwerpbudget besteed": per fase, werkdomein, vakgebied en specialisme het budget en de netto uren, de bestede uren en kosten regulier, en het aandeel issues en wijzigingen (intern + extern) in de bestede kosten, t/m de peilperiode. Uren staan in AFAS op de activiteit; voor vakgebied en specialisme wordt de besteding verdeeld naar het budgetaandeel van de begrotingsregels van die activiteit.
**Niveau 2 deel 1 (28-11-2026):** tabblad Staf (medewerkers met rol, functie/tarief, bedrijf, vakgebied, specialisme en inzet per week; uit werkboekblad Begroting - Staf). Budgetbesteding (was Ontwerpbudget besteed) staat na Dashboard, met per werkpakket en onderaan per activiteit; vakgebied en specialisme volgen de medewerker van de urenregel, met een regel "Overig (niet in staflijst)".
**Niveau 2 deel 2 (28-11-2026):** Begroting heeft subtabbladen Activiteitbegroting (leidend, eerste), Productbegroting (per document: aantal × inzet × FTE opsteller/controleur × tarief functie × factor redo; uit werkboekblad Begroting - Producten), Stafbegroting (de staflijst, niet meer als hoofdtab) en Vergelijking (per fase, werkpakket, vakgebied en specialisme de drie begrotingen naast elkaar met verschil t.o.v. de activiteitbegroting; staf heeft geen fase en geen werkpakket).
**Niveau 2 deel 3 (29-11-2026):** tabblad Capaciteit (na Budgetbesteding): per medewerker per week gepland (inzet uit de stafbegroting × 40) naast werkelijk (alle geschreven uren met een datum in die week, zoals werkboekblad Capaciteit), met een grafiek van de totalen; weken tot en met de periode van de einddatum; medewerkers die niet in de staflijst staan apart; meer geschreven dan gepland gemarkeerd. Ontwerpbudget toont per werkpakket in plaats van per werkdomein; tabellen in Ontwerpbudget, Budgetbesteding en Vergelijking hebben een vaste kolomindeling (kolommen recht onder elkaar, bedragkolommen even breed).
**Indeling (29-11-2026):** hoofdtabbladen Project · Scope · Begroting (subtabs activiteit, product, staf, vergelijking) · Ontwerpbudget · Registraties (subtabs Uren (AFAS), Voortgang invoeren) · Facturatie · Wijzigingen · Overzicht · Dashboard · Inzichten (subtabs Budgetbesteding, Capaciteit) · Controles. Het voorbeeldproject (proefversie) heeft een fictieve weekinzet per medewerker (tools/fictieve-inzet.mjs: volledig, periodiek of incidenteel); de werkboekimport neemt alleen de echte inzet over.

### Niveau 2 – begrotingsversies (aanvulling 2026-11-29)
- Subtab **Versies** onder Begroting, direct na Activiteitbegroting.
- Versie 1 komt uit het werkblad *Begrotingsversies* van het werkboek (datum uit de kolomkop).
- **Versie vastleggen…** legt het actuele budget per activiteit vast met omschrijving, datum en gebruiker; het nummer is het hoogste plus één. Een vastgelegde versie wijzigt niet meer.
- De vergelijking toont per activiteit alle versies, het actuele budget, het verschil met versie 1, goedgekeurde wijzigingen en wijzigingen in de pijplijn (los, niet opgeteld) en een opmerking (nieuw sinds versie 1 / niet meer in de begroting / naam gewijzigd).

### Niveau 2 – termijnoverzichten (aanvulling 2026-11-29)
- Subtab **Termijnen** onder Inzichten, na Capaciteit. Vervangt de werkboekbladen Termijnschema (PV), Termijnstaat (AC), Termijnstand (EV), Termijnfacturen en Termijnen per periode.
- Keuzes: weergave (PV, AC, EV, gefactureerd), niveau (activiteit, werkpakket, werkdomein) en per periode of cumulatief. Per rij: budget, eerste en laatste periode met een bedrag en het totaal; onderaan een totaalregel, erboven een grafiek van het totaal.
- Afgesloten periodes gebruiken de bevroren stand (zoals Historie). Open periodes t/m de peilperiode worden herberekend. Na de peilperiode toont alleen de geplande waarde bedragen.
- Kolommen lopen tot de periode van de einddatum van het project, net als bij Capaciteit.
- Acceptatie: de cumulatieve waarden per activiteit zijn gelijk aan de vier Termijn-bladen van het VBG-werkboek (PV P1–P26; AC, EV en gefactureerd t/m peilperiode 12).

### Niveau 2 – bonverzoek als scherm en PDF (aanvulling 2026-11-29)
- Facturatie heeft twee subtabs: **Facturen** (het register, voorheen de hele tab) en **Bonverzoek**. Doorklikken vanuit Controles naar een factuur opent Facturen.
- Bonverzoek: keuze van de periode (standaard de peilperiode), de AFAS-activiteit (leeg = alle; in het werkboek "Werkpakket") en "Alleen activiteiten met uren" (standaard aan).
- Op het scherm staan:
  - een samenvatting (urenregels, uren, kosten);
  - het overzicht per activiteit en soort uren, gegroepeerd per werkpakket, met een totaalregel;
  - de specificatie van alle meetellende urenregels (Nr, Datum, Naam, AFAS-activiteit, Code, Soort uren, Toelichting, Omschrijving, Uren, Bedrag).
- Bedragen staan op centen.
- **PDF maken…** vraagt "Opgesteld door" en een datum en drukt daarna A4 liggend af:
  - pagina 1: het overzicht met een blok voor ondertekening (omschrijving, aantal urenregels, opgesteld door, datum, akkoord opdrachtgever);
  - daarna de specificatie, met de kop op elke pagina.
  - Er komt geen CONCEPT-watermerk: het bonverzoek gaat over geschreven uren, niet over een afgesloten stand.

### Aanpassingen na review niveau 2 (2026-11-29)
1. **Twee kolommen.** Ontwerpbudget en Vergelijking tonen hun tabellen in twee kolommen naast elkaar (vanaf 1200 px breed). De vaste kolomindeling blijft; kolomkoppen van de Vergelijking mogen over twee regels.
2. **Excel-achtig werken in alle bewerkbare tabellen:**
   - een blok selecteren met slepen, Shift+klik of Shift+pijltjes; Ctrl+A selecteert alles;
   - Ctrl+C/Ctrl+X kopiëren of knippen het blok als tabgescheiden tekst (getallen zonder euroteken, zodat Excel ze als getal leest);
   - plakken begint linksboven in het blok, en één waarde op een blok vult het hele blok;
   - Delete maakt het blok leeg;
   - de vulgreep (vierkantje rechtsonder) voert door met slepen, in één richting, met herhaling van het bronblok;
   - Ctrl+D voert omlaag door, Ctrl+R naar rechts;
   - niet-bewerkbare cellen worden overgeslagen en elke actie is één stap ongedaan maken.
3. **Dashboard, Prognose einde werk:** naast het resultaat t.o.v. het budget staat het verwachte resultaat inclusief pijplijn (budget + alle niet-afgewezen wijzigingen − prognose).
4. **Wijzigingen** is een subtab van Registraties (Uren · Voortgang invoeren · Wijzigingen).
5. **EVM-meters:**
   - de streep bij 1,0 staat nu dwars op de boog;
   - een smalle band om de meter toont de norm: CPI/SPI rood < 0,90, oranje 0,90–0,95, groen ≥ 0,95; TCPI groen ≤ 1,10, rood daarboven.
6. **Inzichten › Analyse**, met drie grafieken:
   - planning per activiteit: geplande looptijd, gereed deel en verwachte uitloop (start + geplande duur ÷ SPI, alleen bij lopende activiteiten met SPI < 1), plus de peildatum;
   - resultaat per activiteit (budget + pijplijn − prognose einde werk);
   - uren per functie: begroot (uren × FTE-mix) naast geschreven (urenregistratie t/m peilperiode, functie via de staflijst, "Niet in stafbegroting" apart).
7. **Bonverzoek:** Toelichting en Omschrijving zijn per kolom uit te zetten in de specificatie, op het scherm en in de PDF.
8. **Oplossing:** een vertraagd close-event van een vorige dialoog kon een volgende dialoog (bijv. het projectnummer bij importeren) stil annuleren.

### Niveau 2 – samenvatting begroting en probabilistische raming (2026-11-30)
Bron: overdracht "ramen met bandbreedtes".

**Opbouw van de subtab**
- Begroting › **Samenvatting begroting** vervangt de subtab Vergelijking. De vergelijking met product- en stafbegroting staat nu onderaan deze subtab.
- **Samenvattingsbalk:**
  - beoogd budget (activiteitbegroting, T);
  - post onvoorzien (invulveld, vast bedrag);
  - risicopost (invulveld in % van het beoogd budget, met het bedrag erbij);
  - totaal begroting (beoogd + onvoorzien + risico).
  - Bewaard in `project.raming` (`onvoorzien`, `risicoPct`, `risicoBron`).
- **Bandbreedte per activiteit:**
  - per activiteit L, T en U met de afwijking ten opzichte van T, de bron (import, handmatig of standaard fase) en een controle;
  - ● markeert de activiteiten die samen 80% van het budget vormen;
  - L en U zijn per cel te overschrijven; een cel overschrijven maakt de bron "handmatig";
  - bewaard als `activiteit.bandbreedte = { laag, hoog, bron, datum }`.
- **L/U importeren** (.xlsx of .csv):
  - kolommen Code, L (of Laag) en U (of Hoog);
  - bedragen in euro, of met % in de kolomkop als afwijking van T;
  - de code mag volledig, kort of in werkboekvorm (C.…) zijn;
  - onbekende en ongeldige regels worden gemeld en overgeslagen.
- **Standaardspreiding per fase** (laag/hoog in %): geldt voor activiteiten zonder eigen L/U. Standaard staat er niets ingevuld; de startwaarden stelt de werkgroep vast.

**Risicopot bepalen (Monte Carlo)**
- Instellingen: zekerheidsniveau (P50, P70 of P85), ρ binnen een fase (standaard 0,5), aantal trekkingen en seed.
- Rekenwijze:
  - PERT-verdeling op L, T en U;
  - gaussische copula met een gedeelde factor per fase;
  - de risicopot is max(0, P-zekerheid − beoogd budget).
- Uitkomst:
  - P15, P50 en P85, de risicopot en de kans binnen het beoogd budget;
  - een histogram en een S-curve, met BAC, P50 en het zekerheidsniveau gemarkeerd;
  - de top 5 bijdragen aan de variantie.
- Opslag: bewaard in `raming.doorrekeningen` (laatste 5), met seed, instellingen, begrotingsversie en een momentopname van de invoer. Dezelfde seed met dezelfde invoer geeft exact dezelfde uitkomst.
- **Overnemen als risicopost** zet de risicopost op het bedrag van de risicopot. Na wijziging van de begroting, van de bandbreedtes of na een nieuwe begrotingsversie is de doorrekening "verouderd".

**Uitgangspunten**
- BAC, EV, PV, AC, CPI, SPI en de prognoses blijven ongewijzigd.
- Zonder bandbreedtes wordt er niet doorgerekend en verschijnen er geen nullen.

**Controles**
- 16: L hoger dan T of U lager dan T.
- 17: activiteit in de 80%-groep zonder eigen L/U. Alleen actief als er met bandbreedtes gewerkt wordt.
- 18: doorrekening verouderd.

**Acceptatie (§9 van de overdracht)**
- Getest: 1, 2, 3, 4 en 7.
- Nog niet getest: 5 (risico's) en 6 (voortgangsband). Het risicoregister en de doorrekening in de voortgang staan nog open.

**Later:** risicoregister, prognoseband en kans binnen budget per peilperiode op het dashboard, kengetallen uit afgeronde projecten.

### Inzichten › Analyse: EV en AC per periode (2026-12-02)
- Indeling: Planning per activiteit en het nieuwe vak staan naast elkaar (vanaf 1200 px). De planning is compacter gemaakt; bij weinig ruimte krijgt niet elke maand een label.
- Het nieuwe vak heet "EV en AC: periode n−1 → n". Per activiteit met een verandering staan erin:
  - de toename van EV in euro en als % van het budget (BAC) van de activiteit;
  - de toename van AC in euro en als % van het budget;
  - het verschil AC% − EV% in procentpunten;
  - een signaleringsmeter op het absolute verschil: groen < 5, oranje 5–8 (8 telt als oranje), rood > 8. De meter loopt van 0 tot 12, met de naald op de waarde.
- Onderaan staat een totaalregel voor het project.
- Afgesloten periodes gebruiken de bevroren stand.
- Aanpassing 2026-12-02:
  - Het vak heeft een eigen periodekeuze met alleen afgesloten periodes, standaard de laatst afgesloten. Een open periode geeft een scheef beeld.
  - Het signaal telt alleen meer kosten dan verdiend (AC% − EV% > 0): t/m 5 procentpunt groen, t/m 8 oranje, daarboven rood. Meer verdiend dan uitgegeven is groen, met de naald op 0.

### Tabbladindeling (2026-12-02)
- Hoofdtabbladen: Project · Begroting · Ontwerpbudget · **Administratie** · Overzicht · Dashboard · Inzichten · Controles.
- **Administratie** (voorheen Registraties) bundelt Uren (AFAS) · Voortgang invoeren · Wijzigingen · Facturen · Bonverzoek. Het tabblad Facturatie vervalt.
- **Begroting:** Activiteitbegroting · Productbegroting · Stafbegroting · Samenvatting begroting · Versies (Versies als laatste).
- **Inzichten:** Analyse (eerste) · Budgetbesteding · Capaciteit · Termijnen.
- **Scope** heeft geen eigen tabblad meer. Je opent het met de knop "Scope bewerken" (of "Scope bekijken" bij een gekoppeld scopebestand) onder Project › Koppelingen. Het tabblad Project blijft dan gemarkeerd; "← Project" gaat terug. Doorklikken vanuit Controles werkt zoals voorheen.
- **Ontwerpbudget** toont bovenin de samenvatting van de begroting (beoogd, onvoorzien, risico, totaal), alleen-lezen, met een link naar Samenvatting begroting.
