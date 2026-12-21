import { HISTORY, type HistRow } from "../data/history.ts";
import { PRICE_DB, PRICE_DB_ASOF, PRICE_DB_NOTE, PRICE_DB_SOURCE, type DbRow } from "../data/price-db.ts";

const LETTERS = new Set(["A", "D", "F", "G", "J"]);

export const VARIANT_LABEL: Record<string, string> = {
  std: "Sciolta, non circolata",
  coincard: "Coincard o confezione",
  proof: "Fondo specchio",
  proofrev: "Fondo specchio invertito",
  colorata: "Colorata",
  set: "Cofanetto o serie",
  errore: "Errore di conio",
};

export function dbRows(id: string): DbRow[] {
  return PRICE_DB[id] ?? [];
}

/** La moneta «normale»: sciolta se c'è, la lettera meno cara per la Germania, altrimenti la variante singola meno cara. */
export function dbBase(id: string): DbRow | null {
  const rows = dbRows(id);
  if (rows.length === 0) return null;
  const std = rows.filter((row) => row.v === "std");
  if (std.length > 0) return std.reduce((a, b) => (b.p < a.p ? b : a));
  const letters = rows.filter((row) => LETTERS.has(row.v));
  if (letters.length > 0) return letters.reduce((a, b) => (b.p < a.p ? b : a));
  const single = rows.filter((row) => row.v !== "set" && row.v !== "errore");
  const pool = single.length > 0 ? single : rows;
  return pool.reduce((a, b) => (b.p < a.p ? b : a));
}

/**
 * I prezzi veri del passato della moneta «normale». Di solito è la sciolta; per le monete uscite solo
 * in fondo specchio o solo in coincard (Monaco dal 2015, alcune belghe) è quella confezione.
 */
export function baseHistory(id: string): HistRow[] {
  const base = dbBase(id);
  if (!base) return [];
  return (HISTORY[id] ?? []).filter((row) => row.v === base.v && row.l === base.l);
}

export function dbLetter(id: string, letter: string): DbRow | null {
  return dbRows(id).find((row) => row.v === letter) ?? null;
}

export function dbProof(id: string): DbRow | null {
  const rows = dbRows(id).filter((row) => row.v === "proof" || row.v === "proofrev");
  return rows.length > 0 ? rows.reduce((a, b) => (b.p < a.p ? b : a)) : null;
}

export function dbStamp(): { asOf: string; source: string; note: string } {
  return { asOf: PRICE_DB_ASOF, source: PRICE_DB_SOURCE, note: PRICE_DB_NOTE };
}

export function dbCoverage(ids: string[]): number {
  return ids.filter((id) => dbRows(id).length > 0).length;
}
