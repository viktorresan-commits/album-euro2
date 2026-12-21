import { FACTS } from "../data/facts.ts";
import { HISTORY } from "../data/history.ts";
import { ISSUE } from "../data/issue-prices.ts";
import { PRICE_SETS } from "../data/price-db.ts";
import { MARKET } from "../data/quotes.ts";
import { catalogValue } from "../data/values.ts";
import type { CoinSet, Holding } from "./collection.ts";
import { dbBase, dbRows, dbStamp, VARIANT_LABEL } from "./price-db.ts";

export type DbCoin = {
  id: string;
  year: number;
  country: string;
  code: string;
  title: string;
  face?: number;
  mintage?: number | null;
  custom?: boolean;
  medal?: boolean;
  ordinary?: boolean;
};

export type DbLine = {
  id: string;
  paese: string;
  anno: number;
  titolo: string;
  tiratura: number | null;
  variante: string;
  zecca: string;
  data: string;
  prezzo: number;
  /** emissione, storico, catalogo, mercato, vista, pagato, importato, stima, cofanetto */
  tipo: string;
  fonte: string;
  nota: string;
  /** Vero per la moneta «normale» (sciolta, o l'unica variante) e per le lettere di zecca: sono i prezzi che l'app usa. */
  base?: boolean;
};

const LETTERS = new Set(["A", "D", "F", "G", "J"]);

function issuedOf(coin: DbCoin): string {
  return FACTS[coin.id]?.issued ?? `${coin.year}-01-01`;
}

/** Tutti i prezzi con data che l'app conosce per una moneta, dal giorno di emissione a oggi. */
export function coinLines(coin: DbCoin, holding: Holding | null, today: string): DbLine[] {
  const base = { id: coin.id, paese: coin.country, anno: coin.year, titolo: coin.title, tiratura: coin.mintage ?? null };
  const lines: DbLine[] = [];
  if (coin.medal) return lines;
  const issue = ISSUE[coin.id];
  lines.push({
    ...base,
    base: true,
    variante: "Sciolta",
    zecca: "",
    data: issue?.date ?? issuedOf(coin),
    prezzo: issue?.price ?? coin.face ?? 2,
    tipo: "emissione",
    fonte: issue?.source ?? "facciale",
    nota: issue?.note ?? "Valore facciale all'emissione",
  });
  const stamp = dbStamp();
  const main = dbBase(coin.id);
  for (const row of dbRows(coin.id)) {
    const letter = LETTERS.has(row.v);
    lines.push({
      ...base,
      base: letter || row === main,
      tiratura: row.m ?? base.tiratura,
      variante: letter ? "Sciolta" : (VARIANT_LABEL[row.v] ?? row.v) + (row.l ? ` — ${row.l}` : ""),
      zecca: letter ? row.v : "",
      data: stamp.asOf,
      prezzo: row.p,
      tipo: "catalogo",
      fonte: stamp.source,
      nota: stamp.note,
    });
  }
  for (const row of HISTORY[coin.id] ?? []) {
    const ofBase = Boolean(main && row.v === main.v && row.l === main.l);
    if (ofBase && row.t === "emissione") continue;
    lines.push({
      ...base,
      base: ofBase,
      variante: (VARIANT_LABEL[row.v] ?? row.v) + (row.l ? ` — ${row.l}` : ""),
      zecca: "",
      data: row.d,
      prezzo: row.p,
      tipo: row.t,
      fonte: row.s,
      nota: row.n,
    });
  }
  const hand = MARKET[coin.id];
  if (hand) {
    lines.push({ ...base, variante: hand.quality, zecca: "", data: hand.asOf, prezzo: hand.price, tipo: "mercato", fonte: hand.source, nota: hand.note });
  }
  if (holding) {
    for (const row of holding.history ?? []) {
      lines.push({ ...base, variante: row.grade ?? "", zecca: row.mint ?? "", data: row.date, prezzo: row.price, tipo: "importato", fonte: row.source, nota: row.note });
    }
    for (const seen of holding.sightings ?? []) {
      lines.push({ ...base, variante: "", zecca: "", data: seen.date, prezzo: seen.price, tipo: "vista", fonte: seen.source || "vista da te", nota: "" });
    }
    if (holding.paid != null && holding.paidAt) {
      lines.push({ ...base, variante: "", zecca: "", data: holding.paidAt, prezzo: holding.paid, tipo: "pagato", fonte: "tu", nota: "Prezzo pagato" });
    }
  }
  if (lines.length === 1 && !coin.custom && !coin.ordinary) {
    lines.push({ ...base, variante: "Sciolta", zecca: "", data: today, prezzo: catalogValue(coin), tipo: "stima", fonte: "formula dell'app", nota: "Stima dalla tiratura: non è un prezzo" });
  }
  return lines.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

export function setLines(set: CoinSet): DbLine[] {
  const base = { id: set.id, paese: set.country, anno: set.year, titolo: set.title, tiratura: set.mintage ?? null, variante: "Cofanetto", zecca: "" };
  const lines: DbLine[] = [];
  if (set.paid != null) lines.push({ ...base, data: set.boughtAt || "", prezzo: set.paid, tipo: "pagato", fonte: set.place || "tu", nota: "Prezzo pagato" });
  if (set.value != null) lines.push({ ...base, data: "", prezzo: set.value, tipo: "cofanetto", fonte: "tu", nota: "Valore che hai indicato" });
  return lines;
}

/** Le serie con più commemorative insieme: righe a parte, perché non appartengono a una moneta sola. */
export function seriesLines(): DbLine[] {
  const stamp = dbStamp();
  return PRICE_SETS.map((set, index) => ({
    id: `serie-${set.c.toLowerCase()}-${set.y}-${index + 1}`,
    paese: set.c,
    anno: set.y,
    titolo: set.t,
    tiratura: set.m,
    variante: "Cofanetto o serie",
    zecca: "",
    data: stamp.asOf,
    prezzo: set.p,
    tipo: "catalogo",
    fonte: stamp.source,
    nota: stamp.note,
  }));
}

function cell(value: string | number | null): string {
  if (value == null) return "";
  if (typeof value === "number") return String(value).replace(".", ",");
  return /[";\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV con punto e virgola e virgola decimale: Excel in italiano lo apre senza passaggi. */
export function linesToCsv(lines: DbLine[]): string {
  const head = ["Id", "Paese", "Anno", "Titolo", "Tiratura", "Variante", "Zecca", "Data", "Prezzo €", "Tipo", "Fonte", "Nota"];
  const body = lines.map((row) => [row.id, row.paese, row.anno, row.titolo, row.tiratura, row.variante, row.zecca, row.data, row.prezzo, row.tipo, row.fonte, row.nota].map(cell).join(";"));
  return "\uFEFF" + [head.join(";"), ...body].join("\r\n") + "\r\n";
}

const REAL = new Set(["catalogo", "storico", "mercato", "vista", "importato"]);
/** Righe che esistono anche per le confezioni: contano per la moneta solo se sono della moneta «normale». */
const PER_VARIANT = new Set(["catalogo", "storico", "emissione"]);

function ofCoin(row: DbLine): boolean {
  return Boolean(row.base) || !PER_VARIANT.has(row.tipo);
}

/** Una riga per moneta, una colonna per anno: l'ultimo prezzo vero noto in quell'anno, vuoto se non c'è. */
export function yearTableCsv(coins: DbCoin[], holdings: Record<string, Holding>, today: string): string {
  const last = Number(today.slice(0, 4));
  const years: number[] = [];
  for (let y = 2004; y <= last; y += 1) years.push(y);
  const head = ["Id", "Paese", "Anno", "Titolo", "Tiratura", "Emissione €", ...years.map(String), "Fonte dell'ultimo prezzo"];
  const body = coins
    .filter((coin) => !coin.medal)
    .map((coin) => {
      const lines = coinLines(coin, holdings[coin.id] ?? null, today).filter((row) => !row.zecca && ofCoin(row) && (row.tipo === "emissione" || REAL.has(row.tipo)));
      const baseRow = dbBase(coin.id);
      const stamp = dbStamp();
      const perYear = new Map<number, { price: number; source: string }>();
      for (const row of lines) {
        if (row.tipo === "emissione") continue;
        perYear.set(Number(row.data.slice(0, 4)), { price: row.prezzo, source: row.fonte });
      }
      if (baseRow && !perYear.has(Number(stamp.asOf.slice(0, 4)))) perYear.set(Number(stamp.asOf.slice(0, 4)), { price: baseRow.p, source: stamp.source });
      const issue = lines.find((row) => row.tipo === "emissione");
      let source = "";
      const cells = years.map((y) => {
        const hit = perYear.get(y);
        if (hit) source = hit.source;
        return y < coin.year ? "" : hit ? hit.price : null;
      });
      return [coin.id, coin.country, coin.year, coin.title, coin.mintage ?? null, issue?.prezzo ?? null, ...cells, source].map(cell).join(";");
    });
  return "\uFEFF" + [head.join(";"), ...body].join("\r\n") + "\r\n";
}

/** Lo stesso formato che «Importa prezzi» accetta: si può ricaricare su un altro telefono. */
export function linesToImportJson(lines: DbLine[]): string {
  const prezzi = lines
    .filter((row) => REAL.has(row.tipo) && row.data && ofCoin(row))
    .map((row) => ({ id: row.id, data: row.data, prezzo: row.prezzo, fonte: row.fonte, ...(row.zecca ? { zecca: row.zecca } : {}), nota: row.nota }));
  return JSON.stringify({ app: "album-euro2", tipo: "prezzi-storici", generato: new Date().toISOString().slice(0, 10), prezzi }, null, 1);
}

/** Da quanto è salita (o scesa) rispetto all'emissione, con l'ultimo prezzo vero. */
export function coinMove(coin: DbCoin, holding: Holding | null, today: string): { from: number; to: number; pct: number; real: boolean; date: string; source: string } {
  const lines = coinLines(coin, holding, today).filter((row) => !row.zecca && ofCoin(row));
  const first = lines.find((row) => row.tipo === "emissione");
  const from = first?.prezzo ?? 2;
  const base = dbBase(coin.id);
  const reals = lines.filter((row) => REAL.has(row.tipo) && row.tipo !== "catalogo");
  const lastReal = reals[reals.length - 1];
  const stamp = dbStamp();
  const pick = lastReal && (!base || lastReal.data >= stamp.asOf) ? { to: lastReal.prezzo, date: lastReal.data, source: lastReal.fonte, real: true } : base ? { to: base.p, date: stamp.asOf, source: stamp.source, real: true } : { to: catalogValue(coin), date: today, source: "stima", real: false };
  return { from, ...pick, pct: from > 0 ? ((pick.to - from) / from) * 100 : 0 };
}
