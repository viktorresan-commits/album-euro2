// Informazioni su un pezzo fuori catalogo, cercate su Wikipedia direttamente dal telefono (l'API è pubblica e
// accetta richieste dal browser). Si legge l'inizio della voce e la scheda tecnica (peso, diametro, lega…).
// Google non offre una ricerca leggibile senza chiave a pagamento: per quello c'è il collegamento che apre Google.
import { knownPiece } from "./known-pieces.ts";

export type InfoRow = [label: string, value: string];
export type PieceInfo = {
  title: string;
  url: string;
  /** Inizio della voce, accorciato. */
  text: string;
  rows: InfoRow[];
  lang: "it" | "en";
  date: string;
  /** Le altre voci trovate, se quella scelta non è quella giusta. */
  others: { title: string; lang: "it" | "en" }[];
};

const LABELS: [RegExp, string][] = [
  [/^(massa|peso|mass|weight)$/i, "Peso"],
  [/^(diametro|diameter)$/i, "Diametro"],
  [/^(spessore|thickness)$/i, "Spessore"],
  [/^(composizione|lega|composition|metallo|materiale)$/i, "Lega"],
  [/^(contorno|bordo|edge|taglio)$/i, "Contorno"],
  [/^(anni( di coniazione)?|coniazione|periodo( di coniazione)?|years of minting|years)$/i, "Anni di coniazione"],
  [/^(zecca|mint)$/i, "Zecca"],
  [/^(valore|value|valore nominale)$/i, "Valore"],
  [/^(incisore|disegnatore|autore|designer|obverse designer|reverse designer|dritto autore|rovescio autore)$/i, "Autore"],
];

/** Le parole da cercare: il nome del tipo se è una moneta nota, altrimenti la descrizione senza parentesi. */
export function infoQuery(description: string, title = ""): string {
  const text = `${description} ${title}`.trim();
  const known = knownPiece(text);
  const base = (description || title)
    .replace(/\([^)]*\)/g, " ")
    .replace(/["«»“”]/g, " ")
    .replace(/\b(del|della|dello|dei|di|da)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = known && known.metal === "oro" ? `${known.name.replace(/\s*\(.*/, "")} moneta oro` : `${base} moneta`;
  return words.slice(0, 120);
}

export function wikiSearchUrl(lang: "it" | "en", query: string): string {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrlimit: "4",
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    exchars: "700",
    inprop: "url",
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  return `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`;
}

export function wikiBoxUrl(lang: "it" | "en", title: string): string {
  const params = new URLSearchParams({ action: "query", titles: title, prop: "revisions", rvprop: "content", rvslots: "main", rvsection: "0", format: "json", formatversion: "2", origin: "*" });
  return `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`;
}

export function parseWikiSearch(json: unknown): { title: string; url: string; text: string }[] {
  const pages = (json as { query?: { pages?: { title?: unknown; fullurl?: unknown; extract?: unknown; index?: unknown }[] } } | null)?.query?.pages;
  if (!Array.isArray(pages)) return [];
  return [...pages]
    .sort((a, b) => Number(a.index ?? 99) - Number(b.index ?? 99))
    .map((page) => ({ title: String(page.title ?? ""), url: String(page.fullurl ?? ""), text: String(page.extract ?? "").replace(/\s+/g, " ").trim() }))
    .filter((page) => page.title !== "" && /^https:\/\/(it|en)\.wikipedia\.org\//.test(page.url));
}

function plain(value: string): string {
  return value
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
    .replace(/<br\s*\/?>/gi, ", ")
    .replace(/<[^>]+>/g, "")
    .replace(/\{\{formatnum:([^}|]+)\}\}/gi, "$1")
    .replace(/\{\{(?:convert|converti)\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, "$1 $2")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[,;\s]+|[,;\s]+$/g, "")
    .trim();
}

/** Dalla scheda tecnica della voce (il template in testa) tiene le righe utili a un collezionista. */
export function parseInfobox(wikitext: string): InfoRow[] {
  const rows: InfoRow[] = [];
  const seen = new Set<string>();
  for (const line of wikitext.slice(0, 20_000).split("\n")) {
    const match = line.match(/^\s*\|\s*([^=|]{2,40}?)\s*=\s*(.+)$/);
    if (!match) continue;
    const key = match[1].replace(/_/g, " ").trim();
    const label = LABELS.find(([test]) => test.test(key))?.[1];
    if (!label) continue;
    let value = plain(match[2]).slice(0, 90);
    if (!value || value.length < 1) continue;
    if (label === "Peso" && /^[\d.,]+$/.test(value)) value += " g";
    if ((label === "Diametro" || label === "Spessore") && /^[\d.,]+$/.test(value)) value += " mm";
    const sig = `${label}:${value}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    const same = rows.find((row) => row[0] === label);
    if (same && label === "Autore") same[1] = `${same[1]}, ${value}`.slice(0, 120);
    else if (!same) rows.push([label, value]);
  }
  return rows;
}

/** «7,98805 g» → 7.98805. */
export function gramsFrom(rows: InfoRow[]): number | null {
  const text = rows.find((row) => row[0] === "Peso")?.[1] ?? "";
  const match = text.match(/(\d+(?:[.,]\d+)?)\s*g\b/);
  const n = match ? Number(match[1].replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0.1 && n < 5000 ? n : null;
}

async function json(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function boxRows(lang: "it" | "en", title: string): Promise<InfoRow[]> {
  try {
    const box = (await json(wikiBoxUrl(lang, title))) as { query?: { pages?: { revisions?: { slots?: { main?: { content?: string } } }[] }[] } };
    return parseInfobox(box.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content ?? "");
  } catch {
    return [];
  }
}

/** La voce parla di monete o di una valuta, non di una persona o di un paese. */
export function coinish(row: { title: string; text: string }): boolean {
  if (/\(\s*\d{3,4}|–\s*\w+,?\s+\d{1,2}\s+\w+\s+\d{4}\)|\bnat[oa]\b|\bborn\b/i.test(row.text.slice(0, 220))) return false;
  return /monet[ae]|\bcoin|valuta|currency|conio|coniat|numismat|franc[oh]|lir[ae]\b|sterlin|dollar|tallero|scudo|marengo/i.test(`${row.title} ${row.text.slice(0, 300)}`);
}

/** Tra le voci trovate, quella che parla di una moneta viene prima di quella sulla valuta o sul paese. */
export function bestPage<T extends { title: string; text: string }>(found: T[]): T {
  const coin = found.find((row) => /\(moneta|\(coin|moneta d'oro|gold coin|moneta d'argento/i.test(`${row.title} ${row.text.slice(0, 160)}`));
  return coin ?? found.find(coinish) ?? found[0];
}

/**
 * Cerca la voce e ne legge inizio e scheda tecnica. Per una moneta nota prova prima le voci che parlano proprio di lei;
 * poi la ricerca libera, in italiano e in inglese. `pick` sceglie una voce precisa tra quelle proposte.
 */
export async function lookupInfo(query: string, pick?: { title: string; lang: "it" | "en" }, preferred: ["it" | "en", string][] = [], strict = false): Promise<PieceInfo | null> {
  const date = new Date().toISOString().slice(0, 10);
  const exact = pick ? [[pick.lang, pick.title] as ["it" | "en", string]] : preferred;
  for (const [lang, title] of exact) {
    let found: { title: string; url: string; text: string }[] = [];
    try {
      found = parseWikiSearch(await json(wikiSearchUrl(lang, title)));
    } catch {
      found = [];
    }
    const page = found.find((row) => row.title.toLowerCase() === title.toLowerCase());
    if (!page) continue;
    return { title: page.title, url: page.url, text: page.text.slice(0, 600), rows: await boxRows(lang, page.title), lang, date, others: found.filter((row) => row.title !== page.title).map((row) => ({ title: row.title, lang })) };
  }
  // Solo la voce indicata: se non c'è, meglio nessuna scheda che una cercata per nome.
  if (strict) return null;
  for (const lang of ["it", "en"] as const) {
    const found = parseWikiSearch(await json(wikiSearchUrl(lang, query)));
    // Meglio nessuna scheda che la biografia di chi è ritratto sulla moneta.
    if (found.length === 0 || !found.some(coinish)) continue;
    const page = bestPage(found);
    return { title: page.title, url: page.url, text: page.text.slice(0, 600), rows: await boxRows(lang, page.title), lang, date, others: found.filter((row) => row.title !== page.title).map((row) => ({ title: row.title, lang })) };
  }
  return null;
}
