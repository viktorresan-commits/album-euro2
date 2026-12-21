/**
 * Lettura diretta della scheda di una moneta su euro-coins.tv, senza passare da un'intelligenza artificiale.
 * La pagina scrive, per ogni versione: il prezzo, poi «Mintage: 10.000 …», poi «Catalogue price: current average
 * market price as of December 21, 2026». Sotto ci sono gli annunci di eBay («EUR 1999,00»), che non c'entrano.
 */
export type CoinPageRow = { price: number; mintage: number | null };
export type CoinPage = { rows: CoinPageRow[]; asOf: string | null };

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const LABEL = /Catalog(?:ue)?\s+price|Katalogpreis/gi;
const MINTAGE = /(?:Mintage|Auflage)\s*:?\s*(\d{1,3}(?:\.\d{3})+|\d+)/gi;
const PRICE = /(?<![\d.,])(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})(?![\d.,])/g;

export function coinPageUrl(slug: string): string {
  return `https://www.euro-coins.tv/${slug.replace(/^\/+/, "")}`;
}

export function pageText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&euro;|&#8364;/gi, "€")
    .replace(/&amp;/gi, "&")
    .replace(/&[a-z]+;|&#\d+;/gi, " ")
    .replace(/\s+/g, " ");
}

function lastMatch(re: RegExp, text: string): RegExpExecArray | null {
  let last: RegExpExecArray | null = null;
  for (const match of text.matchAll(new RegExp(re.source, re.flags))) last = match as RegExpExecArray;
  return last;
}

function asOf(text: string): string | null {
  const en = text.match(/as of\s+([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/i);
  if (en) {
    const month = MONTHS.indexOf(en[1].toLowerCase()) + 1;
    const day = Number(en[2]);
    const year = Number(en[3]);
    if (month >= 1 && day >= 1 && day <= 31 && year >= 2004 && year <= 2100) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const de = text.match(/vom\s+(\d{2})\.(\d{2})\.(\d{4})/i);
  if (de) {
    const [, d, m, y] = de;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 && Number(y) >= 2004) return `${y}-${m}-${d}`;
  }
  return null;
}

/**
 * Una riga per ogni «Catalogue price» della pagina. Il prezzo è l'ultimo numero con due decimali scritto prima della
 * tiratura di quella riga: così un annuncio più sotto, o la tiratura stessa, non può passare per prezzo di catalogo.
 * Se la pagina non ha la forma attesa non torna niente: meglio nessun prezzo che un numero sbagliato.
 */
export function parseCoinPage(html: string): CoinPage {
  const text = pageText(html.slice(0, 600_000));
  const rows: CoinPageRow[] = [];
  let from = 0;
  for (const label of text.matchAll(LABEL)) {
    const at = label.index ?? 0;
    const block = text.slice(Math.max(from, at - 600), at);
    from = at + label[0].length;
    const mint = lastMatch(MINTAGE, block);
    if (!mint) continue;
    const before = block.slice(0, mint.index);
    const found = lastMatch(PRICE, before);
    if (!found) continue;
    // Tra il prezzo e la tiratura non ci deve essere un annuncio: «EUR» lì in mezzo vuol dire che il numero è di eBay.
    if (/EUR\s*$/i.test(before.slice(0, found.index).slice(-6))) continue;
    const price = Number(`${found[1].replace(/\./g, "")}.${found[2]}`);
    if (!Number.isFinite(price) || price < 2 || price > 200_000) continue;
    const mintage = Number(mint[1].replace(/\./g, ""));
    rows.push({ price, mintage: Number.isFinite(mintage) && mintage > 0 ? mintage : null });
  }
  return { rows, asOf: asOf(text) };
}

/** La riga della versione che l'app considera «la moneta»: quella con la stessa tiratura, altrimenti l'unica. */
export function pickRow(page: CoinPage, mintage: number | null | undefined): CoinPageRow | null {
  if (page.rows.length === 0) return null;
  if (mintage) {
    const same = page.rows.find((row) => row.mintage === mintage);
    if (same) return same;
  }
  return page.rows.length === 1 ? page.rows[0] : null;
}
