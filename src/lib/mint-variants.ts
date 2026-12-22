import { FACTS, MINT_CITY } from "../data/facts.ts";
import { estimatedUnit, isMint, marketQuote, quotedUnit } from "../data/values.ts";
import type { Grade, Holding, MintVariant } from "./collection.ts";

export type MintPlan = { letter: string; label: string; mintage: number | null };

const GERMAN = ["A", "D", "F", "G", "J"] as const;

/**
 * Varianti di zecca con fonte.
 * Germania: cinque zecche su commemorative e ordinarie (A D F G J).
 * Grecia 2002: due conii, Atene senza segno e S (zecca finlandese).
 * Fonte delle quantità greche: European Numismatics, pagina 2 euro Grecia.
 * Senza una fonte non si crea la variante.
 */
export function mintPlan(id: string): MintPlan[] | null {
  if (id.startsWith("de-") || id.startsWith("ord-de-1-")) {
    const shares = FACTS[id]?.mints;
    return GERMAN.map((letter) => ({
      letter,
      label: MINT_CITY[letter] ?? letter,
      mintage: shares?.find((row) => row.letter === letter)?.mintage ?? null,
    }));
  }
  if (id === "ord-gr-1-2002") {
    return [
      { letter: "EL", label: "Atene", mintage: 75_340_055 },
      { letter: "S", label: "Helsinki", mintage: 70_000_000 },
    ];
  }
  return null;
}

export function blankVariant(): MintVariant {
  return {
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
}

/** Divide la quantità sulle lettere spuntate. Il resto va sulla prima, nell'ordine del piano. */
export function splitChecked(qty: number, checked: string[], plan: string[]): Record<string, number> {
  const ordered = plan.filter((letter) => checked.includes(letter));
  const out: Record<string, number> = {};
  if (ordered.length === 0 || qty <= 0) return out;
  const base = Math.floor(qty / ordered.length);
  const rest = qty - base * ordered.length;
  ordered.forEach((letter, index) => {
    out[letter] = base + (index === 0 ? rest : 0);
  });
  return out;
}

export function ownedMintLetters(holding: Holding): Set<string> {
  const out = new Set<string>();
  for (const [letter, variant] of Object.entries(holding.variants ?? {})) {
    if ((variant?.qty ?? 0) > 0) out.add(letter);
  }
  return out;
}

export function assignedQty(holding: Holding): number {
  let n = 0;
  for (const variant of Object.values(holding.variants ?? {})) n += variant?.qty ?? 0;
  return n;
}

export type PriceSource = "tuo" | "quotazione" | "stima" | "facciale";

/** Vale secondo me, poi la quotazione di quella lettera, poi quella generica, poi la stima solo se la tiratura di zecca è nota. */
export function variantUnit(
  coin: { id: string; face?: number; mintage?: number | null; ordinary?: boolean; custom?: boolean; medal?: boolean; code?: string; series?: string | null; year?: number },
  holding: Holding,
  letter: string,
): { price: number; source: PriceSource } {
  const plan = mintPlan(coin.id) ?? [];
  const variant = holding.variants?.[letter] ?? blankVariant();
  if (variant.valueOverride != null && Number.isFinite(variant.valueOverride)) {
    return { price: round2(variant.valueOverride), source: "tuo" };
  }
  if (holding.valueOverride != null && Number.isFinite(holding.valueOverride)) {
    return { price: round2(holding.valueOverride), source: "tuo" };
  }
  // Regola dell'album: una moneta tua vale il facciale finché non è segnata fior di conio o fondo specchio.
  if (holding.qty > 0 && !coin.custom && !coin.medal && !isMint(variant.grade ?? holding.grade)) {
    return { price: coin.face ?? 2, source: "facciale" };
  }
  const seen = variant.sightings?.at(-1);
  if (seen) return { price: seen.price, source: "quotazione" };
  const letterQuote = marketQuote(`${coin.id}@${letter}`);
  if (letterQuote) return { price: letterQuote.price, source: "quotazione" };
  const genericSeen = holding.sightings?.at(-1);
  if (genericSeen) return { price: genericSeen.price, source: "quotazione" };
  const generic = marketQuote(coin.id);
  if (generic) return { price: generic.price, source: "quotazione" };
  const share = plan.find((row) => row.letter === letter);
  const priced = {
    id: coin.id,
    code: coin.code ?? "",
    year: coin.year ?? 2000,
    face: coin.face,
    mintage: share?.mintage ?? coin.mintage,
    custom: coin.custom,
    medal: coin.medal,
    ordinary: coin.ordinary,
    series: null,
  };
  if (share?.mintage != null && !coin.ordinary && !coin.custom && !coin.medal) {
    const price = estimatedUnit({ ...priced, mintage: share.mintage, ordinary: false, custom: false, medal: false, face: coin.face ?? 2 }, variant.grade ?? holding.grade, null);
    return { price, source: "stima" };
  }
  return { price: coin.face ?? 2, source: "facciale" };
}

export function sourceLabel(source: PriceSource, letterMintKnown: boolean): string {
  if (source === "tuo") return "Inserito da te";
  if (source === "quotazione") return "Quotazione";
  if (source === "stima") return "Stima sulla tiratura di questa zecca";
  return letterMintKnown ? "Facciale" : "Facciale, tiratura per zecca non nota";
}

/** Valore dei pezzi sciolti. Le lettere hanno il loro prezzo; il resto usa la quotazione generica. */
export function looseValue(
  coin: { id: string; face?: number; mintage?: number | null; ordinary?: boolean; custom?: boolean; medal?: boolean; code?: string; series?: string | null; year?: number },
  holding: Holding,
): { valued: number; nominal: number; pieces: number } {
  const face = coin.face ?? 2;
  const plan = mintPlan(coin.id);
  const pieces = Math.max(holding.qty, assignedQty(holding));
  if (!plan || coin.medal) {
    const unit = quotedUnit(
      { id: coin.id, code: coin.code ?? "", year: coin.year ?? 2000, face: coin.face, mintage: coin.mintage, custom: coin.custom, medal: coin.medal, ordinary: coin.ordinary },
      holding,
      holding.grade,
    ).price;
    return { valued: round2(pieces * unit), nominal: round2(pieces * (coin.medal ? 0 : face)), pieces };
  }
  let valued = 0;
  let assigned = 0;
  for (const row of plan) {
    const qty = holding.variants?.[row.letter]?.qty ?? 0;
    if (qty < 1) continue;
    assigned += qty;
    valued += qty * variantUnit(coin, holding, row.letter).price;
  }
  const rest = Math.max(0, pieces - assigned);
  if (rest > 0) {
    valued +=
      rest *
      quotedUnit(
        { id: coin.id, code: coin.code ?? "", year: coin.year ?? 2000, face: coin.face, mintage: coin.mintage, custom: coin.custom, medal: coin.medal, ordinary: coin.ordinary },
        holding,
        holding.grade,
      ).price;
  }
  return { valued: round2(valued), nominal: round2(pieces * face), pieces };
}

export function catalogUnitInSet(
  coin: { id: string; face?: number; mintage?: number | null; ordinary?: boolean; custom?: boolean; medal?: boolean; code?: string; series?: string | null; year?: number },
  grade: Grade | null,
  mint: string | null,
  holding?: Holding | null,
): number {
  const hold = holding ?? emptyHold();
  // Regola dell'album: dentro un cofanetto non segnato fior di conio, la moneta vale il facciale.
  if (!isMint(grade) && !coin.custom && !coin.medal && (holding?.valueOverride == null)) return coin.face ?? 2;
  if (mint && mintPlan(coin.id)) {
    return variantUnit(coin, { ...hold, grade: hold.grade ?? grade }, mint).price;
  }
  return quotedUnit(
    { id: coin.id, code: coin.code ?? "", year: coin.year ?? 2000, face: coin.face, mintage: coin.mintage, custom: coin.custom, medal: coin.medal, ordinary: coin.ordinary },
    // La divisione per stato riguarda i pezzi sciolti, non la moneta dentro il cofanetto.
    holding ? { ...holding, split: undefined } : null,
    // Dentro un cofanetto l'ordinaria resta al facciale: il catalogo anno per anno vale per la moneta sciolta.
    coin.ordinary ? null : grade,
  ).price;
}

function emptyHold(): Holding {
  return {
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
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
