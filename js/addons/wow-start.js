// Startdaten für WoW Forever (Dennis' Items aus Journal und Suchansicht sowie die im Auktionshaus-Journal sichtbaren Käufe/Verkäufe, 9.–15.12.2026).
// Nur Spieldaten. Werden einmalig beim ersten Öffnen eingetragen und lassen sich danach frei ändern.

export const CATS = ['Fläschchen', 'Trank', 'Elixier', 'Kraut', 'Material', 'Ausrüstung'];

export const ITEMS = [
  ['Fläschchen der natürlichen Aggression', 'Fläschchen'], ['Fläschchen der natürlichen Präzision', 'Fläschchen'], ['Fläschchen mit chromatischem Widerstand', 'Fläschchen'],
  ['Erheblicher Trank der Raserei', 'Trank'], ['Großer Naturschutztrank', 'Trank'], ['Naturschutztrank', 'Trank'], ['Erheblicher Heiltrank', 'Trank'],
  ['Feuerwasser der Winterfelle', 'Elixier'], ['Elixier des Mungos', 'Elixier'],
  ['Grabmoos', 'Kraut'], ['Sonnengras', 'Kraut'], ['Goldener Sansam', 'Kraut'], ['Bergsilberweisling', 'Kraut'], ['Traumblatt', 'Kraut'], ['Pestblüte', 'Kraut'],
  ['Würgerebe', 'Kraut'], ['Gromsblut', 'Kraut'], ['Königsblut', 'Kraut'], ["Arthas' Tränen", 'Kraut'], ['Raffiniertes Tiefsteinsalz', 'Material'],
  ['Flitzdistel', 'Kraut'], ['Mahrblatt', 'Kraut'], ['Dämonensalbei', 'Kraut'], ['Thoriumerz', 'Material'], ['Elementarerde', 'Material'],
  ['Drachenfeuertrank', 'Trank'], ['Elixier der großen Stärke', 'Elixier'],
  ['Fläschchen der Titanen', 'Fläschchen'], ['Fläschchen der natürlichen Genauigkeit', 'Fläschchen'], ['Fläschchen mit oberster Macht', 'Fläschchen'], ['(Schattenklinge) 48', 'Ausrüstung'],
];

// Käufe: [Tag im Dezember, Item, Menge, Preis pro Stück in Gold]
export const BUYS = [
  [9, 'Naturschutztrank', 20, 0.05],
  [10, 'Naturschutztrank', 20, 0.1274], [10, 'Naturschutztrank', 20, 0.1274], [10, 'Erheblicher Heiltrank', 13, 0.3599], [10, 'Erheblicher Heiltrank', 13, 0.3599],
  [10, 'Grabmoos', 100, 0.2002], [10, 'Grabmoos', 100, 0.2002], [10, 'Naturschutztrank', 2, 0.04], [10, 'Naturschutztrank', 2, 0.04],
  [10, 'Großer Naturschutztrank', 20, 1.5998], [10, 'Großer Naturschutztrank', 20, 1.5998],
  [10, 'Fläschchen mit chromatischem Widerstand', 1, 25.4998], [10, 'Fläschchen mit chromatischem Widerstand', 1, 25.4998], [10, 'Fläschchen mit chromatischem Widerstand', 1, 25.4998],
  [12, 'Erheblicher Trank der Raserei', 40, 1.3598],
  [15, 'Elixier des Mungos', 40, 0.8493], [15, 'Feuerwasser der Winterfelle', 40, 0.7908], [15, 'Feuerwasser der Winterfelle', 160, 0.7908],
  [15, 'Fläschchen der natürlichen Präzision', 1, 30.3967], [15, 'Fläschchen der natürlichen Aggression', 1, 38.7],
];
// Verkäufe: [Tag, Item, Menge, Preis gesamt in Gold (vor AH-Anteil)]
export const SELLS = [
  [10, 'Sonnengras', 8, 3.0776], [10, 'Gromsblut', 9, 7.236], [10, 'Gromsblut', 53, 43.7515], [10, 'Königsblut', 2, 0.0238], [10, 'Sonnengras', 8, 3.0776],
  [14, 'Pestblüte', 1, 0.1542], [14, 'Pestblüte', 1, 0.1472], [14, 'Raffiniertes Tiefsteinsalz', 1, 22.2599],
  [15, 'Gromsblut', 33, 26.6277], [15, 'Bergsilberweisling', 19, 2.8196], [15, 'Würgerebe', 72, 3.5568], [15, 'Pestblüte', 32, 8.304],
  [15, "Arthas' Tränen", 11, 4.5947], [15, 'Sonnengras', 17, 3.9015], [15, 'Goldener Sansam', 4, 0.916], [15, 'Bergsilberweisling', 14, 1.9306],
  [15, 'Traumblatt', 23, 17.2431], [15, 'Goldener Sansam', 12, 2.61], [15, 'Traumblatt', 6, 4.6254], [15, 'Gromsblut', 12, 8.5008],
];

/** Start-Items, die noch fehlen (Vergleich nach Name, Groß-/Kleinschreibung egal). Ids sind fest, damit Geräte nicht doppeln. */
export function missingItems(existing) {
  const have = new Set(existing.map((i) => i.name.toLowerCase()));
  return ITEMS.map(([name, cat], i) => ({ id: 'wi' + i, name, cat })).filter((x) => !have.has(x.name.toLowerCase()));
}

export function startData() {
  const items = ITEMS.map(([name, cat], i) => ({ id: 'wi' + i, name, cat }));
  const id = (n) => items.find((x) => x.name === n).id;
  const trades = [];
  const add = (type, [d, n, q, p]) => {
    const date = `2026-12-${String(d).padStart(2, '0')}`;
    trades.push({ id: 'wt' + trades.length, type, item: id(n), qty: q, price: Math.round((type === 'buy' ? p : p / q) * 1e6) / 1e6, date, fee: type === 'sell' ? 5 : 0, ts: Date.parse(date) + trades.length });
  };
  BUYS.forEach((r) => add('buy', r)); SELLS.forEach((r) => add('sell', r));
  return { items, trades };
}
