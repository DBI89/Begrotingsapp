# Overdracht: koppeling Planningsapp ↔ Begrotingsapp (kostenvoortgang)

Briefing voor de chat die aan de Planningsapp (`DBI89/planningsapp`) werkt. In de Begrotingsapp (`DBI89/Begrotingsapp`) zijn afspraken gemaakt over de uitwisseling met de Planningsapp. Dit document zegt wat daarvan in de Planningsapp moet gebeuren.

Bronnen in `DBI89/Begrotingsapp`:
- Ontwerp: `docs/superpowers/specs/2026-11-27-begrotingsapp-design.md`, vooral §5 (gedeelde kern), §7.4 (planning lezen) en §7.4a (voortgang).
- Voorbeeld-scopebestand: `voorbeelden/vbg-gemalen.scope.json` (Van Boekel – Gemalen, projectnummer 000996).
- Code die de planning leest: `src/core/planning.js`.

## 1. Vastgestelde besluiten

| Besluit | Betekenis |
|---|---|
| Eén niveau-indeling voor alle apps | 1 Project · 2 Werkdomein · 3 Werkpakket · 4 Hoofdactiviteit · 5 Subactiviteit · 6 Taak. De Begrotingsapp gebruikt dezelfde nummers: niveau 4 heet daar "Activiteit" en niveau 5 is daar een begrotingsregel. Er wordt niet omgerekend. |
| Hoofdactiviteit (niveau 4) = AFAS-activiteit | Uren worden in AFAS op de activiteit geboekt. Het veld heet `afasActiviteit` (nu nog waarden zoals "Werkpakket 3"; AFAS wordt aangepast). |
| Scopelijst is de bron van niveau 1–4 | Een (toekomstige) scopelijst-app legt de WBS vast tot en met de hoofdactiviteit en zet die door naar beide apps. Tot die er is, kan de Begrotingsapp het scopebestand maken. Onder niveau 4 werkt elke app op zijn eigen manier. |
| Code = projectnummer + tellers | `000996` (project), `000996.1` (werkdomein), `000996.1.2` (werkpakket), `000996.1.2.2` (hoofdactiviteit). Geen voorvoegsel zoals `C.` of `ACT.`. De code wordt bij aanmaken vastgelegd en verschuift nooit. Hij is uniek over alle projecten heen en is dezelfde in scope, planning, begroting en straks AFAS. |
| Elke app een eigen bestand, gedeelde kern | `.planning.json` en `.begroting.json` blijven gescheiden. Ze delen het scopebestand `.scope.json`. De Begrotingsapp leest het planningsbestand alleen en schrijft het nooit. |
| Fase-indeling: de planning is leidend | FO · SO · VO · DO · UO · SE · AB. Een oude code AF of OF wordt **FO**, zoals de Planningsapp al doet. De Begrotingsapp is hierop aangepast; in de Planningsapp verandert niets. |
| Voortgang | **Planning:** % gereed per **taak** (voortgangsrondes), voor de tijd. **Begroting:** % gereed per **activiteit** per periode, voor de kosten; dat blijft handmatig, omdat het verloop niet lineair is. De begroting gaat later een **voorspelde voortgang** tonen: het gewogen gemiddelde van de taken in de planning (zie §3). |
| Opslag nu per bestand, later centraal | Op termijn komt centrale opslag in Microsoft 365. Houd daarom vaste id's en codes aan en sla geen afgeleide waarden op als bron. |

## 2. Wat de Planningsapp nodig heeft

1. **Het scopebestand inlezen** (`.scope.json`, formaat hieronder).
   - Bij een eerste keer: de regels op niveau 1–4 aanmaken, met `wbsCode` = `code`.
   - Bij bijwerken: koppelen op `wbsCode`. De naam bijwerken, nieuwe elementen als laatste onder hun bovenliggende element toevoegen, en niets automatisch verwijderen. Een element dat uit de scope verdwenen is, alleen melden.
   - De bestaande WBS-import (`src/import/wbs.js`) koppelt al op `wbsCode` en leidt het niveau af uit het aantal delen van de code. Die kan als basis dienen.
2. **De scopecode tonen en vasthouden.**
   - `wbsCode` bestaat in het model, maar is in de planningstabel niet zichtbaar.
   - Toon hem op niveau 1–4 (naast of in plaats van de `ACT.x`-nummering) en zorg dat hij niet verandert bij invoegen, verplaatsen of hernummeren.
   - De huidige VBG-planning gebruikt `ACT.1`, `ACT.1.1`, …. Na het inlezen van `vbg-gemalen.scope.json` hebben de werkpakketten en hoofdactiviteiten de codes `000996.x.y(.z)`.
3. **Niveau 1–4 alleen-lezen zodra een scopebestand gekoppeld is.** Naam en structuur op niveau 1–4 komen dan uit de scope. Datums, duur, koppelingen en alles op niveau 5–6 blijven gewoon bewerkbaar.
4. **`fase` en `afasActiviteit` van de hoofdactiviteit meenemen.** De fase uit de scope vult `phase` van de regel op niveau 4. Het veld `afasActiviteit` bewaren en (alleen-lezen) tonen, zodat beide apps hetzelfde koppelveld hebben.
5. **Het formaat van het planningsbestand stabiel houden** voor de velden die de Begrotingsapp leest (§3). Moet een van die velden veranderen, verhoog dan `schemaVersion` en geef het door.

**Geen wijziging nodig voor:** de fasecodes (zie besluit hierboven).

## 3. Wat de Begrotingsapp uit het planningsbestand leest

Alleen lezen, gekoppeld op `wbsCode` van regels met `level === 4`:

| Doel | Velden |
|---|---|
| Start en eind gepland per activiteit | `baselines[baselines.length - 1].entries[id].start` / `.end` |
| Voorspelde voortgang (gepland) | `activities` (volgorde, `level`, `kind`, `wbsCode`, `duration`), `baselines[-1].entries[id].duration`, `rounds[].date`, `rounds[].entries[id].pct` (0–100) |

Rekenregel voor de voorspelde voortgang van een activiteit: neem de laatste voortgangsronde met een datum op of vóór de peildatum. Neem daarin de onderste taken onder de hoofdactiviteit (regels zonder onderliggende regels; geen mijlpalen). Bereken het gewogen gemiddelde van `pct`, met als gewicht de duur in werkdagen uit de laatste baseline (zonder baseline: `duration`). Dit is alleen informatief en telt niet mee in de verdiende waarde van de begroting. De Planningsapp hoeft hiervoor niets te bouwen, zolang de velden stabiel blijven.

## 4. Formaat scopebestand (`<projectnummer>.scope.json`)

```json
{
  "format": "scope",
  "schemaVersion": 1,
  "projectId": "uuid",
  "project": { "nummer": "000996", "naam": "Van Boekel - Gemalen", "opdrachtgever": "" },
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

- `niveau` is gelijk aan het niveau in de Planningsapp.
- `ouder` is de `id` van het bovenliggende element.
- De volgorde van `elementen` is de documentvolgorde.
- `fase` en `afasActiviteit` staan alleen op niveau 4.
- Een scope met een ander `projectId` dan het gekoppelde project hoort geweigerd te worden.

## 5. Acceptatie (VBG)

1. Na het inlezen van `voorbeelden/vbg-gemalen.scope.json` in een nieuwe planning zijn er 34 regels op niveau 1–4 (1 project, 3 werkdomeinen, 10 werkpakketten, 20 hoofdactiviteiten) met de codes uit het bestand. `000996.1.2.2` heeft fase DO.
2. Nogmaals inlezen met één gewijzigde naam: alleen die naam verandert, en er ontstaan geen dubbele regels.
3. Taken (niveau 5–6) en een baseline toevoegen, en het planningsbestand dan koppelen in de Begrotingsapp (tabblad Project › "Planningsbestand koppelen…"). Activiteiten met dezelfde code krijgen hun geplande start en eind uit de laatste baseline.
4. Na een voortgangsronde kan de Begrotingsapp (fase 3) per activiteit de voorspelde voortgang berekenen volgens §3.
