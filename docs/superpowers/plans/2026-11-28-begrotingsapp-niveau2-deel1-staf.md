# Begrotingsapp niveau 2 deel 1 – Staf en budgetbesteding: implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Staflijst (werkboekblad "Begroting - Staf") in de app, zodat de budgetbesteding per vakgebied en specialisme op basis van de medewerker (functie, vakgebied, specialisme) wordt berekend; tab hernoemd tot Budgetbesteding, na Dashboard, met werkpakketten en activiteiten.

**Besluiten gebruiker (28-11-2026):** vakgebied/specialisme op basis van functies (= medewerker in de staflijst, zoals werkboek kolommen T–W van Voortgang - Registratie); percentages issue/wijzigingen = aandeel in bestede kosten; tab "Budgetbesteding" na Dashboard; "per werkdomein" wordt "per werkpakket"; overzicht per activiteit onderaan.

**Spec:** `docs/superpowers/specs/2026-11-27-begrotingsapp-design.md` §3 (niveau 2), §16.

## Global Constraints
- Als fase 1–3. Naamkoppeling medewerker ↔ urenregel hoofdletter- en spatieongevoelig (zoals Excel MATCH). Medewerkers die niet in de staflijst staan: regel "Overig (niet in staflijst)" (werkboek verbeterpunt 15: geen controle).
- Weken: vanaf de maandag van de week van de projectstart, week n = maandag + 7(n−1); aantal weken = aantalPeriodes × periodelengte.

### Task 1: Staf in model en werkboekimport
- `p.staf: [{id, naam, rol, functieId, bedrijf, vakgebied, specialisme, inzet: {[week]: fte}}]`; `stafVoorNaam(p, naam)`; `stafPlanning(p, lid) → {tarief, uren, budget}`; `weken(p) → {nr, maandag, isoWeek}[]`.
- Import rij 14–53: B naam, C rol, D functie (naam → functieId), E bedrijf, F vakgebied, G specialisme, K… FTE per week (week 1 = kolom K).
- Tests: 13 medewerkers; Davy Bijleveld → Functie 12, 'Management/Coördinatie', 'Integraal ontwerp', inzet week 4 = 1, uren 840, budget 142.800; `stafVoorNaam(p, 'Lars De Vries')` vindt 'Lars de Vries'; week 1 maandag 2025-12-29, ISO-week 1.

### Task 2: Budgetbesteding op werkpakket, activiteit en via staf
- `ontwerpbudgetBesteed(p, nr) → {fase, werkpakket, vakgebied, specialisme, activiteit}`; vakgebied/specialisme via de medewerker per urenregel, met regel `{code: '', naam: 'Overig (niet in staflijst)'}` als er onbekende medewerkers zijn.
- Tests: Σ kostenTotaal vakgebied (incl. Overig) = AC project; Overig = som meetellende uren t/m P12 van medewerkers buiten de staflijst; 10 werkpakketten en 20 activiteiten met Σ = project.

### Task 3: Schermen
- Tab "Staf" na Ontwerpbudget: tabel naam, rol, functie (keuze), bedrijf, vakgebied (keuze), specialisme (keuze), tarief, uren, budget, weken W1… (FTE). Knoppen + Medewerker, Verwijderen.
- Tab "Budgetbesteding" (was Ontwerpbudget besteed) na Dashboard; blokken fase, werkpakket, vakgebied, specialisme, en onderaan activiteit.
- e2e: tabvolgorde; Staf 13 rijen, Davy budget € 142.800; medewerker "Toon Hollanders" toevoegen met vakgebied Betonwerk → Overig verdwijnt of daalt in Budgetbesteding; #obb-werkpakket 10 rijen, #obb-activiteit 20 rijen.
