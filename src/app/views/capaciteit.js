// Tabblad Capaciteit (niveau 2): geplande inzet (staflijst) naast de werkelijk geschreven uren, per medewerker per week.
import { h, whenVisible, fmtDate } from '../ui.js';
import { capaciteit } from '../../core/capaciteit.js';
import { periodeVan } from '../../core/model.js';
import { fmtGetal } from '../invoer.js';
import { lijnGrafiek, legenda } from '../grafiek.js';

const uren = (n) => (n ? fmtGetal(n, Number.isInteger(n) ? 0 : 1) : '');

export function mountCapaciteit(view, store) {
  const pad = h('div', { class: 'pad', style: { maxWidth: 'none', display: 'flex', flexDirection: 'column', gap: '12px' } });
  const wrap = h('div', { class: 'tabel-wrap', id: 'capaciteit', style: { maxHeight: '60vh' } });
  view.append(pad);
  const render = whenVisible(view, () => {
    const p = store.get();
    const c = capaciteit(p);
    // Weken tot en met de periode van de einddatum van het project (of de peilperiode als die later valt).
    const eindNr = Math.max(p.meta.peilperiode, (p.meta.einddatum && periodeVan(p, p.meta.einddatum)) || p.meta.aantalPeriodes);
    const n = Math.min(c.weken.length, eindNr * p.meta.periodelengte);
    const weken = c.weken.slice(0, n);
    const reeksen = [
      { key: 'gepland', label: 'Gepland (staf)', kort: 'Gepland', kleur: 'var(--r-pv)', waarden: c.totaal.gepland.slice(0, n) },
      { key: 'werkelijk', label: 'Werkelijk geschreven', kort: 'Werkelijk', kleur: 'var(--r-ac)', waarden: c.totaal.werkelijk.slice(0, n) },
    ];
    const grafiek = lijnGrafiek({ id: 'capgrafiek', perioden: weken.map((w) => w.nr), reeksen, fmtY: (v) => `${fmtGetal(v, 1)} u`, fmtAs: (v) => fmtGetal(v, 0),
      xLabel: (nr) => `wk ${c.weken[nr - 1].isoWeek}`, tipKop: (nr) => `Week ${c.weken[nr - 1].isoWeek} (vanaf ${fmtDate(c.weken[nr - 1].maandag)})`, hoogte: 200 });

    const kop = h('tr', {}, h('th', {}, 'Medewerker'), h('th', {}, 'Soort'), h('th', { class: 'num' }, 'Totaal'),
      weken.map((w) => h('th', { class: 'num', 'data-week': w.nr, title: `vanaf ${fmtDate(w.maandag)}` }, `${w.isoWeek}`)));
    const rijen = c.medewerkers.flatMap((m) => ['gepland', 'werkelijk'].map((soort) => h('tr', { 'data-soort': soort, 'data-naam': m.naam, class: soort === 'gepland' ? 'cap-g' : 'cap-w' },
      h('td', { 'data-k': 'naam', class: m.inStaf ? '' : 'buiten', title: m.inStaf ? null : 'Niet in de staflijst: geen geplande inzet' }, soort === 'gepland' ? m.naam : ''),
      h('td', { 'data-k': 'soort', class: 'muted' }, soort === 'gepland' ? 'Gepland' : 'Werkelijk'),
      h('td', { class: 'num', 'data-k': 'totaal' }, fmtGetal(soort === 'gepland' ? m.totaalGepland : m.totaalWerkelijk, 0)),
      weken.map((w, i) => {
        const g = m.gepland[i], x = m.werkelijk[i];
        const boven = soort === 'werkelijk' && x > g + 0.01;
        return h('td', { class: `num${boven ? ' boven' : ''}`, 'data-k': `w${w.nr}`, title: boven ? `${uren(x)} u geschreven, ${uren(g) || 0} u gepland` : null }, uren(soort === 'gepland' ? g : x));
      }))));
    const tot = (k) => h('tr', { class: 'totaal', 'data-soort': `totaal-${k}` }, h('td', {}, k === 'gepland' ? 'Totaal' : ''), h('td', { class: 'muted' }, k === 'gepland' ? 'Gepland' : 'Werkelijk'),
      h('td', { class: 'num' }, fmtGetal(c.totaal[k].slice(0, n).reduce((s, x) => s + x, 0), 0)), weken.map((w, i) => h('td', { class: 'num' }, uren(c.totaal[k][i]))));
    wrap.replaceChildren(h('table', { class: 'tb cap' }, h('thead', {}, kop), h('tbody', {}, rijen, tot('gepland'), tot('werkelijk'))));
    const zonder = c.medewerkers.filter((m) => m.inStaf && !m.totaalGepland).length;
    pad.replaceChildren(
      h('p', { class: 'muted' }, 'Gepland = inzet per week uit de stafbegroting (FTE × 40). Werkelijk = alle geschreven uren in die week (datum van de urenregel). Oranje: meer geschreven dan gepland.'
        + (zonder ? ` ${zonder} medewerker(s) in de staflijst hebben nog geen weekinzet: vul die aan in Begroting › Stafbegroting.` : '')),
      h('div', { class: 'kaart', style: { maxWidth: '980px' } }, h('h3', {}, 'Totaal per week'), legenda(reeksen), grafiek),
      wrap);
    const eerste = wrap.querySelector('tbody td:nth-child(1)');
    if (eerste) wrap.style.setProperty('--k1', `${eerste.offsetWidth}px`);
  });
  store.subscribe(render);
  render();
}
