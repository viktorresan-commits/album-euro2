export type ValuePoint = {
  date: string;
  nominal: number;
  estimated: number;
  /** Totale con le quotazioni. I punti vecchi non ce l’hanno: lì resta la stima. */
  valued?: number;
  pieces: number;
};

export function pointValue(point: ValuePoint): number {
  return point.valued ?? point.estimated;
}

export function todayISO(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return todayISO(date);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Una voce al giorno. Oltre il tetto, gli anni passati restano una voce al mese e si buttano le più vecchie. */
export function pushHistory(history: ValuePoint[], point: ValuePoint, cap = 400): ValuePoint[] {
  const byDate = new Map<string, ValuePoint>();
  for (const item of history) byDate.set(item.date, item);
  byDate.set(point.date, point);
  let points = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (points.length <= cap) return points;
  const year = point.date.slice(0, 4);
  const months = new Map<string, ValuePoint>();
  const current: ValuePoint[] = [];
  for (const item of points) {
    if (item.date.slice(0, 4) < year) months.set(item.date.slice(0, 7), item);
    else current.push(item);
  }
  points = [...months.values(), ...current].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (points.length <= cap) return points;
  return points.slice(points.length - cap);
}

export function sliceHistory(points: ValuePoint[], today: string, span: "6m" | "1y" | "all"): ValuePoint[] {
  if (span === "all") return points;
  const cut = addDays(today, span === "6m" ? -183 : -366);
  return points.filter((point) => point.date >= cut);
}

export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("it");
}

export function levenshtein(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const next = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    next[0] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(next[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      if (next[j] < rowMin) rowMin = next[j];
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j += 1) prev[j] = next[j];
  }
  return prev[b.length];
}

type Searchable = {
  id: string;
  title: string;
  country: string;
  code: string;
  year: number;
  description: string;
};

/** Il titolo ufficiale non dice Kelly: la ricerca dell'esempio deve comunque trovarla. */
const ALIAS: Record<string, string> = {
  "mc-2007-1": "kelly grace kelly",
};

export function groupSearch<T extends Searchable>(
  coins: T[],
  raw: string,
): { exact: T[]; fuzzy: T[]; related: T[]; priceMax: number | null } {
  const folded = fold(raw).replace(/€/g, " ").replace(/\s+/g, " ").trim();
  const sotto = folded.match(/^sotto\s+(\d+(?:[.,]\d+)?)/);
  if (sotto) return { exact: [], fuzzy: [], related: [], priceMax: Number(sotto[1].replace(",", ".")) };
  const tokens = folded.split(" ").filter(Boolean);
  if (tokens.length === 0) return { exact: [], fuzzy: [], related: [], priceMax: null };
  const exact: T[] = [];
  const fuzzy: T[] = [];
  const related: T[] = [];
  for (const coin of coins) {
    const extra = ALIAS[coin.id] ?? "";
    const hay = fold(`${coin.title} ${coin.country} ${coin.code} ${coin.year} ${coin.description} ${extra}`);
    if (tokens.every((token) => hay.includes(token))) {
      exact.push(coin);
      continue;
    }
    const words = fold(`${coin.title} ${coin.country} ${extra}`).split(/[^a-z0-9]+/).filter((word) => word.length > 2);
    const fuzzyHit = tokens.some((token) => {
      if (/^\d+$/.test(token) || token.length < 4) return false;
      return words.some((word) => levenshtein(token, word) <= 2);
    });
    if (fuzzyHit) {
      fuzzy.push(coin);
      continue;
    }
    if (tokens.some((token) => token.length >= 3 && !/^\d+$/.test(token) && (fold(coin.title).includes(token) || fold(coin.country).includes(token)))) {
      related.push(coin);
    }
  }
  return { exact, fuzzy, related, priceMax: null };
}

export function isFreshSighting(holding: { sightings?: { date: string }[] } | undefined, today: string, days = 30): boolean {
  const last = holding?.sightings?.at(-1);
  if (!last?.date) return false;
  const then = Date.parse(`${last.date.slice(0, 10)}T12:00:00`);
  const now = Date.parse(`${today}T12:00:00`);
  if (Number.isNaN(then) || Number.isNaN(now)) return false;
  return now - then < days * 86_400_000 && now - then >= 0;
}

export function planPriceRun(ids: string[], holdings: Record<string, { sightings?: { date: string }[] } | undefined>, today: string): { fresh: string[]; todo: string[] } {
  const fresh: string[] = [];
  const todo: string[] = [];
  for (const id of ids) {
    if (isFreshSighting(holdings[id], today)) fresh.push(id);
    else todo.push(id);
  }
  return { fresh, todo };
}

export function minutesFor(count: number): number {
  return Math.max(1, Math.ceil((count * 2) / 60));
}

export type Split = { delta: number; added: number | null; movement: number | null };

/** added null = non si può scomporre, perché manca addedAt su monete già in album. */
export function decomposeValue(thenEstimated: number, todayEstimated: number, addedValue: number | null): Split {
  const delta = round2(todayEstimated - thenEstimated);
  if (addedValue == null) return { delta, added: null, movement: null };
  const added = round2(addedValue);
  return { delta, added, movement: round2(todayEstimated - added - thenEstimated) };
}

export function addedValueOf(
  rows: { qty: number; medal?: boolean; estimated: number; addedAt: string | null }[],
  afterDate: string,
): number | null {
  const owned = rows.filter((row) => row.qty > 0 && !row.medal);
  if (owned.some((row) => row.addedAt == null)) return null;
  return round2(owned.filter((row) => row.addedAt != null && row.addedAt > afterDate).reduce((sum, row) => sum + row.estimated * row.qty, 0));
}

export function topRisers(
  rows: { id: string; title: string; country: string; sightings: { price: number; date: string; source?: string }[] }[],
  today: string,
): { id: string; title: string; country: string; now: number; delta: number }[] {
  const cut = addDays(today, -183);
  const scored: { id: string; title: string; country: string; now: number; delta: number }[] = [];
  for (const row of rows) {
    const list = [...(row.sightings ?? [])].filter((item) => item.date).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (list.length < 2) continue;
    const latest = list[list.length - 1];
    if (latest.date < cut) continue;
    const before = [...list].reverse().find((item) => item.date <= cut);
    const ref = before ?? list[0];
    if (ref.date === latest.date) continue;
    const delta = round2(latest.price - ref.price);
    if (delta <= 0) continue;
    scored.push({ id: row.id, title: row.title, country: row.country, now: latest.price, delta });
  }
  return scored.sort((a, b) => b.delta - a.delta).slice(0, 3);
}
