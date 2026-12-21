import { quotedUnit } from "../data/values.ts";
import { contentId } from "./content-id.ts";
import { holdingOf, type Holding } from "./collection.ts";
import { mintPlan, ownedMintLetters } from "./mint-variants.ts";

export type AlbumScope = "commemorative" | "ordinarie" | "tutte";

export type AlbumFilter = {
  scope: AlbumScope;
  view: string;
  year: number | "tutti" | "prima";
  country: string;
  bucket: string;
  layout: "elenco" | "vetrina";
  onlyCommon: boolean;
  query: string;
  focus: "rare" | "cheap" | "quasi" | null;
};

type Row = {
  id: string;
  year: number;
  country: string;
  code: string;
  title: string;
  description: string;
  series: string | null;
  ordinary?: boolean;
  custom?: boolean;
  medal?: boolean;
  face?: number;
  mintage?: number | null;
};

function matchesQuery(coin: Row, query: string): boolean {
  if (!query) return true;
  const hay = `${coin.title} ${coin.description} ${coin.country} ${coin.code} ${coin.year}`.toLocaleLowerCase("it");
  return hay.includes(query);
}

function containedIds(sets: { qty: number; contents: string[] }[]): Set<string> {
  const ids = new Set<string>();
  for (const set of sets) {
    if (set.qty < 1) continue;
    for (const raw of set.contents) ids.add(contentId(raw).id);
  }
  return ids;
}

/**
 * Elenco visibile. In Album, «Tutte» mostra le schede anche se la quantità è zero:
 * nasconderle lasciava l'album vuoto a 0 schede.
 */
export function filterAlbum<T extends Row>(
  entries: T[],
  holdings: Record<string, Holding>,
  sets: { qty: number; contents: string[] }[],
  opts: AlbumFilter,
): T[] {
  const yearFrac = new Map<number, number>();
  if (opts.focus === "quasi") {
    const stat = new Map<number, { all: number; owned: number }>();
    for (const coin of entries) {
      if (coin.custom) continue;
      const row = stat.get(coin.year) ?? { all: 0, owned: 0 };
      row.all += 1;
      if (holdingOf(holdings, coin.id).qty > 0) row.owned += 1;
      stat.set(coin.year, row);
    }
    for (const [year, row] of stat) yearFrac.set(year, row.all ? row.owned / row.all : 0);
  }
  const contained = containedIds(sets);
  const q = opts.query.trim().toLocaleLowerCase("it");
  return entries.filter((coin) => {
    if (opts.scope === "commemorative" && coin.ordinary) return false;
    if (opts.scope === "ordinarie" && !coin.ordinary) return false;
    if (opts.view === "catalogo" && opts.year === "prima") {
      if (!coin.custom || coin.year >= 2004) return false;
    } else if (opts.view === "catalogo" && !coin.custom && opts.year !== "tutti" && coin.year !== opts.year) {
      return false;
    }
    if (opts.country !== "tutti" && coin.country !== opts.country) return false;
    if (opts.onlyCommon && opts.year !== "prima" && coin.series !== "comune") return false;
    if (!matchesQuery(coin, q)) return false;
    const holding = holdingOf(holdings, coin.id);
    const ownedNow = holding.qty > 0 || contained.has(coin.id);
    if ((opts.view === "album" || opts.view === "doppioni") && opts.bucket === "doppioni" && holding.qty < 2) return false;
    if ((opts.view === "album" || opts.view === "doppioni") && opts.bucket === "scambio" && !holding.forTrade) return false;
    if ((opts.view === "album" || opts.view === "catalogo") && opts.bucket === "zecca") {
      const plan = mintPlan(coin.id);
      if (!plan || !ownedNow) return false;
      const ownedLetters = ownedMintLetters(holding);
      if (ownedLetters.size === 0 || ownedLetters.size >= plan.length) return false;
    }
    if (opts.view === "doppioni" && holding.qty < 2) return false;
    if (opts.view === "catalogo") {
      if (opts.bucket === "album" && !ownedNow) return false;
      if (opts.bucket === "mancanti" && ownedNow) return false;
      if (opts.bucket === "doppioni" && holding.qty < 2) return false;
      if (opts.bucket === "scambio" && !holding.forTrade) return false;
      if (opts.focus === "rare") {
        if (coin.custom || coin.medal || ownedNow) return false;
        if (coin.mintage == null || coin.mintage >= 100_000) return false;
      }
      if (opts.focus === "cheap") {
        if (coin.custom || coin.medal || ownedNow) return false;
        if (quotedUnit({ id: coin.id, code: coin.code, year: coin.year, face: coin.face, mintage: coin.mintage, custom: coin.custom, medal: coin.medal, ordinary: coin.ordinary }, holding, holding.grade).price >= 5) return false;
      }
      if (opts.focus === "quasi") {
        if (coin.custom || ownedNow) return false;
        if ((yearFrac.get(coin.year) ?? 0) < 0.8) return false;
      }
    }
    return true;
  });
}
