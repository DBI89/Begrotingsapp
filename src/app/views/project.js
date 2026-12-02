// Tabblad Project: projectgegevens, periodetabel, fasen, functies met tarieven en koppelingen.
import { toonTab } from '../navigatie.js';
import { h, whenVisible, toast, dialog, fmtDate, parseDateInput } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { periodes, activiteiten } from '../../core/model.js';
import { toMs, addDays, weekday, lokaleDatum } from '../../core/dates.js';
import { leesPlanning, ontkoppelPlanning } from '../../core/planning.js';
import { pickFileFallback } from '../fileIO.js';

const vandaag = () => lokaleDatum();

/** Werkdagen (ma–vr) tussen twee datums, inclusief; zoals NETWORKDAYS in het werkboek. */
function werkdagen(van, tot) {
  if (!van || !tot || tot < van) return 0;
  let n = 0;
  for (let d = van; toMs(d) <= toMs(tot); d = addDays(d, 1)) if (weekday(d) <= 5) n++;
  return n;
}

function faseUitPlanning(p, code) {
  const acts = activiteiten(p).filter((a) => a.fase === code).map((a) => p.voortgang[a.id] || {});
  const starts = acts.map((v) => v.startGepland).filter(Boolean).sort();
  const einden = acts.map((v) => v.eindGepland).filter(Boolean).sort();
  return { start: starts[0] || null, eind: einden.at(-1) || null };
}

export function mountProject(view, store) {
  const pad = h('div', { class: 'pad', style: { maxWidth: '1200px' } });
  view.append(pad);
  const gegevens = h('div', { class: 'form' });
  const koppelingen = h('div', {});
  const periodesEl = h('div', { class: 'muted', style: { fontSize: '12px' } });
  const fasenBlok = h('div', { class: 'blok', style: { minHeight: '0' } });
  const functiesBlok = h('div', { class: 'blok' });
  pad.append(h('h2', {}, 'Projectgegevens'), gegevens, periodesEl,
    h('h2', {}, 'Koppelingen'), koppelingen,
    h('h2', {}, 'Fasen'), fasenBlok,
    h('h2', {}, 'Functies en tarieven'), functiesBlok);

  const wijzig = (label, fn) => { try { store.mutate(label, fn); } catch (e) { toast(e.message, 5000); } };

  // Velden worden één keer gemaakt en daarna alleen bijgewerkt, zodat Tab naar het volgende veld de focus houdt.
  const velden = new Map();
  function veld(label, waarde, opslaan, { soort = 'tekst', keuzes, vast, titel, leegMag = false } = {}) {
    let v = velden.get(label);
    if (!v) {
      const el = keuzes ? h('select', {}, keuzes.map(([w, l]) => h('option', { value: w }, l)))
        : h('input', { placeholder: soort === 'datum' ? 'dd-mm-jjjj' : '' });
      v = { el, label: h('label', {}, label, el), opslaan, soort, leegMag };
      el.addEventListener('change', () => {
        let w = el.value.trim();
        if (v.soort === 'datum') {
          if (!w && v.leegMag) w = null;
          else { w = parseDateInput(w); if (!w) { toast('Vul een geldige datum in (dd-mm-jjjj).'); render(); return; } }
        }
        if (v.soort === 'getal') {
          if (!/^\d+$/.test(w) || +w <= 0) { toast('Vul een positief geheel getal in.'); render(); return; }
          w = +w;
        }
        wijzig(label, (p) => v.opslaan(p, w));
      });
      velden.set(label, v);
    }
    v.opslaan = opslaan;
    const tekst = v.soort === 'datum' ? fmtDate(waarde) : String(waarde ?? '');
    if (document.activeElement !== v.el) v.el.value = tekst;
    v.el.disabled = !!vast || store.isReadOnly();
    v.label.title = titel || '';
    return v.label;
  }

  function tekenGegevens() {
    const p = store.get();
    const m = p.meta;
    const dicht = p.periodestanden.length > 0;
    const vastTitel = 'Vast zodra er een periode is afgesloten.';
    const lijst = [
      veld('Projectnummer', m.projectnummer, () => {}, { vast: true, titel: 'Het projectnummer staat in alle codes en is daarom vast.' }),
      veld('Projectnaam', m.naam, (q, v) => { q.meta.naam = v; q.elementen[0].naam = v; }),
      veld('Omschrijving', m.omschrijving, (q, v) => { q.meta.omschrijving = v; }),
      veld('Opdrachtgever', m.opdrachtgever, (q, v) => { q.meta.opdrachtgever = v; }),
      veld('Contractvorm', m.contractvorm, (q, v) => { q.meta.contractvorm = v; }, { keuzes: [['', '—'], ['regie', 'Regie'], ['vaste prijs', 'Vaste prijs']] }),
      veld('Startdatum project', m.startdatum, (q, v) => { q.meta.startdatum = v; }, { soort: 'datum', vast: dicht, titel: dicht ? vastTitel : null }),
      veld('Einddatum project', m.einddatum, (q, v) => { q.meta.einddatum = v; }, { soort: 'datum', leegMag: true, titel: 'De grafieken op het dashboard lopen tot en met de periode van deze datum.' }),
      veld('Periodelengte (weken)', m.periodelengte, (q, v) => { q.meta.periodelengte = v; }, { soort: 'getal', vast: dicht, titel: dicht ? vastTitel : null }),
      veld('Aantal periodes', m.aantalPeriodes, (q, v) => {
        if (v < Math.max(q.meta.peilperiode, ...q.periodestanden.map((s) => s.nr))) throw new Error('Het aantal periodes kan niet kleiner zijn dan de peilperiode of een afgesloten periode.');
        q.meta.aantalPeriodes = v;
      }, { soort: 'getal' }),
      veld('Versie', m.versie, (q, v) => { q.meta.versie = v; }),
    ];
    if (gegevens.children.length !== lijst.length) gegevens.replaceChildren(...lijst);
    const t = periodes(p);
    periodesEl.textContent = `Periodetabel: ${t.length} periodes van ${m.periodelengte} weken, van ${fmtDate(t[0].start)} t/m ${fmtDate(t.at(-1).einde)}. `
      + `Peilperiode ${m.peilperiode}: ${fmtDate(t[m.peilperiode - 1].start)} t/m ${fmtDate(t[m.peilperiode - 1].einde)}.`;
  }

  async function koppelPlanning() {
    const f = await pickFileFallback('.json');
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      let r;
      wijzig('planning', (p) => { r = leesPlanning(p, data, { bestandsnaam: f.name, datum: vandaag() }); });
      if (r) {
        await dialog('Planning gekoppeld', h('div', {},
          h('p', {}, `${r.gekoppeld} activiteiten hebben hun geplande start en eind uit de laatste baseline van ${f.name}.`),
          r.nietGevonden.length ? h('p', {}, `Hoofdactiviteiten in de planning zonder activiteit met dezelfde code: ${r.nietGevonden.join(', ')}.`) : null));
      }
    } catch (e) {
      await dialog('Koppelen mislukt', h('p', {}, e instanceof SyntaxError ? 'Dit is geen planningsbestand.' : e.message));
    }
  }

  function tekenKoppelingen() {
    const p = store.get();
    const pb = p.planningBron;
    const sb = p.scopeBron;
    koppelingen.replaceChildren(
      h('p', {}, h('b', {}, 'Planning: '), pb
        ? `${pb.bestandsnaam}, baseline ${pb.baselineNr}, gelezen op ${fmtDate(pb.gelezenOp)}. Start en eind gepland komen hieruit.`
        : 'niet gekoppeld; start en eind gepland vul je in op Voortgang invoeren.'),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn sm', onclick: koppelPlanning }, pb ? 'Planning bijwerken…' : 'Planningsbestand koppelen…'),
        pb ? h('button', { class: 'btn sm', onclick: () => wijzig('ontkoppelen', ontkoppelPlanning) }, 'Ontkoppelen') : null),
      h('p', {}, h('b', {}, 'Scope: '), sb
        ? `${sb.bestandsnaam}, gekoppeld op ${fmtDate(sb.gekoppeldOp)}. Werkdomeinen, werkpakketten en activiteiten zijn alleen-lezen.`
        : 'eigen scope in deze app.'),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn sm', id: 'knop-scope', onclick: () => toonTab('scope') }, sb ? 'Scope bekijken' : 'Scope bewerken')),
    );
  }

  const fasen = mountTabel(fasenBlok, {
    store, id: 'fasen',
    rijen: () => store.get().fasen,
    kolommen: () => [
      { key: 'code', label: 'Code', soort: 'tekst', waarde: (f) => f.code },
      { key: 'naam', label: 'Fase', soort: 'tekst', breedte: 160, waarde: (f) => f.naam },
      { key: 'start', label: 'Start (handmatig)', soort: 'datum', waarde: (f) => f.start, zet: (f, v) => { f.start = v; } },
      { key: 'eind', label: 'Eind (handmatig)', soort: 'datum', waarde: (f) => f.eind, zet: (f, v) => { f.eind = v; } },
      { key: 'duur', label: 'Doorlooptijd (wkn)', soort: 'berekend', tekst: (f) => (f.start && f.eind ? String(werkdagen(f.start, f.eind) / 5).replace('.', ',') : ''), waarde: () => null },
      { key: 'pstart', label: 'Start uit planning', soort: 'datum', waarde: (f) => faseUitPlanning(store.get(), f.code).start },
      { key: 'peind', label: 'Eind uit planning', soort: 'datum', waarde: (f) => faseUitPlanning(store.get(), f.code).eind },
    ],
  });

  const functies = mountTabel(functiesBlok, {
    store, id: 'functies',
    rijen: () => store.get().functies,
    kolommen: [
      { key: 'id', label: 'Functie', soort: 'tekst', waarde: (f) => f.id },
      { key: 'naam', label: 'Omschrijving', soort: 'tekst', breedte: 420, waarde: (f) => f.naam, zet: (f, v) => { f.naam = v; } },
      { key: 'tarief', label: 'Tarief (€/uur)', soort: 'getal', dec: 2, waarde: (f) => f.tarief, zet: (f, v) => { f.tarief = v ?? 0; } },
    ],
  });

  const render = whenVisible(view, () => { tekenGegevens(); tekenKoppelingen(); fasen.teken(); functies.teken(); });
  store.subscribe(render);
  render();
}
