// Parte senza rete della ricerca automatica: leggere le risposte, scegliere la riga giusta, fare i conti.
// Qui non c'è nessuna chiamata: la rete sta in set-lookup.ts.
import { knownPiece } from "./known-pieces.ts";
import { htmlToText, pageHasPrice } from "./price-match.ts";

export type AutoKind = "divisionale" | "proof" | "coincard" | "folder" | "rotolino" | "serie" | "altro";

export const AUTO_KINDS: AutoKind[] = ["divisionale", "proof", "coincard", "folder", "rotolino", "serie", "altro"];

export type SetGuess = {
  kind: AutoKind;
  country: string;
  year: number;
  title: string;
  /** Quante monete si vedono nella confezione. */
  pieces: number | null;
  /** Titolo della 2 euro commemorativa dentro, se si legge. */
  twoEuro: string;
  /** Pezzi in più: «5 euro argento», «20 euro argento»… */
  extras: string;
  /** Emissione comune a tutti i paesi (2007, 2009, 2012, 2015, 2022). */
  common: boolean;
  confidence: "alta" | "media" | "bassa";
};

export type CatalogItem = { title: string; price: number; mintage: number | null; info: string; url: string };

export type Listing = {
  site: string;
  title: string;
  price: number;
  url: string;
  /** Venduto davvero, non solo in vendita. */
  sold: boolean;
  /** La pagina è stata riletta e il numero c'è. */
  verified: boolean;
};

export type PriceSummary = {
  price: number | null;
  basis: "catalogo" | "venduti" | "annunci controllati" | "annunci" | null;
  low: number | null;
  high: number | null;
  used: number;
};

/** Codice paese dell'album → cartella su euro-coins.tv. Non tutti i paesi hanno lì la pagina dei cofanetti: se manca, si va avanti senza catalogo. */
const EC_SLUG: Record<string, string> = {
  be: "belgium",
  de: "germany",
  fi: "finland",
  fr: "france",
  nl: "netherlands",
  va: "vatican",
  sm: "san-marino",
  mc: "monaco",
  at: "austria",
  es: "spain",
  pt: "portugal",
  ie: "ireland",
  gr: "greece",
  lu: "luxembourg",
  si: "slovenia",
  sk: "slovakia",
  mt: "malta",
  cy: "cyprus",
  ee: "estonia",
  lv: "latvia",
  lt: "lithuania",
  ad: "andorra",
  hr: "croatia",
  bg: "bulgaria",
  it: "italy",
};

export function catalogSetsUrl(code: string, year: number): string | null {
  const slug = EC_SLUG[code.trim().toLowerCase()];
  if (!slug || !Number.isInteger(year) || year < 1999 || year > 2100) return null;
  return `https://www.euro-coins.tv/${slug}/euro-coin-sets-${year}`;
}

function decode(text: string): string {
  return text
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function strip(html: string): string {
  return decode(html.replace(/<[^>]+>/g, " "));
}

function euro(raw: string): number | null {
  const clean = raw.trim().replace(/\./g, "").replace(",", ".");
  const n = Number(clean);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** Legge una pagina «Euro Coinsets» di euro-coins.tv: una riga per confezione. */
export function parseSetsPage(html: string): CatalogItem[] {
  const out: CatalogItem[] = [];
  for (const box of html.split('<div class="cat_itembox">').slice(1)) {
    const price = box.match(/class="cat_preis"><a href="([^"]+)"[^>]*>([^<]*)<\/a>/);
    const title = box.match(/class="cat_titel"><a [^>]*>([^<]*)<\/a>/);
    if (!price || !title) continue;
    const value = euro(price[2]);
    if (value == null) continue;
    const info = box.match(/class="cat_info">([\s\S]*?)<\/div>/);
    const text = info ? strip(info[1]) : "";
    const mint = text.match(/Mintage:\s*([\d.]+)/i);
    const href = price[1].startsWith("http") ? price[1] : `https://www.euro-coins.tv/${price[1].replace(/^(\.{1,2}\/)+|^\/+/, "")}`;
    out.push({
      title: decode(title[1]),
      price: value,
      mintage: mint ? Number(mint[1].replace(/\./g, "")) || null : null,
      info: text.replace(/^Mintage:\s*[\d.]+\s*\|?\s*/i, ""),
      url: href,
    });
  }
  return out;
}

const METAL_WORDS: [RegExp, RegExp][] = [
  [/argento|silver|silber/i, /silver/i],
  [/\boro\b|gold/i, /gold/i],
];

/** Mette in testa la riga che somiglia di più a quello che si è riconosciuto. Le altre restano, da scegliere a mano. */
export function rankCatalog(items: CatalogItem[], guess: Pick<SetGuess, "kind" | "extras" | "title">): CatalogItem[] {
  const hint = `${guess.extras} ${guess.title}`;
  const scored = items.map((item, index) => {
    const title = item.title;
    const proof = /proof/i.test(title);
    const card = /coincard/i.test(title);
    const stamp = /stamp|numis|cover|brief/i.test(title);
    let score = 0;
    if (guess.kind === "proof") score += proof ? 6 : -6;
    else if (guess.kind === "coincard") score += card ? 6 : -4;
    else if (guess.kind === "divisionale") score += (proof ? -6 : 3) + (card ? -5 : 0) + (/coin ?set|kms/i.test(title) ? 2 : 0);
    if (guess.kind !== "coincard" && stamp && !/stamp|francoboll|busta/i.test(hint)) score -= 2;
    for (const [asked, shown] of METAL_WORDS) {
      const wants = asked.test(hint);
      const has = shown.test(title);
      if (wants && has) score += 4;
      else if (wants !== has) score -= 4;
    }
    return { item, score, index };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((row) => row.item);
}

function jsonSlice(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Il paese deve essere uno di quelli dell'album, scritto come nell'album. */
export function matchCountry(raw: string, countries: readonly string[]): string {
  const want = fold(raw);
  if (!want) return "";
  const alias: Record<string, string> = {
    vaticano: "citta del vaticano",
    "stato della citta del vaticano": "citta del vaticano",
    vatican: "citta del vaticano",
    italy: "italia",
    germany: "germania",
    france: "francia",
    spain: "spagna",
    olanda: "paesi bassi",
    netherlands: "paesi bassi",
    "repubblica di san marino": "san marino",
  };
  const target = alias[want] ?? want;
  return (
    countries.find((name) => fold(name) === target) ??
    countries.find((name) => fold(name).includes(target) || target.includes(fold(name))) ??
    ""
  );
}

/** Risposta del riconoscimento. Tutto quello che non torna viene scartato, non aggiustato a caso. */
export function readGuess(text: string, countries: readonly string[], thisYear: number): SetGuess | null {
  const raw = jsonSlice(text) as Record<string, unknown> | null;
  if (!raw || raw.found !== true) return null;
  const kind = AUTO_KINDS.includes(raw.kind as AutoKind) ? (raw.kind as AutoKind) : "altro";
  const year = Number(raw.year);
  if (!Number.isInteger(year) || year < 1999 || year > thisYear + 1) return null;
  const common = raw.common === true;
  const country = matchCountry(String(raw.country ?? ""), countries);
  if (!country && !common) return null;
  const pieces = Number(raw.pieces);
  const confidence = raw.confidence === "alta" || raw.confidence === "bassa" ? raw.confidence : "media";
  return {
    kind,
    country,
    year,
    title: String(raw.title ?? "").replace(/\s+/g, " ").trim().slice(0, 140),
    pieces: Number.isInteger(pieces) && pieces > 0 && pieces < 200 ? pieces : null,
    twoEuro: String(raw.twoEuro ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
    extras: String(raw.extras ?? "").replace(/\s+/g, " ").trim().slice(0, 120),
    common,
    confidence,
  };
}

/** Solo https verso un nome di dominio pubblico: niente indirizzi numerici, niente porte, niente rete interna. */
export function publicUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
    if (/^\d+(\.\d+)+$/.test(host)) return null;
    if (/\.(local|internal|lan|localhost|test|invalid)$/.test(host)) return null;
    return url;
  } catch {
    return null;
  }
}

export function siteName(url: URL): string {
  const host = url.hostname.replace(/^www\./, "");
  const known: [RegExp, string][] = [
    [/(^|\.)ebay\./, "eBay"],
    [/(^|\.)catawiki\./, "Catawiki"],
    [/(^|\.)ma-shops\./, "MA-Shops"],
    [/(^|\.)delcampe\./, "Delcampe"],
    [/(^|\.)numista\./, "Numista"],
    [/(^|\.)euro-coins\.tv$|(^|\.)euro-muenzen\.tv$/, "euro-coins.tv"],
    [/(^|\.)subito\.it$/, "Subito"],
    [/(^|\.)numismaticavaresina\.it$/, "Numismatica Varesina"],
  ];
  for (const [re, name] of known) if (re.test(host)) return name;
  return host;
}

/** Risposta della ricerca: al massimo 12 annunci, ognuno con indirizzo pubblico e prezzo sensato. */
export function readListings(text: string): Listing[] {
  const raw = jsonSlice(text) as { listings?: unknown } | null;
  const rows = Array.isArray(raw?.listings) ? raw.listings : [];
  const seen = new Set<string>();
  const out: Listing[] = [];
  for (const row of rows as Record<string, unknown>[]) {
    if (!row || typeof row !== "object") continue;
    const url = publicUrl(String(row.url ?? ""));
    const price = Number(row.price);
    if (!url || !Number.isFinite(price) || price < 2 || price > 50000) continue;
    const key = `${url.hostname}${url.pathname}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      site: siteName(url),
      title: String(row.title ?? "").replace(/\s+/g, " ").trim().slice(0, 140),
      price: Math.round(price * 100) / 100,
      url: url.toString(),
      sold: row.sold === true,
      verified: false,
    });
    if (out.length >= 12) break;
  }
  return out;
}

/** Vero se nella pagina riletta c'è proprio quel prezzo. */
export function listingOnPage(html: string, price: number): boolean {
  return pageHasPrice(htmlToText(html), price);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function tidy(price: number): number {
  return price >= 20 ? Math.round(price) : Math.round(price * 2) / 2;
}

/**
 * Un prezzo solo da tanti numeri. Vince il catalogo; poi i venduti; poi gli annunci riletti; poi gli altri,
 * ma solo se sono almeno tre. I numeri lontanissimi dalla mediana (lotti, errori) restano fuori.
 */
export function summarize(catalog: number | null, listings: Listing[]): PriceSummary {
  const pick = (rows: Listing[]) => {
    if (rows.length === 0) return [];
    const mid = median(rows.map((row) => row.price));
    return rows.filter((row) => row.price >= mid / 2.5 && row.price <= mid * 2.5);
  };
  const all = pick(listings);
  const low = all.length ? Math.min(...all.map((row) => row.price)) : null;
  const high = all.length ? Math.max(...all.map((row) => row.price)) : null;
  if (catalog != null && catalog > 0) return { price: catalog, basis: "catalogo", low, high, used: all.length };
  const sold = pick(listings.filter((row) => row.sold && row.verified));
  if (sold.length >= 2) return { price: tidy(median(sold.map((row) => row.price))), basis: "venduti", low, high, used: sold.length };
  const checked = pick(listings.filter((row) => row.verified));
  if (checked.length >= 2) {
    return { price: tidy(median(checked.map((row) => row.price))), basis: "annunci controllati", low, high, used: checked.length };
  }
  if (all.length >= 3) return { price: tidy(median(all.map((row) => row.price))), basis: "annunci", low, high, used: all.length };
  return { price: null, basis: null, low, high, used: all.length };
}

/** La 2 euro dentro la confezione: se quel paese quell'anno ne ha fatta una sola è quella, sennò decide il titolo letto. */
export function pickTwoEuro(
  coins: readonly { id: string; country: string; year: number; title: string; series?: string | null }[],
  guess: Pick<SetGuess, "country" | "year" | "twoEuro" | "title" | "common">,
): string[] {
  const pool = coins.filter((coin) => coin.year === guess.year && fold(coin.country) === fold(guess.country));
  if (pool.length === 0) return [];
  if (pool.length === 1) return [pool[0].id];
  const hint = ` ${fold(`${guess.twoEuro} ${guess.title}`)} `;
  const words = (title: string) => [...new Set(fold(title).split(" ").filter((word) => word.length >= 5))];
  const scored = pool
    .map((coin) => ({ id: coin.id, score: words(coin.title).filter((word) => hint.includes(word)).length }))
    .sort((a, b) => b.score - a.score);
  if (scored[0].score === 0) return [];
  if (scored[1] && scored[1].score === scored[0].score) return [];
  return [scored[0].id];
}

/** Foglio di un'emissione comune: tutte le monete «comuni» di quell'anno, la Germania con le cinque zecche. */
export function commonIssueContents(
  coins: readonly { id: string; year: number; series?: string | null }[],
  year: number,
): string[] {
  const out: string[] = [];
  for (const coin of coins) {
    if (coin.year !== year || coin.series !== "comune") continue;
    if (coin.id.startsWith("de-")) for (const letter of ["A", "D", "F", "G", "J"]) out.push(`${coin.id}@${letter}`);
    else out.push(coin.id);
  }
  return out;
}

/** Testo da cercare, uguale per tutti i siti. */
export function searchPhrase(subject: { kind: AutoKind | "moneta"; country: string; year: number; title: string; extras?: string }): string {
  const kind: Record<string, string> = {
    divisionale: "serie divisionale ufficiale fior di conio",
    proof: "cofanetto ufficiale fondo specchio (proof)",
    coincard: "coincard ufficiale",
    folder: "folder ufficiale",
    rotolino: "rotolino",
    serie: "serie completa",
    altro: "confezione",
    moneta: "moneta 2 euro commemorativa sfusa fior di conio",
  };
  return [kind[subject.kind], subject.country, subject.year, subject.title, subject.extras ?? ""]
    .map((part) => String(part).trim())
    .filter(Boolean)
    .join(" · ");
}

const SHOP_COUNTRY: [RegExp, string][] = [
  [/vatican/i, "Vatikan"],
  [/san marino/i, "San Marino"],
  [/monaco/i, "Monaco"],
  [/ital|regno d|repubblica italiana/i, "Italien"],
  [/franc(ia|ese)/i, "Frankreich"],
  [/german|tedesc/i, "Deutschland"],
  [/spagn/i, "Spanien"],
  [/austri/i, "Österreich"],
  [/belg/i, "Belgien"],
  [/grec/i, "Griechenland"],
  [/svizzer/i, "Schweiz"],
  [/stati uniti|usa\b|americ/i, "USA"],
  [/regno unito|gran bretagna|ingh?ilterra/i, "Grossbritannien"],
  [/portog/i, "Portugal"],
  [/paesi bassi|oland/i, "Niederlande"],
];
const SHOP_UNIT: Record<string, string> = { lire: "Lire", lira: "Lire", euro: "Euro", cent: "Cent", centesimi: "Centesimi", franchi: "Francs", franco: "Franc", dollari: "Dollar", dollaro: "Dollar", marchi: "Mark", marco: "Mark", sterline: "Pfund", scellini: "Schilling", pesetas: "Pesetas", corone: "Kronen" };
const PLAIN = new Set(["lire", "lira", "euro", "regno", "italia", "repubblica", "italiana", "serie", "moneta", "monete", "medaglia", "argento", "anniversario", "centenario", "della", "delle", "degli", "comune", "cofanetto", "pezzi", "pezzo", "olimpiade", "citta", "vaticano", "marino", "stato", "zecca", "anni"]);

/**
 * Parole per cercare nei negozi (che sono tedeschi) un pezzo descritto in italiano: paese, valore, anno e la parola più
 * caratteristica del soggetto. «5 Lire del 1871 del Regno d'Italia» diventa «Italien 5 Lire 1871».
 */
export function shopSearchWords(input: { title: string; country?: string; year?: number | null; pieces?: string[] }): string {
  const text = [input.title, input.country ?? "", ...(input.pieces ?? [])].join(" ");
  const country = SHOP_COUNTRY.find(([test]) => test.test(text))?.[1] ?? "";
  const unit = text.match(/(\d+(?:[.,]\d+)?)\s*(lire|lira|euro|centesimi|cent|franchi|franco|dollari|dollaro|marchi|marco|sterline|scellini|pesetas|corone)\b/i);
  const value = unit ? `${unit[1]} ${SHOP_UNIT[unit[2].toLowerCase()]}` : /medagli/i.test(text) ? "Medaille" : "";
  const inText = text.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  const year = inText ? inText[1] : input.year && input.year > 0 ? String(input.year) : "";
  // Sterline, marenghi e simili: i negozi le elencano col loro nome, non col paese.
  const known = knownPiece(text);
  if (known && known.metal === "oro") return [known.search, year].filter(Boolean).join(" ");
  const subject =
    input.title
      .replace(/["«»“”'’.,:;()—–-]/g, " ")
      .split(/\s+/)
      .find((word) => word.length >= 5 && /^[A-ZÀ-Ý]/.test(word) && !PLAIN.has(word.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")) && !/^\d/.test(word) && !/^[XVILC]+$/.test(word)) ?? "";
  return [country, value, year, subject].filter(Boolean).join(" ");
}
