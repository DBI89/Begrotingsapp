# Begrotingsapp fase 3 – Overzicht, dashboard, PDF, ontwerpbudget, controles: implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** De vier lege tabbladen vullen (Overzicht, Dashboard, Ontwerpbudget, Controles), een afdrukbare PDF-rapportage per periode voor het management, en de voorspelde voortgang uit de planning (ontwerp §7.4a).

**Architecture:** Rekenwerk in pure modules (`src/core/dashboard.js`, uitbreiding `planning.js`, controle 15), getest in Node. Schermen in `src/app/views/` lezen `store.stand()` of `standVoor()` (bevroren stand voor afgesloten periodes). Grafieken als inline SVG zonder bibliotheek, kleuren uit de huisstijltokens. De PDF is een afdrukweergave (`@page A4 landscape`) via de browser, zoals de deltachart-PDF van de Planningsapp.

**Tech Stack:** zoals fase 2.

**Spec:** `docs/superpowers/specs/2026-11-27-begrotingsapp-design.md` §7.4a, §8.6, §8.7, §8.9, §8.10, §8.11, §9; schetsen https://claude.ai/artifact/ABQgbPtmpcsZv8ot8vfarr (variant B, dashboard).

## Global Constraints

- Alles uit fase 1 en 2 blijft gelden (gewogen totalen, ontbrekende KPI = "–", peildatum = einde peilperiode, Nederlands).
- Afgesloten peilperiode: overzicht, dashboard en PDF tonen de **bevroren** stand met label "afgesloten"; open peilperiode: herberekend, PDF met "CONCEPT" op elke pagina.
- Normkleuren CPI/SPI: rood < 0,90, oranje 0,90–0,95, groen ≥ 0,95; TCPI > 1,10 = "niet haalbaar".
- Grafiek: PV leisteen, EV mint, AC rood, gefactureerd blauw, budget stippellijn; na de peilperiode alleen PV; afgesloten periodes doorgetrokken, herberekende gestippeld.

## Review Focus

1. **Afgesloten peilperiode na een AFAS-correctie** – overzicht en PDF tonen de bevroren stand, niet de herberekening. Test in Task 2.
2. **Werkpakket zonder kosten of zonder planning in het dashboard** – geen deling door nul, meters tonen "–". Test in Task 1 (`selectieStand`) en Task 3.
3. **Planning zonder voortgangsrondes of ronde na de peildatum** – voorspelde voortgang leeg, geen melding. Test in Task 6.
4. **Doorklikken vanuit Controles naar een regel die niet in het huidige filter staat** (bijv. Uren-filter) – filter springt op "Alle" en de regel wordt geselecteerd. Test in Task 5.
5. **PDF in een ingesloten pagina** – `window.print` ontbreekt of is geblokkeerd: melding, geen exception. Test in Task 4.

---

### Task 1: Dashboardberekening

**Files:** Create `src/core/dashboard.js`, `tests/dashboard.test.js`

**Interfaces:**
- `selectieStand(p, stand, elementId): Grootheden` – `stand.elementen[elementId]` of `stand.activiteiten[elementId]`.
- `topOverschrijdingen(p, stand, elementId, n = 5): {activiteitId, code, naam, deltaEinde}[]` – activiteiten onder het element met `deltaEinde < 0`, oplopend.
- `onderdelen(p, stand, elementId): {id, code, naam, g}[]` – directe kinderen (werkdomeinen onder project, werkpakketten onder werkdomein); voor "werkpakketten naast elkaar": bij het project alle werkpakketten.
- `normKleur(kpi, soort: 'cpi'|'spi'|'tcpi'): 'rood'|'oranje'|'groen'|null`.
- [ ] Tests: VBG project top 5 = `1.4.2` (−20.901), `1.1.1` (−15.550), `1.2.3` (−8.674), `1.3.1` (−8.534), `1.4.1` (−6.449); `onderdelen` project geeft 10 werkpakketten, Ridderveld (`000996.1.4`) BAC 83.535,6, CPI ≈ 0,61; `normKleur(0.8,'cpi')='rood'`, `0.92 → 'oranje'`, `0.95 → 'groen'`, `null → null`, `tcpi 14.6 → 'rood'`, `tcpi 1.05 → 'groen'`.

### Task 2: Overzicht per activiteit (variant B)

**Files:** Create `src/app/views/overzicht.js`, `tests/e2e/overzicht.test.mjs`; Modify `src/app/index.html`.
- Leest `standVoor(p, peilperiode)`; kop toont "Peilperiode n · afgesloten/herberekend".
- Kolommen: code, activiteit (+fase), status (pil), % gereed, BAC, AC, EV, PEW, delta, CPI, SPI, controle (aantal meldingen). Rijen: project (bovenaan), werkdomein, werkpakket (subtotalen, in-/uitklapbaar, knop "Alleen werkpakketten"), activiteit (klik = uitklappen met alle overige grootheden uit ontwerp §8.6, kosten per soort, bevinding en maatregel).
- [ ] e2e: projectregel PEW `€ 454.737`, CPI `0,80` rood; `1.4.2` uitklappen toont correctie `−€ 10.240`; "Alleen werkpakketten" → 1 + 3 + 10 regels; peilperiode 11 (afgesloten) toont label afgesloten en na een gewijzigde urenregel in periode 3 nog steeds de bevroren AC van periode 11.

### Task 3: Dashboard

**Files:** Create `src/app/views/dashboard.js`, `src/app/grafiek.js` (SVG: `sCurve`, `kpiLijn`, `meter`, `balken`), `tests/e2e/dashboard.test.mjs`
- Keuze bovenaan: Hele project / werkdomeinen / werkpakketten (select met inspringing). Kerncijfers (BAC + wijzigingen, AC % van BAC, EV % gereed, PEW + delta, gefactureerd + delta), S-curve (historie voor het element), CPI/SPI-verloop, meters CPI/SPI + TCPI met uitleg, top 5, kosten naar soort uren, tabel "werkpakketten naast elkaar" (bij project/werkdomein; klik = kies dat werkpakket).
- `historie(p, elementId)` uit fase 1 voor de reeksen.
- [ ] e2e: project: kerncijfer PEW `€ 454.737`; S-curve heeft 4 reeksen en 12 EV-punten; klik op Ridderveld in de tabel → kop "Ontwerpen Gemaal Ridderveld de Bijlen", BAC `€ 83.536`; werkpakket zonder kosten (`2.3`) → CPI-meter "–", geen fouten.

### Task 4: PDF-rapportage

**Files:** Create `src/app/rapport.js`, `tests/e2e/rapport.test.mjs`; Modify `src/app/styles.css` (print-CSS), `index.html` (knop "Rapportage (PDF)…" in de balk).
- Dialoog: welke werkpakketten krijgen een eigen pagina (standaard geen). Afdrukweergave A4 liggend: pagina 1 kop + dashboard project; per gekozen werkpakket een pagina dashboard; daarna overzicht (sturingskolommen, alle niveaus), bevindingen en maatregelen, samenvatting open controles. "CONCEPT" op elke pagina als de peilperiode open is. `window.print()`; ontbreekt of faalt dat → toast met uitleg.
- [ ] e2e: knop → `#print-area .print-page` ≥ 3 pagina's; open peilperiode → elke pagina bevat "CONCEPT"; na periode 12 afsluiten geen "CONCEPT"; `window.print` vervangen door een stub die gooit → toast, geen pageerror.

### Task 5: Ontwerpbudget en controlepaneel met doorklik

**Files:** Create `src/app/views/ontwerpbudget.js`, `src/app/views/controles.js`, `src/app/navigatie.js` (`gaNaar(tab, {elementId?, sleutel?, factuurId?, wijzigingId?})`), `tests/e2e/controles.test.mjs`; Modify views scope/begroting/voortgang/uren/registers (luisteren naar `gaNaar`), tab-label "Controles (n)".
- Ontwerpbudget: vier tabellen (fase, werkdomein, vakgebied, specialisme) met budget, netto uren, aandeel, totaalregel.
- Controles: lijst 1–15 met aantal/status/waar; uitklappen toont items; klik op item → juiste tabblad met de regel geselecteerd (uren: filter naar "Alle").
- [ ] e2e: ontwerpbudget vakgebied-totaal `€ 276.866`, Betonwerk `€ 136.877`; tabblad-label "Controles (…)"; controle 4 uitklappen, klik eerste item → tabblad Uren, filter "Alle", geselecteerde rij heeft datum van die urenregel; controle 1 item → Overzicht met die activiteit uitgeklapt.

### Task 6: Voorspelde voortgang uit de planning

**Files:** Modify `src/core/planning.js`, `src/core/controles.js`, `src/app/views/voortgang.js`, `src/app/views/overzicht.js`; Test `tests/planning.test.js`, `tests/controles.test.js`.
- `leesPlanning` bewaart ook `rondes: [{datum, perCode: {code: pct0tot1}}]` – per ronde per hoofdactiviteit het gewogen gemiddelde (ontwerp §7.4a).
- `voorspeldeVoortgang(p, activiteit, nr): number|null` – laatste ronde met datum ≤ peildatum(nr).
- Controle 15 "Voortgang wijkt meer dan 10 procentpunt af van de planning".
- Voortgang invoeren: kolom "% volgens planning" (alleen-lezen) na de planningsdatums; Overzicht: in de uitklap.
- [ ] Tests: planning met twee taken (duur 10 en 30 werkdagen in de baseline, pct 100 en 0) onder `000996.1.1.1`, een mijlpaal (genegeerd) en rondes op 2026-10-30 en 2026-12-15 → voorspeld P12 = 0,25 (ronde 2026-10-30), P14 gebruikt de tweede ronde; zonder rondes → null; controle 15 meldt `1.1.1` (ingevuld 100%, planning 25%).
