import { z } from "zod";
import type { CoinSet, CustomCoin, Holding, MetalQuote, PriceJob, PriceRunStamp, Trade } from "@/lib/collection";
import type { ValuePoint } from "@/lib/album-insights";
import { APP_RELEASE } from "./release.ts";

export type BackupMode = "sostituisci" | "unisci";

export type BackupData = {
  app: "album-euro2";
  version: 1 | 2 | 3 | 4;
  exportedAt: string;
  /** Numero di pubblicazione dell'app che ha scritto il file. I backup vecchi non ce l'hanno. */
  release?: number;
  holdings: Record<string, Holding>;
  trades: Trade[];
  customCoins: CustomCoin[];
  sets: CoinSet[];
  valueHistory: ValuePoint[];
  metal?: { argento: MetalQuote | null; oro: MetalQuote | null };
};

export type CollectionSlice = {
  holdings: Record<string, Holding>;
  trades: Trade[];
  customCoins: CustomCoin[];
  sets?: CoinSet[];
  valueHistory?: ValuePoint[];
  priceJob?: PriceJob | null;
  lastPriceRun?: PriceRunStamp | null;
  metal?: { argento: MetalQuote | null; oro: MetalQuote | null };
};

const sightingSchema = z.object({ price: z.number(), date: z.string(), source: z.string() });

const pricePointSchema = z.object({
  date: z.string(),
  price: z.number(),
  source: z.string(),
  note: z.string().optional(),
  mint: z.string().nullable().optional(),
  grade: z.enum(["circolata", "fdc", "fs"]).nullable().optional(),
});

const variantSchema = z.object({
  qty: z.number(),
  grade: z.enum(["circolata", "fdc", "fs"]).nullable().optional(),
  forTrade: z.boolean().optional(),
  note: z.string().optional(),
  valueOverride: z.number().nullable().optional(),
  paid: z.number().nullable().optional(),
  paidAt: z.string().nullable().optional(),
  sightings: z.array(sightingSchema).optional(),
  addedAt: z.string().nullable().optional(),
  history: z.array(pricePointSchema).optional(),
});

const holdingSchema = z.object({
  qty: z.number(),
  grade: z.enum(["circolata", "fdc", "fs"]).nullable(),
  forTrade: z.boolean(),
  note: z.string(),
  valueOverride: z.number().nullable(),
  paid: z.number().nullable().optional(),
  paidAt: z.string().nullable().optional(),
  sightings: z.array(sightingSchema).optional(),
  mints: z.array(z.string()).optional(),
  addedAt: z.string().nullable().optional(),
  variants: z.record(z.string(), variantSchema).optional(),
  history: z.array(pricePointSchema).optional(),
  mintReview: z.boolean().optional(),
  split: z.object({ fdc: z.number(), errori: z.number(), erroriValue: z.number().nullable().optional(), erroriNote: z.string().optional() }).optional(),
});

const tradeSchema = z.object({
  id: z.string(),
  partner: z.string(),
  status: z.enum(["proposto", "concordato", "concluso", "annullato"]),
  offerIds: z.array(z.string()),
  wantIds: z.array(z.string()),
  note: z.string(),
  createdAt: z.string(),
});

const customSchema = z.object({
  id: z.string(),
  year: z.number(),
  country: z.string(),
  title: z.string(),
  face: z.number(),
  mintage: z.number().nullable(),
  note: z.string(),
  kind: z.enum(["moneta", "medaglia"]).optional(),
});

const freePieceSchema = z.object({
  id: z.string(),
  description: z.string(),
  face: z.number().nullable().optional(),
  metal: z.enum(["argento", "oro", "bronzo", "bimetallica", "altro"]),
  weight: z.number().nullable().optional(),
  fineness: z.number().nullable().optional(),
  qty: z.number(),
  value: z.number().nullable().optional(),
  valueDate: z.string().optional(),
  valueSource: z.string().optional(),
  low: z.number().nullable().optional(),
  mid: z.number().nullable().optional(),
  thumb: z.string().max(60000).optional(),
  thumbBack: z.string().max(60000).optional(),
});

const setSchema = z.object({
  id: z.string(),
  kind: z.enum(["moneta", "medaglia", "lingotto", "divisionale", "proof", "coincard", "folder", "rotolino", "serie", "altro"]),
  country: z.string(),
  year: z.number(),
  title: z.string(),
  grade: z.enum(["fdc", "fs"]).nullable(),
  mintage: z.number().nullable(),
  paid: z.number().nullable(),
  value: z.number().nullable(),
  boughtAt: z.string(),
  place: z.string(),
  note: z.string(),
  qty: z.number(),
  forTrade: z.boolean(),
  contents: z.array(z.string()),
  freePieces: z.array(freePieceSchema).optional(),
  valueSource: z.string().optional(),
  valueDate: z.string().optional(),
  history: z.array(z.object({ date: z.string(), price: z.number(), source: z.string() })).optional(),
  faceOrder: z.array(z.string()).optional(),
  info: z
    .object({
      title: z.string().max(200),
      url: z.string().max(400),
      text: z.string().max(800),
      rows: z.array(z.tuple([z.string().max(40), z.string().max(140)])).max(12),
      lang: z.enum(["it", "en"]),
      date: z.string().max(10),
      others: z.array(z.object({ title: z.string().max(200), lang: z.enum(["it", "en"]) })).max(4),
    })
    .optional(),
});

const metalQuoteSchema = z.object({ price: z.number(), date: z.string() }).nullable();

const backupSchema = z.object({
  app: z.literal("album-euro2"),
  version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  exportedAt: z.string(),
  release: z.number().optional(),
  holdings: z.record(z.string(), holdingSchema),
  trades: z.array(tradeSchema),
  customCoins: z.array(customSchema),
  sets: z.array(setSchema).optional(),
  valueHistory: z
    .array(
      z.object({
        date: z.string(),
        nominal: z.number(),
        estimated: z.number(),
        pieces: z.number(),
        valued: z.number().optional(),
      }),
    )
    .optional(),
  metal: z.object({ argento: metalQuoteSchema.optional(), oro: metalQuoteSchema.optional() }).optional(),
});

function normalizeHolding(raw: z.infer<typeof holdingSchema>): Holding {
  const variants: Holding["variants"] = {};
  for (const [letter, variant] of Object.entries(raw.variants ?? {})) {
    variants[letter] = {
      qty: variant.qty,
      grade: variant.grade ?? null,
      forTrade: variant.forTrade ?? false,
      note: variant.note ?? "",
      valueOverride: variant.valueOverride ?? null,
      paid: variant.paid ?? null,
      paidAt: variant.paidAt ?? null,
      sightings: (variant.sightings ?? []).slice(-24),
      addedAt: variant.addedAt ?? null,
      history: (variant.history ?? []).map((row) => ({
        date: row.date,
        price: row.price,
        source: row.source,
        note: row.note ?? "",
        mint: row.mint ?? letter,
        grade: row.grade ?? null,
      })),
    };
  }
  return {
    qty: raw.qty,
    grade: raw.grade,
    forTrade: raw.forTrade,
    note: raw.note,
    valueOverride: raw.valueOverride,
    paid: raw.paid ?? null,
    paidAt: raw.paidAt ?? null,
    sightings: (raw.sightings ?? []).slice(-24),
    mints: raw.mints ?? [],
    addedAt: raw.addedAt ?? null,
    variants,
    history: (raw.history ?? []).map((row) => ({
      date: row.date,
      price: row.price,
      source: row.source,
      note: row.note ?? "",
      mint: row.mint ?? null,
      grade: row.grade ?? null,
    })),
    mintReview: raw.mintReview ?? false,
    ...(raw.split ? { split: { fdc: raw.split.fdc, errori: raw.split.errori, erroriValue: raw.split.erroriValue ?? null, erroriNote: raw.split.erroriNote ?? "" } } : {}),
  };
}

function normalizeSet(raw: z.infer<typeof setSchema>): CoinSet {
  return {
    ...raw,
    freePieces: (raw.freePieces ?? []).map((piece) => ({
      id: piece.id,
      description: piece.description,
      face: piece.face ?? null,
      metal: piece.metal,
      weight: piece.weight ?? null,
      fineness: piece.fineness ?? null,
      qty: piece.qty,
      value: piece.value ?? null,
      valueDate: piece.valueDate ?? "",
      valueSource: piece.valueSource ?? "",
      ...(piece.low != null && piece.mid != null ? { low: piece.low, mid: piece.mid } : {}),
      ...(piece.thumb ? { thumb: piece.thumb } : {}),
      ...(piece.thumbBack ? { thumbBack: piece.thumbBack } : {}),
    })),
  };
}

export function parseBackup(text: string): { ok: true; data: BackupData } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "Il file non è un JSON valido." };
  }
  if (json && typeof json === "object" && "app" in json && json.app !== "album-euro2") {
    return { ok: false, error: "Questo file non è un backup di Album €2." };
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "Il backup non ha la forma attesa." };
  const holdings: Record<string, Holding> = {};
  for (const [id, holding] of Object.entries(parsed.data.holdings)) holdings[id] = normalizeHolding(holding);
  return {
    ok: true,
    data: {
      ...parsed.data,
      version: parsed.data.version,
      holdings,
      sets: (parsed.data.sets ?? []).map(normalizeSet),
      valueHistory: parsed.data.valueHistory ?? [],
      metal: {
        argento: parsed.data.metal?.argento ?? null,
        oro: parsed.data.metal?.oro ?? null,
      },
    },
  };
}

function userHasData(holding: Holding | undefined): boolean {
  if (!holding) return false;
  return (
    holding.qty > 0 ||
    holding.note.length > 0 ||
    holding.forTrade ||
    holding.grade != null ||
    holding.valueOverride != null ||
    holding.paid != null ||
    (holding.sightings?.length ?? 0) > 0 ||
    (holding.mints?.length ?? 0) > 0 ||
    (holding.history?.length ?? 0) > 0 ||
    holding.mintReview ||
    Object.values(holding.variants ?? {}).some((variant) => variant.qty > 0 || (variant.history?.length ?? 0) > 0)
  );
}

export function applyBackup(current: CollectionSlice, data: BackupData, mode: BackupMode): CollectionSlice {
  if (mode === "sostituisci") {
    return {
      holdings: data.holdings,
      trades: data.trades,
      customCoins: data.customCoins,
      sets: data.sets ?? [],
      valueHistory: data.valueHistory ?? [],
      priceJob: current.priceJob ?? null,
      lastPriceRun: current.lastPriceRun ?? null,
      metal: data.metal ?? { argento: null, oro: null },
    };
  }
  const holdings = { ...current.holdings };
  for (const [id, incoming] of Object.entries(data.holdings)) {
    const existing = holdings[id];
    if (!userHasData(existing)) {
      holdings[id] = incoming;
      continue;
    }
    const note = incoming.note.length > existing.note.length ? incoming.note : existing.note;
    const addedAt = existing.addedAt ?? incoming.addedAt ?? null;
    holdings[id] = note === existing.note && addedAt === existing.addedAt ? existing : { ...existing, note, addedAt };
  }
  const tradeIds = new Set(current.trades.map((trade) => trade.id));
  const trades = [...current.trades];
  for (const trade of data.trades) {
    if (!tradeIds.has(trade.id)) trades.push(trade);
  }
  const coinIds = new Set(current.customCoins.map((coin) => coin.id));
  const customCoins = [...current.customCoins];
  for (const coin of data.customCoins) {
    if (!coinIds.has(coin.id)) customCoins.push(coin);
  }
  const sets = mergeSets(current.sets ?? [], data.sets ?? []);
  const history = new Map<string, ValuePoint>();
  for (const point of data.valueHistory ?? []) history.set(point.date, point);
  for (const point of current.valueHistory ?? []) history.set(point.date, point);
  return {
    holdings,
    trades,
    customCoins,
    sets,
    valueHistory: [...history.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    priceJob: current.priceJob ?? null,
    lastPriceRun: current.lastPriceRun ?? null,
    metal: data.metal ?? current.metal ?? { argento: null, oro: null },
  };
}

function mergeSets(current: CoinSet[], incoming: CoinSet[]): CoinSet[] {
  const map = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing || existing.qty < 1) {
      map.set(item.id, item);
      continue;
    }
    const note = item.note.length > existing.note.length ? item.note : existing.note;
    map.set(item.id, note === existing.note ? existing : { ...existing, note });
  }
  return [...map.values()];
}

export function backupFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `album-euro2-${y}-${m}-${d}.json`;
}

export function serializeBackup(slice: CollectionSlice, date = new Date()) {
  const data: BackupData = {
    app: "album-euro2",
    version: 4,
    exportedAt: date.toISOString(),
    release: APP_RELEASE,
    holdings: slice.holdings,
    trades: slice.trades,
    customCoins: slice.customCoins,
    sets: slice.sets ?? [],
    valueHistory: slice.valueHistory ?? [],
    metal: slice.metal ?? { argento: null, oro: null },
  };
  return { filename: backupFilename(date), body: JSON.stringify(data) };
}

export function exportBackup(slice: CollectionSlice, date = new Date()) {
  return serializeBackup(slice, date);
}

export function backupSummary(data: BackupData): { coins: number; trades: number; sets: number; exportedAt: string } {
  const coins = Object.values(data.holdings).filter((holding) => holding.qty > 0).length;
  return { coins, trades: data.trades.length, sets: (data.sets ?? []).filter((item) => item.qty > 0).length, exportedAt: data.exportedAt };
}
