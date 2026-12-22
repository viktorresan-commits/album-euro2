// Quotazioni di mercato delle monete d'oro da investimento in Italia: denaro (quanto te la pagano) e lettera
// (a quanto la vendono). Fonte: Confinvest, che le pubblica ogni giorno; il suo robots.txt permette la lettura.
// Si legge una volta al giorno. È il prezzo vero di una sterlina o di un marengo, diverso dal solo valore dell'oro.
import { createServerFn } from "@tanstack/react-start";

export type BullionRow = { name: string; bid: number; ask: number };
export type BullionQuotes = { ok: true; date: string; source: string; rows: BullionRow[] } | { ok: false };

const URL = "https://www.confinvest.it/quotazioni/monete-oro/";

function euro(text: string): number | null {
  const n = Number(text.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Legge la tabella «Quotazioni indicative del gg-mm-aaaa»: nome, denaro, lettera. Esportata per i test. */
export function parseBullion(html: string): { date: string; rows: BullionRow[] } | null {
  const head = html.match(/Quotazioni indicative del (\d{2})-(\d{2})-(\d{4})/);
  if (!head) return null;
  const rows: BullionRow[] = [];
  const pattern = /<tr><td>(?:<a[^>]*>)?([^<]{3,60})(?:<\/a>)?<\/td><td>([\d.]+,\d{2})<\/td><td>([\d.]+,\d{2})<\/td><\/tr>/g;
  for (const match of html.slice(0, 400_000).matchAll(pattern)) {
    const bid = euro(match[2]);
    const ask = euro(match[3]);
    if (bid == null || ask == null || ask < bid) continue;
    rows.push({ name: match[1].replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim(), bid, ask });
  }
  return rows.length > 0 ? { date: `${head[3]}-${head[2]}-${head[1]}`, rows } : null;
}

/**
 * Quale riga della tabella vale per un pezzo: la sterlina cambia riga con l'anno (vecchio conio fino al 1956,
 * nuovo conio dal 1957, poi «post 74»), il marengo con il paese.
 */
export function bullionRowFor(description: string, year: number | null, rows: BullionRow[]): BullionRow | null {
  const text = description.toLowerCase();
  const find = (test: RegExp) => rows.find((row) => test.test(row.name)) ?? null;
  if (/mezza\s+sterlina|half\s+sovereign|1\/2/.test(text)) return null;
  if (/sterlin|sovereign|sovrana/.test(text)) {
    if (year == null) return null;
    return year >= 1974 ? find(/sterlina.*post\s*74/i) : year >= 1957 ? find(/sterlina nuovo/i) : find(/sterlina vecchio/i);
  }
  if (/marengo|napoleone|20\s+(lire|franchi|francs)|vreneli/.test(text)) {
    if (/mezzo|\b10\s+(lire|franchi|francs)|\b(5|50|100)\s+(franchi|francs)/.test(text)) return null;
    if (/svizzer|vreneli|helvet/.test(text)) return find(/marengo svizzero/i);
    if (/franc(ia|ese)|napoleone|francs/.test(text)) return find(/marengo francese/i);
    if (/belg/.test(text)) return find(/marengo belga/i);
    if (/austri/.test(text)) return find(/marengo austriaco/i);
    return find(/marengo italiano/i);
  }
  if (/kr[uü]gerrand/.test(text)) return /1\/(2|4|10)|mezzo/.test(text) ? null : find(/^krugerrand/i);
  if (/50\s+pesos/.test(text)) return find(/50 pesos messico/i);
  if (/20\s+(marchi|mark)/.test(text)) return find(/^20 marchi/i);
  if (/4\s+ducati/.test(text)) return find(/4 ducati/i);
  if (/100\s+corone/.test(text)) return find(/100 corone/i);
  if (/saint[- ]gaudens|st\.?\s*gaudens/.test(text)) return find(/20 \$ st/i);
  if (/20\s+(dollari|dollars)|double\s+eagle|liberty/.test(text)) return find(/20 \$ liberty/i);
  return null;
}

/** Le righe che la tabella ha di solito: servono a sapere, senza scaricarla, se un pezzo ha una quotazione di mercato. */
const USUAL: BullionRow[] = ["Sterlina Vecchio Conio", "Sterlina Nuovo Conio", "Sterlina (post 74)", "Marengo Italiano", "Marengo Svizzero", "Marengo Francese", "Marengo Belga", "Marengo Austriaco", "20 Marchi", "20 $ Liberty", "20 $ St. Gaudens", "4 Ducati Austria", "100 Corone Austria", "Krugerrand", "50 Pesos Messico"].map((name) => ({ name, bid: 1, ask: 1 }));

export function hasMarketRow(description: string, year: number | null): boolean {
  return bullionRowFor(description, year, USUAL) != null;
}

let cache: { at: number; value: BullionQuotes } | null = null;

export const bullionQuotes = createServerFn({ method: "GET" }).handler(async (): Promise<BullionQuotes> => {
  if (cache && Date.now() - cache.at < 6 * 3_600_000 && cache.value.ok) return cache.value;
  try {
    const res = await fetch(URL, { headers: { "User-Agent": "AlbumEuro2/1 (app per collezionisti; una lettura al giorno)", Accept: "text/html" }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return { ok: false };
    const parsed = parseBullion(await res.text());
    if (!parsed) return { ok: false };
    const value: BullionQuotes = { ok: true, date: parsed.date, source: "Confinvest", rows: parsed.rows };
    cache = { at: Date.now(), value };
    return value;
  } catch {
    return { ok: false };
  }
});
