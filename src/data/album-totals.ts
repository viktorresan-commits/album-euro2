import { knownPiece } from "../lib/known-pieces.ts";
import { circulatedUnit, FACE_VALUE, quotedUnit, worthSpan } from "./values.ts";
import type { Entry } from "./entries.ts";
import type { CoinSet, FreePiece, Holding, MetalQuote } from "../lib/collection.ts";
import { contentId } from "../lib/content-id.ts";
import { catalogUnitInSet, looseValue } from "../lib/mint-variants.ts";

export type MoneyLine = {
  nominal: number;
  /** Valore da circolata: il «da» del «da … a …». */
  floor?: number;
  valued: number;
  estimated: number;
  low: number;
  high: number;
  types: number;
  pieces: number;
};

export type AlbumTotals = {
  commemorative: MoneyLine;
  ordinary: MoneyLine;
  sets: { value: number; count: number; pieces: number; unpriced: number };
  low: number;
  high: number;
  nominal: number;
  valued: number;
  estimated: number;
  pieces: number;
  /** Quante monete commemorative risultano possedute, anche solo perché stanno in un cofanetto. */
  commemorativeOwned: number;
  ordinaryOwned: number;
  ordinaryAll: number;
  spent: number;
  spentOn: number;
  gain: number;
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function setsContaining(sets: CoinSet[]): Set<string> {
  const ids = new Set<string>();
  for (const set of sets) {
    if (set.qty < 1) continue;
    for (const raw of set.contents) ids.add(contentId(raw).id);
  }
  return ids;
}

export function pieceOwned(id: string, holdings: Record<string, Holding>, contained: Set<string>): boolean {
  return (holdings[id]?.qty ?? 0) > 0 || contained.has(id);
}

function emptyLine(): MoneyLine {
  return { nominal: 0, floor: 0, valued: 0, estimated: 0, low: 0, high: 0, types: 0, pieces: 0 };
}

function closeLine(line: MoneyLine): MoneyLine {
  line.nominal = round2(line.nominal);
  line.floor = round2(line.floor ?? line.nominal);
  line.valued = round2(line.valued);
  line.estimated = round2(line.estimated);
  const span = worthSpan(line);
  line.low = span.low;
  line.high = span.high;
  return line;
}

export type MetalBook = { argento: MetalQuote | null; oro: MetalQuote | null };

/** Valore del metallo: peso × titolo × euro al grammo. Null se manca un dato. */
export function metalFloor(piece: FreePiece, metal: MetalBook): number | null {
  // Un pezzo noto dal nome (sterlina, marengo…) ha peso e titolo fissati dal tipo: valgono anche se i campi sono vuoti.
  const known = piece.weight == null || piece.fineness == null ? knownPiece(piece.description) : null;
  const kind = piece.metal === "argento" || piece.metal === "oro" ? piece.metal : known?.metal;
  if (kind !== "argento" && kind !== "oro") return null;
  const quote = metal[kind];
  const weight = piece.weight ?? known?.weight ?? null;
  const fineness = piece.fineness ?? known?.fineness ?? null;
  if (!quote || weight == null || fineness == null) return null;
  return Math.round(weight * (fineness / 1000) * quote.price * 100) / 100;
}

/** Così comincia la fonte dei prezzi letti dalle quotazioni di mercato delle monete d'oro. */
export const MARKET_SOURCE = "Confinvest";

export function freePieceValue(piece: FreePiece, metal: MetalBook): number | null {
  const floor = metalFloor(piece, metal);
  const qty = piece.qty > 0 ? piece.qty : 1;
  // Quotazione di mercato del giorno (denaro): è il prezzo vero, anche quando è poco sotto il valore del solo oro.
  if (piece.value != null && piece.valueSource.startsWith(MARKET_SOURCE)) return Math.round(piece.value * qty * 100) / 100;
  if (piece.value != null && floor != null) return Math.round(Math.max(piece.value, floor) * qty * 100) / 100;
  if (piece.value != null) return Math.round(piece.value * qty * 100) / 100;
  if (floor != null) return Math.round(floor * qty * 100) / 100;
  return null;
}

/** Somma di un cofanetto, un pezzo alla volta. Null se non c'è niente da sommare. */
export function contentValue(
  set: CoinSet,
  byId: Record<string, Entry>,
  metal: MetalBook,
  holdings?: Record<string, Holding>,
): number | null {
  let sum = 0;
  let any = false;
  for (const raw of set.contents ?? []) {
    const slot = contentId(raw);
    const coin = byId[slot.id];
    if (!coin || coin.medal) continue;
    any = true;
    const holding = holdings?.[slot.id] ?? null;
    sum += catalogUnitInSet(coin, set.grade, slot.mint, holding);
  }
  for (const piece of set.freePieces ?? []) {
    const value = freePieceValue(piece, metal);
    if (value == null) continue;
    any = true;
    sum += value;
  }
  return any ? Math.round(sum * 100) / 100 : null;
}

/** Nel totale entra il tuo valore, altrimenti la somma del contenuto, altrimenti il pagato. */
export function setContribution(set: CoinSet, ctx?: { byId: Record<string, Entry>; metal: MetalBook; holdings?: Record<string, Holding> }): number | null {
  if (set.qty < 1) return null;
  // Un prezzo trovato online è per un cofanetto mai aperto: conta solo se l'hai segnato fior di conio o fondo specchio.
  // Un prezzo scritto da te (senza fonte) conta sempre.
  const found = (set.valueSource ?? "") !== "";
  if (set.value != null && Number.isFinite(set.value) && (!found || set.grade === "fdc" || set.grade === "fs")) return round2(set.value * set.qty);
  const content = ctx ? contentValue(set, ctx.byId, ctx.metal, ctx.holdings) : null;
  if (content != null) return round2(content * set.qty);
  if (set.paid != null && Number.isFinite(set.paid)) return round2(set.paid);
  return null;
}

/**
 * Tre righe. Una moneta collegata a un cofanetto conta nel completamento
 * e non nel valore: il valore sta nel cofanetto.
 * Le ordinarie valgono il facciale, salvo «vale secondo me» o una quotazione.
 */
export function albumTotals(
  entries: Entry[],
  holdings: Record<string, Holding>,
  sets: CoinSet[],
  metal: MetalBook = { argento: null, oro: null },
): AlbumTotals {
  const contained = setsContaining(sets);
  const commemorative = emptyLine();
  const ordinary = emptyLine();
  let commemorativeOwned = 0;
  let ordinaryOwned = 0;
  let ordinaryAll = 0;
  let spent = 0;
  let spentOn = 0;
  let gainValue = 0;

  for (const coin of entries) {
    if (coin.custom && !coin.ordinary) {
      const holding = holdings[coin.id];
      if (!holding || holding.qty < 1 || coin.medal) {
        if (holding && holding.qty >= 1 && coin.medal && holding.paid != null) {
          spent += holding.paid;
          spentOn += 1;
          gainValue += 0;
        }
        continue;
      }
    }
    const holding = holdings[coin.id];
    const loose = Boolean(holding && holding.qty >= 1);
    const inSet = contained.has(coin.id);
    if (coin.ordinary) {
      ordinaryAll += 1;
      if (loose || inSet) ordinaryOwned += 1;
    } else if (!coin.custom) {
      if (loose || inSet) commemorativeOwned += 1;
    }
    if (!loose || inSet || coin.medal) continue;
    const line = coin.ordinary ? ordinary : commemorative;
    const money = looseValue(coin, holding);
    const quote = quotedUnit(coin, holding, holding.grade);
    line.types += 1;
    line.pieces += money.pieces;
    line.nominal += money.nominal;
    line.floor = (line.floor ?? 0) + money.pieces * circulatedUnit(coin);
    line.estimated += money.pieces * (coin.ordinary ? (coin.face ?? FACE_VALUE) : quote.price);
    line.valued += money.valued;
    if (holding.paid != null) {
      spent += holding.paid;
      spentOn += 1;
      gainValue += money.valued;
    }
  }

  let setValue = 0;
  let setCount = 0;
  let setPieces = 0;
  let unpriced = 0;
  for (const set of sets) {
    if (set.qty < 1) continue;
    setCount += 1;
    setPieces += set.qty;
    const contribution = setContribution(set, { byId: Object.fromEntries(entries.map((coin) => [coin.id, coin])), metal, holdings });
    if (contribution == null) {
      unpriced += 1;
      continue;
    }
    setValue += contribution;
    if (set.paid != null) {
      spent += set.paid;
      spentOn += 1;
      gainValue += contribution;
    }
  }

  closeLine(commemorative);
  closeLine(ordinary);
  const low = round2(commemorative.low + ordinary.low + setValue);
  const high = round2(commemorative.high + ordinary.high + setValue);
  return {
    commemorative,
    ordinary,
    sets: { value: round2(setValue), count: setCount, pieces: setPieces, unpriced },
    low,
    high,
    nominal: round2(commemorative.nominal + ordinary.nominal),
    valued: round2(commemorative.valued + ordinary.valued + setValue),
    estimated: round2(commemorative.estimated + ordinary.estimated + setValue),
    pieces: commemorative.pieces + ordinary.pieces + setPieces,
    commemorativeOwned,
    ordinaryOwned,
    ordinaryAll,
    spent: round2(spent),
    spentOn,
    gain: round2(gainValue - spent),
  };
}
