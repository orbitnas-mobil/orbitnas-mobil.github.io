// WoW Forever: Untermenü für WoW-Tools. Erstes Tool: Auktionshaus-Trader im Look des Auktionshaus-Journals (eigene Optik, keine Spielgrafiken).
// Daten (Add-on de.dennis.orbit-wow): items [{id,name,cat}], trades [{id,type,item,qty,price,date,fee,ts}] (price = Gold pro Stück), fee, seeded.

import { h, icon, toast, actionSheet, confirmDialog } from '../util.js';
import { head, formSheet, stat, card, fmt, num, deDate, today, validDate, newId } from './ui.js';
import { CATS, startData, missingItems } from './wow-start.js';

const state = { tool: null, tab: 'ov', pick: 'buy', item: '', from: '', to: '', chartItem: '', q: '' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- Gold/Silber/Kupfer und Symbole
/** 12345 Kupfer = 1g 23s 45c. Führende Nullen entfallen, Kupfer steht immer da. */
export function parts(v) { const t = Math.round(Math.abs(v) * 10000); return { g: Math.floor(t / 10000), s: Math.floor((t % 10000) / 100), c: t % 100, neg: v < -0.00005 }; }
export function moneyText(v) { const p = parts(v); return (p.neg ? '−' : '') + (p.g ? p.g + 'g ' : '') + (p.g || p.s ? p.s + 's ' : '') + p.c + 'c'; }
function money(v) {
  const p = parts(v), k = [];
  if (p.neg) k.push(h('span.wf-neg', '−'));
  if (p.g) k.push(h('span', String(p.g)), h('i.wf-coin.g'), ' ');
  if (p.g || p.s) k.push(h('span', String(p.s)), h('i.wf-coin.s'), ' ');
  k.push(h('span', String(p.c)), h('i.wf-coin.c'));
  return h('span.wf-m', k);
}
/** Name-Farbe wie im Auktionshaus: Fläschchen grün (ungewöhnlich), sonst weiß. */
const nameColor = (cat) => (cat === 'Fläschchen' ? '#1EFF00' : cat === 'Ausrüstung' ? '#C77DFF' : '#FFFFFF');
const GLYPH = {
  'Fläschchen': ['#4DA3FF', 'M9 3h6v2l-1 1v4l4.5 8A2 2 0 0 1 16.800 21H7.200a2 2 0 0 1-1.700-3L10 10V6L9 5z'],
  Trank: ['#FF5A5A', 'M10 3h4v3h-1v2.200a6 6 0 1 1-2 0V6h-1z'],
  Elixier: ['#F5B335', 'M10 2h4v2h-1v3l2.500 4.500V20a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-8.500L11 7V4h-1z'],
  Kraut: ['#5FD36B', 'M20 4C10 4 4 9 4 15c0 2 1 4 2 5 1-4 4-8 9-10-4 3-6 6-7 10 8 1 12-6 12-16z'],
  Material: ['#B48CFF', 'M12 3l7 6-7 12L5 9z'],
  'Ausrüstung': ['#C77DFF', 'M19 2l3 3-9 9-2-2zM4 17l3-1 3 3-1 3-3-1-1 1-2-2 1-1z'],
};
function itemIcon(cat, big = false) {
  const [c, d] = GLYPH[cat] || GLYPH.Material;
  const el = h('span.wf-ic' + (big ? '.big' : ''), { style: { '--c': c } });
  el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  return el;
}

/** Beim Öffnen aus der Startseite immer zuerst das Untermenü zeigen. */
export const enter = () => { state.tool = null; state.tab = 'ov'; state.item = ''; state.q = ''; };

/** Gewinn nach Durchschnittskosten. Gleiches Datum: Käufe zuerst, dann Eingabereihenfolge. */
export function compute(items, trades) {
  const name = (id) => items.find((i) => i.id === id)?.name || '(gelöscht)';
  const tr = [...trades].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.type === b.type ? num(a.ts) - num(b.ts) : a.type === 'buy' ? -1 : 1));
  const st = {}, ev = [], warn = [];
  for (const t of tr) {
    const s = st[t.item] || (st[t.item] = { qty: 0, avg: 0 });
    if (t.type === 'buy') { const c = s.qty * s.avg + t.qty * t.price; s.qty += t.qty; s.avg = s.qty ? c / s.qty : 0; ev.push({ t, profit: 0 }); }
    else {
      const gross = t.qty * t.price, net = gross * (1 - num(t.fee) / 100), cost = t.qty * s.avg;
      if (t.qty > s.qty + 1e-9) warn.push(`${name(t.item)} (${deDate(t.date)}): mehr verkauft als im Bestand`);
      s.qty = Math.max(0, s.qty - t.qty);
      ev.push({ t, profit: net - cost, net, gross });
    }
  }
  return { ev, st, warn };
}

export async function render(el, api, nav) {
  if (!api.get('seeded') && !api.get('items', []).length && !api.get('trades', []).length) {
    const d = startData();
    await api.set('items', d.items); await api.set('trades', d.trades); await api.set('seeded', true);
  }
  if (api.get('seeded') && api.get('startItems') !== 2) {   // einmalig: später ergänzte Start-Items nachtragen (keine Buchungen)
    const add = missingItems(api.get('items', []));
    if (add.length) await api.set('items', [...api.get('items', []), ...add]);
    await api.set('startItems', 2);
  }
  const items = api.get('items', []);
  const trades = api.get('trades', []);
  const fee = api.get('fee', 5);
  const page = h('div.ad-page');
  el.append(page);
  if (!state.tool) return menu();
  return trader();

  function nameOf(id) { return items.find((i) => i.id === id)?.name || '(gelöscht)'; }
  function catOf(id) { return items.find((i) => i.id === id)?.cat || ''; }
  function inF(t) { return (!state.from || t.date >= state.from) && (!state.to || t.date <= state.to) && (!state.item || t.item === state.item); }
  function back(tab = 'ov') { return () => { state.tab = tab; state.item = ''; nav.redraw(); }; }

  // ------------------------------------------------------------ Untermenü
  function menu() {
    page.append(...head('WoW Forever', { back: { label: 'Orbit', onclick: nav.hub } }));
    page.append(h('div.ad-tiles', h('a.ad-tile', { href: '#/a/wow', style: { '--c': '#C8A24A' }, onclick: (e) => { e.preventDefault(); state.tool = 'trader'; state.tab = 'ov'; nav.redraw(); } },
      h('span.ad-tile-i', icon('chart')), h('b', 'Auktionshaus-Trader'), h('small.muted', 'Käufe, Verkäufe, Gewinn'))));
    page.append(h('p.muted.small', 'Weitere Tools folgen später.'));
  }

  // ------------------------------------------------------------ Trader
  function trader() {
    if (state.item && !items.some((i) => i.id === state.item)) state.item = '';
    const T = state.tab;
    if (T === 'pick') return picker();
    if (T === 'ch') { page.append(...head('Diagramme', { back: { label: 'Zurück', onclick: back() } })); return charts(); }
    if (T === 'se') { page.append(...head('Gebühr & Backup', { back: { label: 'Zurück', onclick: back() } })); return settings(); }
    if (T === 'ij') {
      page.append(...head(nameOf(state.item), { back: { label: 'Zurück', onclick: back() }, right: [h('button.nav-btn', { 'aria-label': 'Item', onclick: () => itemMenu(items.find((i) => i.id === state.item)) }, icon('more'))] }));
      page.append(h('div.wf-hero', itemIcon(catOf(state.item), true), h('div', h('b', nameOf(state.item)), h('small.muted', catOf(state.item) || 'Item'))));
      return journal(null);
    }
    page.append(...head('Auktionshaus-Trader', { back: { label: 'WoW Forever', onclick: () => { state.tool = null; nav.redraw(); } } }));
    page.append(h('div.seg.ad-seg', [['ov', 'Übersicht'], ['sell', 'Verkäufe'], ['buy', 'Käufe']].map(([k, l]) =>
      h('button' + (T === k ? '.on' : ''), { onclick: () => { state.tab = k; state.q = ''; nav.redraw(); } }, l))));
    if (T === 'sell' || T === 'buy') return journal(T);
    home();
  }

  function searchField(onInput) {
    return h('input.input.wf-search', { type: 'search', placeholder: 'Suche', value: state.q, autocapitalize: 'off', autocorrect: 'off', spellcheck: false, oninput: (e) => { state.q = e.target.value; onInput(); } });
  }
  function matches(name) { return !state.q.trim() || name.toLowerCase().includes(state.q.trim().toLowerCase()); }

  function home() {
    const { ev, st, warn } = compute(items, trades);
    const profit = ev.reduce((s, e) => s + e.profit, 0);
    const stockVal = Object.values(st).reduce((s, x) => s + x.qty * x.avg, 0);
    const bought = ev.filter((e) => e.t.type === 'buy').reduce((s, e) => s + e.t.qty * e.t.price, 0);
    const sold = ev.filter((e) => e.t.type === 'sell').reduce((s, e) => s + e.net, 0);
    page.append(h('div.ad-actions', h('button.btn.primary.big.wf-gold', { onclick: () => { state.tab = 'pick'; state.pick = 'buy'; state.q = ''; nav.redraw(); } }, icon('plus'), ' Kauf'),
      h('button.btn.primary.big.wf-gold', { onclick: () => { state.tab = 'pick'; state.pick = 'sell'; state.q = ''; nav.redraw(); } }, icon('plus'), ' Verkauf')));
    page.append(h('div.wf-stats',
      h('div.ad-stat', h('small', 'Gewinn / Verlust'), h('b', { class: profit < 0 ? 'wf-bad' : 'wf-good' }, money(profit))),
      h('div.ad-stat', h('small', 'Lagerwert'), h('b', money(stockVal))),
      h('div.ad-stat', h('small', 'Gekauft für'), h('b', money(bought))),
      h('div.ad-stat', h('small', 'Verkauft (netto)'), h('b', money(sold)))));
    if (warn.length) page.append(h('p.muted.small', `Hinweis: Bei ${warn.length} Verkäufen fehlt der passende Einkauf (Bestand zu klein). Dort zählt der Verkauf ohne Einkaufskosten als Gewinn.`));
    const list = h('div.wf-panel');
    const lastPrice = (id) => { const l = [...trades].filter((t) => t.item === id).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : num(y.ts) - num(x.ts)))[0]; return l ? l.price : null; };
    const per = items.map((i) => ({ i, qty: st[i.id]?.qty || 0, price: lastPrice(i.id) })).sort((x, y) => (x.price ?? 1e12) - (y.price ?? 1e12) || x.i.name.localeCompare(y.i.name, 'de'));
    const paint = () => {
      const rows = per.filter((p) => matches(p.i.name));
      list.replaceChildren(h('div.wf-head', h('span.wf-pc', 'Letzter Preis'), h('span.wf-nm', 'Name'), h('span.wf-av', 'Bestand')),
        ...rows.map((p) => h('button.wf-row.wf-ah', { onclick: () => { state.item = p.i.id; state.tab = 'ij'; nav.redraw(); } },
          h('span.wf-pc', p.price == null ? h('small.muted', '–') : money(p.price)),
          h('span.wf-nm', itemIcon(p.i.cat), h('b', { style: { color: nameColor(p.i.cat) } }, p.i.name)),
          h('span.wf-av', String(p.qty)))),
        rows.length ? '' : h('div.empty.small', h('p', items.length ? 'Kein Item gefunden.' : 'Tippe auf „Kauf“, um zu starten.')));
    };
    page.append(searchField(paint), h('h3.wf-h', 'Items'), list);
    paint();
    page.append(h('div.ad-list', [['ch', 'Diagramme & Auswertung', 'chart'], ['se', 'Gebühr & Backup', 'gear']].map(([k, l, ic]) =>
      h('button.ad-item', { onclick: () => { state.tab = k; nav.redraw(); } }, icon(ic), h('span.ad-i-main', h('b', l)), icon('chevron', 'chev')))));
  }

  /** Journal wie im Auktionshaus: type = 'buy' | 'sell' | null (alle Buchungen des gewählten Items). */
  function journal(type) {
    const { ev } = compute(items, trades);
    const all = ev.filter((e) => (!type || e.t.type === type) && (!state.item || e.t.item === state.item)).sort((a, b) => (a.t.date < b.t.date ? 1 : a.t.date > b.t.date ? -1 : num(b.t.ts) - num(a.t.ts)));
    const list = h('div.wf-panel');
    const total = h('p.muted.small.wf-sum');
    const paint = () => {
      const rows = all.filter((e) => matches(nameOf(e.t.item)));
      const sum = rows.reduce((s, e) => s + (e.t.type === 'sell' ? e.net : -e.gross2), 0);
      list.replaceChildren(...rows.map(row), rows.length ? '' : h('div.empty.small', h('p', 'Keine Einträge.')));
      total.replaceChildren(`${rows.length} Einträge · Summe netto: `, h('span', { class: sum < 0 ? 'wf-bad' : 'wf-good' }, money(sum)));
    };
    all.forEach((e) => { e.gross2 = e.t.qty * e.t.price; });
    function row(e) {
      const t = e.t, sell = t.type === 'sell';
      return h('button.wf-row', { onclick: () => tradeMenu(t) }, itemIcon(catOf(t.item)),
        h('span.wf-main', h('b', { style: { color: nameColor(catOf(t.item)) } }, nameOf(t.item)), h('small.muted', `${deDate(t.date)} · ${t.qty} × `, money(t.price)),
          sell ? h('small.muted', 'Preis ', money(e.gross), ' · AH-Anteil ', money(e.gross - e.net)) : null),
        h('span.wf-side', h('small.muted', sell ? (type ? 'Netto' : 'Verkauf') : (type ? 'Preis' : 'Kauf')), sell ? h('b.wf-good', money(e.net)) : h('b', money(e.gross2))));
    }
    if (!state.item) page.append(searchField(paint));
    page.append(list, total);
    paint();
    if (state.item) page.append(h('div.ad-actions', h('button.btn.wf-gold', { onclick: () => tradeForm(null, 'buy', state.item) }, icon('plus'), ' Kauf'), h('button.btn.wf-gold', { onclick: () => tradeForm(null, 'sell', state.item) }, icon('plus'), ' Verkauf')));
  }

  // ------------------------------------------------------------ Erfassen: erst Item wählen, dann Menge und Preis
  function picker() {
    const sell = state.pick === 'sell';
    page.append(...head(sell ? 'Verkauf: Item wählen' : 'Kauf: Item wählen', { back: { label: 'Zurück', onclick: back() } }));
    const list = h('div.wf-panel');
    const paint = () => {
      const rows = items.filter((i) => matches(i.name));
      list.replaceChildren(...rows.map((i) => h('button.wf-row', { onclick: () => tradeForm(null, state.pick, i.id) }, itemIcon(i.cat), h('span.wf-main', h('b', { style: { color: nameColor(i.cat) } }, i.name), h('small.muted', i.cat || '')), icon('chevron', 'chev'))),
        h('button.wf-row.wf-new', { onclick: () => itemForm(null, (it) => tradeForm(null, state.pick, it.id)) }, h('span.wf-ic.wf-plus', icon('plus')), h('span.wf-main', h('b', 'Neues Item …'))));
    };
    page.append(searchField(paint), list);
    paint();
  }
  function tradeForm(t, type, itemId) {
    const it = items.find((i) => i.id === (t ? t.item : itemId));
    if (!it) return;
    const p = parts(t ? t.price : 0);
    formSheet({
      title: `${t ? 'Bearbeiten' : type === 'sell' ? 'Verkauf' : 'Kauf'}: ${it.name}`,
      fields: [
        { key: 'qty', label: 'Menge', type: 'number', value: t ? String(t.qty) : '' },
        { key: 'g', label: 'Gold', type: 'number', value: t && p.g ? String(p.g) : '' },
        { key: 's', label: 'Silber', type: 'number', value: t && (p.s || p.g) ? String(p.s) : '' },
        { key: 'c', label: 'Kupfer', type: 'number', value: t && p.c ? String(p.c) : '' },
        { key: 'per', label: 'Der Preis gilt …', type: 'select', options: [{ value: 'unit', label: 'pro Stück' }, { value: 'all', label: 'für alle zusammen' }], value: 'unit' },
      ],
      onSubmit: async (v) => {
        const n = (x) => { const y = Number(String(x || '0').replace(',', '.')); return Number.isFinite(y) ? y : NaN; };
        const qty = n(v.qty), g = n(v.g), s = n(v.s), c = n(v.c);
        if (!(qty > 0)) return 'Bitte eine Menge größer 0 eingeben.';
        if ([g, s, c].some((x) => !(x >= 0))) return 'Bitte Gold, Silber und Kupfer als Zahlen eingeben.';
        let price = g + s / 100 + c / 10000;
        if (!(price > 0)) return 'Bitte einen Preis eingeben.';
        if (v.per === 'all') price = Math.round(price / qty * 1e6) / 1e6;
        const rec = t ? { ...t, qty, price } : { id: newId(), type, item: it.id, qty, price, date: today(), fee: type === 'sell' ? fee : 0, ts: Date.now() };
        await api.set('trades', t ? trades.map((x) => (x.id === t.id ? rec : x)) : [...trades, rec]);
        toast(`${rec.type === 'sell' ? 'Verkauf' : 'Kauf'} gespeichert`);
        state.tab = 'ov'; state.item = '';
        nav.redraw();
      },
    });
  }
  function tradeMenu(t) {
    actionSheet(`${t.type === 'buy' ? 'Kauf' : 'Verkauf'}: ${nameOf(t.item)}`, [
      { label: 'Bearbeiten', icon: 'edit', onclick: () => tradeForm(t) },
      { label: 'Löschen', icon: 'trash', danger: true, onclick: async () => { if (await confirmDialog('Eintrag löschen?', { danger: true, ok: 'Löschen' })) await api.set('trades', trades.filter((x) => x.id !== t.id)); } },
    ]);
  }
  function itemForm(i = null, then = null) {
    formSheet({
      title: i ? 'Item bearbeiten' : 'Neues Item',
      fields: [{ key: 'name', label: 'Name', type: 'text', value: i?.name || '' }, { key: 'cat', label: 'Art (bestimmt das Symbol)', type: 'select', options: CATS, value: i?.cat || 'Kraut' }],
      onSubmit: async (v) => {
        const name = v.name.trim();
        if (!name) return 'Bitte einen Namen eingeben.';
        if (items.some((x) => x.id !== i?.id && x.name.toLowerCase() === name.toLowerCase())) return 'Dieses Item gibt es schon.';
        const rec = { id: i?.id || newId(), name, cat: v.cat };
        await api.set('items', i ? items.map((x) => (x.id === i.id ? rec : x)) : [...items, rec]);
        if (then) setTimeout(() => then(rec), 50);
      },
    });
  }
  function itemMenu(i) {
    const n = trades.filter((t) => t.item === i.id).length;
    actionSheet(i.name, [
      { label: 'Umbenennen / Symbol ändern', icon: 'edit', onclick: () => itemForm(i) },
      { label: 'Item löschen', hint: n ? `Mit ${n} Buchungen` : '', icon: 'trash', danger: true, onclick: async () => {
        if (!(await confirmDialog(n ? `„${i.name}“ und ${n} Buchungen löschen?` : `„${i.name}“ löschen?`, { danger: true, ok: 'Löschen' }))) return;
        await api.set('trades', trades.filter((t) => t.item !== i.id)); await api.set('items', items.filter((x) => x.id !== i.id)); state.tab = 'ov'; state.item = ''; nav.redraw();
      } },
    ]);
  }

  // ------------------------------------------------------------ Diagramme (optional) und Backup
  function filterBar() {
    const d = (k) => h('input.input', { type: 'date', value: state[k], onchange: (e) => { state[k] = e.target.value; nav.redraw(); } });
    return h('div.ad-card', h('div', { style: { display: 'grid', gap: '8px' } },
      h('label', h('small.muted', 'Von'), d('from')), h('label', h('small.muted', 'Bis'), d('to')),
      h('label', h('small.muted', 'Item'), h('select.input', { onchange: (e) => { state.item = e.target.value; nav.redraw(); } },
        [h('option', { value: '' }, 'Alle'), ...items.map((i) => h('option', { value: i.id, selected: i.id === state.item }, i.name))])),
      (state.from || state.to || state.item) ? h('button.btn.small', { onclick: () => { state.from = state.to = state.item = ''; nav.redraw(); } }, 'Zurücksetzen') : null));
  }
  function charts() {
    const { ev } = compute(items, trades);
    const fe = ev.filter((e) => inF(e.t));
    let cum = 0; const byDay = {};
    fe.filter((e) => e.t.type === 'sell').forEach((e) => { cum += e.profit; byDay[e.t.date] = cum; });
    const mon = {};
    fe.forEach((e) => { const m = e.t.date.slice(0, 7); mon[m] = (mon[m] || 0) + (e.t.type === 'sell' ? e.net : -e.t.qty * e.t.price); });
    const itRows = items.filter((i) => !state.item || i.id === state.item).map((i) => [i.name, fe.filter((e) => e.t.item === i.id).reduce((s, e) => s + e.profit, 0), fe.some((e) => e.t.item === i.id)]).filter((r) => r[2]).map((r) => [r[0], r[1]]);
    if (!state.chartItem || !items.some((i) => i.id === state.chartItem)) state.chartItem = items[0]?.id || '';
    const ci = state.item || state.chartItem;
    const pts = (type) => fe.filter((e) => e.t.item === ci && e.t.type === type).map((e) => [e.t.date, e.t.price]);
    page.append(filterBar());
    page.append(card('Gewinn über die Zeit (kumuliert)', chartBox(line([{ color: '#C8A24A', pts: Object.entries(byDay) }], (v) => fmt(v, 0)))));
    page.append(card('Handelsbilanz pro Monat', chartBox(bars(Object.keys(mon).sort().map((m) => [m.slice(5) + '/' + m.slice(2, 4), mon[m]])))));
    page.append(card('Gewinn pro Item', chartBox(bars(itRows))));
    page.append(card('Preisverlauf pro Stück',
      state.item ? null : h('select.input', { onchange: (e) => { state.chartItem = e.target.value; nav.redraw(); } }, items.map((i) => h('option', { value: i.id, selected: i.id === ci }, i.name))),
      chartBox(line([{ color: '#EF4444', pts: pts('buy'), name: 'Einkauf' }, { color: '#22C55E', pts: pts('sell'), name: 'Verkauf' }], (v) => fmt(v, 1)))));
  }
  function settings() {
    
    page.append(card('AH-Anteil (Standard)', h('div.ad-actions', h('button.btn', { onclick: () => formSheet({ title: 'Standard-Gebühr', fields: [{ key: 'f', label: 'Prozent', type: 'number', value: String(fee).replace('.', ',') }],
      onSubmit: async (v) => { const f = Number(String(v.f).replace(',', '.')); if (!(f >= 0 && f <= 100)) return 'Bitte 0 bis 100 eingeben.'; await api.set('fee', f); } }) }, `${fmt(fee, 1)} % ändern`)),
      h('p.muted.small', 'Gilt für neue Verkäufe, bestehende behalten ihren Anteil.')));
    const miss = missingItems(items);
    page.append(card('Start-Items', h('p.muted.small', miss.length ? `${miss.length} Start-Items fehlen bei dir. Ergänzen legt sie ohne Buchungen an, nichts wird gelöscht oder geändert.` : 'Alle Start-Items sind vorhanden.'),
      h('div.ad-actions', h('button.btn', { disabled: !miss.length, onclick: async () => { await api.set('items', [...items, ...miss]); toast(`${miss.length} Items ergänzt`); } }, 'Start-Items ergänzen'))));
    page.append(card('Backup', h('p.muted.small', 'Die Daten werden mit dem Orbit-Abgleich gesichert. Zusätzlich kannst du sie als Datei speichern.'),
      h('div.ad-actions', h('button.btn.primary', { onclick: exportFile }, icon('export'), ' Export'), h('button.btn', { onclick: importFile }, icon('download'), ' Import'))));
  }
  async function exportFile() {
    const name = `wowforever-backup-${today()}.json`, blob = new Blob([JSON.stringify({ app: 'wowforever', version: 1, data: { items, trades, fee } }, null, 1)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); toast('Backup gespeichert: ' + name);
  }
  function importFile() {
    const inp = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text()), d = j.data || j;
        if (j.app !== 'wowforever' || !Array.isArray(d.items) || !Array.isArray(d.trades)) throw new Error('x');
        if (!(await confirmDialog(`Import ersetzt alle WoW-Daten durch ${d.items.length} Items und ${d.trades.length} Buchungen.`, { danger: true, ok: 'Ersetzen' }))) return;
        await api.set('items', d.items); await api.set('trades', d.trades); await api.set('fee', num(d.fee) >= 0 ? num(d.fee) : 5);
        toast('Import erfolgreich.');
      } catch { toast('Das ist keine gültige WoW-Forever-Backup-Datei.'); }
    };
    document.body.append(inp); inp.click(); setTimeout(() => inp.remove(), 60000);
  }
}

// ---------------------------------------------------------------- Diagramme
const chartBox = (svg) => { const d = h('div.ad-chartwrap'); d.innerHTML = svg; return d; };
const empty = '<p class="muted">Noch keine Daten.</p>';
function line(series, fmtY = (v) => fmt(v, 0)) {
  const all = series.flatMap((s) => s.pts); if (!all.length) return empty;
  const W = 340, H = 190, L = 44, B = 22, T = 8, R = 8;
  const xs = all.map((p) => Date.parse(p[0])); let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) x1 = x0 + 864e5;
  let y0 = Math.min(0, ...all.map((p) => p[1])), y1 = Math.max(0, ...all.map((p) => p[1])); if (y0 === y1) y1 = y0 + 1;
  const X = (d) => L + (Date.parse(d) - x0) / (x1 - x0) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let o = `<svg class="ad-chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
  for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4, y = Y(v); o += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text class="ax" x="${L - 5}" y="${y + 4}" text-anchor="end">${fmtY(v)}</text>`; }
  o += `<text class="ax" x="${L}" y="${H - 6}">${deDate(new Date(x0).toISOString())}</text><text class="ax" x="${W - R}" y="${H - 6}" text-anchor="end">${deDate(new Date(x1).toISOString())}</text>`;
  for (const s of series) if (s.pts.length) o += `<polyline fill="none" stroke="${s.color}" stroke-width="2.5" points="${s.pts.map((p) => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>` + s.pts.map((p) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3" fill="${s.color}"/>`).join('');
  o += '</svg>';
  if (series.length > 1) o += '<div class="muted small">' + series.map((s) => `<span style="color:${s.color}">●</span> ${s.name}`).join(' &nbsp; ') + '</div>';
  return o;
}
function bars(rows) {
  if (!rows.length) return empty;
  const colW = 44, L = 44, B = 50, T = 8, n = rows.length, W = Math.max(300, L + n * colW + 8), H = 220;
  let y0 = Math.min(0, ...rows.map((r) => r[1])), y1 = Math.max(0, ...rows.map((r) => r[1])); if (y0 === y1) y1 = y0 + 1;
  const Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let o = `<svg class="ad-chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
  for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4, y = Y(v); o += `<line class="grid" x1="${L}" x2="${W - 4}" y1="${y}" y2="${y}"/><text class="ax" x="${L - 5}" y="${y + 4}" text-anchor="end">${fmt(v, 0)}</text>`; }
  rows.forEach((r, i) => {
    const x = L + i * colW + 7, w = colW - 14, lb = r[0].length > 9 ? r[0].slice(0, 8) + '…' : r[0];
    o += `<rect x="${x}" y="${Math.min(Y(r[1]), Y(0))}" width="${w}" height="${Math.max(1, Math.abs(Y(r[1]) - Y(0)))}" rx="3" fill="${r[1] >= 0 ? '#22C55E' : '#EF4444'}"/>`;
    o += `<text class="ax" transform="translate(${x + w / 2},${H - B + 12}) rotate(35)">${esc(lb)}</text>`;
  });
  return o + '</svg>';
}
