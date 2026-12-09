// Tabblad Staf (niveau 2): medewerkers met rol, functie (tarief), bedrijf, vakgebied en specialisme, en geplande inzet per week (FTE).
// Vakgebied en specialisme bepalen de budgetbesteding per vakgebied/specialisme.
import { h, whenVisible, toast, confirmDialog, fmtDate } from '../ui.js';
import { mountTabel } from '../tabel.js';
import { weken, stafPlanning, nieuwStaflid } from '../../core/staf.js';
import { VAKGEBIEDEN, SPECIALISMEN } from '../../core/lijsten.js';
import { fmtEuro, fmtGetal } from '../invoer.js';
import { inPortaal } from '../fileIO.js';

/** Hint bij naam, rol en bedrijf van stafleden die aan Projectorganisatie gekoppeld zijn. */
export const BEHEERD_IN_PORTAAL = 'beheerd in Projectorganisatie (Projectportaal)';
const gekoppeld = (s) => inPortaal() && !!s.portaalId;

export function mountStaf(view, store) {
  const kop = h('div', { class: 'kop' });
  const wijzig = (label, fn) => { try { store.mutate(label, fn); return true; } catch (e) { toast(e.message, 5000); return false; } };
  let tabel;
  const nieuwKnop = h('button', { class: 'btn sm', 'data-staf': 'nieuw', onclick: () => {
      if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
      if (wijzig('+ medewerker', (p) => p.staf.push(nieuwStaflid()))) { tabel.kies(store.get().staf.length - 1, 0); tabel.wrap.focus(); }
    } }, '+ Medewerker');
  const hint = h('span', { class: 'hint' });
  const toolbar = h('div', { class: 'toolbar' },
    nieuwKnop,
    h('button', { class: 'btn sm', 'data-staf': 'verwijderen', onclick: async () => {
      if (store.isReadOnly()) { toast('Dit bestand is alleen-lezen geopend.'); return; }
      const lid = tabel.selectie();
      if (!lid) return;
      if (gekoppeld(lid)) { toast(`${lid.naam || 'Deze medewerker'} hoort bij het team in Projectorganisatie (Projectportaal) en blijft in de staflijst: er hangen uren en budget aan.`, 6000); return; }
      if (await confirmDialog('Medewerker verwijderen', `${lid.naam || 'Deze medewerker'} uit de staflijst verwijderen? Zijn uren tellen daarna onder "Overig" in de budgetbesteding.`, 'Verwijderen')) {
        wijzig('medewerker verwijderen', (p) => { const i = p.staf.findIndex((s) => s.id === lid.id); if (i < 0) throw new Error('Deze medewerker bestaat niet meer.'); p.staf.splice(i, 1); });
      }
    } }, '✕ Verwijderen'),
    hint);
  const HINT = 'De naam moet gelijk zijn aan de naam in de AFAS-uren (hoofdletters maken niet uit). Inzet per week in FTE (1 = 40 uur).';
  const HINT_PORTAAL = `Het team (naam, rol en bedrijf) wordt ${BEHEERD_IN_PORTAAL}; medewerkers toevoegen gaat daar. `
    + 'Functie, vakgebied, specialisme en inzet vul je hier in. Wijkt de naam af van de naam in de AFAS-uren, vul dan de AFAS-naam in. Inzet per week in FTE (1 = 40 uur).';
  const wrapper = h('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } });
  view.append(toolbar, kop, wrapper);

  tabel = mountTabel(wrapper, {
    store, id: 'staf', get leeg() { return inPortaal() ? 'Nog geen medewerkers. Voeg ze toe in Projectorganisatie (Projectportaal) of importeer het werkboek.' : 'Nog geen medewerkers. Voeg ze toe met "+ Medewerker" of importeer het werkboek.'; },
    rijen: () => store.get().staf,
    kolommen: () => {
      const p = store.get();
      const portaal = inPortaal();
      const tekst = (key, label, veld, breedte) => ({ key, label, soort: 'tekst', breedte, waarde: (s) => s[veld], zet: (s, v) => { s[veld] = v; } });
      // In portaalmodus: naam, rol en bedrijf van gekoppelde stafleden alleen-lezen (beheerd in Projectorganisatie).
      const beheerd = (k) => (portaal ? { ...k, titel: `${k.label}: bij gekoppelde medewerkers ${BEHEERD_IN_PORTAAL}`, bewerkbaar: (s) => !gekoppeld(s),
        klasse: (s) => [gekoppeld(s) ? 'portaal-beheerd' : '', k.key === 'naam' && gekoppeld(s) && s.nietInPortaal ? 'niet-in-portaal' : ''].filter(Boolean).join(' ') } : k);
      return [
        beheerd(tekst('naam', 'Naam', 'naam', 170)),
        ...(portaal ? [{ ...tekst('afasNaam', 'AFAS-naam', 'afasNaam', 150), titel: 'Naam in de AFAS-uren, als die afwijkt van de naam (bij een naamswijziging in Projectorganisatie blijft de oude naam hier staan)' }] : []),
        beheerd(tekst('rol', 'Rol', 'rol', 170)),
        { key: 'functie', label: 'Functie', soort: 'keuze', breedte: 200, keuzes: () => [{ waarde: '', label: '—' }, ...p.functies.filter((f) => f.naam).map((f) => ({ waarde: f.id, label: f.naam }))],
          waarde: (s) => s.functieId, zet: (s, v) => { s.functieId = v; },
          ...(portaal ? { klasse: (s) => (s.functieId ? '' : 'functie-leeg') } : {}) },
        beheerd(tekst('bedrijf', 'Bedrijf', 'bedrijf', 100)),
        { key: 'vakgebied', label: 'Vakgebied', soort: 'keuze', breedte: 150, keuzes: ['', ...VAKGEBIEDEN.map((v) => v.naam)], waarde: (s) => s.vakgebied, zet: (s, v) => { s.vakgebied = v; } },
        { key: 'specialisme', label: 'Specialisme', soort: 'keuze', breedte: 150, keuzes: ['', ...SPECIALISMEN.map((v) => v.naam)], waarde: (s) => s.specialisme, zet: (s, v) => { s.specialisme = v; } },
        { key: 'tarief', label: 'Tarief', soort: 'getal', dec: 2, waarde: (s) => stafPlanning(p, s).tarief },
        { key: 'uren', label: 'Uren gepland', soort: 'getal', waarde: (s) => stafPlanning(p, s).uren },
        { key: 'budget', label: 'Budget', soort: 'euro', waarde: (s) => stafPlanning(p, s).budget },
        ...weken(p).map((w) => ({
          key: `w${w.nr}`, label: `wk ${w.isoWeek}`, titel: `Week ${w.nr} vanaf ${fmtDate(w.maandag)} (ISO-week ${w.isoWeek})`, soort: 'getal', dec: 1,
          waarde: (s) => s.inzet?.[w.nr] ?? null, zet: (s, v) => { s.inzet = s.inzet || {}; if (v) s.inzet[w.nr] = v; else delete s.inzet[w.nr]; },
        })),
      ];
    },
  });

  const render = whenVisible(view, () => {
    const p = store.get();
    const portaal = inPortaal();
    nieuwKnop.hidden = portaal;
    nieuwKnop.style.display = portaal ? 'none' : ''; // .btn zet display, dus ook via style
    hint.textContent = portaal ? HINT_PORTAAL : HINT;
    const tot = p.staf.reduce((a, s) => { const x = stafPlanning(p, s); return { uren: a.uren + x.uren, budget: a.budget + x.budget }; }, { uren: 0, budget: 0 });
    const zonderFunctie = portaal ? p.staf.filter((x) => !x.functieId).length : 0;
    kop.replaceChildren(h('span', {}, h('b', {}, `${p.staf.length} medewerkers`)),
      ...(zonderFunctie ? [h('span', { class: 'tag', 'data-staf': 'zonder-functie' }, `${zonderFunctie} × functiegroep invullen`)] : []), h('span', {}, 'gepland ', h('b', {}, `${fmtGetal(tot.uren)} uur`)),
      h('span', {}, 'stafbudget ', h('b', {}, fmtEuro(tot.budget))));
    tabel.teken();
  });
  store.subscribe(render);
  render();
}
