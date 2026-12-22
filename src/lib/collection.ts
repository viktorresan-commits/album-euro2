import { create } from "zustand";
import { persist } from "zustand/middleware";
import { applyBackup, type BackupData, type BackupMode } from "./backup.ts";
import { pushHistory, todayISO, type ValuePoint } from "./album-insights.ts";
import { mintPlan, splitChecked } from "./mint-variants.ts";
import { contentId } from "./content-id.ts";
import { applyHistoricalRows, type ImportRow } from "./price-history.ts";

export type Grade = "circolata" | "fdc" | "fs";

export const GRADES: { id: Grade; label: string }[] = [
  { id: "circolata", label: "Circolata" },
  { id: "fdc", label: "Fior di conio" },
  { id: "fs", label: "Fondo specchio" },
];

export function gradeLabel(grade: Grade | null): string {
  return GRADES.find((g) => g.id === grade)?.label ?? "Non indicata";
}

export type Sighting = {
  price: number;
  date: string;
  source: string;
};

/** Prezzo vero, con data e fonte. Non è una stima. */
export type PricePoint = {
  date: string;
  price: number;
  source: string;
  note: string;
  mint: string | null;
  grade: Grade | null;
};

export type MintVariant = {
  qty: number;
  grade: Grade | null;
  forTrade: boolean;
  note: string;
  valueOverride: number | null;
  paid: number | null;
  paidAt: string | null;
  sightings: Sighting[];
  addedAt: string | null;
  history: PricePoint[];
};

export { cleanSplit, type PieceSplit } from "./piece-split.ts";
import { cleanSplit, type PieceSplit } from "./piece-split.ts";

export type Holding = {
  qty: number;
  grade: Grade | null;
  forTrade: boolean;
  note: string;
  /** Prezzo tuo in euro, per pezzo. Se c'è, la somma stimata usa questo e non la stima automatica. */
  valueOverride: number | null;
  /** Quanto hai pagato in tutto per questa emissione. Non cambia la stima. */
  paid: number | null;
  /** Data del pagamento, se l'hai scritta. Senza data il pagato non entra nello storico. */
  paidAt: string | null;
  /** Prezzi visti in vendita, dal più vecchio. L'ultimo è quello che conta. */
  sightings: Sighting[];
  /** Lettere di zecca spuntate prima della divisione. Si conservano. */
  mints: string[];
  /** Giorno in cui la quantità è passata da zero a uno. Null se il dato è precedente. */
  addedAt: string | null;
  /** Quantità e prezzi per lettera. Vuoto se la moneta non ha zecche, o se non sono ancora state divise. */
  variants: Record<string, MintVariant>;
  /** Prezzi importati o segnati, senza lettera. */
  history: PricePoint[];
  /** Vero dopo la divisione automatica delle quantità. Si spegne quando l'hai controllata. */
  mintReview: boolean;
  /** I tuoi pezzi divisi per stato: quanti fior di conio e quanti con errore di conio. Gli altri sono circolati. */
  split?: PieceSplit;
};

export type PieceKind = "moneta" | "medaglia";

export type CustomCoin = {
  id: string;
  year: number;
  country: string;
  title: string;
  face: number;
  mintage: number | null;
  note: string;
  /** Assente sulle schede vecchie: si leggono come monete. */
  kind?: PieceKind;
};

export type TradeStatus = "proposto" | "concordato" | "concluso" | "annullato";

export const TRADE_STATUSES: { id: TradeStatus; label: string }[] = [
  { id: "proposto", label: "Proposto" },
  { id: "concordato", label: "Concordato" },
  { id: "concluso", label: "Concluso" },
  { id: "annullato", label: "Annullato" },
];

export type Trade = {
  id: string;
  partner: string;
  status: TradeStatus;
  offerIds: string[];
  wantIds: string[];
  note: string;
  createdAt: string;
};

export type SetKind = "moneta" | "medaglia" | "lingotto" | "divisionale" | "proof" | "coincard" | "folder" | "rotolino" | "serie" | "altro";

export const SET_KINDS: { id: SetKind; label: string; plural: string }[] = [
  { id: "moneta", label: "Moneta", plural: "Monete" },
  { id: "medaglia", label: "Medaglia", plural: "Medaglie" },
  { id: "lingotto", label: "Lingotto", plural: "Lingotti" },
  { id: "divisionale", label: "Divisionale", plural: "Divisionali" },
  { id: "proof", label: "Fondo specchio", plural: "Fondo specchio" },
  { id: "coincard", label: "Coincard", plural: "Coincard" },
  { id: "folder", label: "Folder", plural: "Folder" },
  { id: "rotolino", label: "Rotolino", plural: "Rotolini" },
  { id: "serie", label: "Serie o foglio d'album", plural: "Serie e album" },
  { id: "altro", label: "Altro", plural: "Altro" },
];

/** Pezzi sciolti, non confezioni sigillate: nascono «circolato» e si valutano pezzo per pezzo. */
export function isLooseKind(kind: SetKind): boolean {
  return kind === "moneta" || kind === "medaglia" || kind === "lingotto" || kind === "altro" || kind === "serie" || kind === "rotolino";
}

export type MetalKind = "argento" | "oro" | "bronzo" | "bimetallica" | "altro";

export type FreePiece = {
  id: string;
  description: string;
  face: number | null;
  metal: MetalKind;
  /** Grammi. */
  weight: number | null;
  /** Millessimi, per esempio 925. */
  fineness: number | null;
  qty: number;
  value: number | null;
  valueDate: string;
  valueSource: string;
  /** Dall'ultima ricerca: annuncio più basso (circolato) e mediana (fior di conio), così cambiare stato non richiede di cercare di nuovo. */
  low?: number | null;
  mid?: number | null;
  /** Miniatura ritagliata da una tua foto, per i pezzi che il catalogo non ha. */
  thumb?: string;
  /** Miniatura del retro, da una tua seconda foto: serve alla moneta 3D della scheda. */
  thumbBack?: string;
};

export type MetalQuote = { price: number; date: string };

/** Una confezione. `value` è il prezzo di un cofanetto; `paid` è la spesa totale. */
export type CoinSet = {
  id: string;
  kind: SetKind;
  country: string;
  year: number;
  title: string;
  grade: "fdc" | "fs" | null;
  mintage: number | null;
  paid: number | null;
  value: number | null;
  boughtAt: string;
  place: string;
  note: string;
  qty: number;
  forTrade: boolean;
  /** Id di catalogo, oppure `id@lettera` se il pezzo è di una zecca. */
  contents: string[];
  freePieces: FreePiece[];
  /** Da dove viene `value` quando l'ha trovato la ricerca: «euro-coins.tv», «eBay, Catawiki»… Vuoto se l'hai scritto tu. */
  valueSource?: string;
  valueDate?: string;
  /** Prezzi trovati nel tempo, il più vecchio per primo. */
  history?: SetPoint[];
  /** Scheda letta online (Wikipedia): titolo della voce, inizio del testo, righe tecniche. */
  info?: SetInfo;
  /** Ordine scelto delle monete in vetrina: id di catalogo o id del pezzo libero, la prima è in primo piano. */
  faceOrder?: string[];
};

/** Mette le monete nell'ordine scelto; quelle non elencate restano dopo, nel loro ordine. */
export function orderFaces<T extends { key: string }>(faces: T[], order?: string[]): T[] {
  if (!order || order.length === 0) return faces;
  const rank = (key: string) => {
    const at = order.indexOf(key);
    return at < 0 ? order.length : at;
  };
  return faces.map((face, index) => ({ face, index })).sort((a, b) => rank(a.face.key) - rank(b.face.key) || a.index - b.index).map((row) => row.face);
}

export type SetInfo = { title: string; url: string; text: string; rows: [string, string][]; lang: "it" | "en"; date: string; others: { title: string; lang: "it" | "en" }[] };

export type SetPoint = { date: string; price: number; source: string };

export type SetDraft = Omit<CoinSet, "id">;

export type PriceJob = {
  ids: string[];
  total: number;
  skippedFresh: number;
  source: string;
  full?: boolean;
};

export type PriceRunStamp = { at: string; source: string };

type CollectionState = {
  holdings: Record<string, Holding>;
  trades: Trade[];
  customCoins: CustomCoin[];
  sets: CoinSet[];
  valueHistory: ValuePoint[];
  priceJob: PriceJob | null;
  lastPriceRun: PriceRunStamp | null;
  metal: { argento: MetalQuote | null; oro: MetalQuote | null };
  /** Monete che segui: una lista dei desideri, resta su questo dispositivo. */
  watch?: string[];
  toggleWatch: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  setGrade: (id: string, grade: Grade | null) => void;
  setSplit: (id: string, split: PieceSplit | null) => void;
  setForTrade: (id: string, on: boolean) => void;
  setNote: (id: string, note: string) => void;
  setValue: (id: string, value: number | null) => void;
  setPaid: (id: string, value: number | null) => void;
  setPaidAt: (id: string, date: string | null) => void;
  addSighting: (id: string, sighting: Sighting & { mint?: string | null }) => void;
  removeSighting: (id: string, index: number) => void;
  toggleMint: (id: string, letter: string) => void;
  addCustom: (draft: Omit<CustomCoin, "id">) => string;
  updateCustom: (id: string, draft: Omit<CustomCoin, "id">) => void;
  removeCustom: (id: string) => void;
  addSet: (draft: SetDraft) => string;
  updateSet: (id: string, draft: SetDraft) => void;
  removeSet: (id: string) => void;
  addTrade: (draft: Omit<Trade, "id" | "createdAt" | "status"> & { status?: TradeStatus }) => void;
  setTradeStatus: (id: string, status: TradeStatus) => void;
  concludeTrade: (id: string) => void;
  removeTrade: (id: string) => void;
  loadBackup: (data: BackupData, mode: BackupMode) => void;
  recordSnapshot: (point: ValuePoint) => void;
  setPriceJob: (job: PriceJob | null) => void;
  setLastPriceRun: (stamp: PriceRunStamp | null) => void;
  setMetal: (kind: "argento" | "oro", quote: MetalQuote | null) => void;
  dismissMintReview: () => void;
  setVariantQty: (id: string, letter: string, qty: number) => void;
  setVariantValue: (id: string, letter: string, value: number | null) => void;
  importPrices: (rows: ImportRow[]) => void;
};

function blank(): Holding {
  return {
    qty: 0,
    grade: null,
    forTrade: false,
    note: "",
    valueOverride: null,
    paid: null,
    paidAt: null,
    sightings: [],
    mints: [],
    addedAt: null,
    variants: {},
    history: [],
    mintReview: false,
  };
}

function vacant(h: Holding): boolean {
  const variants = Object.values(h.variants ?? {});
  const variantBusy = variants.some(
    (variant) => variant.qty > 0 || variant.note.length > 0 || (variant.history?.length ?? 0) > 0 || (variant.sightings?.length ?? 0) > 0 || variant.valueOverride != null || variant.paid != null,
  );
  return (
    h.qty <= 0 &&
    !h.note &&
    !h.forTrade &&
    h.grade == null &&
    h.valueOverride == null &&
    h.paid == null &&
    (h.sightings?.length ?? 0) === 0 &&
    (h.mints?.length ?? 0) === 0 &&
    (h.history?.length ?? 0) === 0 &&
    !h.mintReview &&
    !variantBusy
  );
}

function withAdded(cur: Holding, nextQty: number): string | null {
  if (cur.qty < 1 && nextQty >= 1) return todayISO();
  return cur.addedAt ?? null;
}

function ownFromSet(holdings: Record<string, Holding>, contents: string[], grade: Grade | null): Record<string, Holding> {
  let next = holdings;
  for (const raw of contents) {
    const id = contentId(raw).id;
    if (!id) continue;
    const cur = next[id] ?? blank();
    if (cur.qty > 0) continue;
    next = write(next, id, {
      ...cur,
      qty: 1,
      grade: cur.grade ?? grade,
      addedAt: withAdded(cur, 1),
    });
  }
  return next;
}

function write(holdings: Record<string, Holding>, id: string, next: Holding) {
  if (vacant(next)) {
    const copy = { ...holdings };
    delete copy[id];
    return copy;
  }
  return { ...holdings, [id]: { ...next, qty: Math.max(0, next.qty) } };
}

function normalizePiece(row: FreePiece): FreePiece {
  const metals: MetalKind[] = ["argento", "oro", "bronzo", "bimetallica", "altro"];
  const money = (value: number | null | undefined) =>
    value == null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100) / 100;
  return {
    id: row.id || `pz-${Date.now().toString(36)}`,
    description: (row.description ?? "").trim(),
    face: money(row.face),
    metal: metals.includes(row.metal) ? row.metal : "altro",
    weight: row.weight != null && Number.isFinite(row.weight) && row.weight > 0 ? row.weight : null,
    fineness: row.fineness != null && row.fineness > 0 && row.fineness <= 1000 ? row.fineness : null,
    qty: Math.max(1, Math.min(99, Math.round(row.qty) || 1)),
    value: money(row.value),
    valueDate: (row.valueDate ?? "").trim(),
    valueSource: (row.valueSource ?? "").trim(),
    ...(money(row.low) != null && money(row.mid) != null ? { low: money(row.low), mid: money(row.mid) } : {}),
    ...(typeof row.thumb === "string" && row.thumb.startsWith("data:image/") && row.thumb.length < 60000 ? { thumb: row.thumb } : {}),
    ...(typeof row.thumbBack === "string" && row.thumbBack.startsWith("data:image/") && row.thumbBack.length < 60000 ? { thumbBack: row.thumbBack } : {}),
  };
}

function normalizeSet(row: CoinSet): CoinSet {
  const kinds: SetKind[] = SET_KINDS.map((kind) => kind.id);
  const money = (value: number | null) =>
    value == null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100) / 100;
  return {
    id: row.id,
    kind: kinds.includes(row.kind) ? row.kind : "altro",
    country: (row.country ?? "").trim(),
    year: Number.isFinite(row.year) ? row.year : new Date().getFullYear(),
    title: (row.title ?? "").trim() || "Senza titolo",
    grade: row.grade === "fdc" || row.grade === "fs" ? row.grade : null,
    mintage: row.mintage != null && row.mintage > 0 ? Math.round(row.mintage) : null,
    paid: money(row.paid ?? null),
    value: money(row.value ?? null),
    boughtAt: (row.boughtAt ?? "").trim(),
    place: (row.place ?? "").trim(),
    note: (row.note ?? "").trim(),
    qty: Math.max(0, Math.min(99, Math.round(row.qty) || 0)),
    forTrade: Boolean(row.forTrade) && (row.qty ?? 0) > 0,
    contents: [...new Set((row.contents ?? []).filter((item) => typeof item === "string" && item.length > 0))],
    freePieces: Array.isArray(row.freePieces) ? row.freePieces.map(normalizePiece) : [],
    valueSource: (row.valueSource ?? "").trim().slice(0, 80),
    valueDate: /^\d{4}-\d{2}-\d{2}$/.test(row.valueDate ?? "") ? row.valueDate : "",
    history: (Array.isArray(row.history) ? row.history : [])
      .filter((item) => item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(item.price) && item.price > 0)
      .map((item) => ({ date: item.date, price: Math.round(item.price * 100) / 100, source: String(item.source ?? "").trim().slice(0, 80) }))
      .slice(-60),
    ...(cleanInfo(row.info) ? { info: cleanInfo(row.info) as SetInfo } : {}),
    ...(Array.isArray(row.faceOrder) && row.faceOrder.length > 0 ? { faceOrder: row.faceOrder.filter((item) => typeof item === "string").slice(0, 60) } : {}),
  };
}

/** La scheda letta online: solo voci di Wikipedia, testi accorciati. */
function cleanInfo(info: SetInfo | undefined): SetInfo | null {
  if (!info || typeof info.title !== "string" || !/^https:\/\/((it|en)\.wikipedia\.org|www\.cicala\.it|www\.lombardiabeniculturali\.it)\//.test(String(info.url))) return null;
  return {
    title: info.title.slice(0, 200),
    url: info.url.slice(0, 400),
    text: String(info.text ?? "").slice(0, 700),
    rows: (Array.isArray(info.rows) ? info.rows : []).slice(0, 12).map((row) => [String(row[0]).slice(0, 40), String(row[1]).slice(0, 140)] as [string, string]),
    lang: info.lang === "en" ? "en" : "it",
    date: /^\d{4}-\d{2}-\d{2}$/.test(info.date) ? info.date : "",
    others: (Array.isArray(info.others) ? info.others : []).slice(0, 4).map((other) => ({ title: String(other.title).slice(0, 200), lang: other.lang === "en" ? ("en" as const) : ("it" as const) })),
  };
}

export const useCollection = create<CollectionState>()(
  persist(
    (set) => ({
      holdings: {},
      trades: [],
      customCoins: [],
      sets: [],
      valueHistory: [],
      priceJob: null,
      lastPriceRun: null,
      metal: { argento: null, oro: null },
      watch: [],
      toggleWatch: (id) =>
        set((s) => {
          const list = s.watch ?? [];
          return { watch: list.includes(id) ? list.filter((item) => item !== id) : [...list, id] };
        }),
      setQty: (id, qty) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const nextQty = Math.max(0, Math.min(99, qty));
          return {
            holdings: write(s.holdings, id, {
              ...cur,
              qty: nextQty,
              forTrade: nextQty > 0 ? cur.forTrade : false,
              addedAt: withAdded(cur, nextQty),
            }),
          };
        }),
      setGrade: (id, grade) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          // Lo stato unico vale per tutti i pezzi: la divisione per stato si azzera del tutto.
          const { split: _old, ...rest } = cur;
          void _old;
          return { holdings: write(s.holdings, id, { ...rest, grade }) };
        }),
      setSplit: (id, split) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const next = cleanSplit(split, cur.qty);
          const { split: _old, ...rest } = cur;
          void _old;
          // Con una divisione attiva lo stato unico non serve più: i fior di conio sono contati uno per uno.
          return { holdings: write(s.holdings, id, next ? { ...rest, grade: null, split: next } : { ...rest, grade: split ? null : rest.grade }) };
        }),
      setForTrade: (id, on) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          return { holdings: write(s.holdings, id, { ...cur, forTrade: on }) };
        }),
      setNote: (id, note) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          return { holdings: write(s.holdings, id, { ...cur, note }) };
        }),
      setValue: (id, value) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const next = value == null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100) / 100;
          return { holdings: write(s.holdings, id, { ...cur, valueOverride: next }) };
        }),
      setPaid: (id, value) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const next = value == null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100) / 100;
          return { holdings: write(s.holdings, id, { ...cur, paid: next }) };
        }),
      setPaidAt: (id, date) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const next = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
          return { holdings: write(s.holdings, id, { ...cur, paidAt: next }) };
        }),
      addSighting: (id, sighting) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const price = Math.round(sighting.price * 100) / 100;
          if (!Number.isFinite(price) || price < 0 || price > 100000) return s;
          const row = { price, date: sighting.date, source: sighting.source.trim() || "visto in vendita" };
          const letter = sighting.mint && mintPlan(id)?.some((item) => item.letter === sighting.mint) ? sighting.mint : null;
          if (letter) {
            const variant = cur.variants?.[letter] ?? {
              qty: 0,
              grade: null,
              forTrade: false,
              note: "",
              valueOverride: null,
              paid: null,
              paidAt: null,
              sightings: [],
              addedAt: null,
              history: [],
            };
            const next = [...(variant.sightings ?? []), row].slice(-24);
            return {
              holdings: write(s.holdings, id, {
                ...cur,
                variants: { ...cur.variants, [letter]: { ...variant, sightings: next } },
              }),
            };
          }
          const next = [...(cur.sightings ?? []), row].slice(-24);
          return { holdings: write(s.holdings, id, { ...cur, sightings: next }) };
        }),
      removeSighting: (id, index) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const next = (cur.sightings ?? []).filter((_, i) => i !== index);
          return { holdings: write(s.holdings, id, { ...cur, sightings: next }) };
        }),
      toggleMint: (id, letter) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const mints = cur.mints ?? [];
          const has = mints.includes(letter);
          const nextMints = has ? mints.filter((item) => item !== letter) : [...mints, letter];
          const qty = has ? Math.max(0, cur.qty - 1) : Math.max(cur.qty, nextMints.length);
          return {
            holdings: write(s.holdings, id, {
              ...cur,
              mints: nextMints,
              qty,
              forTrade: qty > 0 ? cur.forTrade : false,
              addedAt: withAdded(cur, qty),
            }),
          };
        }),
      addCustom: (draft) => {
        const id = `cx-${Date.now().toString(36)}`;
        const coin: CustomCoin = {
          id,
          year: draft.year,
          country: draft.country.trim(),
          title: draft.title.trim(),
          face: draft.kind === "medaglia" ? 0 : draft.face,
          mintage: draft.mintage,
          note: draft.note.trim(),
          kind: draft.kind === "medaglia" ? "medaglia" : "moneta",
        };
        set((s) => ({
          customCoins: [coin, ...(s.customCoins ?? [])],
          holdings: write(s.holdings, id, { ...blank(), qty: 1, grade: "fdc", addedAt: todayISO() }),
        }));
        return id;
      },
      updateCustom: (id, draft) =>
        set((s) => ({
          customCoins: (s.customCoins ?? []).map((coin) =>
            coin.id === id
              ? {
                  ...coin,
                  year: draft.year,
                  country: draft.country.trim(),
                  title: draft.title.trim(),
                  face: draft.kind === "medaglia" ? 0 : draft.face,
                  mintage: draft.mintage,
                  note: draft.note.trim(),
                  kind: draft.kind === "medaglia" ? "medaglia" : "moneta",
                }
              : coin,
          ),
        })),
      removeCustom: (id) =>
        set((s) => {
          const holdings = { ...s.holdings };
          delete holdings[id];
          return {
            customCoins: (s.customCoins ?? []).filter((coin) => coin.id !== id),
            holdings,
            sets: (s.sets ?? []).map((item) => ({ ...item, contents: item.contents.filter((x) => x !== id) })),
            trades: s.trades.map((trade) => ({
              ...trade,
              offerIds: trade.offerIds.filter((x) => x !== id),
              wantIds: trade.wantIds.filter((x) => x !== id),
            })),
          };
        }),
      addSet: (draft) => {
        const id = `cf-${Date.now().toString(36)}`;
        const row = normalizeSet({ ...draft, id });
        set((s) => ({
          sets: [row, ...(s.sets ?? [])],
          holdings: ownFromSet(s.holdings, row.contents, row.grade),
        }));
        return id;
      },
      updateSet: (id, draft) =>
        set((s) => {
          const row = normalizeSet({ ...draft, id });
          return {
            sets: (s.sets ?? []).map((item) => (item.id === id ? row : item)),
            holdings: ownFromSet(s.holdings, row.contents, row.grade),
          };
        }),
      removeSet: (id) =>
        set((s) => ({
          sets: (s.sets ?? []).filter((item) => item.id !== id),
          trades: s.trades.map((trade) => ({
            ...trade,
            offerIds: trade.offerIds.filter((x) => x !== id),
            wantIds: trade.wantIds.filter((x) => x !== id),
          })),
        })),
      addTrade: (draft) =>
        set((s) => ({
          trades: [
            {
              id: `sc-${Date.now().toString(36)}`,
              partner: draft.partner.trim() || "Senza nome",
              status: draft.status ?? "proposto",
              offerIds: draft.offerIds,
              wantIds: draft.wantIds,
              note: draft.note.trim(),
              createdAt: new Date().toISOString(),
            },
            ...s.trades,
          ],
        })),
      setTradeStatus: (id, status) =>
        set((s) => ({
          trades: s.trades.map((t) => (t.id === id ? { ...t, status } : t)),
        })),
      concludeTrade: (id) =>
        set((s) => {
          const trade = s.trades.find((t) => t.id === id);
          if (!trade || trade.status === "concluso" || trade.status === "annullato") return s;
          const setById = new Map((s.sets ?? []).map((item) => [item.id, item]));
          const needed = new Map<string, number>();
          for (const coinId of trade.offerIds) needed.set(coinId, (needed.get(coinId) ?? 0) + 1);
          for (const [rawId, count] of needed) {
            const boxed = setById.get(rawId);
            if (boxed) {
              if (boxed.qty < count) return s;
              continue;
            }
            const slot = contentId(rawId);
            if (slot.mint) {
              const variantQty = (s.holdings[slot.id]?.variants?.[slot.mint]?.qty ?? 0);
              if (variantQty < count + 1) return s;
              continue;
            }
            const cur = s.holdings[rawId] ?? blank();
            if (cur.qty < count + 1) return s;
          }
          let holdings = { ...s.holdings };
          const sets = [...(s.sets ?? [])];
          const bump = (rawId: string, delta: number) => {
            const index = sets.findIndex((item) => item.id === rawId);
            if (index >= 0) {
              const current = sets[index];
              const qty = Math.max(0, current.qty + delta);
              sets[index] = { ...current, qty, forTrade: qty > 0 ? current.forTrade : false };
              return;
            }
            const slot = contentId(rawId);
            if (slot.mint) {
              const cur = holdings[slot.id] ?? blank();
              const variant = cur.variants[slot.mint] ?? {
                qty: 0,
                grade: null,
                forTrade: false,
                note: "",
                valueOverride: null,
                paid: null,
                paidAt: null,
                sightings: [],
                addedAt: null,
                history: [],
              };
              const nextLetter = Math.max(0, variant.qty + delta);
              const nextQty = Math.max(0, cur.qty + delta);
              holdings = write(holdings, slot.id, {
                ...cur,
                qty: nextQty,
                forTrade: nextQty > 1 ? cur.forTrade : false,
                addedAt: withAdded(cur, nextQty),
                variants: {
                  ...cur.variants,
                  [slot.mint]: {
                    ...variant,
                    qty: nextLetter,
                    addedAt: variant.qty < 1 && nextLetter >= 1 ? todayISO() : variant.addedAt,
                  },
                },
              });
              return;
            }
            const cur = holdings[rawId] ?? blank();
            const nextQty = cur.qty + delta;
            holdings = write(holdings, rawId, {
              ...cur,
              qty: nextQty,
              forTrade: nextQty > 1 ? cur.forTrade : false,
              addedAt: withAdded(cur, nextQty),
            });
          };
          for (const coinId of trade.offerIds) bump(coinId, -1);
          for (const coinId of trade.wantIds) bump(coinId, 1);
          return {
            holdings,
            sets,
            trades: s.trades.map((t) => (t.id === id ? { ...t, status: "concluso" } : t)),
          };
        }),
      removeTrade: (id) => set((s) => ({ trades: s.trades.filter((t) => t.id !== id) })),
      loadBackup: (data, mode) =>
        set((s) =>
          applyBackup(
            {
              holdings: s.holdings,
              trades: s.trades,
              customCoins: s.customCoins ?? [],
              sets: s.sets ?? [],
              valueHistory: s.valueHistory ?? [],
              metal: s.metal,
            },
            data,
            mode,
          ),
        ),
      recordSnapshot: (point) => set((s) => ({ valueHistory: pushHistory(s.valueHistory ?? [], point) })),
      setPriceJob: (job) => set({ priceJob: job }),
      setLastPriceRun: (stamp) => set({ lastPriceRun: stamp }),
      setMetal: (kind, quote) => set((s) => ({ metal: { ...(s.metal ?? { argento: null, oro: null }), [kind]: quote } })),
      dismissMintReview: () =>
        set((s) => ({
          holdings: Object.fromEntries(
            Object.entries(s.holdings).map(([id, holding]) => [id, { ...holding, mintReview: false }]),
          ),
        })),
      setVariantQty: (id, letter, qty) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const nextQty = Math.max(0, Math.min(99, Math.round(qty) || 0));
          const variants = { ...cur.variants };
          const current = variants[letter] ?? {
            qty: 0,
            grade: null,
            forTrade: false,
            note: "",
            valueOverride: null,
            paid: null,
            paidAt: null,
            sightings: [],
            addedAt: null,
            history: [],
          };
          const others = Object.entries(variants).reduce((sum, [key, variant]) => sum + (key === letter ? 0 : variant.qty), 0);
          const unassigned = Math.max(0, cur.qty - others - current.qty);
          const delta = nextQty - current.qty;
          const parent = delta > 0 ? cur.qty + Math.max(0, delta - unassigned) : Math.max(cur.qty, others + nextQty);
          variants[letter] = {
            ...current,
            qty: nextQty,
            addedAt: current.qty < 1 && nextQty >= 1 ? todayISO() : current.addedAt,
          };
          return {
            holdings: write(s.holdings, id, {
              ...cur,
              qty: parent,
              variants,
              forTrade: parent > 0 ? cur.forTrade : false,
              addedAt: withAdded(cur, parent),
            }),
          };
        }),
      setVariantValue: (id, letter, value) =>
        set((s) => {
          const cur = s.holdings[id] ?? blank();
          const next = value == null || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 100) / 100;
          const current = cur.variants[letter] ?? {
            qty: 0,
            grade: null,
            forTrade: false,
            note: "",
            valueOverride: null,
            paid: null,
            paidAt: null,
            sightings: [],
            addedAt: null,
            history: [],
          };
          return {
            holdings: write(s.holdings, id, {
              ...cur,
              variants: { ...cur.variants, [letter]: { ...current, valueOverride: next } },
            }),
          };
        }),
      importPrices: (rows) => set((s) => ({ holdings: applyHistoricalRows(s.holdings, rows) })),
    }),
    {
      name: "album-euro2",
      version: 4,
      migrate: (persisted, version) => migrateCollection(persisted, version),
    },
  ),
);

export function holdingOf(holdings: Record<string, Holding>, id: string): Holding {
  const h = holdings[id] ?? blank();
  return {
    ...blank(),
    ...h,
    valueOverride: h.valueOverride ?? null,
    paid: h.paid ?? null,
    paidAt: h.paidAt ?? null,
    sightings: h.sightings ?? [],
    mints: h.mints ?? [],
    addedAt: h.addedAt ?? null,
    variants: h.variants ?? {},
    history: h.history ?? [],
    mintReview: Boolean(h.mintReview),
    ...(cleanSplit(h.split, h.qty ?? 0) ? { split: cleanSplit(h.split, h.qty ?? 0) as PieceSplit } : { split: undefined }),
  };
}

export function duplicatesOf(h: Holding): number {
  return Math.max(0, h.qty - 1);
}

type CollectionSlice = {
  holdings: Record<string, Holding>;
  trades: Trade[];
  customCoins: CustomCoin[];
  sets: CoinSet[];
  valueHistory: ValuePoint[];
  priceJob: PriceJob | null;
  lastPriceRun: PriceRunStamp | null;
  metal: { argento: MetalQuote | null; oro: MetalQuote | null };
};

function splitLegacyMints(id: string, holding: Holding): Holding {
  const plan = mintPlan(id);
  if (!plan || Object.keys(holding.variants ?? {}).length > 0 || holding.mints.length === 0 || holding.qty < 1) return holding;
  const split = splitChecked(holding.qty, holding.mints, plan.map((row) => row.letter));
  const variants: Record<string, MintVariant> = {};
  for (const [letter, qty] of Object.entries(split)) {
    variants[letter] = {
      qty,
      grade: null,
      forTrade: false,
      note: "",
      valueOverride: null,
      paid: null,
      paidAt: null,
      sightings: [],
      addedAt: qty > 0 ? holding.addedAt : null,
      history: [],
    };
  }
  return { ...holding, variants, mintReview: true };
}

export function migrateCollection(persisted: unknown, version: number): CollectionSlice {
  const raw = (persisted ?? {}) as Partial<CollectionSlice> & { holdings?: Record<string, Partial<Holding> & { variants?: Holding["variants"] }> };
  const holdings: Record<string, Holding> = {};
  for (const [id, holding] of Object.entries(raw.holdings ?? {})) {
    const next = {
      ...blank(),
      ...holding,
      addedAt: holding.addedAt ?? null,
      paidAt: holding.paidAt ?? null,
      sightings: (holding.sightings ?? []).slice(-24),
      mints: holding.mints ?? [],
      variants: holding.variants ?? {},
      history: holding.history ?? [],
      mintReview: Boolean(holding.mintReview),
      split: cleanSplit(holding.split, holding.qty ?? 0) ?? undefined,
    };
    holdings[id] = splitLegacyMints(id, next);
  }
  const base: CollectionSlice = {
    holdings,
    trades: raw.trades ?? [],
    customCoins: raw.customCoins ?? [],
    sets: (raw.sets ?? []).map((item) => normalizeSet(item)),
    valueHistory: raw.valueHistory ?? [],
    priceJob: raw.priceJob ?? null,
    lastPriceRun: raw.lastPriceRun ?? null,
    metal: {
      argento: raw.metal?.argento ?? null,
      oro: raw.metal?.oro ?? null,
    },
  };
  if (version < 4) return base;
  return base;
}
