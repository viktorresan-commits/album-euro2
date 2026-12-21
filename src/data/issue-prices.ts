import { baseHistory } from "../lib/price-db.ts";
import { HISTORY } from "./history.ts";

/** Prezzo di emissione, solo se una fonte lo dice. Altrimenti lo storico parte dal facciale. */
export type IssuePrice = { price: number; date: string; source: string; note: string };

/** Vale per la moneta «normale»: le monete uscite solo in confezione (Vaticano, San Marino, Monaco, Andorra) non sono mai costate 2 euro. */
export const ISSUE: Record<string, IssuePrice> = Object.fromEntries(
  Object.keys(HISTORY).flatMap((id) => {
    const row = baseHistory(id).find((item) => item.t === "emissione");
    return row ? [[id, { price: row.p, date: row.d, source: row.s, note: row.n }]] : [];
  }),
);

/** Quotazioni lette ma non salvate: sotto i 2 €, o oltre cento volte la stima. */
export type ReviewQuote = { id: string; price: number; source: string; asOf: string; reason: string };

export const QUOTE_REVIEW: ReviewQuote[] = [];
