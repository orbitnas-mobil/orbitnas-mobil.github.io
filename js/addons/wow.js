// WoW Forever: Untermenü für WoW-Tools. Erstes Tool: Auktionshaus-Trader (Items, Käufe/Verkäufe, Gewinn nach Durchschnittskosten).
// Daten (Add-on de.dennis.orbit-wow): items [{id,name,cat}], trades [{id,type,item,qty,price,date,fee,ts}], fee (Standard-Gebühr in %).

import { h, icon, toast, actionSheet, confirmDialog } from '../util.js';
import { head, formSheet, stat, card, fmt, num, parseNum, deDate, today, validDate, newId } from './ui.js';

const state = { tool: null, tab: 'ov', from: '', to: '', item: '', chartItem: '' };
const gold = (v) => fmt(v) + ' g';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Beim Öffnen aus der Startseite immer zuerst das Untermenü zeigen. */
export const enter = () => { state.tool = null; state.tab = 'ov'; };

/** Gewinn nach Durchschnittskosten. Gleiches Datum: Käufe zuerst, dann Eingabereihenfolge. */
export function compute(items, trades) {
  const name = (id) => items.find((i) => i.id === id)?.name || '(gelöscht)';
  const tr = [...trades].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.type === b.type ? num(a.ts) - num(b.ts) : a.type === 'buy' ? -1 : 1));
  const st = {}, ev = [], warn = [];
  for (const t of tr) {
    const s = st[t.item] || (st[t.item] = { qty: 0, avg: 0 });
    if (t.type === 'buy') { const c = s.qty * s.avg + t.qty * t.price; s.qty += t.qty; s.avg = s.qty ? c / s.qty : 0; ev.push({ t, profit: 0 }); }
    else {
      const net = t.qty * t.price * (1 - num(t.fee) / 100), cost = t.qty * s.avg;
      if (t.qty > s.qty + 1e-9) warn.push(`${name(t.item)} (${deDate(t.date)}): mehr verkauft als im Bestand`);
      s.qty = Math.max(0, s.qty - t.qty);
      ev.push({ t, profit: net - cost, net });
    }
  }
  return { ev, st, warn };
}

export async function render(el, api, nav) {
  const items = api.get('items', []);
  const trades = api.get('trades', []);
  const fee = api.get('fee', 5);
  const page = h('div.ad-page');
  el.append(page);
  if (!state.tool) return menu();
  return trader();

  // ------------------------------------------------------------ Untermenü
  function menu() {
    page.append(...head('WoW Forever', { back: { label: 'Orbit', onclick: nav.hub } }));
    page.append(h('div.ad-tiles', h('a.ad-tile', { href: '#/a/wow', style: { '--c': '#22C55E' }, onclick: (e) => { e.preventDefault(); state.tool = 'trader'; state.tab = 'ov'; nav.redraw(); } },
      h('span.ad-tile-i', icon('chart')), h('b', 'Auktionshaus-Trader'), h('small.muted', trades.length ? `${trades.length} Buchungen` : 'Käufe, Verkäufe, Gewinn'))));
    page.append(h('p.muted.small', 'Weitere Tools folgen später.'));
  }

  // ------------------------------------------------------------ Trader
  function inF(t) { return (!state.from || t.date >= state.from) && (!state.to || t.date <= state.to) && (!state.item || t.item === state.item); }
  function nameOf(id) { return items.find((i) => i.id === id)?.name || '(gelöscht)'; }

  function trader() {
    if (state.item && !items.some((i) => i.id === state.item)) state.item = '';
    const sub = state.tab !== 'ov';
    const titles = { ch: 'Diagramme', bu: state.item ? nameOf(state.item) : 'Alle Buchungen', se: 'Gebühr & Backup' };
    page.append(...head(sub ? titles[state.tab] : 'Auktionshaus-Trader', { back: sub ? { label: 'Zurück', onclick: () => { state.tab = 'ov'; state.item = ''; nav.redraw(); } } : { label: 'WoW Forever', onclick: () => { state.tool = null; nav.redraw(); } },
      right: state.tab === 'bu' && state.item ? [h('button.nav-btn', { 'aria-label': 'Item', onclick: () => itemMenu(items.find((i) => i.id === state.item)) }, icon('more'))] : [] }));
    if (state.tab === 'ch') return overview(false);
    if (state.tab === 'bu') return bookings();
    if (state.tab === 'se') return settings();
    overview(true);
  }

  function filterBar() {
    const d = (k) => h('input.input', { type: 'date', value: state[k], onchange: (e) => { state[k] = e.target.value; nav.redraw(); } });
    return h('div.ad-card', h('div', { style: { display: 'grid', gap: '8px' } },
      h('label', h('small.muted', 'Von'), d('from')), h('label', h('small.muted', 'Bis'), d('to')),
      h('label', h('small.muted', 'Item'), h('select.input', { onchange: (e) => { state.item = e.target.value; nav.redraw(); } },
        [h('option', { value: '' }, 'Alle'), ...items.map((i) => h('option', { value: i.id, selected: i.id === state.item }, i.name))])),
      (state.from || state.to || state.item) ? h('button.btn.small', { onclick: () => { state.from = state.to = state.item = ''; nav.redraw(); } }, 'Zurücksetzen') : null));
  }

  function overview(home) {
    const { ev, st, warn } = compute(items, trades);
    const fe = ev.filter((e) => home || inF(e.t));
    const profit = fe.reduce((s, e) => s + e.profit, 0);
    const stockVal = Object.entries(st).filter(([id]) => home || !state.item || id === state.item).reduce((s, [, x]) => s + x.qty * x.avg, 0);
    if (!home) page.append(filterBar());
    if (warn.length) page.append(h('p.err-text.small', warn.map((w) => '⚠ ' + w).join('\n')));
    if (home) page.append(h('div.ad-stats3', stat('Gewinn / Verlust', gold(profit), '', profit < 0 ? 'var(--danger)' : '#22C55E'), stat('Lagerwert', gold(stockVal), 'Ø-Einkauf'), stat('Buchungen', String(fe.length))));
    const per = items.filter((i) => home || !state.item || i.id === state.item).map((i) => {
      const ts = fe.filter((e) => e.t.item === i.id), b = ts.filter((e) => e.t.type === 'buy').map((e) => e.t), s = ts.filter((e) => e.t.type === 'sell').map((e) => e.t);
      const bq = b.reduce((a, t) => a + t.qty, 0), sq = s.reduce((a, t) => a + t.qty, 0);
      return { i, qty: st[i.id]?.qty || 0, avgB: bq ? b.reduce((a, t) => a + t.qty * t.price, 0) / bq : null, avgS: sq ? s.reduce((a, t) => a + t.qty * t.price, 0) / sq : null, profit: ts.reduce((a, e) => a + e.profit, 0), has: ts.length > 0 };
    });
    if (home) {
      page.append(h('div.ad-actions', h('button.btn.primary.big', { onclick: () => tradeForm(null, 'buy') }, icon('plus'), ' Kauf'), h('button.btn.primary.big', { onclick: () => tradeForm(null, 'sell') }, icon('plus'), ' Verkauf')));
      page.append(h('div.ad-list', per.map((p) => h('button.ad-item', { onclick: () => { state.item = p.i.id; state.tab = 'bu'; nav.redraw(); } },
        h('span.ad-i-main', h('b', p.i.name), h('small.muted', `Bestand ${p.qty}`)),
        h('span.ad-i-side', h('b', { style: { color: p.profit < 0 ? 'var(--danger)' : p.profit > 0 ? '#22C55E' : '' } }, gold(p.profit)))))));
      if (!per.length) page.append(h('div.empty.small', h('p', 'Noch nichts erfasst. Tippe auf „Kauf“, um zu starten.')));
      page.append(h('div.ad-list', [['ch', 'Diagramme & Auswertung', 'chart'], ['bu', 'Alle Buchungen', 'list'], ['se', 'Gebühr & Backup', 'gear']].map(([k, l, ic]) => h('button.ad-item', { onclick: () => { state.item = ''; state.tab = k; nav.redraw(); } }, icon(ic), h('span.ad-i-main', h('b', l)), icon('chevron', 'chev')))));
      return;
    }
    // Diagramme
    let cum = 0; const byDay = {};
    fe.filter((e) => e.t.type === 'sell').forEach((e) => { cum += e.profit; byDay[e.t.date] = cum; });
    const mon = {};
    fe.forEach((e) => { const m = e.t.date.slice(0, 7); mon[m] = (mon[m] || 0) + (e.t.type === 'sell' ? e.net : -e.t.qty * e.t.price); });
    if (!state.chartItem || !items.some((i) => i.id === state.chartItem)) state.chartItem = items[0]?.id || '';
    const ci = state.item || state.chartItem;
    const pts = (type) => fe.filter((e) => e.t.item === ci && e.t.type === type).map((e) => [e.t.date, e.t.price]);
    page.append(card('Gewinn über die Zeit (kumuliert)', chartBox(line([{ color: '#22C55E', pts: Object.entries(byDay) }], (v) => fmt(v, 0)))));
    page.append(card('Handelsbilanz pro Monat', chartBox(bars(Object.keys(mon).sort().map((m) => [m.slice(5) + '/' + m.slice(2, 4), mon[m]])))));
    page.append(card('Gewinn pro Item', chartBox(bars(per.filter((p) => p.has).map((p) => [p.i.name, p.profit])))));
    page.append(card('Preisverlauf pro Stück',
      state.item ? null : h('select.input', { onchange: (e) => { state.chartItem = e.target.value; nav.redraw(); } }, items.map((i) => h('option', { value: i.id, selected: i.id === ci }, i.name))),
      chartBox(line([{ color: '#EF4444', pts: pts('buy'), name: 'Einkauf' }, { color: '#22C55E', pts: pts('sell'), name: 'Verkauf' }], (v) => fmt(v, 1)))));
  }

  function bookings() {
    const { ev } = compute(items, trades);
    const list = ev.filter((e) => inF(e.t)).reverse();
    page.append(state.item ? null : filterBar());
    if (!list.length) page.append(h('div.empty.small', h('p', 'Keine Buchungen.')));
    page.append(h('div.ad-list', list.map((e) => { const t = e.t; return h('button.ad-item', { onclick: () => tradeMenu(t) },
      h('span.ad-i-main', h('b', `${t.type === 'buy' ? 'Kauf' : 'Verkauf'}: ${nameOf(t.item)}`), h('small.muted', `${deDate(t.date)} · ${t.qty} × ${gold(t.price)}${t.type === 'sell' ? ` · Gebühr ${fmt(t.fee, 1)} %` : ''}`)),
      h('span.ad-i-side', h('b', t.type === 'sell' ? gold(e.profit) : gold(-t.qty * t.price)), h('small.muted', t.type === 'sell' ? 'Gewinn' : 'Ausgabe'))); })));
  }
  function tradeForm(t = null, type0 = 'buy') {
    const last = [...trades].sort((x, y) => num(y.ts) - num(x.ts))[0];
    formSheet({
      title: t ? 'Buchung bearbeiten' : type0 === 'sell' ? 'Verkauf erfassen' : 'Kauf erfassen',
      fields: [
        { key: 'type', label: 'Art', type: 'select', options: [{ value: 'buy', label: 'Kauf' }, { value: 'sell', label: 'Verkauf' }], value: t?.type || type0 },
        { key: 'item', label: 'Item (bei Neuem einfach den Namen tippen)', type: 'text', value: t ? nameOf(t.item) : (state.item ? nameOf(state.item) : last ? nameOf(last.item) : ''), placeholder: 'z. B. Flask of Titans' },
        { key: 'qty', label: 'Menge', type: 'number', value: t ? String(t.qty) : '' },
        { key: 'price', label: 'Preis pro Stück (Gold)', type: 'number', value: t ? String(t.price).replace('.', ',') : '' },
        { key: 'date', label: 'Datum', type: 'date', value: t?.date || today() },
        { key: 'fee', label: 'AH-Gebühr (%)', type: 'number', value: String(t?.type === 'sell' ? t.fee : fee).replace('.', ','), show: (v) => v.type === 'sell' },
      ],
      onSubmit: async (v) => {
        const nm = v.item.trim(), qty = parseNum(v.qty), price = parseNum(v.price), f = v.fee === '' ? fee : parseNum(v.fee);
        if (!nm) return 'Bitte ein Item eingeben.';
        if (!(qty > 0)) return 'Bitte eine Menge größer 0 eingeben.';
        if (!(price >= 0) || v.price === '') return 'Bitte einen Preis eingeben.';
        if (!validDate(v.date)) return 'Bitte ein gültiges Datum wählen.';
        if (v.type === 'sell' && !(f >= 0 && f <= 100)) return 'Gebühr zwischen 0 und 100 %.';
        let it = items.find((i) => i.name.toLowerCase() === nm.toLowerCase());
        if (!it) { it = { id: newId(), name: nm, cat: '' }; await api.set('items', [...items, it]); }
        const rec = { id: t?.id || newId(), type: v.type, item: it.id, qty, price, date: v.date, fee: v.type === 'sell' ? f : 0, ts: t?.ts || Date.now() };
        await api.set('trades', t ? trades.map((x) => (x.id === t.id ? rec : x)) : [...trades, rec]);
      },
    });
  }
  function tradeMenu(t) {
    actionSheet(`${t.type === 'buy' ? 'Kauf' : 'Verkauf'}: ${nameOf(t.item)}`, [
      { label: 'Bearbeiten', icon: 'edit', onclick: () => tradeForm(t) },
      { label: 'Löschen', icon: 'trash', danger: true, onclick: async () => { if (await confirmDialog('Buchung löschen?', { danger: true, ok: 'Löschen' })) await api.set('trades', trades.filter((x) => x.id !== t.id)); } },
    ]);
  }

  function itemsTab() {
    page.append(h('div.ad-actions', h('button.btn.primary.big', { onclick: () => itemForm() }, icon('plus'), ' Neues Item')));
    if (!items.length) page.append(h('div.empty.small', h('p', 'Noch keine Items (z. B. Flask of Titans).')));
    page.append(h('div.ad-list', items.map((i) => h('button.ad-item', { onclick: () => itemMenu(i) },
      h('span.ad-i-main', h('b', i.name), i.cat ? h('small.muted', i.cat) : null), h('span.ad-i-side', h('small.muted', `${trades.filter((t) => t.item === i.id).length} Buchungen`))))));
  }
  function itemForm(i = null) {
    formSheet({
      title: i ? 'Item bearbeiten' : 'Neues Item',
      fields: [{ key: 'name', label: 'Name', type: 'text', value: i?.name || '' }, { key: 'cat', label: 'Kategorie (optional)', type: 'text', value: i?.cat || '' }],
      onSubmit: async (v) => {
        const name = v.name.trim();
        if (!name) return 'Bitte einen Namen eingeben.';
        if (items.some((x) => x.id !== i?.id && x.name.toLowerCase() === name.toLowerCase())) return 'Dieses Item gibt es schon.';
        const rec = { id: i?.id || newId(), name, cat: v.cat.trim() };
        await api.set('items', i ? items.map((x) => (x.id === i.id ? rec : x)) : [...items, rec]);
      },
    });
  }
  function itemMenu(i) {
    const n = trades.filter((t) => t.item === i.id).length;
    actionSheet(i.name, [
      { label: 'Bearbeiten', icon: 'edit', onclick: () => itemForm(i) },
      { label: 'Löschen', hint: n ? `Mit ${n} Buchungen` : '', icon: 'trash', danger: true, onclick: async () => {
        if (!(await confirmDialog(n ? `„${i.name}“ und ${n} Buchungen löschen?` : `„${i.name}“ löschen?`, { danger: true, ok: 'Löschen' }))) return;
        await api.set('trades', trades.filter((t) => t.item !== i.id)); await api.set('items', items.filter((x) => x.id !== i.id));
      } },
    ]);
  }

  function settings() {
    page.append(card('AH-Gebühr (Standard)', h('div.ad-actions', h('button.btn', { onclick: () => formSheet({ title: 'Standard-Gebühr', fields: [{ key: 'f', label: 'Prozent', type: 'number', value: String(fee).replace('.', ',') }],
      onSubmit: async (v) => { const f = parseNum(v.f); if (!(f >= 0 && f <= 100)) return 'Bitte 0 bis 100 eingeben.'; await api.set('fee', f); } }) }, `${fmt(fee, 1)} % ändern`)),
      h('p.muted.small', 'Gilt für neue Verkäufe, bestehende behalten ihre Gebühr.')));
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
