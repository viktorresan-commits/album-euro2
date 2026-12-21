import { FACTS } from "../data/facts.ts";
import { HISTORY } from "../data/history.ts";
import { ISSUE } from "../data/issue-prices.ts";
import { marketQuote } from "../data/values.ts";
import type { Grade, Holding, PricePoint } from "./collection.ts";
import { contentId } from "./content-id.ts";
import { mintPlan, ownedMintLetters } from "./mint-variants.ts";
import { baseHistory, dbBase, dbRows, dbStamp } from "./price-db.ts";

export type SeriesPoint = PricePoint;

const DAY = 24 * 60 * 60 * 1000;

function isoOk(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function point(partial: PricePoint): PricePoint {
  return {
    date: partial.date,
    price: partial.price,
    source: partial.source,
    note: partial.note,
    mint: partial.mint,
    grade: partial.grade,
  };
}

/** Punti veri, dal facciale (o dal prezzo di emissione) fino alle quotazioni. Una lettera non vede lo storico di un'altra. */
export function seriesPoints(
  coin: { id: string; year: number; face?: number; medal?: boolean },
  holding: Holding | null,
  letter: string | null,
): SeriesPoint[] {
  if (coin.medal) return [];
  const issued = FACTS[coin.id]?.issued ?? `${coin.year}-01-01`;
  const issue = ISSUE[coin.id];
  const first = issue
    ? point({ date: issue.date, price: issue.price, source: issue.source, note: issue.note, mint: null, grade: null })
    : point({
        date: issued,
        price: coin.face ?? 2,
        source: "facciale",
        note: "Valore facciale all'emissione",
        mint: null,
        grade: null,
      });
  const rows: SeriesPoint[] = [first];
  if (!letter) {
    for (const row of baseHistory(coin.id)) {
      if (row.t !== "storico") continue;
      rows.push(point({ date: row.d, price: row.p, source: row.s, note: row.n, mint: null, grade: null }));
    }
  }
  const history = letter ? (holding?.variants?.[letter]?.history ?? []) : (holding?.history ?? []);
  for (const row of history) {
    if (letter && row.mint && row.mint !== letter) continue;
    if (!letter && row.mint) continue;
    rows.push(row);
  }
  const sightings = letter ? (holding?.variants?.[letter]?.sightings ?? []) : (holding?.sightings ?? []);
  for (const seen of sightings) {
    rows.push(point({ date: seen.date, price: seen.price, source: seen.source || "vista", note: "", mint: letter, grade: null }));
  }
  const market = marketQuote(letter ? `${coin.id}@${letter}` : coin.id);
  if (market) {
    rows.push(point({ date: market.asOf, price: market.price, source: market.source, note: market.note, mint: letter, grade: null }));
  }
  const paidAt = letter ? holding?.variants?.[letter]?.paidAt : holding?.paidAt;
  const paid = letter ? holding?.variants?.[letter]?.paid : holding?.paid;
  if (paid != null && paidAt && isoOk(paidAt)) {
    rows.push(point({ date: paidAt, price: paid, source: "pagato", note: "Prezzo pagato", mint: letter, grade: null }));
  }
  const byKey = new Map<string, SeriesPoint>();
  for (const row of rows) {
    if (!isoOk(row.date) || !Number.isFinite(row.price) || row.price < 0) continue;
    byKey.set(`${row.date}|${row.source}|${row.mint ?? ""}|${row.price}`, row);
  }
  return [...byKey.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const LETTERS = new Set(["A", "D", "F", "G", "J"]);
const SHORT: Record<string, string> = { coincard: "Coincard", proof: "Fondo specchio", proofrev: "Fondo specchio invertito", colorata: "Colorata", set: "Cofanetto" };

export type VariantSeries = { key: string; label: string; points: SeriesPoint[] };

/**
 * Lo storico delle confezioni (coincard, fondo specchio, serie): dal prezzo ufficiale di emissione al valore di catalogo.
 * Entra solo la confezione di cui una fonte dà il prezzo di emissione: senza quello non c'è un punto di partenza vero,
 * perché una coincard non è mai costata 2 euro.
 */
export function variantSeries(id: string): VariantSeries[] {
  const hist = HISTORY[id] ?? [];
  if (hist.length === 0) return [];
  const base = dbBase(id);
  const stamp = dbStamp();
  const out: VariantSeries[] = [];
  const seen = new Set<string>();
  for (const row of dbRows(id)) {
    if (row === base || (base && row.v === base.v && row.l === base.l) || LETTERS.has(row.v)) continue;
    const key = `${row.v}|${row.l}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const mine = hist.filter((item) => item.v === row.v && item.l === row.l);
    if (!mine.some((item) => item.t === "emissione")) continue;
    const points = mine.map((item) => point({ date: item.d, price: item.p, source: item.s, note: item.n, mint: null, grade: null }));
    points.push(point({ date: stamp.asOf, price: row.p, source: stamp.source, note: stamp.note, mint: null, grade: null }));
    points.sort((a, b) => a.date.localeCompare(b.date));
    out.push({ key, label: SHORT[row.v] ?? row.v, points });
  }
  const count = new Map<string, number>();
  for (const item of out) count.set(item.label, (count.get(item.label) ?? 0) + 1);
  return out.map((item) => {
    const detail = item.key.split("|")[1];
    if (item.key.startsWith("set|") && detail) return { ...item, label: detail.charAt(0).toUpperCase() + detail.slice(1) };
    return (count.get(item.label) ?? 0) > 1 && detail ? { ...item, label: detail.charAt(0).toUpperCase() + detail.slice(1) } : item;
  });
}

/** Un cofanetto non ha un facciale da 2 euro. Entra solo un prezzo vero con data: il pagato, se la data c'è. */
export function setSeriesPoints(set: {
  paid: number | null;
  boughtAt: string;
  history?: { date: string; price: number; source: string }[];
}): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  if (set.paid != null && isoOk(set.boughtAt) && set.paid >= 0) {
    out.push(point({ date: set.boughtAt, price: set.paid, source: "pagato", note: "Prezzo pagato", mint: null, grade: null }));
  }
  for (const row of set.history ?? []) {
    if (!isoOk(row.date) || !(row.price > 0)) continue;
    out.push(point({ date: row.date, price: row.price, source: row.source || "ricerca online", note: "Prezzo trovato online", mint: null, grade: null }));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

function realQuoteDate(date: string, price: number, source: string): string | null {
  if (!isoOk(date) || !(price > 0) || !source.trim() || source === "facciale" || source === "pagato") return null;
  return date;
}

/** Quotazioni vere sulle monete che hai, non sul catalogo intero. Il pagato e il facciale non contano. */
export function albumQuoteCoverage(
  coins: { id: string; custom?: boolean; medal?: boolean }[],
  holdings: Record<string, Holding>,
): { quoted: number; owned: number; latest: string } {
  let quoted = 0;
  let owned = 0;
  let latest = "";
  for (const coin of coins) {
    if (coin.custom || coin.medal) continue;
    const holding = holdings[coin.id];
    if (!holding || holding.qty < 1) continue;
    owned += 1;
    const dates: string[] = [];
    const take = (date: string, price: number, source: string) => {
      const ok = realQuoteDate(date, price, source);
      if (ok) dates.push(ok);
    };
    for (const row of holding.history ?? []) take(row.date, row.price, row.source);
    for (const row of holding.sightings ?? []) take(row.date, row.price, row.source);
    const generic = marketQuote(coin.id);
    if (generic) take(generic.asOf, generic.price, generic.source);
    for (const letter of ownedMintLetters(holding)) {
      const variant = holding.variants?.[letter];
      for (const row of variant?.history ?? []) take(row.date, row.price, row.source);
      for (const row of variant?.sightings ?? []) take(row.date, row.price, row.source);
      const letterQuote = marketQuote(`${coin.id}@${letter}`);
      if (letterQuote) take(letterQuote.asOf, letterQuote.price, letterQuote.source);
    }
    if (dates.length === 0) continue;
    quoted += 1;
    for (const date of dates) if (date > latest) latest = date;
  }
  return { quoted, owned, latest };
}

export function historyMove(points: SeriesPoint[]): { from: number; to: number; pct: number; up: boolean } | null {
  if (points.length < 2) return null;
  const from = points[0].price;
  const to = points[points.length - 1].price;
  if (from <= 0) return null;
  const pct = ((to - from) / from) * 100;
  return { from, to, pct, up: pct >= 0 };
}

export function gapIsLong(a: string, b: string): boolean {
  const left = Date.parse(`${a}T12:00:00Z`);
  const right = Date.parse(`${b}T12:00:00Z`);
  if (Number.isNaN(left) || Number.isNaN(right)) return false;
  return Math.abs(right - left) > 730 * DAY;
}

export type ImportRow = {
  id: string;
  mint: string | null;
  date: string;
  price: number;
  grade: Grade | null;
  source: string;
  note: string;
};

export type ImportRejected = { index: number; reason: string };

export function parseHistoricalImport(
  text: string,
  known: Set<string>,
): { ok: true; rows: ImportRow[]; rejected: ImportRejected[] } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "Il file non è un JSON valido." };
  }
  if (!json || typeof json !== "object") return { ok: false, error: "Il file non ha la forma attesa." };
  const body = json as { app?: unknown; tipo?: unknown; prezzi?: unknown };
  if (body.app !== "album-euro2") return { ok: false, error: "Questo file non è di Album €2." };
  if (body.tipo !== "prezzi-storici") return { ok: false, error: "Questo non è un file di prezzi storici." };
  if (!Array.isArray(body.prezzi)) return { ok: false, error: "Manca l'elenco dei prezzi." };
  const rows: ImportRow[] = [];
  const rejected: ImportRejected[] = [];
  body.prezzi.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") {
      rejected.push({ index, reason: "riga vuota" });
      return;
    }
    const row = raw as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    if (!known.has(id)) {
      rejected.push({ index, reason: `id sconosciuto${id ? `: ${id}` : ""}` });
      return;
    }
    const date = typeof row.data === "string" ? row.data.trim() : "";
    if (!isoOk(date)) {
      rejected.push({ index, reason: "data non valida" });
      return;
    }
    const price = typeof row.prezzo === "number" ? row.prezzo : Number(row.prezzo);
    if (!Number.isFinite(price) || price <= 0) {
      rejected.push({ index, reason: "prezzo non valido" });
      return;
    }
    const source = typeof row.fonte === "string" ? row.fonte.trim() : "";
    if (!source) {
      rejected.push({ index, reason: "fonte vuota" });
      return;
    }
    const mintRaw = typeof row.zecca === "string" ? row.zecca.trim() : "";
    const plan = mintPlan(id);
    if (mintRaw) {
      if (!plan || !plan.some((item) => item.letter === mintRaw)) {
        rejected.push({ index, reason: "zecca non prevista per questa moneta" });
        return;
      }
    }
    const gradeRaw = typeof row.conservazione === "string" ? row.conservazione : "";
    const grade = gradeRaw === "circolata" || gradeRaw === "fdc" || gradeRaw === "fs" ? gradeRaw : null;
    rows.push({
      id,
      mint: mintRaw || null,
      date,
      price: Math.round(price * 100) / 100,
      grade,
      source,
      note: typeof row.nota === "string" ? row.nota.trim() : "",
    });
  });
  return { ok: true, rows, rejected };
}

/** Stessa moneta, zecca, data e fonte: si aggiorna, non si duplica. */
export function applyHistoricalRows(holdings: Record<string, Holding>, rows: ImportRow[]): Record<string, Holding> {
  const next = { ...holdings };
  for (const row of rows) {
    const current = next[row.id] ?? {
      qty: 0,
      grade: null,
      forTrade: false,
      note: "",
      valueOverride: null,
      paid: null,
      paidAt: null,
      sightings: [],
      mints: [],
      addedAt: null,
      variants: {},
      history: [],
      mintReview: false,
    };
    const point: PricePoint = {
      date: row.date,
      price: row.price,
      source: row.source,
      note: row.note,
      mint: row.mint,
      grade: row.grade,
    };
    if (row.mint) {
      const variant = current.variants[row.mint] ?? {
        qty: 0,
        grade: null,
        forTrade: false,
        note: "",
        valueOverride: null,
        paid: null,
        paidAt: null,
        sightings: [],
        addedAt: null,
        history: [],
      };
      const history = variant.history.filter((item) => !(item.date === row.date && item.source === row.source && item.mint === row.mint));
      history.push(point);
      history.sort((a, b) => (a.date < b.date ? -1 : 1));
      next[row.id] = { ...current, variants: { ...current.variants, [row.mint]: { ...variant, history } } };
      continue;
    }
    const history = (current.history ?? []).filter((item) => !(item.date === row.date && item.source === row.source && !item.mint));
    history.push(point);
    history.sort((a, b) => (a.date < b.date ? -1 : 1));
    next[row.id] = { ...current, history };
  }
  return next;
}

export function importSummary(rows: ImportRow[], rejected: ImportRejected[]): { lines: number; coins: number; rejected: number } {
  return {
    lines: rows.length,
    coins: new Set(rows.map((row) => contentId(row.id).id)).size,
    rejected: rejected.length,
  };
}
