/** Forme in cui un prezzo in euro può comparire in una pagina tedesca o italiana. */
export function priceForms(price: number): string[] {
  if (!Number.isFinite(price) || price < 0) return [];
  const cents = Math.round(price * 100);
  const euros = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  const grouped = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const forms = new Set<string>([`${euros},${frac}`, `${grouped},${frac}`, `${euros}.${frac}`]);
  if (frac === "00") {
    forms.add(String(euros));
    forms.add(grouped);
  }
  return [...forms];
}

function bounded(text: string, form: string): boolean {
  const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Non prendere un prefisso: 45 dentro 45.000, 3.217 dentro 3.217.000, 3217 dentro 3217,45.
  const re = new RegExp(`(^|[^\\d])${escaped}(?!\\d)(?![.,]\\d)`);
  return re.test(text);
}

function isDecimalForm(form: string): boolean {
  return /[.,]\d{2}$/.test(form);
}

/** True solo se il numero è un prezzo distinto, non una cifra dentro la tiratura. */
export function pageHasPrice(text: string, price: number): boolean {
  const flat = text.replace(/\s+/g, " ");
  for (const form of priceForms(price)) {
    if (!bounded(flat, form)) continue;
    if (isDecimalForm(form)) return true;
    const at = flat.indexOf(form);
    const window = flat.slice(Math.max(0, at - 24), at + form.length + 24);
    if (/€|EUR|Euro/i.test(window)) return true;
  }
  return false;
}

/** Il numero di catalogo sta subito prima della parola Katalogpreis, non in un annuncio più sotto. */
export function nearCatalogPrice(text: string, price: number): boolean {
  const flat = text.replace(/\s+/g, " ");
  const at = flat.search(/Katalogpreis/i);
  if (at < 0) return false;
  const window = flat.slice(Math.max(0, at - 400), Math.min(flat.length, at + 40));
  return pageHasPrice(window, price);
}

export function pageDate(text: string): string | null {
  const marked = text.match(/vom\s+(\d{2})\.(\d{2})\.(\d{4})/i);
  const match = marked ?? text.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!match) return null;
  const [, d, m, y] = match;
  const day = Number(d);
  const month = Number(m);
  const year = Number(y);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2004 || year > 2100) return null;
  return `${y}-${m}-${d}`;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&euro;/gi, "\u20ac")
    .replace(/&#8364;/g, "\u20ac")
    .replace(/&/gi, "&")
    .replace(/"/gi, '"')
    .replace(/&#0?39;|'/gi, "'")
    .replace(/</gi, "<")
    .replace(/>/gi, ">")
    .replace(/\s+/g, " ");
}
