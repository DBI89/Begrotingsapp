// Balk: projectnaam, keuze peilperiode, status van de periode en afsluiten/heropenen (ontwerp §7.5, §8).
import { h, dialog, toast, fmtDate } from './ui.js';
import { periodes } from '../core/model.js';
import { sluitPeriode, heropenPeriode } from '../core/periodes.js';
import { userName } from './fileIO.js';

const vandaag = () => new Date().toISOString().slice(0, 10);

export function mountBalk(store) {
  const el = document.getElementById('peil');
  const render = () => {
    const p = store.get();
    document.getElementById('project-name').textContent = `${p.meta.naam || 'Naamloos project'} · ${p.meta.projectnummer}`;
    if (!p.meta.startdatum) { el.replaceChildren(); return; }
    const nr = p.meta.peilperiode;
    const dicht = p.periodestanden.some((s) => s.nr === nr);
    const laatste = p.periodestanden.at(-1)?.nr;
    const sel = h('select', { id: 'peilperiode', title: 'Peilperiode: alle bladen rekenen tot en met het einde van deze periode',
      onchange: (e) => store.mutate('peilperiode', (q) => { q.meta.peilperiode = +e.target.value; }) },
    periodes(p).map((x) => h('option', { value: x.nr, selected: x.nr === nr }, `Periode ${x.nr} · t/m ${fmtDate(x.einde)}`)));
    const knop = dicht
      ? h('button', { class: 'btn sm', 'data-peil': 'heropenen', disabled: nr !== laatste || store.isReadOnly(),
        title: nr !== laatste ? `Alleen de laatst afgesloten periode (${laatste}) kan heropend worden.` : 'Periode heropenen', onclick: heropenen }, 'Heropenen…')
      : h('button', { class: 'btn sm', 'data-peil': 'afsluiten', disabled: store.isReadOnly(), onclick: afsluiten }, 'Periode afsluiten…');
    el.replaceChildren(sel, h('span', { class: `pill ${dicht ? 'dicht' : 'open'}` }, dicht ? 'afgesloten' : 'open'), knop);
  };

  async function afsluiten() {
    const nr = store.get().meta.peilperiode;
    const ok = await dialog(`Periode ${nr} afsluiten`, h('p', {},
      'De stand van deze periode wordt vastgelegd: historie, grafieken en de rapportage tonen daarna steeds deze cijfers. ',
      'Latere wijzigingen in uren of facturen verschijnen als controlemelding.'),
    [{ label: 'Annuleren', value: null }, { label: 'Afsluiten', value: 'ok', primary: true }]);
    if (ok !== 'ok') return;
    const door = await userName();
    try { store.mutate('afsluiten', (p) => sluitPeriode(p, { door, datum: vandaag() })); toast(`Periode ${nr} is afgesloten.`); } catch (e) { toast(e.message, 5000); }
  }

  async function heropenen() {
    const nr = store.get().meta.peilperiode;
    const reden = h('textarea', { name: 'reden', rows: 3 });
    const res = await dialog(`Periode ${nr} heropenen`, h('label', {}, 'Reden (verplicht, blijft in het projectbestand staan)', reden), [
      { label: 'Annuleren', value: null },
      { label: 'Heropenen', value: 'ok', primary: true, validate: () => reden.value.trim() !== '' || (toast('Geef een reden op voor het heropenen.'), reden.focus(), false) },
    ]);
    if (res !== 'ok') return;
    const door = await userName();
    try { store.mutate('heropenen', (p) => heropenPeriode(p, { door, datum: vandaag(), reden: reden.value })); toast(`Periode ${nr} is heropend.`); } catch (e) { toast(e.message, 5000); }
  }

  store.subscribe(render);
  render();
}
