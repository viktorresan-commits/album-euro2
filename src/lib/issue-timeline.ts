import type { ValuePoint } from "./album-insights.ts";

/** Una riga per ogni pezzo che possiedi: quando è uscito e quanto pesa, anno per anno. */
export type TimelinePiece = {
  /** Anno di emissione. */
  year: number;
  pieces: number;
  /** Valore sicuro: facciale per le monete, valore di oggi per i cofanetti. */
  sure: number;
  /** Quanto conta nell'album a quella data (facciale, salvo fior di conio). */
  valueAt: (date: string) => number;
  /** Quanto varrebbe a quella data se fosse fior di conio. */
  marketAt: (date: string) => number;
};

/** Prezzo a una data lungo una serie di prezzi datati: retta tra due punti, fermo prima del primo e dopo l'ultimo. */
export function priceAt(points: { date: string; price: number }[], date: string): number | null {
  if (points.length === 0) return null;
  if (date <= points[0].date) return points[0].price;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (date > b.date) continue;
    const from = Date.parse(`${a.date}T12:00:00Z`);
    const to = Date.parse(`${b.date}T12:00:00Z`);
    const at = Date.parse(`${date}T12:00:00Z`);
    if (!(to > from)) return b.price;
    return a.price + ((b.price - a.price) * (at - from)) / (to - from);
  }
  return points[points.length - 1].price;
}

/**
 * Il valore dell'album dalle emissioni a oggi: un punto a fine di ogni anno, l'ultimo è oggi.
 * A ogni anno contano solo i pezzi già usciti. Non dice quando li hai comprati: dice quanto valevano i pezzi che hai adesso.
 * Si parte dal primo anno con una moneta, mai prima di `floorYear`: i pezzi più vecchi (lire, Regno) entrano dal primo punto.
 */
export function issueTimeline(pieces: TimelinePiece[], today: string, floorYear = 1999): ValuePoint[] {
  const nowYear = Number(today.slice(0, 4));
  const years = pieces.map((row) => row.year).filter((year) => Number.isFinite(year) && year > 0 && year <= nowYear);
  if (years.length === 0) return [];
  const modern = years.filter((year) => year >= floorYear);
  const start = modern.length > 0 ? Math.min(...modern) : nowYear;
  const out: ValuePoint[] = [];
  for (let year = start; year <= nowYear; year += 1) {
    const date = year === nowYear ? today : `${year}-12-31`;
    let nominal = 0;
    let valued = 0;
    let market = 0;
    let count = 0;
    for (const row of pieces) {
      if (!(row.year > 0) || row.year > year) continue;
      nominal += row.sure;
      valued += row.valueAt(date);
      market += row.marketAt(date);
      count += row.pieces;
    }
    out.push({ date, nominal: round2(nominal), valued: round2(valued), estimated: round2(Math.max(market, valued)), pieces: count });
  }
  return out;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
