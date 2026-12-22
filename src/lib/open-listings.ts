/**
 * Annunci letti direttamente dalle pagine, senza un'intelligenza artificiale e senza chiavi:
 * - eBay: gli annunci che la scheda della moneta su euro-coins.tv riporta già in fondo alla pagina;
 * - MA-Shops: la pagina di ricerca di ma-shops.de, che scrive i prezzi in euro.
 * eBay non si può interrogare direttamente (chiede l'accesso), Delcampe vieta ai programmi le pagine di ricerca
 * e Catawiki non scrive i prezzi nei risultati: per quelli resta la ricerca con la chiave.
 */
import { publicUrl, type Listing } from "./set-match.ts";

/** Nome tedesco del paese, come lo scrivono i negozi di ma-shops.de. Il primo è quello usato nella ricerca. */
const COUNTRY_DE: Record<string, string[]> = {
  ad: ["Andorra"],
  at: ["Österreich", "Austria"],
  be: ["Belgien"],
  cy: ["Zypern"],
  de: ["Deutschland", "BRD", "Bundesrepublik"],
  ee: ["Estland"],
  es: ["Spanien"],
  fi: ["Finnland"],
  fr: ["Frankreich"],
  gr: ["Griechenland"],
  hr: ["Kroatien"],
  ie: ["Irland"],
  it: ["Italien"],
  lt: ["Litauen"],
  lu: ["Luxemburg"],
  lv: ["Lettland"],
  mc: ["Monaco"],
  mt: ["Malta"],
  nl: ["Niederlande", "Holland"],
  pt: ["Portugal"],
  si: ["Slowenien"],
  sk: ["Slowakei"],
  sm: ["San Marino"],
  va: ["Vatikan"],
};

/** Parole che non dicono di quale moneta si parla. */
const GENERIC = new Set(["gedenkmünze", "gedenkmuenze", "sondermünze", "sondermuenze", "pp", "proof", "polierte", "platte", "euro", "jahre", "jahr", "jahrestag", "münze", "coin", "bu", "st", "unc", "stgl", "blister", "coincard", "folder", "numisbrief"]);
/** Cose che non sono la moneta: colorate, dorate, rotolini, lotti, serie, copie. */
const NOT_THE_COIN = /farb|coloriert|iridescent|irisierend|colou?r|vergoldet|gilded|gold\s*plat|rolle\b|rollen\b|\bkms\b|kursm|kurssatz|\blot\b|konvolut|sammlung|wahlweise|auswahl|kopie|replik|medaille|\ba\s*[-–]\s*j\b|adfgj|alle\s*5|5\s*x\s*2|komplettsatz|satz\b/i;

function decode(text: string): string {
  return text
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function euro(raw: string): number | null {
  const n = Number(raw.trim().replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 2 && n <= 50000 ? Math.round(n * 100) / 100 : null;
}

function hasYear(title: string, year: number): boolean {
  return new RegExp(`(^|[^\\d])${year}([^\\d]|$)`).test(title);
}

/**
 * Gli annunci di eBay scritti in fondo alla scheda del catalogo, e le parole con cui il catalogo li ha cercati
 * (in tedesco: servono poi per riconoscere la stessa moneta su MA-Shops).
 */
export function catalogEbay(html: string, year: number): { listings: Listing[]; words: string[] } {
  const listings: Listing[] = [];
  const seen = new Set<string>();
  let words: string[] = [];
  const re = /<a\s+href="(https:\/\/www\.ebay\.[a-z.]+\/itm\/(\d+)[^"]*)"[^>]*class="epn_href"[^>]*>([^<]{3,220})<\/a>[\s\S]{0,240}?class="epn_price">\s*EUR\s*([\d.]+,\d{2})/g;
  for (const match of html.slice(0, 600_000).matchAll(re)) {
    const href = decode(match[1]);
    if (words.length === 0) {
      try {
        const query = new URL(href).searchParams.get("_skw") ?? "";
        const inside = query.match(/\(([^)]*)\)/)?.[1] ?? "";
        words = inside.split(",").map((word) => word.trim().toLowerCase()).filter((word) => word.length > 0 && !GENERIC.has(word));
      } catch {
        words = [];
      }
    }
    const url = publicUrl(href);
    const price = euro(match[4]);
    const title = decode(match[3]).slice(0, 140);
    if (!url || price == null || seen.has(match[2])) continue;
    // Il catalogo cerca per parole: capita un annuncio «a scelta dal 2007 al 2026» o di un altro anno. Quelli restano fuori.
    if (!hasYear(title, year) || NOT_THE_COIN.test(title)) continue;
    seen.add(match[2]);
    listings.push({ site: "eBay", title, price, url: url.toString(), sold: false, verified: true });
    if (listings.length >= 6) break;
  }
  return { listings, words };
}

/** Pagina di ricerca di MA-Shops per una moneta da 2 euro di quel paese e anno. */
export function maShopsCoinUrl(code: string, year: number): string | null {
  const names = COUNTRY_DE[code.trim().toLowerCase()];
  if (!names || !Number.isInteger(year) || year < 1999 || year > 2100) return null;
  return `https://www.ma-shops.de/shops/search.php?searchstr=${encodeURIComponent(`2 Euro ${names[0]} ${year}`).replace(/%20/g, "+")}`;
}

export type MaRow = { title: string; price: number; url: string };

/** Le righe della pagina di ricerca: titolo, indirizzo dell'oggetto, prezzo in euro. Le righe in un'altra moneta si saltano. */
export function parseMaShops(html: string): MaRow[] {
  const out: MaRow[] = [];
  for (const block of html.slice(0, 900_000).split('class="searchResult"').slice(1)) {
    const title = block.match(/data-title="([^"]*)"/);
    const link = block.match(/data-url="(https:\/\/www\.ma-shops\.[a-z]+\/[^"]+)"/);
    const price = block.match(/searchResultPrice">\s*<span class=['"]price['"]>\s*([\d.]+,\d{2})\s*EUR/);
    if (!title || !link || !price) continue;
    const value = euro(price[1]);
    const url = publicUrl(decode(link[1]));
    if (value == null || !url) continue;
    out.push({ title: decode(title[1]).slice(0, 140), price: value, url: url.toString() });
  }
  return out;
}

/**
 * Tiene solo gli oggetti che sono proprio quella moneta: 2 euro, quel paese, quell'anno e almeno una parola del soggetto.
 * Senza parole del soggetto passa solo se quel paese quell'anno ha fatto una commemorativa sola (`alone`).
 */
export function maShopsForCoin(rows: MaRow[], want: { code: string; year: number; words: string[]; alone: boolean }): Listing[] {
  const names = (COUNTRY_DE[want.code.trim().toLowerCase()] ?? []).map((name) => name.toLowerCase());
  const subject = want.words.filter((word) => /^\d{2,}$/.test(word) ? word !== String(want.year) : word.length >= 4);
  if (names.length === 0 || (subject.length === 0 && !want.alone)) return [];
  const out: Listing[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const low = row.title.toLowerCase();
    if (!/2\s*(euro|€)/i.test(row.title) || !hasYear(row.title, want.year)) continue;
    if (!names.some((name) => low.includes(name))) continue;
    if (NOT_THE_COIN.test(row.title)) continue;
    if (subject.length > 0 && !subject.some((word) => low.includes(word))) continue;
    if (seen.has(row.url)) continue;
    seen.add(row.url);
    out.push({ site: "MA-Shops", title: row.title, price: row.price, url: row.url, sold: false, verified: true });
    if (out.length >= 8) break;
  }
  return out;
}

/** Pagina di ricerca di MA-Shops per la serie divisionale (o la fondo specchio) di quel paese e anno. */
export function maShopsSetUrl(code: string, year: number, kind: "divisionale" | "proof"): string | null {
  const names = COUNTRY_DE[code.trim().toLowerCase()];
  if (!names || !Number.isInteger(year) || year < 1999 || year > 2100) return null;
  const words = kind === "proof" ? `KMS ${names[0]} ${year} PP` : `KMS ${names[0]} ${year}`;
  return `https://www.ma-shops.de/shops/search.php?searchstr=${encodeURIComponent(words).replace(/%20/g, "+")}`;
}

/** Nome tedesco del paese, quello che usano i negozi. Vuoto se il paese non è nell'elenco. */
export function countryDe(code: string): string {
  return COUNTRY_DE[code.trim().toLowerCase()]?.[0] ?? "";
}

/** Ricerca libera su MA-Shops, per i pezzi che il catalogo dell'app non ha (lire, argento, medaglie). */
export function maShopsFreeUrl(words: string): string | null {
  const clean = words.replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (clean.length < 4) return null;
  return `https://www.ma-shops.de/shops/search.php?searchstr=${encodeURIComponent(clean).replace(/%20/g, "+")}`;
}

const FRACTION = /\b1\/(2|4|10|20)\b|\bhalf\b|\bhalb|\bviertel|\bmezz[ao]\b/i;
const NOT_PLAIN = /gedenk|sonderm|commemor|\bpp\b|proof|polierte|spiegelglanz|coin\s?card|\bkms\b|satz|\bset\b|rolle|farb|vergoldet|jahre|jahrestag|anniv/i;

/** Tiene gli annunci che portano l'anno cercato (se c'è) e non sono lotti; al massimo dodici, dal meno caro. */
export function maShopsFree(rows: MaRow[], year: number | null, plain = false, search = ""): Listing[] {
  const out: Listing[] = [];
  const seen = new Set<string>();
  // Cerchi il pezzo intero: via le frazioni (mezza sterlina, ¼ di oncia), che costano meno e non sono lui.
  const whole = search !== "" && !FRACTION.test(search);
  for (const row of rows) {
    if (whole && FRACTION.test(row.title)) continue;
    if (year != null && !hasYear(row.title, year)) continue;
    // Moneta ordinaria: via commemorative, fondo specchio, serie, rotolini e monete colorate, che costano di più e non sono lei.
    if (plain && NOT_PLAIN.test(row.title)) continue;
    if (/konvolut|sammlung|\blot\b|wahlweise|auswahl|\bleer\b|ohne m[uü]nzen/i.test(row.title)) continue;
    if (seen.has(row.url)) continue;
    seen.add(row.url);
    out.push({ site: "MA-Shops", title: row.title, price: row.price, url: row.url, sold: false, verified: true });
  }
  return out.sort((a, b) => a.price - b.price).slice(0, 12);
}

const IS_SET = /\bkms\b|kursm|kurssatz|euro\s?satz|coin\s?set|m[uü]nzsatz/i;
const IS_PROOF = /\bpp\b|proof|polierte|spiegelglanz/i;

/** Tiene le serie di quel paese e anno: fondo specchio solo se cercavi quella, e viceversa. */
export function maShopsForSet(rows: MaRow[], want: { code: string; year: number; kind: "divisionale" | "proof" }): Listing[] {
  const names = (COUNTRY_DE[want.code.trim().toLowerCase()] ?? []).map((name) => name.toLowerCase());
  if (names.length === 0) return [];
  const out: Listing[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const low = row.title.toLowerCase();
    if (!IS_SET.test(row.title) || !hasYear(row.title, want.year)) continue;
    if (!names.some((name) => low.includes(name))) continue;
    if (IS_PROOF.test(row.title) !== (want.kind === "proof")) continue;
    if (/konvolut|sammlung|\blot\b|wahlweise|auswahl|leer|ohne m[uü]nzen/i.test(row.title)) continue;
    if (seen.has(row.url)) continue;
    seen.add(row.url);
    out.push({ site: "MA-Shops", title: row.title, price: row.price, url: row.url, sold: false, verified: true });
    if (out.length >= 8) break;
  }
  return out;
}

/**
 * Numismatica Varesina: negozio italiano con ricerca libera (il suo robots.txt la permette). Serve per lire, Regno e
 * monete italiane, dove i negozi tedeschi hanno poco. La ricerca accetta al massimo 25 caratteri.
 */
export function italianShopWords(input: { title: string; extras?: string; year?: number | null }): string {
  const text = `${input.title} ${input.extras ?? ""}`;
  const unit = text.match(/(\d+(?:[.,]\d+)?)\s*(lire|lira|centesimi|scudi|scudo|soldi|baiocchi|tallero|ducati)\b/i);
  if (!unit) {
    // Senza un valore in lire: medaglie e pezzi italiani si cercano con le parole più distintive del titolo.
    const words = input.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]+/gu, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 5 && !/^(della|delle|degli|dello|medaglia|moneta|monete|argento|commemorativa|euro|serie|comune|italia|repubblica)$/.test(word));
    let out = "";
    for (const word of words) {
      if (`${out} ${word}`.trim().length > 25) break;
      out = `${out} ${word}`.trim();
    }
    return out.includes(" ") ? out : "";
  }
  const inText = text.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  const year = inText ? inText[1] : input.year && input.year > 0 ? String(input.year) : "";
  const word = /^lira$/i.test(unit[2]) ? "lire" : unit[2].toLowerCase();
  return [unit[1], word, year].filter(Boolean).join(" ").slice(0, 25);
}

export function varesinaUrl(words: string): string | null {
  const clean = words.replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 25);
  if (clean.length < 3) return null;
  return `https://www.numismaticavaresina.it/search.php?sea=${encodeURIComponent(clean).replace(/%20/g, "+")}`;
}

/** Le righe della ricerca: titolo, prezzo in euro, pagina dell'oggetto. Via i falsi d'epoca, le riproduzioni e i lotti. */
export function parseVaresina(html: string, year: number | null): Listing[] {
  const out: Listing[] = [];
  const seen = new Set<string>();
  for (const block of html.slice(0, 500_000).split("<a class='pr").slice(1)) {
    const link = block.match(/href='([^'#]+\.html)'/);
    const title = block.match(/title='([^']*)'/);
    const price = block.match(/class='prz'><span>&euro;\s*([\d.]+,\d{2})/);
    if (!link || !title || !price) continue;
    const name = decode(title[1]).replace(/\.\.\.$/, "");
    if (/fals[oi]|riproduzion|riconio|copia|lotto|\blot\b/i.test(name)) continue;
    if (year != null && !hasYear(name, year)) continue;
    const value = euro(price[1]);
    const url = publicUrl(`https://www.numismaticavaresina.it/${link[1].replace(/^\//, "")}`);
    if (value == null || !url || seen.has(url.toString())) continue;
    seen.add(url.toString());
    out.push({ site: "Numismatica Varesina", title: name.slice(0, 140), price: value, url: url.toString(), sold: false, verified: true });
  }
  return out.sort((a, b) => a.price - b.price).slice(0, 8);
}
