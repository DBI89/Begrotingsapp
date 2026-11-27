# Begrotingsapp fase 2 – App-schil, opslag en invoerschermen: implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Een werkende app in één HTML-bestand waarmee de ontwerpleider een project aanmaakt of het VBG-werkboek importeert, het projectbestand opent en opslaat, en scope, begroting, uren, voortgang, facturatie en wijzigingen invoert; met peilperiode kiezen en periode afsluiten/heropenen in de balk.

**Architecture:** Vanilla JS zoals de Planningsapp: `src/app` muteert een centrale store (`mutate`, undo/redo) en tekent views opnieuw; rekenen gebeurt alleen in `src/core` (fase 1). Eén generieke bewerkbare tabel (`tabel.js`) met kolomdefinities wordt door alle invoerschermen gebruikt. Invoer en weergave van getallen, procenten en datums zitten in een pure module (`invoer.js`) die in Node getest wordt. `build.mjs` bundelt met esbuild tot `dist/begrotingsapp.html`.

**Tech Stack:** Node 22, esbuild 0.28.x, SheetJS 0.18.5 (meegebundeld), `node:test`, Playwright (voorgeïnstalleerd, `require('playwright')`) voor e2e.

**Spec:** `docs/superpowers/specs/2026-11-27-begrotingsapp-design.md` §4.1 (opzet), §5.4 (scope), §7.4 (planningskoppeling), §7.5 (afsluiten), §8.1–8.5 en 8.8 (schermen), §10 (import). Fase 3 (Overzicht, Dashboard, PDF, Ontwerpbudget, Controles) krijgt een eigen plan; in fase 2 staan die tabbladen er als lege tab met de tekst "Volgt in fase 3".

## Global Constraints

- Alle Global Constraints van fase 1 blijven gelden.
- UI-tekst Nederlands. Getallen in nl-NL notatie (`1.234,56`), bedragen als `€ 1.235` in tabellen (hele euro's), invoervelden accepteren `1234,5`, `1.234,5` en `1234.5`.
- Percentages worden als `75%` getoond en als 0–1 opgeslagen; invoer `75`, `75%` of `0,75` → 0,75.
- Datums tonen als `dd-mm-jjjj`; invoer via `parseDateInput` (gekopieerd uit Planningsapp `ui.js`).
- Huisstijl: tokens en opbouw uit Planningsapp `src/app/styles.css` (balk met verloop, tabs, knoppen, dialog, toast, licht/donker).
- Projectbestand `<naam>.begroting.json`; opslaan via File System Access API met automatisch opslaan na 1 s, reservekopie in `localStorage` (`begrotingsapp:backup`), naam in `begrotingsapp:user`, lock zoals Planningsapp (12 uur).
- Alleen-lezen (lock van een ander, of scopebron gekoppeld voor niveau 1–4) blokkeert bewerken met een duidelijke melding.
- Afgesloten periodes: de %-kolom van die periode is niet te bewerken.

## Review Focus

1. **Plakken uit Excel (meerdere cellen, tab-gescheiden, Nederlandse getallen)** in de begroting en de voortgang – vult het blok vanaf de geselecteerde cel, slaat niet-bewerkbare cellen over, één undo-stap. Test in Task 3 (e2e plakken) en Task 1 (`parseGetal('1.234,5')`).
2. **Werkboek importeren terwijl er al een project open is** – vraagt bevestiging; na import zijn periodes 1 t/m p−1 afgesloten en is het project niet aan een bestand gekoppeld. Test in Task 2 e2e.
3. **Ongeldige invoer (tekst in een getalkolom, 31-02-2026 als datum)** – waarde blijft ongewijzigd en er verschijnt een melding; geen exception. Test in Task 1 (parsers geven `undefined`) en Task 3 (e2e).
4. **Grote urenlijst (1.033 regels) en snel tekenen** – een mutatie plus hertekenen van het actieve tabblad blijft onder 400 ms. Test in Task 7 e2e.
5. **Peilperiode wisselen naar een afgesloten periode** – de balk toont "afgesloten", knop Heropenen in plaats van Afsluiten. Test in Task 2 e2e.

---

## Bestandsstructuur

```
src/app/index.html, styles.css, main.js
src/app/ui.js           h, toast, dialog, confirmDialog, promptDialog, whenVisible, fmtDate, parseDateInput (kopie Planningsapp)
src/app/invoer.js       parseGetal, parseProcent, fmtGetal, fmtEuro, fmtProcent (puur, getest)
src/app/store.js        createStore met mutate/undo/redo en afgeleide stand (memo)
src/app/fileIO.js       nieuw/openen/opslaan/backup/lock (aangepast uit Planningsapp)
src/app/balk.js         projectnaam, peilperiode, afsluiten/heropenen, bestandsstatus
src/app/importView.js   werkboek importeren (dialoog met projectnummer)
src/app/tabel.js        generieke bewerkbare tabel
src/app/views/project.js, scope.js, begroting.js, uren.js, voortgang.js, facturatie.js, wijzigingen.js
src/core/planning.js    planningsbestand lezen → start/eind gepland (ontwerp §7.4)
build.mjs, build-artifact.mjs
tests/invoer.test.js, tests/store.test.js, tests/planning.test.js, tests/e2e/*.test.mjs
```

### Task 1: Bouw, basis-UI en invoerhulpen

**Files:** Create `build.mjs`, `src/app/index.html`, `src/app/styles.css`, `src/app/ui.js`, `src/app/invoer.js`, `src/app/store.js`, `tests/invoer.test.js`, `tests/store.test.js`; Modify `package.json` (scripts `build`, `e2e`, `artifact`).

**Interfaces:**
- `invoer.js`: `parseGetal(s): number|null|undefined` (leeg → null, ongeldig → undefined), `parseProcent(s): number|null|undefined` (`'75'`, `'75%'`, `'0,75'` → 0.75; `'1'` → 0.01 alleen met `%`… regel: waarde > 1 of met `%` is procent, anders fractie), `fmtGetal(n, dec=0)`, `fmtEuro(n)` (`€ 1.235`, `−€ 6.449`, null → `''`), `fmtProcent(n)` (`75%`, null → `''`), `fmtKpi(n)` (`0,80`, null → `–`).
- `store.js`: `createStore(project)` → `{get, set(p), mutate(label, fn), undo, redo, canUndo, canRedo, subscribe, isReadOnly, setReadOnly, stand()}`; `stand()` = `berekenStand(p, p.meta.peilperiode)` gememoriseerd tot de volgende mutatie; `mutate` herstelt bij een exception en gooit die door.
- [ ] Tests invoer: `parseGetal('1.234,5') === 1234.5`, `parseGetal('1234.5') === 1234.5`, `parseGetal('') === null`, `parseGetal('abc') === undefined`; `parseProcent('75') === 0.75`, `parseProcent('75%') === 0.75`, `parseProcent('0,75') === 0.75`, `parseProcent('120')` = 1.2, `parseProcent('x') === undefined`; `fmtEuro(-6449.35) === '−€ 6.449'`, `fmtProcent(0.7879) === '79%'`, `fmtKpi(null) === '–'`, `fmtKpi(0.7995) === '0,80'`.
- [ ] Tests store: mutatie + undo + redo; mutatie die gooit laat het project ongewijzigd; `stand()` geeft hetzelfde object tot de volgende mutatie.
- [ ] `npm run build` maakt `dist/begrotingsapp.html`; commit `feat: bouw, basis-UI en invoerhulpen`.

### Task 2: App-schil, bestanden en werkboekimport

**Files:** Create `src/app/main.js`, `src/app/fileIO.js`, `src/app/balk.js`, `src/app/importView.js`, `tests/e2e/schil.test.mjs`; Modify `src/core/storage.js` (+ `lockStatus`, `takeLock`, `releaseLock`).

**Interfaces:**
- Tabbladen in volgorde: Project · Scope · Begroting · Uren (AFAS) · Voortgang invoeren · Facturatie · Wijzigingen · Overzicht · Dashboard · Ontwerpbudget · Controles (laatste vier: "Volgt in fase 3").
- Knoppen: Nieuw (dialoog projectnummer, naam, startdatum – alle drie verplicht), Openen, Opslaan, Importeren (keuze: "VBG-werkboek (.xlsx)" of "Scopebestand (.scope.json)").
- Balk: projectnaam + `projectnummer`, keuze peilperiode (`Periode 12 · t/m 29-11-2026`), label `afgesloten`/`open`, knop "Periode afsluiten…" (bevestiging) of "Heropenen…" (reden verplicht), bestandsstatus.
- Werkboekimport: dialoog met projectnummer (verplicht, tekst), dan `importWerkboek` + `sluitImportPeriodes`, rapport met aantallen en waarschuwingen ("Import gereed"), project niet gekoppeld aan een bestand.
- `window.__begrotingsapp = { store }` voor tests.
- [ ] e2e: nieuw project via dialoog → balk toont naam en projectnummer; VBG-werkboek importeren (projectnummer 000996) → "Import gereed", peilperiode 12, label `open`; peilperiode op 11 zetten → label `afgesloten` en knop Heropenen; Periode 12 afsluiten via de knop → label `afgesloten`; Ctrl+Z na afsluiten herstelt `open`; geen console-fouten.
- [ ] Commit `feat: app-schil, bestanden en werkboekimport`.

### Task 3: Generieke bewerkbare tabel

**Files:** Create `src/app/tabel.js`, `tests/e2e/tabel.test.mjs` (gebruikt het tabblad Project › Functies)

**Interfaces:**
- `mountTabel(container, { kolommen, rijen: () => Rij[], onWijzig(rij, kolom, waarde), onPlak?(cellen), rijKlasse?(rij), leeg?: string }) → { teken(), selectie(): {rij, kolom} }`.
- `Kolom = { key, label, titel?, breedte?, soort: 'tekst'|'getal'|'euro'|'procent'|'datum'|'keuze'|'berekend', keuzes?: string[]|() => string[], waarde(rij), bewerkbaar?(rij): boolean, klasse?(rij) }`.
- Gedrag: klikken selecteert; typen of Enter/F2 start bewerken; Enter bevestigt en gaat omlaag; Tab/Shift+Tab gaat naar rechts/links; Escape annuleert; pijltjes verplaatsen; Delete maakt een bewerkbare cel leeg; Ctrl+V plakt een tab-gescheiden blok vanaf de selectie (niet-bewerkbare cellen overgeslagen) in één `store.mutate`; ongeldige invoer → toast "Ongeldige waarde: …" en cel blijft ongewijzigd. Eerste twee kolommen blijven staan bij horizontaal scrollen.
- [ ] e2e (Project › Functies na werkboekimport): tarief Functie 14 typen `99,5` → opgeslagen 99.5; tekst `abc` in tarief → melding en waarde ongewijzigd; plakken `100\t\n110` vanaf tarief Functie 01 → twee tarieven gewijzigd en één undo herstelt beide.
- [ ] Commit `feat: bewerkbare tabel met toetsenbord en plakken`.

### Task 4: Project en planningskoppeling

**Files:** Create `src/app/views/project.js`, `src/core/planning.js`, `tests/planning.test.js`

**Interfaces:**
- `planning.js`: `leesPlanning(p, planningJson: object, { bestandsnaam, datum }): { gekoppeld: number, nietGevonden: string[] }` – voor elke activiteit (niveau 4) waarvan een Planningsapp-activiteit `level === 4` dezelfde `wbsCode` heeft: `startGepland`/`eindGepland` uit `baselines[baselines.length-1].entries[id].start/end`; zet `p.planningBron = { bestandsnaam, baselineNr, gelezenOp, datums: {code: {start, eind}} }`; zonder baseline → `PlanningError('Het planningsbestand heeft nog geen baseline.')`. `ontkoppelPlanning(p)` zet `planningBron = null` (datums blijven staan). `planningDatum(p, activiteit)` → `{start, eind}|null` uit de bron.
- Scherm Project: gegevens (naam, omschrijving, opdrachtgever, contractvorm keuze `regie`/`vaste prijs`, startdatum, periodelengte, aantal periodes, versie), periodetabel (alleen-lezen), fasen (handmatige start/eind + afgeleid uit planning: vroegste start/laatste eind van activiteiten met die fase), functies met tarieven, koppelingen (planningsbestand koppelen/bijwerken/ontkoppelen; scopebestand status).
- Projectnummer en startdatum niet wijzigbaar zodra er periodes zijn afgesloten (melding).
- [ ] Tests `leesPlanning`: planning met twee niveau-4 activiteiten met `wbsCode` `000996.1.1.1` en een onbekende code en baseline-entries → `gekoppeld 1`, `nietGevonden` bevat de onbekende, start/eind overgenomen; zonder baseline → fout.
- [ ] Commit `feat: projectscherm en planningskoppeling`.

### Task 5: Scope

**Files:** Create `src/app/views/scope.js`, `tests/e2e/scope.test.mjs`

- Boom niveau 1–4: korte code, naam (inspringing per niveau), fase (keuze, alleen niveau 4), AFAS-activiteit (alleen niveau 4). Knoppen "+ Werkdomein", "+ Werkpakket", "+ Activiteit" (onder de geselecteerde of de bovenliggende van de selectie, via `addElement`), "Verwijderen" (bevestiging; noemt aantal begrotingsregels, uren en voortgang die eraan hangen; via `removeElement`), "Scope exporteren" (download `<projectnummer>.scope.json`), "Scope bijwerken uit bestand…" (`importeerScope`, rapport). Met `scopeBron` gekoppeld: alles alleen-lezen met banner "Scope komt uit <bestand>".
- [ ] e2e: na werkboekimport "+ Activiteit" onder `1.2` geeft code `1.2.4`; naam typen; verwijderen met bevestiging; export levert een download met `format: "scope"`.
- [ ] Commit `feat: scopescherm`.

### Task 6: Begroting

**Files:** Create `src/app/views/begroting.js`, `tests/e2e/begroting.test.mjs`

- Boom niveau 1–5: code, naam, fase, vakgebied (keuze VAKGEBIEDEN), specialisme (keuze SPECIALISMEN), uren, 15 functiekolommen (kop: functie-id, titel = naam en tarief; alleen functies met naam óf tarief > 0 zichtbaar, schakelaar "alle functies"), specifiek budget, netto uren, FTE, budget, toelichting. Niveau 1–4: berekende subtotalen, vet. Knoppen "+ Begrotingsregel" (onder geselecteerde activiteit of naast geselecteerde regel), "Verwijderen". Kop: totaal budget en netto uren.
- [ ] e2e: na werkboekimport toont de projectregel `€ 390.787`; uren van regel `1.2.1.1` op 200 → budget van die regel `€ 23.020` en projecttotaal stijgt met `€ 11.510`; plakken van `2\t1` in de uren- en eerste functiekolom van een nieuwe regel werkt.
- [ ] Commit `feat: begrotingsscherm`.

### Task 7: Uren (AFAS)

**Files:** Create `src/app/views/uren.js`, `tests/e2e/uren.test.mjs`

- Knop "AFAS-export inlezen…" (csv/xlsx) → `leesAfasBestand` → `vervangUren` → rapport (regels, gekoppeld, niet gekoppeld met bedrag, buiten periodetabel, telt niet mee, waarschuwingen). Filters: Alle · Niet gekoppeld · Buiten periodetabel · Telt niet mee · Zonder soort · per periode. Tabel: datum, naam, AFAS-activiteit, activiteit (korte code + naam), periode, uren, verkoop BV, telt mee, soort uren (keuze, via `zetAanvulling`), toelichting (bewerkbaar). Kop met aantallen.
- [ ] e2e: na werkboekimport 1.033 regels; filter "Niet gekoppeld" → 2; soort van een regel op Issue zetten → blijft na het inlezen van een CSV met dezelfde regel (zonder soort); `mutate` + hertekenen < 400 ms.
- [ ] Commit `feat: urenscherm met AFAS-import`.

### Task 8: Voortgang invoeren

**Files:** Create `src/app/views/voortgang.js`, `tests/e2e/voortgang.test.mjs`

- Rij per activiteit, gegroepeerd per werkpakket (groepsregel alleen-lezen). Kolommen: code, activiteit, fase, start gepland, eind gepland, werkelijke start, verwacht einde, P1…P(aantalPeriodes) (% gereed; doorgevuld = grijs cursief; peilperiode gemarkeerd; afgesloten periode niet bewerkbaar), bevinding, maatregel, toelichting, eigenaar. Datums uit een gekoppeld planningsbestand niet bewerkbaar (markering). Waarschuwing (toast, geen blokkade) bij > 100% of daling t.o.v. de vorige ingevulde periode. Weergave start bij de peilperiode (horizontaal gescrold).
- [ ] e2e: na werkboekimport P12 van `1.3.3` op `90` → status in `store.stand()` blijft In productie en EV stijgt; P11 is niet bewerkbaar (afgesloten); `120` geeft een waarschuwing maar wordt opgeslagen.
- [ ] Commit `feat: voortgang invoeren`.

### Task 9: Facturatie en wijzigingen

**Files:** Create `src/app/views/facturatie.js`, `src/app/views/wijzigingen.js`, `tests/e2e/registers.test.mjs`

- Facturatie: ontvangstbon, werkorder, factuurdatum, omschrijving, activiteit (keuze: korte code + naam), gefactureerd, AFAS, afboeking als correctie (keuze Ja/Nee), opmerking, te controleren (keuze), afgeleid: periode, verschil met AFAS. "+ Factuur", "Verwijderen".
- Wijzigingen: nr (automatisch `W-xxx` volgend), datum, activiteit, omschrijving, soort (intern/extern), status (Pijplijn/Goedgekeurd/Afgewezen), bedrag, opmerking. "+ Wijziging", "Verwijderen".
- [ ] e2e: nieuwe wijziging krijgt `W-009`; status van `W-005` op Afgewezen → gecorrigeerd budget projecttotaal daalt met 27.023,25 (via `store.stand()`); nieuwe factuur met afboeking Ja en verschil −100 → PEW projecttotaal daalt met 100.
- [ ] Commit `feat: facturatie en wijzigingenregister`.

### Task 10: Proefversie

**Files:** Create `build-artifact.mjs`; Modify `package.json`, `src/app/fileIO.js` (voorbeeld laden via http)

- `npm run artifact` maakt `dist-artifact/begrotingsapp.html` (pagina zonder eigen html/head/body, zoals Planningsapp) en `dist-artifact/voorbeeld.begroting.json` (uit `voorbeelden/`). Bij openen via http zonder project: voorbeeld laden met toast.
- [ ] Rooktest: `dist-artifact` via een lokale http-server in Playwright → voorbeeld geladen, Begroting toont `€ 390.787`.
- [ ] Commit `feat: proefversie met VBG-voorbeeld`.
