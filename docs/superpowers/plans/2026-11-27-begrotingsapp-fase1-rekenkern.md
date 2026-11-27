# Begrotingsapp fase 1 – Rekenkern, imports en acceptatietest: implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alle rekenlogica van de Begrotingsapp als pure, geteste modules, plus de import van het VBG-werkboek v2.2 en van een AFAS-export, zodat de acceptatietest (ontwerp §11) groen is zonder UI.

**Architecture:** Pure ES-modules zonder DOM in `src/core` (model, begroting, uren, voortgang, periodes, controles, scope, opslag) en `src/import` (werkboek, AFAS). Het projectobject is genormaliseerd (lijsten met `id`); alles wat afgeleid is, wordt berekend en niet opgeslagen. Tests met `node --test` toetsen tegen `tests/fixtures/vbg-verwacht.json`, gegenereerd uit het werkboek door `tools/maak-verwacht.py`.

**Tech Stack:** Node 22, ES modules, `node:test`, xlsx (SheetJS) 0.18.5 als devDependency (later meegebundeld), esbuild 0.28.x (pas in fase 2 gebruikt).

**Spec:** `docs/superpowers/specs/2026-11-27-begrotingsapp-design.md`. Fase 1 dekt §5 (scope), §7 (model en rekenregels), §9 (controles, als berekening), §10 (imports), §11 (acceptatietest). Fase 2 (app-schil, opslag in de browser, invoerschermen) en fase 3 (overzicht, dashboard, PDF, controlepaneel) krijgen eigen plannen.

## Global Constraints

- UI-teksten en foutmeldingen in het Nederlands.
- Datums altijd ISO `YYYY-MM-DD`, nooit `Date` opslaan; rekenen in UTC (`src/core/dates.js`, gekopieerd uit de Planningsapp).
- Peildatum = einde van de peilperiode; nooit `todayIso()` in een berekening.
- Totalen gewogen: KPI's uit opgetelde BAC/PV/EV/AC; ontbrekende KPI = `null` (nooit 1 of 0).
- Niveaus: 1 project, 2 werkdomein, 3 werkpakket, 4 activiteit (= AFAS-activiteit), 5 begrotingsregel.
- Code = projectnummer + `.`-tellers (`000996.1.2.2`); vastgelegd bij aanmaken, verschuift nooit. Projectnummer VBG: `000996`.
- Bedragen onafgerond opslaan; tests vergelijken tot op de cent (`Math.abs(a-b) < 0.005`).
- Fasen: FO SO VO DO UO SE AB; bij import AF → FO, OF → SO.
- Soort uren: `Regulier`, `Issue`, `Wijziging intern`, `Wijziging extern`; leeg = `Onbekend`.
- Status wijziging: `Pijplijn`, `Goedgekeurd`, `Afgewezen` (leeg toegestaan, telt mee).
- Projectbestand: `format: 'begroting'`, `schemaVersion: 1`.
- Herkomst van gekopieerde code bovenaan het bestand vermelden (`// Overgenomen uit planningsapp/src/core/dates.js`).

## Review Focus

1. **Datum in de AFAS-export als tekst `dd-mm-jjjj` of met decimale komma in bedragen** – moet hetzelfde resultaat geven als de Excel-variant. Test in Task 5 (`parseAfasRijen` met een CSV-regel `05-01-2026;…;8,5;…`).
2. **Urenregel op de grens van een periode (laatste dag) en vóór de projectstart** – laatste dag valt in die periode; vóór de start is "buiten periodetabel". Test in Task 2 (`periodeVan`).
3. **Activiteit zonder planning of met eind vóór start** – PV = 0, SPI leeg, geen exception. Test in Task 6 (VBG C.1.4.3 en C.3.1.1 zitten al in de fixture; plus een expliciete test met `startGepland > eindGepland`).
4. **Activiteit met BAC 0 of zonder kosten** – geen deling door nul, KPI's `null`. Test in Task 6.
5. **Nieuwe import van de AFAS-export met een gecorrigeerde regel** – eerder handmatig ingevulde soort uren blijft hangen aan de ongewijzigde regels; bij twee identieke regels krijgt elk een eigen sleutel. Test in Task 5.

---

## Bestandsstructuur

```
begrotingsapp/
  package.json, .gitignore
  src/core/dates.js        (kopie Planningsapp + parseNlDatum)
  src/core/lijsten.js      vaste lijsten: fasen, vakgebieden, specialismen, soort uren, statussen
  src/core/model.js        createProject, periodes, codes, elementen en begrotingsregels toevoegen, boomhulpen
  src/core/begroting.js    budget per regel en per element, ontwerpbudget
  src/core/uren.js         urenregels koppelen, sleutels, aanvullingen
  src/core/voortgang.js    grootheden per activiteit en per selectie, voor elke periode
  src/core/periodes.js     afsluiten, heropenen, import-afsluiting, stand en historie
  src/core/controles.js    alle controles als berekening
  src/core/bonverzoek.js   bonverzoek per periode
  src/core/scope.js        scopebestand exporteren/importeren
  src/core/storage.js      serialiseren, valideren
  src/import/werkboek.js   VBG-werkboek v2.2 → project
  src/import/afas.js       AFAS-export (xlsx/csv) → urenregels
  tools/maak-verwacht.py   fixture uit het werkboek
  tests/*.test.js, tests/fixtures/{VBG-Kostenvoortgang_v2.2.xlsx, vbg-verwacht.json}, tests/helpers.js
```

### Task 1: Projectopzet en datums

**Files:** Create `package.json`, `.gitignore`, `src/core/dates.js`, `tests/dates.test.js`, `tests/helpers.js`

**Interfaces:**
- Produces: alles uit Planningsapp `dates.js` (`toMs, fromMs, addDays, compareIso, serialToIso, isIsoDate, isoWeek, maxIso, minIso`) plus `parseNlDatum(s: string): string|null` (accepteert `dd-mm-jjjj`, `d-m-jjjj`, `dd/mm/jjjj`, ISO); `tests/helpers.js`: `bijna(actual, expected, msg)` (assert binnen 0,005; `null` alleen gelijk aan `null`), `laadVbg()` (importeert het werkboek eenmalig, gecachet).
- [ ] package.json zoals Planningsapp (`type: module`, scripts `test`, devDeps `xlsx@^0.18.5`, `esbuild@^0.28.2`); `npm install`.
- [ ] Test `parseNlDatum('05-01-2026') === '2026-01-05'`, `parseNlDatum('5/1/2026') === '2026-01-05'`, `parseNlDatum('2026-01-05') === '2026-01-05'`, `parseNlDatum('31-02-2026') === null`; plus de bestaande datumtests uit de Planningsapp.
- [ ] Implementeren, `npm test` groen, commit `feat: projectopzet en datumrekenen`.

### Task 2: Model, vaste lijsten, periodes en codes

**Files:** Create `src/core/lijsten.js`, `src/core/model.js`, `tests/model.test.js`

**Interfaces:**
- `lijsten.js`: `FASEN` (array `{code,naam}` in volgorde FO…AB, namen uit overdracht §5), `VAKGEBIEDEN` (16× `{code:'WG.01',naam:'Management/Coördinatie'}`…), `SPECIALISMEN` (16× `SP.xx`), `SOORT_UREN = ['Regulier','Issue','Wijziging intern','Wijziging extern']`, `STATUS_WIJZIGING = ['Pijplijn','Goedgekeurd','Afgewezen']`, `NIVEAUS = ['', 'Project','Werkdomein','Werkpakket','Activiteit','Begrotingsregel']`.
- `model.js`:
  - `createProject(meta): Project` – vult `format, schemaVersion:1, meta{projectId (uuid), projectnummer, naam, omschrijving:'', opdrachtgever:'', contractvorm:'', startdatum, periodelengte:4, aantalPeriodes:26, peilperiode:1, versie:'', versiedatum:null}`, `fasen` (uit FASEN, start/eind null), `functies` (15× `{id:'Functie 01'…, naam:'', tarief:0}`), `elementen:[projectElement]` (niveau 1, code = projectnummer, naam = meta.naam), `begrotingsregels:[]`, `voortgang:{}`, `uren:null`, `urenAanvullingen:{}`, `facturen:[]`, `wijzigingen:[]`, `periodestanden:[]`, `scopeBron:null`, `planningBron:null`, `lock:null`.
  - `periodes(p): {nr,start,einde}[]` (ontwerp §7.1-formule), `periodeVan(p, iso): number|null`, `peildatum(p, nr = p.meta.peilperiode): string`.
  - `addElement(p, ouderId, velden): Element` – niveau = ouder+1 (max 4), `teller` = max teller onder ouder + 1 (ook verwijderde tellen mee via `p.meta.tellers[ouderId]`), `code = ouder.code + '.' + teller`, invoegen direct na het laatste nakomelingelement van de ouder in `p.elementen`.
  - `addBegrotingsregel(p, activiteitId, velden): Begrotingsregel` – zelfde tellerregel, code onder de activiteit, append aan `p.begrotingsregels`.
  - `kinderen(p, id)`, `activiteiten(p)` (niveau 4 in documentvolgorde), `elementByCode(p, code)`, `korteCode(p, code)` (`'000996.1.2.2'` → `'1.2.2'`; projectcode → `''`).
- [ ] Tests: periodes VBG-start `2025-12-29`, lengte 4: periode 1 = `2025-12-29`…`2026-01-25`, periode 12 = `2026-11-02`…`2026-11-29`; `periodeVan(p,'2026-01-25') === 1`, `'2026-01-26'` → 2, `'2025-12-28'` → null, na einde periode 26 → null. Codes: twee werkdomeinen → `000996.1`, `000996.2`; activiteit onder `000996.1` → `000996.1.1`; element verwijderen en opnieuw toevoegen geeft `000996.3`, niet `.2`; nieuw element onder het eerste werkdomein staat in `p.elementen` vóór het tweede werkdomein. `korteCode` zoals hierboven.
- [ ] Implementeren, tests groen, commit `feat: model, periodes en vaste codes`.

### Task 3: Import VBG-werkboek

**Files:** Create `src/import/werkboek.js`, `tests/werkboek.test.js`

**Interfaces:**
- Consumes: `createProject`, `serialToIso`.
- Produces: `importWerkboek(XLSX, data: ArrayBuffer|Uint8Array, {projectnummer: string}): {project, rapport:{waarschuwingen:string[]}}`.
- Werkboek-indeling (rijen 1-gebaseerd):
  - *0.Projectinformatie*: B5 naam, B6 omschrijving, B7 versie, B8 versiedatum, B9 startdatum, B13 periodelengte, B14 peilperiode; fasen rij 21–27 (A code, B naam, C start, D eind); functies rij 32–46 (A id, B naam, C tarief).
  - *1.Begroting - Activiteit*: rij 9–600, A code `C.x…`, B `Lv.1`…`Lv.4`, C naam, D fase, E vakgebied, F specialisme, G werkpakket, H uren, I–W fracties Functie 01–15, X specifiek budget, AB toelichting. `Lv.n` → niveau n+1, `C.` → projectnummer; tellers = laatste getal van de code.
  - *Voortgang - Invoer*: rij 7+, A code, D–G startGepland, eindGepland, startWerkelijk, eindVerwacht, H–AG % P1–P26 (alleen niet-lege cellen), AH bevinding, AI maatregel, AJ toelichting, AK eigenaar.
  - *Voortgang - Registratie*: rij 5+, A–P naar urenregel-velden (zie Task 5 `UrenRegel`).
  - *Facturatie*: rij 5+, A ontvangstbon, B werkorder, C factuurdatum, D omschrijving, E code, F gefactureerd, G AFAS, H afboeking (`Ja` → true), I opmerking; `teControleren = /^Controleren:/.test(opmerking)`.
  - *Wijzigingen*: rij 5+, A nr, B datum, C code, E omschrijving, F soort, G status, H bedrag, I opmerking.
  - Codes op voortgang, facturen en wijzigingen worden omgezet naar volledige codes; voortgang wordt opgeslagen onder `activiteitId`.
  - Na de import: `sluitImportPeriodes` (Task 7) wordt door de aanroeper gedaan, niet hier.
- [ ] Tests: 1 project + 3 werkdomeinen + 10 werkpakketten + 20 activiteiten in `elementen`; 123 begrotingsregels; `elementByCode(p,'000996.1.2.2').afasActiviteit === 'Werkpakket 3'` en fase `DO`; `meta.startdatum === '2025-12-29'`, `peilperiode === 12`; 1033 urenregels; facturen met precies 1 `teControleren`; 8 wijzigingen, alle `Pijplijn`; voortgang van `000996.1.1.1` heeft `procent[1] === 0.75` en geen sleutel 13.
- [ ] Implementeren, tests groen, commit `feat: import VBG-werkboek`.

### Task 4: Begroting en ontwerpbudget

**Files:** Create `src/core/begroting.js`, `tests/begroting.test.js`

**Interfaces:**
- `regelBudget(p, regel): number`, `regelNettoUren(p, regel): number` (ontwerp §7.2).
- `begrotingPerElement(p): Map<id, {budget, nettoUren, nettoFte}>` – voor elk element (niveau 1–4) de som van zijn begrotingsregels/kinderen.
- `ontwerpbudget(p): {fase, werkdomein, vakgebied, specialisme}`, elk een array `{code, naam, budget, nettoUren, aandeel}` met volledige lijsten (ontwerp §7.2: fase = fase van de activiteit; vakgebied/specialisme = van de regel).
- `fasenRegels(p): {[fase]: aantal}` – activiteiten plus begrotingsregels per fase.
- [ ] Tests tegen fixture: projecttotaal budget 390787.25, netto uren 2729.135; `ontwerpbudget.vakgebied` Betonwerk 136876.9, Management/Coördinatie 77468.8, Funderingswerk 45646; som vakgebied 276866.1; elk fase-, werkdomein-, specialismebedrag = fixture `ontwerpbudget`; `fasenRegels` = fixture `fasenRegels`.
- [ ] Implementeren, tests groen, commit `feat: begroting en ontwerpbudget`.

### Task 5: Urenregels koppelen en AFAS-import

**Files:** Create `src/core/uren.js`, `src/import/afas.js`, `tests/uren.test.js`

**Interfaces:**
- `UrenRegel = {datum, week, naam, fase, werkpakket, code, omschrijving, srt, urensoort, uren, verkoopprijs, verkoopBV, geacc, gereed, soortUren, toelichting}` (ruwe AFAS-velden, getallen als number).
- `afas.js`: `parseAfasRijen(rijen: any[][]): {regels: UrenRegel[], waarschuwingen}` (kopregel herkennen op kolomnaam, anders positie A–P; datum Excel-serienummer of `parseNlDatum`; getallen met komma), `leesAfasBestand(XLSX, data, bestandsnaam)` (xlsx of csv met `;`/`,`, gebruikt `rowsFromCsv`-logica uit Planningsapp `src/import/wbs.js`, gekopieerd).
- `uren.js`: `urenSleutels(regels): string[]` (ontwerp §10.2, volgnummer `#2` bij gelijke regels), `gekoppeldeUren(p): GekoppeldeRegel[]` = `UrenRegel` + `{sleutel, activiteitId|null, periode|null, teltMee:boolean, soort}` (`soort` = aanvulling ?? regel.soortUren ?? `'Onbekend'`; koppeling op `afasActiviteit` hoofdletterongevoelig, getrimd, eerste activiteit in documentvolgorde), `vervangUren(p, regels, bestandsnaam, datum)`, `zetAanvulling(p, sleutel, {soortUren, toelichting})`.
- [ ] Tests: VBG – 2 regels zonder activiteit met samen 1036.75 Verkoop BV; 0 buiten periodetabel; regels van `Werkpakket 18` gaan naar `000996.2.2.1`. CSV-regel `05-01-2026;2;Lars De Vries;DO;Werkpakket 3;01;Directe uren;1;Normale uren;8,5;101;858,5;1;1;Regulier;` → datum `2026-01-05`, uren 8.5, verkoopBV 858.5. Aanvulling op regel X blijft na `vervangUren` met dezelfde regels plus één gewijzigde andere regel; twee identieke regels krijgen verschillende sleutels.
- [ ] Implementeren, tests groen, commit `feat: urenregels koppelen en AFAS-import`.

### Task 6: Voortgang per activiteit en per selectie

**Files:** Create `src/core/voortgang.js`, `tests/voortgang.test.js`

**Interfaces:**
- `berekenStand(p, nr = p.meta.peilperiode): Stand` met `Stand = {nr, peildatum, activiteiten: {[id]: Grootheden}, elementen: {[id]: Grootheden}}`; `elementen` bevat subtotalen voor niveau 1–3 (gewogen, ontwerp §7.3).
- `Grootheden = {bac, procent, procentVorige, procentGepland, ac, acVorige, acDeze, pv, ev, etc, eac2, correctie, pew, deltaEinde, wijzigingen, gecorrigeerd, deltaGecorrigeerd, gefactureerd, deltaFacturatie, cpi, spi, tcpi, eac1, eac3, soort:{Regulier, Issue, 'Wijziging intern', 'Wijziging extern', Onbekend}, status}`. Voor subtotalen: `procent = ev/bac`, `procentVorige = Σ(bac·procentVorige)/Σbac`, `procentGepland = pv/bac`, `status` weggelaten.
- `optellen(lijst: Grootheden[]): Grootheden` (export, gebruikt door dashboard-selecties).
- `procentTot(p, activiteitId, nr): number|null` (doorvullen).
- Regels exact volgens ontwerp §7.3 en werkboekkolommen (status: Afgerond als % ≥ 1; correctie zonder periodefilter; wijzigingen status ≠ Afgewezen; PV met kalenderdagen en 0 bij ontbrekende of omgekeerde datums).
- [ ] Test: voor elk van de 20 activiteiten en elke sleutel uit fixture `activiteiten` → `bijna` (soort uren via `soort[...]`, `null` voor lege fixturewaarden) en `status` gelijk; projectelement (niveau 1) gelijk aan fixture `totaal` (incl. cpi 0.7995, tcpi 14.5717, pew 454737.4935).
- [ ] Test: activiteit met `startGepland '2026-05-01'`, `eindGepland '2026-04-01'` → pv 0, spi null; activiteit met BAC 0 en geen uren → cpi, spi, tcpi null, status `Niet gestart`.
- [ ] Implementeren, tests groen, commit `feat: voortgangsberekening per activiteit en selectie`.

### Task 7: Periodes afsluiten, heropenen, historie

**Files:** Create `src/core/periodes.js`, `tests/periodes.test.js`

**Interfaces:**
- `sluitPeriode(p, {door, datum}): Periodestand` – alleen `p.meta.peilperiode`, alleen als alle eerdere gesloten zijn, anders `PeriodeError` met Nederlandse tekst. Slaat `berekenStand(p, nr)` op als `{nr, peildatum, afgeslotenOp, door, bron:'app', activiteiten, elementen, heropeningen:[]}`.
- `sluitImportPeriodes(p, {datum}): void` – sluit 1 t/m peilperiode−1 met `bron:'import'`, `door:'overgenomen uit werkboek'`.
- `heropenPeriode(p, {door, datum, reden})` – alleen de laatst afgesloten; lege reden → `PeriodeError('Geef een reden op voor het heropenen.')`; verwijdert de stand en bewaart de heropening in `p.meta.heropeningen`.
- `standVoor(p, nr): {stand, bevroren:boolean}` – bevroren stand of `berekenStand`.
- `historie(p): {nr, peildatum, pv, ev|null, ac|null, gefactureerd|null, cpi|null, spi|null, bevroren}[]` voor alle periodes; na de peilperiode alleen `pv` (rest null).
- `afwijkingen(p): {nr, activiteitId, veld, bevroren, actueel}[]` – velden bac, ac, ev, pv, gefactureerd, pew; tolerantie 0,005.
- [ ] Tests: VBG na `sluitImportPeriodes` → 11 standen; `historie` periode 1–12 gelijk aan fixture `historie` (bijna); periode 13 heeft pv en `ev === null`; `sluitPeriode` met peilperiode 12 werkt, daarna nog eens → fout; heropenen zonder reden → fout; afwijkingen leeg direct na import, en ≥ 1 na het verhogen van `verkoopBV` van een meetellende urenregel in periode 3.
- [ ] Implementeren, tests groen, commit `feat: periodes afsluiten en historie`.

### Task 8: Controles

**Files:** Create `src/core/controles.js`, `tests/controles.test.js`

**Interfaces:**
- `berekenControles(p): Controle[]`, `Controle = {nr, titel, aantal, bedrag?, status:'OK'|'Actie', waar:string, items:{activiteitId?, sleutel?, factuurId?, wijzigingId?, tekst}[]}`, nummering en titels volgens ontwerp §9 (1–14).
- `meldingenActiviteit(p, stand, activiteitId): string[]` – vijf regels en volgorde exact als ontwerp §9.1.
- [ ] Tests VBG (peilperiode 12, na import): nr 1 aantal 17 en meldingen per activiteit gelijk aan fixture `meldingen`; nr 2: 6; nr 3: 1; nr 4: 2 met bedrag 1036.75; nr 5: 0; nr 8: 1; nr 9: 1 (te controleren, 0 ongeldige codes); nr 10: 0; nr 11: 8; nr 12: 0; nr 14: 33.
- [ ] Implementeren, tests groen, commit `feat: controles`.

### Task 9: Bonverzoek, scopebestand en opslag

**Files:** Create `src/core/bonverzoek.js`, `src/core/scope.js`, `src/core/storage.js`, `tests/bonverzoek.test.js`, `tests/scope.test.js`, `tests/storage.test.js`, `voorbeelden/vbg-gemalen.scope.json`

**Interfaces:**
- `bonverzoek(p, nr, afasActiviteit?): {kop:{project, projectnummer, opdrachtgever, periode, start, einde}, activiteiten:{activiteitId, code, naam, afasActiviteit, uren:{[soort]:n}, kosten:{[soort]:n}, totaalUren, totaalKosten}[], specificatie: GekoppeldeRegel[]}` – telt mee én periode = nr én gekoppeld; specificatie gesorteerd op code, soort (volgorde SOORT_UREN, Onbekend laatst), datum.
- `exporteerScope(p, datum): ScopeBestand` (ontwerp §5.3), `importeerScope(p, scope): {toegevoegd, bijgewerkt, verdwenen:string[]}` (koppelt op id, dan code; werkt naam, fase, afasActiviteit bij; verwijdert niets), `nieuwProjectUitScope(scope): Project`.
- `serializeProject(p): string`, `parseProject(text): Project` met `ProjectFileError` (teksten: 'Dit is geen begrotingsbestand.', 'Dit bestand is gemaakt met een nieuwere versie van de begrotingsapp.', 'Dit bestand is beschadigd: …'), controles op verplichte lijsten, unieke ids, geldige ISO-datums, niveaus 1–4 en ouder-verwijzingen.
- [ ] Tests: bonverzoek P11 → 74 specificatieregels, Σuren 319.75, Σkosten 33674.375; export → import in een leeg project uit dezelfde scope geeft dezelfde 34 elementen met dezelfde codes en ids; import met een hernoemde activiteit → `bijgewerkt 1`; scope zonder een activiteit → `verdwenen` bevat die code en het element blijft bestaan. Opslag: `parseProject(serializeProject(vbg))` deep-equal; `parseProject('{}')` en `schemaVersion: 2` → `ProjectFileError` met de teksten hierboven.
- [ ] `voorbeelden/vbg-gemalen.scope.json` genereren via een klein script `tools/maak-voorbeelden.mjs`.
- [ ] Implementeren, alle tests groen (`npm test`), commit `feat: bonverzoek, scopebestand en opslag`.
