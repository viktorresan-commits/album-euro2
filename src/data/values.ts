import { ORD_CAT_AS_OF, ORD_CAT_SOURCE, ordinaryCat } from "./ordinarie-cat.ts";
import { COINS, type Coin } from "./coins.ts";
import { MINTAGE } from "./mintages.ts";
import { MARKET, type MarketQuote } from "./quotes.ts";
import type { Grade, Holding } from "../lib/collection.ts";
import { cleanSplit } from "../lib/piece-split.ts";
import { dbBase, dbLetter, dbProof, dbStamp } from "../lib/price-db.ts";

/** Valore facciale. Una commemorativa resta spendibile a 2 euro. */
export const FACE_VALUE = 2;
/** Dal 2027 in poi le monete sono solo annunciate, finché non arrivano tiratura e quotazione. */
export const UPCOMING_YEAR = 2027;
/** Annunciate di cui la zecca o la banca centrale ha già pubblicato il disegno: la foto c'è. */
export const UPCOMING_PHOTOS = new Set(["at-2027-1", "de-2027-1", "ee-2027-1", "ee-2027-2", "fr-2027-2", "mt-2027-1", "mt-2027-2", "si-2027-1", "sk-2027-1", "sk-2027-2"]);

const MICRO = new Set(["AD", "MC", "SM", "VA"]);

/**
 * Stima interna da tiratura, in euro, qualità fior di conio.
 * Non è un prezzo di mercato. Le eccezioni scritte a mano sono state tolte:
 * un numero senza data e senza fonte non è una quotazione.
 */
export function catalogValue(coin: Priced): number {
  if (coin.ordinary) return coin.face ?? FACE_VALUE;
  if (coin.custom) return coin.medal ? 0 : (coin.face ?? FACE_VALUE);
  const mintage = coin.mintage ?? MINTAGE[coin.id];
  if (mintage && mintage > 0) return priceFromMintage(mintage);
  // Annunciata e non ancora emessa: nessuna stima, vale il facciale finché non esce.
  if (coin.year >= UPCOMING_YEAR) return FACE_VALUE;
  return baseValue(coin);
}

const BANDS: { min: number; label: string; price: number }[] = [
  { min: 10_000_000, label: "oltre 10.000.000", price: 3 },
  { min: 5_000_000, label: "tra 5.000.000 e 10.000.000", price: 4 },
  { min: 1_000_000, label: "tra 1.000.000 e 5.000.000", price: 5 },
  { min: 500_000, label: "tra 500.000 e 1.000.000", price: 6 },
  { min: 200_000, label: "tra 200.000 e 500.000", price: 8 },
  { min: 100_000, label: "tra 100.000 e 200.000", price: 18 },
  { min: 70_000, label: "tra 70.000 e 100.000", price: 28 },
  { min: 40_000, label: "tra 40.000 e 70.000", price: 45 },
  { min: 25_000, label: "tra 25.000 e 40.000", price: 80 },
  { min: 15_000, label: "tra 15.000 e 25.000", price: 160 },
  { min: 0, label: "sotto 15.000", price: 280 },
];

/** Ordine di grandezza da fior di conio. La domanda non è la tiratura: Grace Kelly resta fuori da questa scala. */
function priceFromMintage(m: number): number {
  return (BANDS.find((band) => m >= band.min) ?? BANDS[BANDS.length - 1]).price;
}

export function estimateReason(coin: { id: string; mintage?: number | null }): string {
  const mintage = coin.mintage ?? MINTAGE[coin.id] ?? 0;
  if (!mintage) return "Tiratura non pubblicata: la stima segue paese e anno, non è una quotazione.";
  const band = BANDS.find((item) => mintage >= item.min) ?? BANDS[BANDS.length - 1];
  return `tiratura ${band.label} → stima ${formatEUR(band.price)}`;
}

type Priced = {
  id: string;
  code: string;
  year: number;
  series?: Coin["series"];
  face?: number;
  mintage?: number | null;
  custom?: boolean;
  medal?: boolean;
  ordinary?: boolean;
};



function baseValue(coin: Priced): number {
  const y = coin.year;
  switch (coin.code) {
    case "MC":
      if (y >= 2024) return 480;
      if (y >= 2022) return 120;
      if (y >= 2018) return 70;
      if (y >= 2011) return 55;
      return 60;
    case "VA":
      if (y <= 2005) return 95;
      if (y <= 2007) return 70;
      if (y <= 2010) return 45;
      if (y <= 2016) return 32;
      if (y <= 2020) return 26;
      return 22;
    case "SM":
      if (y <= 2005) return 70;
      if (y <= 2008) return 42;
      if (y <= 2012) return 32;
      if (y <= 2018) return 24;
      return 28;
    case "AD":
      if (y <= 2016) return 42;
      if (y <= 2020) return 32;
      return 28;
    case "LU":
      return y <= 2010 ? 6 : 4;
    case "MT":
    case "CY":
    case "SK":
    case "SI":
      return y <= 2011 ? 8 : 5;
    case "EE":
    case "LV":
    case "LT":
      return y <= 2016 ? 7 : 5;
    case "HR":
      return 6;
    default:
      if (coin.series === "lander" || coin.series === "lander-2") return 4;
      if (y <= 2008) return 6;
      if (y <= 2015) return 5;
      return 4;
  }
}

/** Quota del valore non circolato che resta a una moneta circolata. Non esiste un listino: è una stima dichiarata. */
export const CIRCULATED_SHARE = 0.4;

function circulatedFrom(uncirculated: number, face: number): number {
  const part = uncirculated * CIRCULATED_SHARE;
  return Math.max(face, part >= 10 ? Math.round(part) : round2(Math.round(part * 2) / 2));
}

/**
 * Quanto vale circolata: il facciale. Una 2 euro che ha girato vale 2 euro finché qualcuno non la paga di più;
 * quel «di più» entra solo con un prezzo visto o scritto a mano, mai con una stima.
 */
export function circulatedUnit(coin: Priced): number {
  if (coin.medal) return 0;
  return coin.face ?? FACE_VALUE;
}

export function estimatedUnit(coin: Priced, grade: Grade | null, override: number | null): number {
  if (coin.medal) return 0;
  if (override != null && Number.isFinite(override) && override >= 0) return round2(override);
  if (coin.ordinary) return coin.face ?? FACE_VALUE;
  const face = coin.face ?? FACE_VALUE;
  if (coin.custom) return face;
  const catalog = catalogValue(coin);
  if (grade === "fs") return Math.round(catalog * (MICRO.has(coin.code) ? 3 : 2.2));
  if (grade === "circolata") return circulatedFrom(catalog, face);
  return catalog;
}

export type QuoteKind = "vista" | "mercato" | "stima";

/** Prima la quotazione controllata a mano, poi il valore di catalogo del database. `id@lettera` per una zecca. */
export function marketQuote(id: string): MarketQuote | null {
  const hand = MARKET[id];
  if (hand) return hand;
  const plain = ordinaryCat(id);
  if (plain) return { price: plain.price, asOf: ORD_CAT_AS_OF, quality: "non circolata", source: ORD_CAT_SOURCE, note: "Valore di catalogo per la moneta ordinaria di quell'anno, mai circolata." };
  const [base, letter] = id.split("@");
  const row = letter ? dbLetter(base, letter) : dbBase(base);
  if (!row) return null;
  const stamp = dbStamp();
  return { price: row.p, asOf: stamp.asOf, quality: row.l || "non circolata", source: stamp.source, note: stamp.note };
}

/**
 * Valore di catalogo per lo stato scelto. Fondo specchio: la riga proof, se esiste.
 * Circolata: il catalogo vale per monete non circolate, quindi è una stima (vedi circulatedUnit).
 */
function catalogQuote(coin: Priced, grade: Grade | null): { price: number; kind: QuoteKind } | null {
  const base = dbBase(coin.id);
  if (!base) return null;
  if (grade === "circolata") return { price: circulatedUnit(coin), kind: "stima" };
  if (grade === "fs") {
    const proof = dbProof(coin.id);
    if (proof) return { price: proof.p, kind: "mercato" };
  }
  return { price: base.p, kind: "mercato" };
}

export function latestSighting(holding: Holding) {
  const list = holding.sightings ?? [];
  return list.length > 0 ? list[list.length - 1] : null;
}

/** Fior di conio o fondo specchio: gli unici stati in cui conta il prezzo di mercato. */
export function isMint(grade: Grade | null): boolean {
  return grade === "fdc" || grade === "fs";
}

/** Quanti pezzi circolati, fior di conio e con errore, per una moneta tua. Senza divisione, tutti nello stato segnato. */
export function pieceStates(holding: Holding): { circolate: number; fdc: number; errori: number } {
  const qty = Math.max(0, holding.qty);
  const split = cleanSplit(holding.split, qty);
  if (split) return { circolate: qty - split.fdc - split.errori, fdc: split.fdc, errori: split.errori };
  return isMint(holding.grade) ? { circolate: 0, fdc: qty, errori: 0 } : { circolate: qty, fdc: 0, errori: 0 };
}

/**
 * Prezzo per pezzo. Se hai diviso i pezzi per stato (alcuni circolati, alcuni fior di conio, alcuni con errore)
 * è la media dei tuoi pezzi: così prezzo × quantità dà sempre il totale giusto, ovunque venga usato.
 */
export function quotedUnit(coin: Priced, holding: Holding | null, grade: Grade | null): { price: number; kind: QuoteKind } {
  const split = holding ? cleanSplit(holding.split, holding.qty) : null;
  if (!holding || !split) return quotedFlat(coin, holding, grade);
  const { split: _split, ...plain } = holding;
  void _split;
  const worn = quotedFlat(coin, { ...plain, grade: null }, null);
  const mint = quotedFlat(coin, { ...plain, grade: "fdc" }, "fdc");
  const circolate = holding.qty - split.fdc - split.errori;
  const total = circolate * worn.price + split.fdc * mint.price + split.errori * (split.erroriValue ?? worn.price);
  return { price: Math.round((total / holding.qty) * 10000) / 10000, kind: split.fdc > 0 ? mint.kind : worn.kind };
}

/** Prima una rilevazione tua, poi una media di mercato con fonte, altrimenti la stima interna. */
function quotedFlat(
  coin: Priced,
  holding: Holding | null,
  grade: Grade | null,
): { price: number; kind: QuoteKind } {
  const mine = holding && holding.qty > 0 && holding.valueOverride != null;
  // Regola dell'album: una moneta tua, commemorativa o ordinaria, vale il facciale finché non la segni
  // fior di conio o fondo specchio. I prezzi di negozi e catalogo valgono per monete mai circolate.
  if (holding && holding.qty > 0 && !coin.custom && !coin.medal && !isMint(grade)) {
    if (mine) return { price: round2(holding.valueOverride as number), kind: "stima" };
    return { price: circulatedUnit(coin), kind: "stima" };
  }
  const seen = holding ? latestSighting(holding) : null;
  if (seen) return { price: seen.price, kind: "vista" };
  const plain = coin.ordinary ? ordinaryCat(coin.id) : null;
  if (plain && !mine && isMint(grade) && holding && holding.qty > 0) return { price: plain.price, kind: "mercato" };
  const market = coin.custom ? null : MARKET[coin.id];
  if (market && grade === "circolata" && !mine) return { price: circulatedUnit(coin), kind: "stima" };
  if (market) return { price: market.price, kind: "mercato" };
  const fromCatalog = coin.custom || coin.ordinary || coin.medal ? null : catalogQuote(coin, grade);
  if (fromCatalog && !mine) return fromCatalog;
  const estimate =
    holding && holding.qty > 0 ? estimatedUnit(coin, grade, holding.valueOverride) : catalogValue(coin);
  return { price: estimate, kind: "stima" };
}

/** Prezzo di una moneta in uno stato di conservazione: dal catalogo se c'è, altrimenti dalla formula. */
export function gradeUnit(coin: Priced, grade: Grade | null): number {
  if (coin.ordinary && isMint(grade)) return ordinaryCat(coin.id)?.price ?? estimatedUnit(coin, grade, null);
  if (coin.custom || coin.ordinary || coin.medal) return estimatedUnit(coin, grade, null);
  if (grade === "circolata") return circulatedUnit(coin);
  const hand = MARKET[coin.id];
  if (hand && grade !== "fs") return hand.price;
  return catalogQuote(coin, grade)?.price ?? estimatedUnit(coin, grade, null);
}

/** Da dove arriva il numero mostrato accanto a «vale». */
export function valueOrigin(
  coin: Priced,
  holding: Holding,
): { price: number; source: "facciale" | "stima" | "quotazione" | "tuo" } {
  const quote = quotedUnit(coin, holding, holding.grade);
  if (quote.kind === "vista" || quote.kind === "mercato") return { price: quote.price, source: "quotazione" };
  if (holding.valueOverride != null) return { price: quote.price, source: "tuo" };
  if (coin.ordinary || coin.custom || (!coin.medal && !isMint(holding.grade))) return { price: quote.price, source: "facciale" };
  return { price: quote.price, source: "stima" };
}

export type Worth = {
  types: number;
  pieces: number;
  nominal: number;
  /** Somma dei valori da circolata: è il «da» del «da … a …». */
  floor: number;
  catalog: number;
  estimated: number;
  /** Quotazione con fonte dove c’è, altrimenti la stima. È il numero che entra nel totale. */
  valued: number;
  invested: number;
  quoted: number;
  quotedPieces: number;
  medals: number;
};

/** Dal valore da circolata al valore di oggi. Se il valore da circolata non c'è, vale il facciale. */
export function worthSpan(worth: { nominal: number; valued: number; floor?: number }): { low: number; high: number } {
  const base = worth.floor ?? worth.nominal;
  return { low: round2(Math.min(base, worth.valued)), high: round2(Math.max(base, worth.valued)) };
}

export function worthOf(coins: Priced[], holdings: Record<string, Holding>): Worth {
  const out: Worth = {
    types: 0,
    pieces: 0,
    nominal: 0,
    floor: 0,
    catalog: 0,
    estimated: 0,
    valued: 0,
    invested: 0,
    quoted: 0,
    quotedPieces: 0,
    medals: 0,
  };
  for (const coin of coins) {
    const h = holdings[coin.id];
    if (!h || h.qty < 1) continue;
    if (coin.medal) {
      out.medals += h.qty;
      if (h.paid != null && h.paid > 0) out.invested += h.paid;
      continue;
    }
    const face = coin.face ?? FACE_VALUE;
    out.types += 1;
    out.pieces += h.qty;
    out.nominal += h.qty * face;
    out.floor += h.qty * circulatedUnit(coin);
    out.catalog += h.qty * catalogValue(coin);
    out.estimated += h.qty * estimatedUnit(coin, h.grade, h.valueOverride ?? null);
    if (h.paid != null && h.paid > 0) out.invested += h.paid;
    const quote = quotedUnit(coin, h, h.grade);
    out.valued += h.qty * quote.price;
    if (quote.kind !== "stima") {
      out.quoted += h.qty * quote.price;
      out.quotedPieces += h.qty;
    }
  }
  out.nominal = round2(out.nominal);
  out.floor = round2(out.floor);
  out.catalog = round2(out.catalog);
  out.estimated = round2(out.estimated);
  out.valued = round2(out.valued);
  out.invested = round2(out.invested);
  out.quoted = round2(out.quoted);
  return out;
}

export function collectionWorth(holdings: Record<string, Holding>): Worth {
  return worthOf(COINS, holdings);
}

export function formatEUR(value: number): string {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatFace(value: number): string {
  const q = Math.round(value * 1000) / 1000;
  if (Math.abs(q - 0.25) < 1e-6) return "1/4 €";
  if (Math.abs(q - 0.5) < 1e-6) return "1/2 €";
  return formatEUR(q);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
