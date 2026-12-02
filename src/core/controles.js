// Controles op ontbrekende of tegenstrijdige gegevens (ontwerp §9), als pure berekening.
import { activiteiten, korteCode, periodeVan } from './model.js';
import { berekenStand } from './voortgang.js';
import { gekoppeldeUren } from './uren.js';
import { afwijkingen } from './periodes.js';
import { SOORT_ONBEKEND } from './lijsten.js';
import { voorspeldeVoortgang } from './planning.js';
import { procentTot } from './voortgang.js';
import { fmtPct } from './opmaak.js';
import { invoerRaming, laatsteDoorrekening, tachtigProcentGroep, raming } from './raming.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();

/** Meldingen voor één activiteit, in de volgorde en met de teksten van werkboek 3.Voortgang kolom AM. */
export function meldingenActiviteit(p, stand, activiteitId) {
  const g = stand.activiteiten[activiteitId];
  const v = p.voortgang[activiteitId] || {};
  const start = v.startGepland, eind = v.eindGepland;
  const m = [];
  if (start && eind && eind < start) m.push('Einddatum voor start');
  if (g.bac > 0 && (!start || !eind)) m.push('Datums ontbreken');
  if (g.ac > 0 && g.procent === null) m.push('Kosten maar geen % gereed');
  if (eind && eind < stand.peildatum && (g.procent || 0) < 1) m.push('Einddatum verstreken, niet afgerond');
  if (g.bac > 0 && g.ac > g.bac) m.push('Kosten boven budget');
  return m;
}

const controle = (nr, titel, waar, items, extra = {}) => ({
  nr, titel, waar, items, aantal: items.length, status: items.length ? 'Actie' : 'OK', ...extra,
});

export function berekenControles(p, stand = berekenStand(p, p.meta.peilperiode)) {
  const acts = activiteiten(p);
  const kort = (a) => `${korteCode(p, a.code)} ${a.naam}`;
  const uren = gekoppeldeUren(p);
  const actCodes = new Set(acts.map((a) => a.code));
  const actIds = new Set(acts.map((a) => a.id));

  const perAfas = new Map();
  for (const a of acts) {
    const k = norm(a.afasActiviteit);
    if (k) perAfas.set(k, [...(perAfas.get(k) || []), a]);
  }
  const zonderActiviteit = uren.filter((r) => !r.activiteitId);
  const alleCodes = [...p.elementen.map((e) => e.code), ...p.begrotingsregels.map((r) => r.code)];
  const dubbel = alleCodes.filter((c, i) => alleCodes.indexOf(c) !== i);
  const afw = afwijkingen(p);
  const afwPer = [...new Map(afw.map((x) => [`${x.nr}|${x.activiteitId}`, x])).values()];
  const ramingInvoer = invoerRaming(p);
  const tachtig = tachtigProcentGroep(ramingInvoer);
  const laatste = laatsteDoorrekening(p);
  // De 80%-controle alleen als er met bandbreedtes gewerkt wordt (anders zou elk project hier meldingen krijgen).
  const ramingInGebruik = ramingInvoer.some((x) => x.bron) || raming(p).doorrekeningen.length > 0;

  return [
    controle(1, 'Activiteiten met een controlemelding', 'Overzicht, kolom Controle',
      acts.map((a) => ({ a, m: meldingenActiviteit(p, stand, a.id) })).filter((x) => x.m.length)
        .map(({ a, m }) => ({ activiteitId: a.id, tekst: `${kort(a)}: ${m.join('; ')}` }))),
    controle(2, 'AFAS-activiteit gekoppeld aan meer dan één activiteit (regel: één op één)', 'Scope, kolom AFAS-activiteit',
      [...perAfas.values()].filter((l) => l.length > 1).flat()
        .map((a) => ({ activiteitId: a.id, tekst: `${kort(a)} (${a.afasActiviteit}; uren gaan naar de eerste)` }))),
    controle(3, 'Activiteit zonder AFAS-activiteit', 'Scope, kolom AFAS-activiteit',
      acts.filter((a) => !norm(a.afasActiviteit)).map((a) => ({ activiteitId: a.id, tekst: kort(a) }))),
    controle(4, 'Urenregels zonder activiteit (AFAS-activiteit niet gekoppeld)', 'Scope, kolom AFAS-activiteit',
      zonderActiviteit.map((r) => ({ sleutel: r.sleutel, tekst: `${r.datum} ${r.naam}: "${r.werkpakket}" (€ ${r.verkoopBV})` })),
      { bedrag: zonderActiviteit.reduce((s, r) => s + r.verkoopBV, 0) }),
    controle(5, 'Urenregels en facturen buiten de periodetabel', 'Project: startdatum en aantal periodes', [
      ...uren.filter((r) => r.periode === null).map((r) => ({ sleutel: r.sleutel, tekst: `${r.datum ?? 'geen datum'} ${r.naam}` })),
      ...p.facturen.filter((f) => periodeVan(p, f.factuurdatum) === null)
        .map((f) => ({ factuurId: f.id, tekst: `factuur ${f.ontvangstbon} (${f.factuurdatum ?? 'geen datum'}) telt niet mee in Gefactureerd` })),
    ]),
    controle(6, 'Scope: elementen die uit het gekoppelde scopebestand verdwenen zijn', 'Scope: scopebestand bijwerken',
      (p.scopeBron?.verdwenen || []).map((code) => ({ tekst: code }))),
    controle(7, 'Voortgang: activiteit zonder voortgangsregel of voortgang bij een onbekende activiteit', 'Voortgang invoeren', [
      ...acts.filter((a) => !p.voortgang[a.id]).map((a) => ({ activiteitId: a.id, tekst: `${kort(a)}: geen voortgangsregel` })),
      ...Object.keys(p.voortgang).filter((id) => !actIds.has(id)).map((id) => ({ tekst: `voortgang bij onbekende activiteit ${id}` })),
    ]),
    controle(8, 'Planning: einddatum vóór start', 'Voortgang invoeren, planningskolommen',
      acts.filter((a) => { const v = p.voortgang[a.id] || {}; return v.startGepland && v.eindGepland && v.eindGepland < v.startGepland; })
        .map((a) => ({ activiteitId: a.id, tekst: kort(a) }))),
    controle(9, 'Facturen zonder geldige activiteitcode of gemarkeerd om te controleren', 'Facturatie', [
      ...p.facturen.filter((f) => !actCodes.has(f.activiteitCode)).map((f) => ({ factuurId: f.id, tekst: `${f.ontvangstbon} ${f.omschrijving}: code "${f.activiteitCode}" onbekend` })),
      ...p.facturen.filter((f) => f.teControleren).map((f) => ({ factuurId: f.id, tekst: `${f.ontvangstbon} ${f.omschrijving}: ${f.opmerking}` })),
    ]),
    controle(10, 'Begroting: dubbele codes of activiteit zonder fase', 'Scope en Begroting', [
      ...[...new Set(dubbel)].map((c) => ({ tekst: `code ${c} komt vaker voor` })),
      ...acts.filter((a) => !a.fase).map((a) => ({ activiteitId: a.id, tekst: `${kort(a)}: geen fase` })),
    ]),
    controle(11, 'Wijzigingen zonder soort of status', 'Wijzigingen',
      p.wijzigingen.filter((w) => w.bedrag !== '' && w.bedrag != null && (!w.soort || !w.status))
        .map((w) => ({ wijzigingId: w.id, tekst: `${w.nr}: ${!w.soort ? 'soort' : ''}${!w.soort && !w.status ? ' en ' : ''}${!w.status ? 'status' : ''} ontbreekt` }))),
    controle(12, 'Afgesloten periode wijkt af van de herberekening', 'Periode heropenen of verschil verklaren',
      afwPer.map((x) => ({ activiteitId: x.activiteitId, tekst: `periode ${x.nr}, ${kort(acts.find((a) => a.id === x.activiteitId))}` }))),
    controle(13, 'Urenregels zonder soort uren', 'Uren (AFAS), kolom Soort uren',
      uren.filter((r) => r.soort === SOORT_ONBEKEND).map((r) => ({ sleutel: r.sleutel, tekst: `${r.datum} ${r.naam} ${r.uren} u` }))),
    controle(14, 'Meetellende uren zonder verkoopbedrag (Verkoop BV = 0)', 'AFAS: tarief op de urenregel',
      uren.filter((r) => r.teltMee && r.uren > 0 && !r.verkoopBV).map((r) => ({ sleutel: r.sleutel, tekst: `${r.datum} ${r.naam} ${r.uren} u` }))),
    controle(15, 'Voortgang wijkt meer dan 10 procentpunt af van de planning', 'Voortgang invoeren (kolom % volgens planning)',
      acts.map((a) => ({ a, plan: voorspeldeVoortgang(p, a, stand.nr), eigen: procentTot(p, a.id, stand.nr) ?? 0 }))
        .filter((x) => x.plan != null && Math.abs(x.eigen - x.plan) > 0.1 + 1e-9)
        .map((x) => ({ activiteitId: x.a.id, tekst: `${kort(x.a)}: ingevuld ${fmtPct(x.eigen)}, volgens planning ${fmtPct(x.plan)}` }))),
    controle(16, 'Bandbreedte: L hoger dan T of U lager dan T', 'Begroting › Samenvatting begroting, kolommen L en U',
      ramingInvoer.filter((x) => x.fouten.length).map((x) => ({ activiteitId: x.id, tekst: `${x.code} ${x.naam}: ${x.fouten.join(' en ')}` }))),
    controle(17, 'Bandbreedte: activiteit in de 80%-groep van het budget zonder eigen L en U', 'Begroting › Samenvatting begroting',
      ramingInGebruik ? ramingInvoer.filter((x) => tachtig.has(x.id) && x.bron !== 'import' && x.bron !== 'handmatig')
        .map((x) => ({ activiteitId: x.id, tekst: `${x.code} ${x.naam}${x.bron === 'fase' ? ' (nu de standaardspreiding van de fase)' : ' (geen bandbreedte)'}` })) : []),
    controle(18, 'Probabilistische raming: doorrekening verouderd', 'Begroting › Samenvatting begroting, Risicopot bepalen',
      laatste?.verouderd ? [{ tekst: `Doorrekening van ${laatste.datum ?? 'onbekende datum'}: ${laatste.redenen.join('; ')}.` }] : []),
  ];
}
