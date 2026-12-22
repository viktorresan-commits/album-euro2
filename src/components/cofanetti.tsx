import { findPrices } from "@/lib/set-lookup";
import { bullionQuotes, bullionRowFor, hasMarketRow } from "@/lib/bullion-quotes";
import { goldSeries } from "@/data/gold-history";
import { gramsFrom, infoQuery, lookupInfo } from "@/lib/piece-info";
import { useMetalAuto } from "@/lib/use-metal-auto";
import { fillHint, fillKnown, guessLooseKind, setKindFromTitle, isUnita, knownPiece, knownMedal, pieceMintage, pieceYear, searchable } from "@/lib/known-pieces";
import { onceToday } from "@/lib/once-today";
import { SILVER_EUR_GRAM } from "@/data/silver-history";
import { useEffect, useMemo, useRef, useState } from "react";
import { COINS } from "@/data/coins";
import { ORDINARY_FACES } from "@/data/ordinarie";
import {
  contentValue,
  freePieceValue,
  MARKET_SOURCE,
  metalFloor,
  setContribution,
  type MetalBook,
} from "@/data/album-totals";
import type { Entry } from "@/data/entries";
import { formatEUR } from "@/data/values";
import {
  SET_KINDS,
  isLooseKind,
  orderFaces,
  useCollection,
  type CoinSet,
  type SetInfo,
  type FreePiece,
  type Holding,
  type MetalKind,
  type MetalQuote,
  type SetDraft,
  type SetKind,
} from "@/lib/collection";
import { contentId, withMint } from "@/lib/content-id";
import { catalogUnitInSet, mintPlan } from "@/lib/mint-variants";
import { historyMove, setSeriesPoints } from "@/lib/price-history";
import { PhotoMatch } from "@/components/photo-match";
import { PriceChart } from "@/components/price-series";
import { AutoPrices, type FoundPrice } from "@/components/auto-prices";
import { codeForCountry } from "@/data/entries";
import { PRICE_DB_ASOF } from "@/data/price-db";
import { dbRows } from "@/lib/price-db";
import { commonIssueContents, pickTwoEuro, shopSearchWords, type SetGuess } from "@/lib/set-match";
import { BottomSheet } from "@/components/album-chrome";
import { identifyPhoto, type SeenPiece } from "@/lib/piece-vision";
import { cropCoins, pieceThumb } from "@/lib/recognize";
import { Coin3D } from "@/components/coin-3d";

const COUNTRY_NAMES = [
  ...new Set([
    ...COINS.map((coin) => coin.country),
    ...ORDINARY_FACES.map((face) => face.country),
  ]),
].sort((a, b) => a.localeCompare(b, "it"));

const METALS: { id: MetalKind; label: string }[] = [
  { id: "argento", label: "Argento" },
  { id: "oro", label: "Oro" },
  { id: "bronzo", label: "Bronzo" },
  { id: "bimetallica", label: "Bimetallica" },
  { id: "altro", label: "Altro" },
];

const control =
  "mt-2 min-h-11 w-full rounded-full bg-raised px-4 text-sm ring-1 ring-line outline-none focus:ring-gold";

const empty = (): SetDraft => ({
  kind: "divisionale",
  country: "",
  year: new Date().getFullYear(),
  title: "",
  grade: "fdc",
  mintage: null,
  paid: null,
  value: null,
  boughtAt: "",
  place: "",
  note: "",
  qty: 1,
  forTrade: false,
  contents: [],
  freePieces: [],
});

function money(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 100000) return null;
  return Math.round(n * 100) / 100;
}

/**
 * Campo numerico che tiene il testo come lo scrivi: «6,» o «6.» restano sullo schermo mentre finisci di scrivere «6,2».
 * Il numero letto va fuori a ogni tasto; il testo si riallinea al valore solo quando il campo non è in uso.
 */
function NumInput({ id, value, parse, onValue, mode = "decimal", className, placeholder }: { id: string; placeholder?: string; value: number | null; parse: (raw: string) => number | null; onValue: (value: number | null) => void; mode?: "decimal" | "numeric"; className: string }) {
  const show = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
  const [text, setText] = useState(show(value));
  const busy = useRef(false);
  useEffect(() => {
    if (!busy.current && parse(text) !== value) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si riallinea solo quando cambia il valore da fuori
  }, [value]);
  return (
    <input
      id={id}
      inputMode={mode}
      placeholder={placeholder}
      value={text}
      onFocus={() => { busy.current = true; }}
      onBlur={() => { busy.current = false; setText(show(parse(text))); }}
      onChange={(event) => {
        const raw = event.target.value.replace(mode === "numeric" ? /[^0-9]/g : /[^0-9.,]/g, "");
        setText(raw);
        onValue(parse(raw));
      }}
      className={className}
    />
  );
}

function grams(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return null;
  return Math.round(n * 1000) / 1000;
}

function millesimi(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n <= 0 || n > 1000) return null;
  return Math.round(n);
}

function bookOf(metal: { argento: MetalQuote | null; oro: MetalQuote | null } | undefined): MetalBook {
  return { argento: metal?.argento ?? null, oro: metal?.oro ?? null };
}

function metalSig(book: MetalBook): string {
  return `${book.argento?.price ?? ""}|${book.argento?.date ?? ""}|${book.oro?.price ?? ""}|${book.oro?.date ?? ""}`;
}

function toDraft(set: CoinSet): SetDraft {
  return {
    kind: set.kind,
    country: set.country,
    year: set.year,
    title: set.title,
    grade: set.grade,
    mintage: set.mintage,
    paid: set.paid,
    value: set.value,
    boughtAt: set.boughtAt,
    place: set.place,
    note: set.note,
    qty: set.qty,
    forTrade: set.forTrade,
    contents: set.contents ?? [],
    freePieces: set.freePieces ?? [],
    valueSource: set.valueSource ?? "",
    valueDate: set.valueDate ?? "",
    history: set.history ?? [],
  };
}

/** Quello che il riconoscimento ha capito entra nella scheda: tipo, paese, anno, titolo e le monete dentro. */
function withGuess(prev: SetDraft, guess: SetGuess, entries: Entry[]): SetDraft {
  const catalog = entries.filter((coin) => !coin.custom && !coin.medal && !coin.ordinary);
  const inside =
    guess.kind === "serie" && guess.common
      ? commonIssueContents(catalog, guess.year)
      : pickTwoEuro(catalog, guess);
  // Le monete già collegate restano solo se sono di quel paese e di quell'anno: una foto diversa non deve lasciare dentro quelle vecchie.
  const byId = new Map(entries.map((coin) => [coin.id, coin]));
  const kept = (prev.contents ?? []).filter((raw) => {
    const coin = byId.get(contentId(raw).id);
    return coin != null && coin.year === guess.year && (guess.common || coin.country === guess.country);
  });
  const contents = [...new Set([...kept, ...inside])];
  const extra = guess.extras ? `Con ${guess.extras}.` : "";
  return {
    ...prev,
    kind: guess.kind,
    country: guess.country || prev.country,
    year: guess.year,
    title: guess.title || prev.title,
    grade: guess.kind === "proof" ? "fs" : prev.grade ?? "fdc",
    contents,
    note: extra && !prev.note.includes(extra) ? [prev.note.trim(), extra].filter(Boolean).join(" ") : prev.note,
  };
}

/** Un prezzo trovato entra nel valore, con fonte e data, e resta nello storico (uno per giorno). */
function withFound(prev: SetDraft, found: FoundPrice): SetDraft {
  const history = [...(prev.history ?? []).filter((row) => row.date !== found.date), { date: found.date, price: found.price, source: found.source }].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  return { ...prev, value: found.price, valueSource: found.source, valueDate: found.date, history };
}

/**
 * Confezione con dentro una sola 2 euro commemorativa: il prezzo è già nell'archivio dell'app.
 * Vaticano, San Marino, Monaco e Andorra vendono la moneta solo confezionata: lì il prezzo base è già quello del folder.
 */
function localPrice(
  set: Pick<SetDraft, "kind" | "country" | "contents">,
  byId: Record<string, Entry>,
): { price: number; label: string; date: string; sure: boolean } | null {
  if (set.contents.length !== 1) return null;
  const id = contentId(set.contents[0]).id;
  const coin = byId[id];
  if (!coin) return null;
  const rows = dbRows(id);
  const find = (v: string) => rows.find((row) => row.v === v);
  const boxed = ["va", "sm", "mc", "ad"].includes(codeForCountry(coin.country).toLowerCase());
  const row =
    set.kind === "proof" ? find("proof") : set.kind === "coincard" ? find("coincard") : set.kind === "folder" ? (find("coincard") ?? (boxed ? find("std") : undefined)) : undefined;
  if (!row) return null;
  if (set.kind === "proof") {
    return { price: row.p, label: `Se dentro c'è solo la 2 euro: ${coin.country} ${coin.year}, fondo specchio`, date: PRICE_DB_ASOF, sure: false };
  }
  const what = row.v === "coincard" ? "coincard" : "nella confezione ufficiale";
  return { price: row.p, label: `${coin.country} ${coin.year}, ${what}`, date: PRICE_DB_ASOF, sure: true };
}

type Seen = { state: "busy" | "ok" | "error"; text: string; guess?: SetGuess };

function guessLine(guess: SetGuess): string {
  const kind = SET_KINDS.find((item) => item.id === guess.kind)?.label ?? "Confezione";
  const parts = [kind, guess.country || (guess.common ? "più paesi" : ""), String(guess.year)];
  if (guess.pieces) parts.push(`${guess.pieces} monete`);
  if (guess.extras) parts.push(guess.extras);
  return parts.filter(Boolean).join(" · ");
}

function asSet(draft: SetDraft, id: string): CoinSet {
  return { ...toDraft({ ...draft, id }), id };
}

function blankPiece(): FreePiece {
  return {
    id: `pz-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    description: "",
    face: null,
    metal: "altro",
    weight: null,
    fineness: null,
    qty: 1,
    value: null,
    valueDate: "",
    valueSource: "",
  };
}

/** Anno scritto a mano: si può cancellare e riscrivere tutto, anche un anno prima del 2000. */
function YearField({ id, year, onYear, className }: { id: string; year: number; onYear: (year: number) => void; className: string }) {
  const [text, setText] = useState(String(year));
  useEffect(() => {
    setText((prev) => (Number(prev) === year ? prev : String(year)));
  }, [year]);
  return (
    <input
      id={id}
      inputMode="numeric"
      maxLength={4}
      value={text}
      onChange={(event) => {
        const next = event.target.value.replace(/\D/g, "").slice(0, 4);
        setText(next);
        const value = Number(next);
        if (next.length >= 3 && value >= 1 && value <= 2100) onYear(value);
      }}
      onBlur={() => setText(String(year))}
      className={className}
    />
  );
}

function sameSlot(raw: string, id: string, mint: string | null): boolean {
  const slot = contentId(raw);
  return slot.id === id && slot.mint === mint;
}

/** Un pezzo riconosciuto dalla foto diventa un pezzo libero già compilato. */
function pieceFromSeen(seen: SeenPiece, thumb: string | undefined): FreePiece {
  const euro = /euro|€/i.test(seen.face) ? Number(seen.face.replace(",", ".").match(/[\d.]+/)?.[0] ?? "") : NaN;
  const said = seen.description.toLowerCase();
  const extra = [seen.face && !said.includes(seen.face.toLowerCase()) ? seen.face : "", seen.year && !said.includes(String(seen.year)) ? String(seen.year) : ""].filter(Boolean).join(", ");
  // Per sterline, marenghi e simili peso e titolo sono quelli fissati dal tipo, non quelli detti dal modello.
  const known = knownPiece(seen.description);
  return {
    ...blankPiece(),
    description: extra ? `${seen.description} (${extra})` : seen.description,
    face: Number.isFinite(euro) && euro > 0 ? euro : null,
    metal: known?.metal ?? seen.metal,
    weight: known?.weight ?? seen.weight,
    fineness: known?.fineness ?? seen.fineness,
    qty: seen.qty,
    ...(thumb ? { thumb } : {}),
  };
}

const SEEN_ERRORS: Record<string, string> = {
  credito: "Il riconoscimento automatico non è ancora attivo: Vercel dà un credito gratuito per l'AI Gateway, ma lo sblocca solo dopo che hai aggiunto una carta al tuo account. Intanto qui sotto puoi ritagliare le monete dalla foto e scrivere i dati a mano.",
  spento: "Il riconoscimento automatico non è attivo su questa copia dell'app. Qui sotto puoi ritagliare le monete dalla foto e scrivere i dati a mano.",
  nessuna: "Nella foto non riconosco monete o medaglie. Prova con una foto più vicina e nitida.",
};

/** Pezzi diversi nello stesso cofanetto (anni, tirature): cerca il prezzo di ciascuno, uno alla volta. */
function PiecePrices({ set, onDone }: { set: CoinSet; onDone: (pieces: FreePiece[], total: number, date: string) => void }) {
  const can = (piece: FreePiece) => searchable(piece.description) || nameSearch(piece, set) != null;
  const [state, setState] = useState<{ busy: boolean; text: string }>({ busy: false, text: "" });
  const mint = set.grade === "fdc" || set.grade === "fs";
  const stop = useRef(false);
  useEffect(() => {
    stop.current = false;
    return () => {
      stop.current = true;
    };
  }, []);
  // Parte da solo quando apri la scheda, una volta al giorno per cofanetto.
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const mode = mint ? "mediana" : "più basso";
    const dirty = (piece: FreePiece) => !can(piece) && piece.value != null && piece.valueSource !== "" && !piece.valueSource.startsWith(MARKET_SOURCE);
    if ((set.freePieces ?? []).every((piece) => (can(piece) ? piece.valueDate === today && piece.valueSource.includes(mode) : !dirty(piece)))) return;
    if (!(set.freePieces ?? []).some(dirty) && !onceToday(`pezzi2:${set.id}:${mode}`)) return;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta per apertura, e quando cambi lo stato di conservazione
  }, [set.id, mint]);
  async function run() {
    const list = set.freePieces ?? [];
    stop.current = false;
    const next = [...list];
    let found = 0;
    let cleaned = 0;
    let date = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < list.length; i += 1) {
      if (stop.current) return;
      const piece = list[i];
      if (!can(piece)) {
        // Medaglia o pezzo senza valore facciale: niente ricerca per nome. Un prezzo arrivato così in passato si toglie.
        if (piece.value != null && piece.valueSource && !piece.valueSource.startsWith(MARKET_SOURCE)) {
          next[i] = { ...piece, value: null, valueSource: "", valueDate: "" };
          cleaned += 1;
        }
        continue;
      }
      setState({ busy: true, text: `Cerco il prezzo del pezzo ${i + 1} di ${list.length}: ${piece.description.slice(0, 40)}…` });
      const year = pieceYear(piece.description) ?? (set.year > 0 ? set.year : null);
      if (year == null) continue;
      const base = shopSearchWords({ title: piece.description.replace(/\bcent\b/i, ""), country: set.country, year });
      const byName = nameSearch(piece, set);
      const search = byName ?? (isUnita(piece.description) ? `${base.replace(/\s+Caravelle/i, "")} Einheit` : base);
      try {
        const result = await findPrices({ data: { kind: "altro", country: set.country, year, title: piece.description, extras: "", id: "", search } });
        if (result.ok) {
          // La 1961 normale e quella del Centenario escono nella stessa ricerca: si separano dal titolo dell'annuncio.
          const unita = /einheit|einigung|unit[aà]|centenar|100\s*jahre|100\s*anni/i;
          const rows = result.listings.filter((row) => row.price > 0 && (!/500\s+lire/i.test(piece.description) || pieceYear(piece.description) !== 1961 || unita.test(row.title) === isUnita(piece.description)));
          const prices = rows.map((row) => row.price).sort((a, b) => a - b);
          if (prices.length > 0) {
            found += 1;
            date = result.asOf;
            // Circolata: l'annuncio più basso di quell'anno. Fior di conio: la mediana degli annunci.
            const price = mint ? (prices.length % 2 ? prices[(prices.length - 1) / 2] : Math.round(((prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2) * 100) / 100) : prices[0];
            const sites = [...new Set(rows.map((row) => row.site))].slice(0, 2).join(", ") || "ricerca online";
            const mid = prices.length % 2 ? prices[(prices.length - 1) / 2] : Math.round(((prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2) * 100) / 100;
            next[i] = { ...piece, low: prices[0], mid, value: price, valueDate: result.asOf, valueSource: `${sites}, ${mint ? `mediana di ${prices.length}` : `più basso di ${prices.length}`}`.slice(0, 80) };
          }
        }
      } catch {
        // un pezzo che non risponde non ferma gli altri
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    if (stop.current) return;
    if (found === 0 && cleaned === 0) {
      setState({ busy: false, text: list.every((piece) => !can(piece)) ? "" : "Non ho trovato annunci per questi pezzi. Controlla che ogni descrizione abbia valore e anno, per esempio «500 lire 1958»." });
      return;
    }
    const total = Math.round(next.reduce((sum, piece) => sum + (piece.value ?? 0) * Math.max(1, piece.qty), 0) * 100) / 100;
    setState({ busy: false, text: found > 0 ? `Aggiornati ${found} pezzi su ${list.length}.` : "" });
    onDone(next, total, date);
  }
  return (
    <div className="mt-3" hidden={(set.freePieces ?? []).every((piece) => !can(piece))}>
      <button type="button" disabled={state.busy} className="min-h-11 w-full rounded-full px-4 text-sm font-medium text-gold ring-1 ring-gold/60 disabled:opacity-60" onClick={run}>
        {state.busy ? "Cerco…" : "Aggiorna il prezzo di ogni pezzo"}
      </button>
      {state.text ? (
        <p className="mt-2 text-sm text-cream" role="status">
          {state.text}
        </p>
      ) : null}
    </div>
  );
}

/** Il cofanetto com'è adesso nell'archivio: due ricerche che finiscono insieme (scheda e prezzi) non devono cancellarsi a vicenda. */
function freshSet(set: CoinSet): CoinSet {
  return (useCollection.getState().sets ?? []).find((row) => row.id === set.id) ?? set;
}

let bullionAsked = false;

/** Grammi di oro fino dentro un cofanetto fatto solo di monete d'oro; zero se c'è altro. */
function goldGrams(set: { contents: string[]; freePieces?: FreePiece[] }): number {
  const pieces = set.freePieces ?? [];
  if (set.contents.length > 0 || pieces.length === 0) return 0;
  let grams = 0;
  for (const piece of pieces) {
    const known = knownPiece(piece.description);
    const metalKind = piece.metal === "oro" || piece.metal === "argento" ? piece.metal : known?.metal;
    const weight = piece.weight ?? known?.weight ?? null;
    const fineness = piece.fineness ?? known?.fineness ?? null;
    if (metalKind !== "oro" || weight == null || fineness == null) return 0;
    grams += weight * (fineness / 1000) * Math.max(1, piece.qty);
  }
  return grams;
}

/** I punti del grafico: per l'oro il valore del metallo anno per anno dal 1999 a oggi, per il resto i prezzi trovati. */
/** Grammi di argento fino di un cofanetto fatto solo di pezzi d'argento con peso e titolo; zero se c'è altro. */
function silverGrams(set: { contents: string[]; freePieces?: FreePiece[] }): number {
  const pieces = set.freePieces ?? [];
  if (set.contents.length > 0 || pieces.length === 0) return 0;
  let grams = 0;
  for (const piece of pieces) {
    if (searchable(piece.description) || piece.metal !== "argento" || piece.weight == null || piece.fineness == null) return 0;
    grams += piece.weight * (piece.fineness / 1000) * Math.max(1, piece.qty);
  }
  return grams;
}

/** Scheda di un solo pezzo di una raccolta (per esempio la 500 lire del 1959): moneta 3D con le tue foto, valore, dati. */
/** Parole per cercare una voce nei negozi quando lo chiedi tu dalla sua scheda: valore e anno se ci sono, altrimenti paese, anno e nome proprio. */
function pieceWords(piece: FreePiece, set: { country: string; year: number }): string | null {
  const year = pieceYear(piece.description) ?? (set.year > 0 ? set.year : null);
  if (searchable(piece.description)) return shopSearchWords({ title: piece.description.replace(/\bcent\b/i, ""), country: set.country, year });
  if (year == null) return null;
  const drop = new Set(`${set.country} proof fondo specchio divisionale serie moneta monete anniversario nascita morte bicentenario centenario`.toLowerCase().split(/\s+/));
  const proper = piece.description.split(/[^A-Za-zÀ-ÿ]+/).filter((word) => word.length >= 4 && /^[A-ZÀ-Ý]/.test(word) && !drop.has(word.toLowerCase()));
  if (proper.length === 0) return null;
  return shopSearchWords({ title: proper[proper.length - 1], country: set.country, year });
}

/** Le monete in alto nella scheda: tieni premuta una moneta e trascinala a destra o a sinistra per cambiare l'ordine. */
function FaceRow({ faces, onOrder }: { faces: { key: string; src: string }[]; onOrder: (keys: string[]) => void }) {
  const [drag, setDrag] = useState<{ key: string; dx: number } | null>(null);
  const hold = useRef<{ key: string; x: number; y: number; timer: number; on: boolean } | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const stop = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
    setDrag(null);
  };
  useEffect(() => stop, []);
  return (
    <div ref={row} className="face-row flex items-center justify-center" data-face-row={faces.map((face) => face.key).join("|")}>
      {faces.map((face, index) => {
        const mine = drag?.key === face.key;
        return (
          <img
            key={face.key}
            src={face.src}
            alt=""
            draggable={false}
            data-face={face.key}
            className={"coin-hero rounded-full bg-cream object-cover " + (faces.length === 1 ? "size-36" : "size-28") + (index > 0 ? " -ml-9" : "")}
            style={{ zIndex: mine ? 9 : 3 - index, transform: mine ? `translateX(${drag.dx}px) scale(1.1)` : undefined, transition: mine ? "none" : "transform 0.18s", touchAction: faces.length > 1 ? "pan-y" : undefined }}
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={(event) => {
              if (faces.length < 2) return;
              const target = event.currentTarget;
              const id = event.pointerId;
              const timer = window.setTimeout(() => {
                if (!hold.current) return;
                hold.current.on = true;
                try {
                  target.setPointerCapture(id);
                  navigator.vibrate?.(15);
                } catch {
                  // senza cattura del puntatore il trascinamento funziona lo stesso finché il dito resta sulla moneta
                }
                setDrag({ key: face.key, dx: 0 });
              }, 300);
              hold.current = { key: face.key, x: event.clientX, y: event.clientY, timer, on: false };
            }}
            onPointerMove={(event) => {
              const now = hold.current;
              if (!now || now.key !== face.key) return;
              if (!now.on) {
                // Il dito si è mosso prima del tempo: è uno scorrimento, non un trascinamento.
                if (Math.abs(event.clientX - now.x) + Math.abs(event.clientY - now.y) > 10) stop();
                return;
              }
              setDrag({ key: face.key, dx: event.clientX - now.x });
            }}
            onPointerUp={(event) => {
              const now = hold.current;
              if (now?.on && row.current) {
                const others = [...row.current.querySelectorAll<HTMLImageElement>("img[data-face]")].filter((img) => img.dataset.face !== face.key);
                const at = others.filter((img) => { const box = img.getBoundingClientRect(); return box.left + box.width / 2 < event.clientX; }).length;
                const keys = others.map((img) => img.dataset.face as string);
                keys.splice(at, 0, face.key);
                if (keys.join("|") !== faces.map((item) => item.key).join("|")) onOrder(keys);
              }
              stop();
            }}
            onPointerCancel={stop}
          />
        );
      })}
    </div>
  );
}

function PieceCard({ set, piece, metal, note, onBack, onPhoto, onFront, onPiece }: { set: CoinSet; piece: FreePiece; metal: MetalBook; note: string; onBack: () => void; onPhoto: (side: "fronte" | "retro") => void; onFront: () => void; onPiece: (patch: Partial<FreePiece>) => void }) {
  const [name, setName] = useState(piece.description);
  const [look, setLook] = useState<{ busy: boolean; text: string; info: { title: string; url: string; text: string } | null }>({ busy: false, text: "", info: null });
  useEffect(() => {
    setName(piece.description);
    setLook({ busy: false, text: "", info: null });
  }, [piece.id, piece.description]);
  async function lookUp() {
    const words = pieceWords(piece, set);
    if (!words) {
      setLook({ busy: false, text: "Dal nome non si capisce che moneta è. Scrivi valore e anno, per esempio «2 euro Italia 2016», poi cerca di nuovo.", info: null });
      return;
    }
    setLook({ busy: true, text: `Cerco «${words}»…`, info: null });
    const mintState = set.grade === "fdc" || set.grade === "fs";
    let text = "";
    try {
      const result = await findPrices({ data: { kind: "altro", country: set.country, year: pieceYear(piece.description) ?? set.year, title: piece.description, extras: "", id: "", search: words } });
      // Un annuncio caro quanto il cofanetto è del cofanetto intero, non di questa voce.
      const cap = set.value != null && set.contents.length + (set.freePieces ?? []).length > 1 ? set.value * 0.8 : Infinity;
      const prices = result.ok ? result.listings.map((row) => row.price).filter((price) => price > 0 && price < cap).sort((a, b) => a - b) : [];
      if (result.ok && prices.length > 0) {
        const mid = prices.length % 2 ? prices[(prices.length - 1) / 2] : Math.round(((prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2) * 100) / 100;
        const sites = [...new Set(result.listings.map((row) => row.site))].slice(0, 2).join(", ") || "ricerca online";
        onPiece({ low: prices[0], mid, value: mintState ? mid : prices[0], valueDate: result.asOf, valueSource: `${sites}, ${mintState ? `mediana di ${prices.length}` : `più basso di ${prices.length}`}`.slice(0, 80) });
        text = `Prezzo trovato su ${prices.length} annunci.`;
      } else {
        text = searchable(piece.description) ? "Nessun annuncio per questa voce nei negozi che riesco a leggere." : "Nessun annuncio per questa voce. Se nel nome manca il valore (per esempio «5 euro»), aggiungilo e riprova.";
      }
    } catch {
      text = "La ricerca dei prezzi non ha risposto. Riprova tra poco.";
    }
    let info: { title: string; url: string; text: string } | null = null;
    try {
      const found = await lookupInfo(infoQuery(piece.description, ""), undefined, knownPiece(piece.description)?.wiki ?? []);
      // Si mostra solo una voce il cui titolo nomina la moneta: una parola del nome o la sua valuta. Altrimenti meglio niente.
      const words = piece.description.toLowerCase().split(/[^a-zà-ù]+/).filter((word) => word.length >= 4);
      if (found && words.some((word) => found.title.toLowerCase().includes(word))) info = { title: found.title, url: found.url, text: found.text };
    } catch {
      info = null;
    }
    setLook({ busy: false, text: info ? text : `${text} Su Wikipedia non c'è una voce sicura per questo nome.`, info });
  }
  const known = knownPiece(piece.description);
  const kind = piece.metal !== "altro" ? piece.metal : (known?.metal ?? null);
  const weight = piece.weight ?? known?.weight ?? null;
  const fineness = piece.fineness ?? known?.fineness ?? null;
  const floor = metalFloor(piece, metal);
  const worth = freePieceValue(piece, metal);
  const qty = Math.max(1, piece.qty);
  const year = pieceYear(piece.description) ?? (set.year > 0 ? set.year : null);
  const mintage = pieceMintage(piece.description);
  const mint = set.grade === "fdc" || set.grade === "fs";
  const rows = (
    [
      year ? ["Anno", String(year)] : null,
      set.country || known?.country ? ["Paese", set.country || (known?.country as string)] : null,
      mintage ? ["Tiratura", mintage.toLocaleString("it-IT")] : null,
      kind ? ["Metallo", kind] : null,
      weight != null ? ["Peso", `${String(weight).replace(".", ",")} g`] : null,
      fineness != null ? ["Titolo", `${String(fineness).replace(".", ",")}‰`] : null,
      weight != null && fineness != null ? ["Metallo fino", `${String(Math.round(weight * fineness) / 1000).replace(".", ",")} g`] : null,
    ] as ([string, string] | null)[]
  ).filter(Boolean) as [string, string][];
  return (
    <div data-piece-card={piece.id}>
      <button type="button" className="min-h-11 text-sm text-gold" onClick={onBack}>
        ← Torna a {set.title}
      </button>
      <div className="coin-stage relative -mx-5 mt-1 px-4 pt-6 pb-2">
        {piece.thumb ? (
          <Coin3D key={`${piece.thumb.length}-${piece.thumbBack?.length ?? 0}`} front={piece.thumb} back={piece.thumbBack ?? piece.thumb} title={piece.description || set.title} />
        ) : (
          <div className="grid min-h-[176px] place-items-center">
            <span className="grid size-28 place-items-center rounded-full bg-ink/60 px-3 text-center text-xs text-muted ring-1 ring-line">Nessuna foto</span>
          </div>
        )}
        <p className="mt-1 text-center text-[13px] text-muted">{!piece.thumb ? "Aggiungi la foto del tuo pezzo" : piece.thumbBack ? "Le tue foto, tocca per girarla" : "La tua foto su entrambi i lati: aggiungi quella del retro"}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2 pb-2">
          <button type="button" className="min-h-10 rounded-full px-4 text-sm ring-1 ring-line" onClick={() => onPhoto("fronte")}>
            {piece.thumb ? "Cambia il fronte" : "Aggiungi il fronte"}
          </button>
          <button type="button" className="min-h-10 rounded-full px-4 text-sm text-gold ring-1 ring-gold/60" onClick={() => onPhoto("retro")}>
            {piece.thumbBack ? "Cambia il retro" : "Aggiungi il retro"}
          </button>
          {piece.thumb && (set.freePieces ?? []).length + set.contents.length > 1 ? (
            orderFaces([...set.contents.map((key) => ({ key })), ...(set.freePieces ?? []).filter((row) => row.thumb).map((row) => ({ key: row.id }))], set.faceOrder)[0]?.key === piece.id ? (
              <span className="inline-flex min-h-10 items-center rounded-full px-4 text-sm text-cyan" data-front="1">In primo piano</span>
            ) : (
              <button type="button" className="min-h-10 rounded-full px-4 text-sm text-cyan ring-1 ring-cyan/50" data-front="0" onClick={onFront}>
                Metti in primo piano
              </button>
            )
          ) : null}
        </div>
        {note ? <p className="pb-2 text-center text-sm text-cream" role="status">{note}</p> : null}
      </div>
      <h3 className="mt-3 font-display text-2xl leading-tight">{piece.description || set.title}</h3>
      <p className="mt-1 text-[13px] text-muted tabular-nums">{qty === 1 ? "Ne hai 1" : `Ne hai ${qty}`} · {mint ? "fior di conio" : "circolato"}</p>
      <div className="worth-slab mt-3 rounded-[18px] p-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[13px] text-muted">{qty === 1 ? "Vale" : `Valgono, tutti e ${qty}`}</p>
          <p className="font-display text-3xl tabular-nums text-gold">{worth == null ? "—" : formatEUR(worth)}</p>
        </div>
        <ul className="mt-2 space-y-1 text-xs text-muted tabular-nums">
          {piece.value != null && qty > 1 ? <li>{formatEUR(piece.value)} l'uno</li> : null}
          {piece.valueSource ? <li>{piece.valueSource}{piece.valueDate ? `, ${piece.valueDate.split("-").reverse().join("/")}` : ""}</li> : null}
          {piece.low != null && piece.mid != null ? <li>Da circolato {formatEUR(piece.low)} · da fior di conio {formatEUR(piece.mid)}</li> : null}
          {floor != null ? <li>Solo metallo {formatEUR(floor)} l'uno</li> : null}
          {worth == null ? <li>Manca il prezzo: scrivilo in Modifica, oppure aggiorna i prezzi dalla scheda della raccolta.</li> : null}
        </ul>
      </div>
      {rows.length > 0 ? (
        <section className="mt-5 border-t border-line pt-4" aria-label="Informazioni del pezzo">
          <h4 className="font-display text-xl">Informazioni</h4>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="min-w-0 break-words text-cream">{value}</dd>
              </div>
            ))}
          </dl>
          {known ? <p className="mt-2 text-xs text-muted">Peso e titolo sono quelli del tipo «{known.name}».</p> : null}
        </section>
      ) : null}
      <section className="mt-5 border-t border-line pt-4" aria-label="Nome e ricerca">
        <label className="block text-[13px] text-muted" htmlFor={`nome-${piece.id}`}>Nome della voce: scrivi valore e anno, così la ricerca la trova</label>
        <div className="mt-1.5 flex gap-2">
          <input id={`nome-${piece.id}`} value={name} onChange={(event) => setName(event.target.value)} placeholder="2 euro Italia 2016" className="min-h-11 min-w-0 flex-1 rounded-xl bg-surface px-3 text-[15px] text-cream ring-1 ring-line outline-none focus:ring-gold" />
          <button type="button" className="min-h-11 shrink-0 rounded-xl px-3 text-sm text-cyan ring-1 ring-cyan/50 disabled:opacity-40" disabled={name.trim() === piece.description.trim() || name.trim() === ""} data-piece-rename="1" onClick={() => onPiece({ description: name.trim() })}>
            Salva
          </button>
        </div>
        <button type="button" className="mt-3 min-h-11 w-full rounded-full bg-gold px-4 text-sm font-semibold text-ink disabled:opacity-60" disabled={look.busy} data-piece-search="1" onClick={() => void lookUp()}>
          {look.busy ? "Cerco…" : "Cerca prezzo e informazioni"}
        </button>
        {look.text ? <p className="mt-2 text-sm leading-relaxed text-cream" role="status">{look.text}</p> : null}
        {look.info ? (
          <div className="mt-3">
            <p className="text-[15px] font-semibold text-cream">{look.info.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{look.info.text}</p>
            <a className="mt-1 inline-block text-sm text-cyan underline" href={look.info.url} target="_blank" rel="noreferrer">Leggi su Wikipedia</a>
          </div>
        ) : null}
        <a className="mt-2 inline-block text-sm text-cyan underline" href={`https://www.google.com/search?q=${encodeURIComponent(`${piece.description} ${set.country} ${pieceYear(piece.description) ? "" : set.year > 0 ? set.year : ""} moneta`.replace(/\s+/g, " ").trim())}`} target="_blank" rel="noreferrer">Cerca su Google</a>
      </section>
      <p className="mt-4 pb-4 text-xs leading-relaxed text-muted">Lo stato (circolato o fior di conio) si cambia dalla scheda della raccolta; quantità e peso da Modifica.</p>
    </div>
  );
}

function seriesOf(set: CoinSet, metal: MetalBook) {
  const silver = silverGrams(set);
  if (silver > 0) {
    // Medaglie e lingotti d'argento: il valore del solo metallo, un punto per anno dall'anno del pezzo (non prima del 1999).
    const from = Math.max(1999, set.year > 0 ? set.year : 1999);
    const nowYear = new Date().getFullYear();
    const rows = Object.entries(SILVER_EUR_GRAM)
      .filter(([year]) => Number(year) >= from && Number(year) < nowYear)
      .map(([year, price]) => ({ date: `${year}-07-01`, price: Math.round(silver * price * 100) / 100, source: "media annua dell'argento" }));
    if (metal.argento) rows.push({ date: metal.argento.date, price: Math.round(silver * metal.argento.price * 100) / 100, source: "argento di oggi" });
    return setSeriesPoints({ paid: set.paid, boughtAt: set.boughtAt, history: rows });
  }
  const grams = goldGrams(set);
  if (grams <= 0) return setSeriesPoints(set);
  const rows = goldSeries(grams, Math.min(set.year > 0 ? set.year : 9999, ...[set.title, ...(set.freePieces ?? []).map((piece) => piece.description)].flatMap((text) => (text.match(/\b(1[5-9]\d{2}|20\d{2})\b/g) ?? []).map(Number))), metal.oro).map((row) => ({ date: row.date, price: row.price, source: row.source }));
  // L'ultimo punto è il valore che vedi in alto: la quotazione di mercato di oggi, se c'è, altrimenti l'oro di oggi.
  const now = (set.freePieces ?? []).reduce((sum, piece) => sum + (freePieceValue(piece, metal) ?? 0), 0);
  const quoted = (set.freePieces ?? []).some((piece) => piece.valueSource.startsWith(MARKET_SOURCE));
  // Solo la quotazione di mercato chiude il grafico: un annuncio di negozio è un'altra cosa rispetto al valore dell'oro, e mescolarli falserebbe la percentuale.
  if (rows.length > 0 && now > 0 && quoted) rows[rows.length - 1] = { ...rows[rows.length - 1], price: Math.round(now * 100) / 100, source: "quotazione di oggi" };
  return setSeriesPoints({ paid: set.paid, boughtAt: set.boughtAt, history: rows });
}

/** Scheda letta online: la cerca da sola la prima volta che apri il pezzo, poi resta salvata. */
function SetInfoBlock({ set, onInfo }: { set: CoinSet; onInfo: (info: SetInfo | null, weight: number | null) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "none" | "error">("idle");
  const first = (set.freePieces ?? [])[0]?.description ?? "";
  const query = infoQuery(first, set.title);
  const euroPage = wholeSet(set) && set.year >= 1999 ? EURO_WIKI[set.country.trim().toLowerCase()] : undefined;
  const preferred: ["it" | "en", string][] = euroPage ? [["it", euroPage]] : (knownPiece(`${first} ${set.title}`)?.wiki ?? []);
  // Una scheda già salvata ma presa dalla voce sbagliata (la valuta invece della moneta) si rilegge da sola una volta.
  const stale = Boolean(set.info) && preferred.length > 0 && (euroPage != null || (set.info?.rows.length ?? 0) === 0) && !preferred.some(([, title]) => title === set.info?.title);
  // Medaglie e pezzi senza valore facciale: una voce cercata per nome sarebbe la biografia o un argomento vicino, non il pezzo.
  const medal = set.contents.length === 0 && (set.freePieces ?? []).length > 0 && (set.freePieces ?? []).every((piece) => !searchable(piece.description)) && !searchable(set.title) && !wholeSet(set);
  const medalType = medal ? knownMedal(set.title, (set.freePieces ?? []).map((piece) => piece.description)) : null;
  const asked = useRef("");
  async function run(pick?: { title: string; lang: "it" | "en" }) {
    setState("busy");
    try {
      const info = await lookupInfo(query, pick, preferred, euroPage != null);
      if (!info) {
        // Confezione di zecca: la voce giusta non ha risposto, e quella sbagliata presa in passato non resta.
        if (euroPage && set.info && set.info.title !== euroPage) onInfo(null, null);
        setState("none");
        return;
      }
      setState("idle");
      onInfo(info, gramsFrom(info.rows));
    } catch {
      setState("error");
    }
  }
  useEffect(() => {
    // Solo pezzi fuori catalogo: per le 2 euro la scheda c'è già nell'app.
    if (medal) {
      if (asked.current === set.id) return;
      asked.current = set.id;
      // Un modello noto ha la sua scheda; altrimenti una voce presa per nome in passato si toglie.
      if (medalType && set.info?.url !== medalType.url) {
        onInfo({ title: medalType.name, url: medalType.url, text: medalType.text, rows: medalType.rows, lang: "it", date: new Date().toISOString().slice(0, 10), others: [] }, null);
      } else if (!medalType && (set.info || (set.freePieces ?? []).some((piece) => fillHint(piece, set.title) !== piece))) {
        // Niente scheda di catalogo: via una voce presa per nome in passato, e dentro quello che il nome dice (metallo, grammi, titolo).
        onInfo(null, null);
      }
      return;
    }
    // Confezione di zecca senza una voce sicura: una voce presa per nome in passato si toglie, e non se ne cerca un'altra.
    if (wholeSet(set) && !euroPage) {
      if (set.info && asked.current !== set.id) onInfo(null, null);
      asked.current = set.id;
      return;
    }
    if ((set.info && !stale) || set.contents.length > 0 || asked.current === set.id || query.length < 8) return;
    asked.current = set.id;
    // Per una confezione si legge solo la voce sulle monete in euro del paese, senza ripiegare su una ricerca per nome.
    void run(euroPage ? { title: euroPage, lang: "it" } : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- parte una volta per pezzo
  }, [set.id]);
  const google = `https://www.google.com/search?q=${encodeURIComponent(`${first || set.title} ${set.year > 0 && !/\b(1[5-9]|20)\d{2}\b/.test(first || set.title) ? set.year : ""} moneta`.replace(/\s+/g, " ").trim())}`;
  const info = set.info;
  // Senza scheda di catalogo, le informazioni sono quelle del pezzo stesso: che cos'è, metallo, peso, titolo, metallo fino.
  const own = (set.freePieces ?? [])[0];
  const ownIngot = /lingott/i.test(`${first} ${set.title}`);
  const ownMissing = Boolean(own) && (own.weight == null || own.fineness == null);
  const ownRows: [string, string][] =
    medal && own && own.metal !== "altro"
      ? ([
          ["Tipo", ownIngot ? "lingotto da collezione" : "medaglia"],
          ["Metallo", own.metal],
          own.weight != null ? ["Peso", `${String(own.weight).replace(".", ",")} g`] : null,
          own.fineness != null ? ["Titolo", `${String(own.fineness).replace(".", ",")}‰`] : null,
          own.weight != null && own.fineness != null ? ["Metallo fino", `${String(Math.round(own.weight * own.fineness) / 1000).replace(".", ",")} g`] : null,
        ].filter(Boolean) as [string, string][])
      : [];
  return (
    <section className="mt-5 border-t border-line pt-4" aria-label="Informazioni">
      <h3 className="font-display text-xl">Informazioni</h3>
      {!info && medal && ownRows.length > 0 ? (
        <>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {ownRows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="min-w-0 break-words text-cream">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {ownMissing ? "Manca il peso: scrivilo in Modifica, oppure nel nome (per esempio «50 g»), e calcolo il valore da solo. " : ""}
            Non esiste un catalogo per questo pezzo: vale il suo metallo, al prezzo di oggi. Peso e titolo vengono dal nome o da Modifica; il punzone conferma i millesimi{ownIngot ? " (999 è il titolo consueto dei lingotti)" : ""}.
          </p>
        </>
      ) : null}
      {info ? (
        <>
          <p className="mt-1 text-sm font-medium text-cream">{info.title}</p>
          {info.rows.length > 0 ? (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              {info.rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-cream">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {info.text ? <p className="mt-2 text-sm leading-relaxed text-cream">{info.text}{info.text.length >= 590 ? "…" : ""}</p> : null}
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Fonte:{" "}
            <a href={info.url} target="_blank" rel="noreferrer" className="text-gold underline underline-offset-4">
              {medalType && info.url === medalType.url ? medalType.source : `Wikipedia${info.lang === "en" ? " in inglese" : ""}`}
            </a>
            , {info.date.split("-").reverse().join("/")}
          </p>
          {info.others.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="self-center text-xs text-muted">Non è questa?</span>
              {info.others.slice(0, 3).map((other) => (
                <button key={other.title} type="button" disabled={state === "busy"} className="min-h-9 max-w-full truncate rounded-full px-3 text-xs ring-1 ring-line" onClick={() => run(other)}>
                  {other.title}
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <p className="mt-1 text-sm text-muted" role="status">
          {state === "busy" ? "Cerco la voce su Wikipedia…" : state === "none" ? "Non ho trovato una scheda online per questo pezzo. Con «Cerca su Google» apri la ricerca già scritta." : state === "error" ? "Wikipedia non ha risposto. Riprova tra poco." : medal ? (ownRows.length > 0 ? "" : "È una medaglia: non ha una scheda di catalogo. Il valore è quello del metallo: in Modifica scrivi il peso in grammi e i millesimi del punzone (750 = oro 18 carati, 585 = 14, 375 = 9; 925 o 800 per l'argento) e lo calcolo da solo.") : "Nessuna scheda ancora."}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" hidden={medal} disabled={state === "busy" || query.length < 8} className="min-h-11 rounded-full px-4 text-sm font-medium text-gold ring-1 ring-gold/60 disabled:opacity-50" onClick={() => run()}>
          {info ? "Aggiorna la scheda" : "Cerca informazioni online"}
        </button>
        <a href={google} target="_blank" rel="noreferrer" className="grid min-h-11 place-items-center rounded-full px-4 text-sm ring-1 ring-line">
          Cerca su Google
        </a>
        {info && !medalType ? (
          <button type="button" className="min-h-11 px-2 text-sm text-muted" onClick={() => onInfo(null, null)}>
            Togli
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** Dentro ci sono solo monete d'oro da investimento note (sterline, marenghi…): vale il metallo, non gli annunci. */
/** Passa un pezzo dal prezzo da circolato (annuncio più basso) a quello da fior di conio (mediana), se l'ultima ricerca li ha entrambi. */
function regrade(piece: FreePiece, mint: boolean): FreePiece {
  if (piece.low == null || piece.mid == null || !/(mediana|più basso) di/.test(piece.valueSource)) return piece;
  return { ...piece, value: mint ? piece.mid : piece.low, valueSource: piece.valueSource.replace(/(mediana|più basso) di/, mint ? "mediana di" : "più basso di") };
}

/** Per le ricerche online i tipi nuovi (moneta, medaglia, lingotto) valgono come «altro»: pezzi sciolti cercati per nome. */
function autoKind(kind: SetKind) {
  return kind === "moneta" || kind === "medaglia" || kind === "lingotto" ? "altro" : kind;
}

/** Confezione di zecca intera (proof, divisionale, coincard…): il prezzo si cerca per la confezione, non pezzo per pezzo. */
function wholeSet(set: { kind: SetKind; title: string; contents: string[] }): boolean {
  return set.contents.length === 0 && (["proof", "divisionale", "coincard", "rotolino", "folder"].includes(set.kind) || setKindFromTitle(set.title) != null);
}

/** Voce di Wikipedia sulle monete in euro del paese: per una confezione di zecca è la scheda giusta, non una cercata per nome. */
const EURO_WIKI: Record<string, string> = {
  "città del vaticano": "Monete euro vaticane",
  vaticano: "Monete euro vaticane",
  "san marino": "Monete euro sammarinesi",
  italia: "Monete euro italiane",
  monaco: "Monete euro monegasche",
  andorra: "Monete euro andorrane",
};

/**
 * Un pezzo senza valore facciale nel nome si può cercare lo stesso se sta in una confezione di zecca e il suo nome dice
 * qualcosa in più del nome della confezione («Bicentenario della nascita di Verdi»): si cerca con paese e anno.
 */
function nameSearch(piece: FreePiece, set: { kind: SetKind; title: string; country: string; year: number; contents: string[] }): string | null {
  if (searchable(piece.description) || !wholeSet(set) || set.year <= 0) return null;
  const drop = new Set(`${set.title} ${set.country} proof fondo specchio divisionale serie moneta monete di del della dei delle la il e`.toLowerCase().split(/[^a-zà-ù0-9]+/i));
  const own = piece.description.toLowerCase().split(/[^a-zà-ù0-9]+/i).filter((word) => word.length > 2 && !drop.has(word) && !/^(1[5-9]|20)\d\d$/.test(word));
  if (own.join("").length < 6) return null;
  // I negozi elencano per paese, anno e nome proprio («Vatikan 2013 Verdi»): del nome si tiene l'ultima parola con la maiuscola.
  const proper = piece.description.split(/[^A-Za-zÀ-ÿ]+/).filter((word) => word.length >= 4 && /^[A-ZÀ-Ý]/.test(word) && own.includes(word.toLowerCase()));
  const key = proper[proper.length - 1] ?? own[own.length - 1];
  return shopSearchWords({ title: key.charAt(0).toUpperCase() + key.slice(1), country: set.country, year: set.year });
}

const MIX_COLOR: Record<string, string> = { Oro: "#f5d076", Argento: "#7aa2e3", Confezioni: "#00e5ff", Altro: "#2979ff" };

function bullionOnly(set: { contents: string[]; freePieces?: FreePiece[] }): boolean {
  const pieces = set.freePieces ?? [];
  // Solo i tipi che hanno una quotazione di mercato giornaliera: per gli altri ori si mostrano gli annunci, senza applicarli da soli.
  return set.contents.length === 0 && pieces.length > 0 && pieces.every((piece) => knownPiece(piece.description)?.metal === "oro" && hasMarketRow(piece.description, pieceYear(piece.description) ?? pieceYear((set as { title?: string }).title ?? "") ?? ((set as { year?: number }).year ?? null)));
}

/** Tutti i pezzi sono d'oro noto: gli annunci dei negozi sono di esemplari scelti, quindi non entrano nel valore da soli. */
function goldOnly(set: { contents: string[]; freePieces?: FreePiece[] }): boolean {
  const pieces = set.freePieces ?? [];
  return set.contents.length === 0 && pieces.length > 0 && pieces.every((piece) => knownPiece(piece.description)?.metal === "oro");
}

/** Tutti i pezzi liberi sono la stessa moneta: uno solo, oppure più righe con la stessa descrizione (anche vuota). */
function samePieces(pieces: FreePiece[]): boolean {
  if (pieces.length === 0) return false;
  const first = pieces[0].description.trim().toLowerCase();
  return pieces.every((piece) => piece.description.trim().toLowerCase() === first);
}

function sheetGuess(year: number, title: string, coins: number): SetGuess {
  return { kind: "serie", country: "", year, title: `Serie comune ${year} — ${title}`, pieces: coins, twoEuro: "", extras: "", common: true, confidence: "media" };
}

function hasSlot(contents: string[], id: string, mint: string | null): boolean {
  return contents.some((raw) => sameSlot(raw, id, mint));
}

function titleFromContents(contents: string[], byId: Record<string, Entry>): string {
  const first = contents.map((raw) => byId[contentId(raw).id]).find(Boolean);
  if (!first) return "";
  return `${first.country} ${first.year} — ${first.title}`;
}

function totalSentence(value: number | null, content: number | null, paid: number | null): string {
  if (value != null) return "Nel totale uso il valore che hai scritto, per ogni cofanetto.";
  if (content != null) return "Nel totale uso la somma del contenuto, per ogni cofanetto.";
  if (paid != null) return "Nel totale uso il prezzo pagato, una volta sola.";
  return "Senza un prezzo, questo cofanetto resta fuori dal totale.";
}

function slotUnit(coin: Entry | undefined, grade: CoinSet["grade"], mint: string | null, holding?: Holding | null): number | null {
  if (!coin || coin.medal) return null;
  return catalogUnitInSet(coin, grade, mint, holding);
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y.slice(2)}` : iso;
}

function SetFigures({
  set,
  byId,
  metal,
}: {
  set: CoinSet;
  byId: Record<string, Entry>;
  metal: MetalBook;
}) {
  const holdings = useCollection((s) => s.holdings);
  const content = contentValue(set, byId, metal, holdings);
  const added = setContribution(set, { byId, metal, holdings });
  return (
    <div className="ml-auto max-w-[11rem] shrink-0 text-right">
      <p className="font-display text-[26px] leading-tight tabular-nums text-gold">
        {added == null ? "—" : formatEUR(added)}
      </p>
      <p className="text-xs text-muted [overflow-wrap:anywhere]">
        {added == null ? "Manca il prezzo" : set.value != null ? (set.valueSource ? `${set.valueSource}${set.valueDate ? ` · ${shortDate(set.valueDate)}` : ""}` : "valore scritto da te") : content != null ? "somma del contenuto" : "prezzo pagato"}
      </p>
    </div>
  );
}

/** In testa alla sezione: quanti sono e quanto aggiungono al totale. */
function SetsSummary({ sets, byId, metal }: { sets: CoinSet[]; byId: Record<string, Entry>; metal: MetalBook }) {
  const holdings = useCollection((s) => s.holdings);
  if (sets.length === 0) return null;
  let total = 0;
  let priced = 0;
  let coins = 0;
  for (const set of sets) {
    const added = setContribution({ ...set, freePieces: set.freePieces ?? [] }, { byId, metal, holdings });
    if (added != null) {
      total += added;
      priced += 1;
    }
    coins += (set.contents.length + (set.freePieces ?? []).reduce((sum, piece) => sum + Math.max(1, piece.qty), 0)) * Math.max(1, set.qty ?? 1);
  }
  return (
    <dl className="set-summary mt-3 grid grid-cols-3 gap-2 rounded-3xl p-3 text-center">
      <div>
        <dd className="font-display text-2xl tabular-nums text-cream">{sets.length}</dd>
        <dt className="text-xs text-muted">{sets.length === 1 ? "cofanetto" : "cofanetti"}</dt>
      </div>
      <div>
        <dd className="font-display text-2xl tabular-nums text-cream">{coins}</dd>
        <dt className="text-xs text-muted">pezzi dentro</dt>
      </div>
      <div>
        <dd className={"font-display leading-8 tabular-nums text-gold " + (total >= 1000 ? "text-[17px]" : "text-2xl")}>{priced > 0 ? formatEUR(total) : "—"}</dd>
        <dt className="text-xs text-muted">{priced < sets.length ? `valore di ${priced} su ${sets.length}` : "valore"}</dt>
      </div>
    </dl>
  );
}

function MetalPrices() {
  const metal = useCollection((s) => s.metal);
  const setMetal = useCollection((s) => s.setMetal);
  const initial = bookOf(useCollection.getState().metal);
  const echoed = useRef(metalSig(initial));
  const [fields, setFields] = useState(() => ({
    argento: {
      price: initial.argento ? String(initial.argento.price) : "",
      date: initial.argento?.date ?? "",
    },
    oro: { price: initial.oro ? String(initial.oro.price) : "", date: initial.oro?.date ?? "" },
  }));

  useEffect(() => {
    const book = bookOf(metal);
    const sig = metalSig(book);
    if (echoed.current === sig) return;
    echoed.current = sig;
    setFields({
      argento: {
        price: book.argento ? String(book.argento.price) : "",
        date: book.argento?.date ?? "",
      },
      oro: { price: book.oro ? String(book.oro.price) : "", date: book.oro?.date ?? "" },
    });
  }, [metal]);

  function commit(kind: "argento" | "oro", priceText: string, date: string) {
    const current = bookOf(useCollection.getState().metal);
    let quote: MetalQuote | null;
    if (!priceText.trim()) quote = null;
    else {
      const price = money(priceText);
      if (price == null || !date) return;
      quote = { price, date };
    }
    const prev = current[kind];
    if (quote == null && prev == null) return;
    if (quote && prev && prev.price === quote.price && prev.date === quote.date) return;
    const next = { ...current, [kind]: quote };
    echoed.current = metalSig(next);
    setMetal(kind, quote);
  }

  return (
    <details className="mt-4 rounded-3xl bg-surface p-4 ring-1 ring-line">
      <summary className="cursor-pointer text-sm font-medium">Prezzo al grammo</summary>
      <p className="mt-1 text-xs text-muted">
        Vale per i pezzi in argento o oro. Si aggiorna da solo una volta al giorno (fonte gold-api.com); puoi correggerlo a mano.
      </p>
      {(["argento", "oro"] as const).map((kind) => (
        <div key={kind} className="mt-3 grid grid-cols-2 gap-2">
          <label className="block text-sm font-medium" htmlFor={`cf-metallo-${kind}`}>
            {kind === "argento" ? "Argento, euro al grammo" : "Oro, euro al grammo"}
            <input
              id={`cf-metallo-${kind}`}
              inputMode="decimal"
              value={fields[kind].price}
              onChange={(event) => {
                const price = event.target.value;
                setFields((prev) => ({ ...prev, [kind]: { ...prev[kind], price } }));
                commit(kind, price, fields[kind].date);
              }}
              className={control}
            />
          </label>
          <label className="block text-sm font-medium" htmlFor={`cf-metallo-${kind}-data`}>
            Data
            <input
              id={`cf-metallo-${kind}-data`}
              type="date"
              value={fields[kind].date}
              onChange={(event) => {
                const date = event.target.value;
                setFields((prev) => ({ ...prev, [kind]: { ...prev[kind], date } }));
                commit(kind, fields[kind].price, date);
              }}
              className={control}
            />
          </label>
        </div>
      ))}
    </details>
  );
}

export function Cofanetti({
  sets,
  entries,
  onAdd,
  onUpdate,
  onRemove,
  autoNew = 0,
  onOpenCoin,
}: {
  /** Apre la scheda di una moneta del catalogo che sta dentro un cofanetto. */
  onOpenCoin?: (id: string) => void;
  sets: CoinSet[];
  entries: Entry[];
  onAdd: (draft: SetDraft) => void;
  onUpdate: (id: string, draft: SetDraft) => void;
  onRemove: (id: string) => void;
  /** Sale di uno quando il + chiede un cofanetto nuovo: apre subito la bozza. */
  autoNew?: number;
}) {
  useMetalAuto();
  // Una volta sola: i pezzi sfusi e i fogli d'album erano nati «fior di conio» senza che tu l'avessi scelto. Tornano «circolato».
  useEffect(() => {
    try {
      if (localStorage.getItem("album:migr:circolato") === "1") return;
      localStorage.setItem("album:migr:circolato", "1");
    } catch {
      return;
    }
    for (const set of useCollection.getState().sets ?? []) {
      if (!isLooseKind(set.kind) || set.grade == null) continue;
      const { id, ...rest } = set;
      onUpdate(id, { ...rest, grade: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta sola
  }, []);
  // Una volta sola: i cofanetti lasciati su «Altro» prendono il tipo nuovo (moneta, medaglia, lingotto) quando il nome lo dice.
  useEffect(() => {
    try {
      if (localStorage.getItem("album:migr:tipi") === "1") return;
      localStorage.setItem("album:migr:tipi", "1");
    } catch {
      return;
    }
    for (const set of useCollection.getState().sets ?? []) {
      if (set.kind !== "altro" || set.contents.length > 0) continue;
      const kind = guessLooseKind(set.title, (set.freePieces ?? []).map((piece) => piece.description));
      const freePieces = (set.freePieces ?? []).map((piece) => fillHint(piece, set.title));
      if (!kind && freePieces.every((piece, index) => piece === (set.freePieces ?? [])[index])) continue;
      const { id, ...rest } = set;
      onUpdate(id, { ...rest, kind: kind ?? rest.kind, freePieces });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta sola
  }, []);
  // Una volta sola: una confezione di zecca finita tra medaglie, monete o «Altro» riprende il tipo che il nome dice.
  useEffect(() => {
    try {
      if (localStorage.getItem("album:migr:confezioni") === "1") return;
      localStorage.setItem("album:migr:confezioni", "1");
    } catch {
      return;
    }
    for (const set of useCollection.getState().sets ?? []) {
      const kind = setKindFromTitle(set.title);
      if (!kind || set.contents.length > 0 || !(isLooseKind(set.kind) || set.kind === "altro")) continue;
      const { id, ...rest } = set;
      onUpdate(id, { ...rest, kind, grade: rest.grade ?? (kind === "proof" ? "fs" : "fdc") });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta sola
  }, []);
  // Monete d'oro da investimento: una volta al giorno prendono la quotazione di mercato (denaro) al posto del solo metallo.
  useEffect(() => {
    if (bullionAsked) return;
    bullionAsked = true;
    bullionQuotes()
      .then((quotes) => {
        if (!quotes.ok) return;
        for (const set of useCollection.getState().sets ?? []) {
          const list = set.freePieces ?? [];
          let changed = false;
          const next = list.map((piece) => {
            if (piece.valueDate === quotes.date && piece.valueSource.startsWith(`${MARKET_SOURCE}, media`)) return piece;
            const inText = `${piece.description} ${set.title}`.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
            const row = bullionRowFor(`${piece.description} ${list.length === 1 ? set.title : ""}`, inText ? Number(inText[1]) : set.year > 0 ? set.year : null, quotes.rows);
            if (!row) return piece;
            changed = true;
            // Il valore di mercato è la media tra quanto la pagano (denaro) e quanto la vendono (lettera).
            return { ...piece, value: Math.round(((row.bid + row.ask) / 2) * 100) / 100, valueDate: quotes.date, valueSource: `${MARKET_SOURCE}, media (pagano ${formatEUR(row.bid)}, vendono ${formatEUR(row.ask)})` };
          });
          if (!changed) continue;
          const { id, ...rest } = set;
          onUpdate(id, { ...rest, freePieces: next });
        }
      })
      .catch(() => {
        bullionAsked = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta per apertura dell'app
  }, []);
  const metal = bookOf(useCollection((s) => s.metal));
  const holdings = useCollection((s) => s.holdings);
  const setQty = useCollection((s) => s.setQty);
  const setGrade = useCollection((s) => s.setGrade);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const gradeChosen = useRef(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SetDraft>(empty());
  const [contentQuery, setContentQuery] = useState("");
  const [seen, setSeen] = useState<Seen | null>(null);
  const [pieceSearch, setPieceSearch] = useState("");
  const byId = useMemo(() => Object.fromEntries(entries.map((coin) => [coin.id, coin])), [entries]);
  const cofHoldings = useCollection((state) => state.holdings);
  const [cofQuery, setCofQuery] = useState("");
  const [sortBy, setSortBy] = useState<"valore" | "anno" | "nome">("valore");
  const [onlyFix, setOnlyFix] = useState(false);
  // Quanto aggiunge ogni cofanetto al totale: serve per ordinare, per la barra e per segnare quelli senza prezzo.
  const worthOf = useMemo(() => new Map(sets.map((set) => [set.id, setContribution({ ...set, freePieces: set.freePieces ?? [] }, { byId, metal, holdings: cofHoldings })])), [sets, byId, metal, cofHoldings]);
  const ordered = useMemo(
    () =>
      [...sets].sort((a, b) =>
        sortBy === "nome" ? a.title.localeCompare(b.title, "it") : sortBy === "anno" ? b.year - a.year || a.title.localeCompare(b.title, "it") : (worthOf.get(b.id) ?? -1) - (worthOf.get(a.id) ?? -1) || b.year - a.year,
      ),
    [sets, sortBy, worthOf],
  );
  const toFix = sets.filter((set) => worthOf.get(set.id) == null).length;
  // Di cosa è fatto il valore: oro, argento, confezioni di zecca, il resto.
  const mix = useMemo(() => {
    const parts = { Oro: 0, Argento: 0, Confezioni: 0, Altro: 0 };
    for (const set of sets) {
      const worth = worthOf.get(set.id);
      if (worth == null || worth <= 0) continue;
      const metals = (set.freePieces ?? []).map((piece) => piece.metal);
      const key = metals.includes("oro") ? "Oro" : metals.includes("argento") ? "Argento" : ["proof", "divisionale", "coincard", "folder", "rotolino", "serie"].includes(set.kind) ? "Confezioni" : "Altro";
      parts[key] += worth;
    }
    const total = parts.Oro + parts.Argento + parts.Confezioni + parts.Altro;
    return total > 0 ? (Object.entries(parts) as [keyof typeof parts, number][]).filter(([, value]) => value > 0).map(([name, value]) => ({ name, pct: Math.round((value / total) * 100) })) : [];
  }, [sets, worthOf]);
  // Filtro per tipo: monete, medaglie, lingotti, divisionali… Compare solo se hai almeno due tipi diversi.
  const [kindFilter, setKindFilter] = useState<SetKind | "tutti">("tutti");
  const kindsPresent = SET_KINDS.map((kind) => ({ ...kind, n: sets.filter((set) => set.kind === kind.id).length })).filter((kind) => kind.n > 0);
  const needle = cofQuery.trim().toLocaleLowerCase("it");
  const fixing = onlyFix && toFix > 0;
  const shown = ordered
    .filter((set) => kindFilter === "tutti" || !kindsPresent.some((kind) => kind.id === kindFilter) || set.kind === kindFilter)
    .filter((set) => !fixing || worthOf.get(set.id) == null)
    .filter((set) => !needle || `${set.title} ${set.country} ${set.year} ${(set.freePieces ?? []).map((piece) => piece.description).join(" ")}`.toLocaleLowerCase("it").includes(needle));
  const feature = sortBy === "valore" && !needle && !fixing && kindFilter === "tutti" && shown.length > 2 && worthOf.get(shown[0].id) != null ? shown[0].id : null;
  const seeToken = useRef(0);

  /** Foto nuova nel modulo: chiedo al server che cosa c'è e compilo da solo titolo, anno, pezzi e miniature. */
  const lastShot = useRef<{ big: string; small: string } | null>(null);
  async function recognise(big: string, small: string) {
    lastShot.current = { big, small };
    const mine = ++seeToken.current;
    setSeen({ state: "busy", text: "Guardo la foto e riconosco i pezzi…" });
    try {
      const result = await identifyPhoto({ data: { image: big } });
      if (mine !== seeToken.current) return;
      if (!result.ok) {
        setSeen({ state: "error", text: SEEN_ERRORS[result.reason] ?? `${result.error} Qui sotto puoi ritagliare le monete dalla foto e scrivere i dati a mano.` });
        return;
      }
      const fresh = result.pieces.filter((piece) => !piece.euro2);
      if (fresh.length === 0) {
        setSeen({ state: "ok", text: `${result.title}. È una 2 euro commemorativa: scegli tra i candidati qui sopra, così entra dal catalogo.` });
        return;
      }
      const thumbs = await cropCoins(small).catch(() => [] as string[]);
      if (mine !== seeToken.current) return;
      const first = fresh[0];
      setDraft((prev) => ({
        ...prev,
        kind: prev.contents.length > 0 ? prev.kind : result.packaging === "foglio" ? "serie" : result.packaging === "folder" || result.packaging === "cofanetto" ? "folder" : "altro",
        title: prev.title.trim() || result.title,
        country: prev.country || (codeForCountry(first.country) ? first.country : prev.country),
        year: first.year ?? prev.year,
        freePieces: [
          ...(prev.freePieces ?? []),
          ...fresh.map((piece, index) => pieceFromSeen(piece, thumbs.length === fresh.length ? thumbs[index] : fresh.length === 1 ? thumbs[0] : thumbs[index])),
        ],
      }));
      setPieceSearch(result.search);
      const count = fresh.reduce((sum, piece) => sum + piece.qty, 0);
      setSeen({ state: "ok", text: `${result.title}. ${count === 1 ? "Un pezzo" : `${count} pezzi`} fuori catalogo, con miniatura.` });
      setFormRun((n) => n + 1);
    } catch {
      if (mine === seeToken.current) setSeen({ state: "error", text: "Il riconoscimento automatico non ha risposto. Qui sotto puoi ritagliare le monete dalla foto e scrivere i dati a mano." });
    }
  }
  const [formRun, setFormRun] = useState(0);
  const [cardSeen, setCardSeen] = useState<(Seen & { id: string }) | null>(null);
  const [cardRun, setCardRun] = useState<{ id: string; n: number }>({ id: "", n: 0 });
  // Pezzo mostrato in 3D in cima alla scheda, e foto che stai sostituendo (fronte o retro di un pezzo).
  const [hero, setHero] = useState<string | null>(null);
  // Scheda del singolo pezzo (un anno di una raccolta), aperta dentro la scheda del cofanetto.
  const [pieceOpen, setPieceOpen] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const photoTarget = useRef<{ setId: string; pieceId: string; side: "fronte" | "retro" } | null>(null);
  function askPhoto(setId: string, pieceId: string, side: "fronte" | "retro") {
    photoTarget.current = { setId, pieceId, side };
    setPhotoNote("");
    photoInput.current?.click();
  }
  async function onPhotoFile(file: File | undefined) {
    const target = photoTarget.current;
    if (!file || !target) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("lettura"));
        reader.readAsDataURL(file);
      });
      const thumb = await pieceThumb(dataUrl);
      const current = (useCollection.getState().sets ?? []).find((row) => row.id === target.setId);
      if (!current) return;
      const { id: setId, ...rest } = current;
      onUpdate(setId, { ...rest, freePieces: (rest.freePieces ?? []).map((piece) => (piece.id === target.pieceId ? { ...piece, ...(target.side === "fronte" ? { thumb } : { thumbBack: thumb }) } : piece)) });
      setPhotoNote(target.side === "fronte" ? "Foto sostituita." : "Foto del retro aggiunta: tocca la moneta per girarla.");
    } catch {
      setPhotoNote("Non sono riuscito a leggere questa foto. Riprova con un'altra.");
    }
  }
  const countries =
    draft.country && !COUNTRY_NAMES.includes(draft.country)
      ? [...COUNTRY_NAMES, draft.country]
      : COUNTRY_NAMES;
  const picks = useMemo(() => {
    const q = contentQuery.trim().toLocaleLowerCase("it");
    const pool = entries.filter((coin) => !coin.medal);
    if (!q) return pool.slice(0, 12);
    const tokens = q.split(/\s+/).filter(Boolean);
    return pool
      .filter((coin) => {
        const hay = `${coin.country} ${coin.year} ${coin.title} ${coin.code}`.toLocaleLowerCase("it");
        return tokens.every((token) => hay.includes(token));
      })
      .slice(0, 12);
  }, [contentQuery, entries]);
  const preview = asSet(draft, editId ?? "bozza");

  useEffect(() => {
    for (const set of sets) {
      for (const raw of set.contents) {
        const id = contentId(raw).id;
        if (!id) continue;
        const cur = holdings[id];
        if (cur && cur.qty > 0) continue;
        setQty(id, 1);
        if (set.grade) setGrade(id, set.grade);
      }
    }
  }, [sets, holdings, setQty, setGrade]);

  function applyToCard(set: CoinSet, guess: SetGuess) {
    const { id, ...rest } = set;
    onUpdate(id, withGuess({ ...rest, freePieces: rest.freePieces ?? [] }, guess, entries));
    setCardSeen(null);
    if (guess.kind !== "serie") setCardRun((prev) => ({ id, n: prev.n + 1 }));
  }

  function startNew() {
    seeToken.current += 1;
    setPieceSearch("");
    setSeen(null);
    setEditId(null);
    setDraft(empty());
    setContentQuery("");
    setOpen(true);
  }

  useEffect(() => {
    if (autoNew > 0) startNew();
    // Parte solo quando il contatore sale: startNew non è una dipendenza.
  }, [autoNew]);

  function startEdit(set: CoinSet) {
    setSeen(null);
    setEditId(set.id);
    setDraft(toDraft(set));
    setContentQuery("");
    setOpen(true);
  }

  function save() {
    const title = draft.title.trim() || titleFromContents(draft.contents, byId);
    if (!title) return;
    // Un cofanetto nuovo fatto solo di pezzi sfusi nasce «circolato», a meno che tu abbia scelto la conservazione.
    const loose = !editId && !gradeChosen.current && draft.contents.length === 0 && (draft.freePieces ?? []).length > 0;
    // Lasciato su «Altro», un cofanetto di pezzi sciolti prende il tipo che il nome dice: moneta, medaglia o lingotto.
    const guessed = draft.kind === "altro" && draft.contents.length === 0 ? setKindFromTitle(title) ?? guessLooseKind(title, (draft.freePieces ?? []).map((piece) => piece.description)) : null;
    const next = { ...draft, title, kind: guessed ?? draft.kind, freePieces: (draft.freePieces ?? []).map((piece) => fillHint(piece, title)), grade: loose ? null : draft.grade };
    gradeChosen.current = false;
    if (editId) onUpdate(editId, next);
    else onAdd(next);
    setOpen(false);
  }

  function addFromPhoto(id: string) {
    const coin = byId[id];
    setDraft((prev) => {
      const already = hasSlot(prev.contents, id, null);
      const contents = already ? prev.contents : [...prev.contents, id];
      return {
        ...prev,
        contents,
        country: prev.country || coin?.country || prev.country,
        year: coin?.year ?? prev.year,
        title: prev.title.trim() || (coin ? `${coin.country} ${coin.year} — ${coin.title}` : prev.title),
      };
    });
  }

  function toggleSlot(id: string, mint: string | null) {
    setDraft((prev) => ({
      ...prev,
      contents: hasSlot(prev.contents, id, mint)
        ? prev.contents.filter((raw) => !sameSlot(raw, id, mint))
        : [...prev.contents, withMint(id, mint)],
    }));
  }

  function patchPiece(id: string, patch: Partial<FreePiece>) {
    setDraft((prev) => ({
      ...prev,
      freePieces: (prev.freePieces ?? []).map((piece) => (piece.id === id ? { ...piece, ...patch } : piece)),
    }));
  }

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl">Cofanetti</h2>
        <button
          type="button"
          className="min-h-11 rounded-full bg-gold px-4 text-sm font-medium text-ink"
          onClick={startNew}
        >
          Aggiungi cofanetto
        </button>
      </div>
      <SetsSummary sets={sets} byId={byId} metal={metal} />
      {mix.length > 1 ? (
        <div className="mt-3" data-mix="1">
          <div className="flex h-2 overflow-hidden rounded-full" aria-hidden="true">
            {mix.map((part) => (
              <span key={part.name} style={{ width: `${part.pct}%`, background: MIX_COLOR[part.name] }} />
            ))}
          </div>
          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted tabular-nums">
            {mix.map((part) => (
              <span key={part.name}>
                <i className="mr-1 inline-block size-2 rounded-[2px] align-middle" style={{ background: MIX_COLOR[part.name] }} />
                {part.name} {part.pct}%
              </span>
            ))}
          </p>
        </div>
      ) : null}
      {toFix > 0 ? (
        <button type="button" className="fix-note mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[13px]" aria-pressed={fixing} data-fix="1" onClick={() => setOnlyFix(!fixing)}>
          <b className="shrink-0 text-gold tabular-nums">{toFix} da sistemare</b>
          <span className="min-w-0 flex-1 text-cream">manca il prezzo</span>
          <span className="shrink-0 font-semibold text-cyan">{fixing ? "Mostra tutti" : "Apri ›"}</span>
        </button>
      ) : null}
      {sets.length > 3 ? (
        <div className="mt-3 flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Cerca nei cofanetti</span>
            <input value={cofQuery} onChange={(event) => setCofQuery(event.target.value)} placeholder="Cerca nei cofanetti" data-cof-search="1" className="search-glass min-h-10 w-full rounded-xl px-3 text-[14px] text-cream outline-none placeholder:text-muted" />
          </label>
          <label className="shrink-0">
            <span className="sr-only">Ordina</span>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value as "valore" | "anno" | "nome")} data-cof-sort="1" className="search-glass min-h-10 rounded-xl px-2.5 text-[13px] text-cream outline-none">
              <option value="valore">Più preziosi</option>
              <option value="anno">Più recenti</option>
              <option value="nome">Per nome</option>
            </select>
          </label>
        </div>
      ) : null}
      {open ? (
        <form
          className="mt-4 rounded-3xl bg-surface p-4 ring-1 ring-line"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <PhotoMatch
            slot={editId ? `set:${editId}` : "set:bozza"}
            mode="cofanetto"
            country={draft.country}
            year={draft.year}
            onCoin={addFromPhoto}
            onShot={(big, small) => void recognise(big, small)}
            onSheet={(year, title, coins) => setDraft((prev) => withGuess(prev, sheetGuess(year, title, coins), entries))}
            onThumbs={(thumbs) =>
              setDraft((prev) => ({
                ...prev,
                kind: prev.contents.length === 0 && (prev.freePieces ?? []).length === 0 && prev.kind === "divisionale" ? "altro" : prev.kind,
                freePieces: [...(prev.freePieces ?? []), ...thumbs.map((thumb) => ({ ...blankPiece(), thumb }))],
              }))
            }
          />
          {seen ? (
            <p className={`mt-2 rounded-2xl p-3 text-sm ring-1 ${seen.state === "error" ? "text-[#ff9a8a] ring-[#ff9a8a]/40" : "text-cream ring-line"}`} role="status" data-seen={seen.state}>
              {seen.state === "ok" ? <span className="block text-[11px] tracking-[0.16em] text-gold uppercase">Ho riconosciuto</span> : null}
              {seen.text}
              {seen.state === "error" && lastShot.current ? (
                <button type="button" className="mt-2 block min-h-11 rounded-full px-4 text-sm font-medium text-gold ring-1 ring-gold/60" onClick={() => lastShot.current && recognise(lastShot.current.big, lastShot.current.small)}>
                  Riprova il riconoscimento
                </button>
              ) : null}
              {seen.state === "ok" ? (
                <span className="mt-1 block text-xs text-muted">
                  {seen.guess?.kind === "serie"
                    ? "Ho compilato i campi e messo dentro le monete: il valore è la loro somma. Correggi quello che non torna."
                    : "Ho compilato i campi qui sotto e cerco i prezzi. Correggi quello che non torna."}
                </span>
              ) : null}
            </p>
          ) : null}
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-tipo">
            Tipo
            <select
              id="cf-tipo"
              value={draft.kind}
              onChange={(event) => {
                const kind = event.target.value as SetKind;
                // Pezzi sfusi e fogli d'album nascono «circolato»: fior di conio lo decidi tu. Le confezioni sigillate nascono fior di conio.
                setDraft({ ...draft, kind, grade: editId || gradeChosen.current ? draft.grade : isLooseKind(kind) ? null : draft.grade ?? "fdc" });
              }}
              className={control}
            >
              {SET_KINDS.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {kind.label}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-titolo">
            Titolo
            <input
              id="cf-titolo"
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              className={control}
            />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block text-sm font-medium" htmlFor="cf-paese">
              Paese
              <select
                id="cf-paese"
                value={draft.country}
                onChange={(event) => setDraft({ ...draft, country: event.target.value })}
                className={control}
              >
                <option value="">Scegli il paese</option>
                {countries.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium" htmlFor="cf-anno">
              Anno
              <YearField id="cf-anno" year={draft.year} onYear={(year) => setDraft((prev) => ({ ...prev, year }))} className={control} />
            </label>
          </div>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-grado">
            Conservazione
            <select
              id="cf-grado"
              value={draft.grade ?? ""}
              onChange={(event) => {
                gradeChosen.current = true;
                setDraft({
                  ...draft,
                  grade: event.target.value === "fs" ? "fs" : event.target.value === "fdc" ? "fdc" : null,
                });
              }}
              className={control}
            >
              <option value="fdc">Fior di conio</option>
              <option value="fs">Fondo specchio</option>
            </select>
          </label>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-tiratura">
            Tiratura, se nota
            <input
              id="cf-tiratura"
              inputMode="numeric"
              value={draft.mintage ?? ""}
              placeholder="non nota"
              onChange={(event) =>
                setDraft({ ...draft, mintage: event.target.value ? Number(event.target.value) : null })
              }
              className={control}
            />
          </label>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-pagata">
            Pagata
            <NumInput id="cf-pagata" value={draft.paid ?? null} parse={money} onValue={(n) => setDraft({ ...draft, paid: n })} placeholder="spesa totale" className={control} />
          </label>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-vale">
            Vale secondo me
            <NumInput id="cf-vale" value={draft.value ?? null} parse={money} onValue={(n) => setDraft({ ...draft, value: n, valueSource: "", valueDate: "" })} placeholder="per un cofanetto" className={control} />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block text-sm font-medium" htmlFor="cf-pagata-data">
              Data d’acquisto
              <input
                id="cf-pagata-data"
                type="date"
                value={draft.boughtAt}
                onChange={(event) => setDraft({ ...draft, boughtAt: event.target.value })}
                className={control}
              />
            </label>
            <label className="block text-sm font-medium" htmlFor="cf-luogo">
              Luogo
              <input
                id="cf-luogo"
                value={draft.place}
                onChange={(event) => setDraft({ ...draft, place: event.target.value })}
                className={control}
              />
            </label>
          </div>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-qty">
            Quantità
            <input
              id="cf-qty"
              inputMode="numeric"
              value={draft.qty}
              onChange={(event) =>
                setDraft({ ...draft, qty: Math.max(0, Number(event.target.value) || 0) })
              }
              className={control}
            />
          </label>
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={draft.forTrade}
              onChange={(event) => setDraft({ ...draft, forTrade: event.target.checked })}
            />
            Disponibile per scambio
          </label>
          <label className="mt-3 block text-sm font-medium" htmlFor="cf-nota">
            Nota
            <textarea
              id="cf-nota"
              value={draft.note}
              rows={2}
              onChange={(event) => setDraft({ ...draft, note: event.target.value })}
              className="mt-2 w-full rounded-2xl bg-raised p-3 text-sm ring-1 ring-line outline-none focus:ring-gold"
            />
          </label>
          <fieldset className="mt-4 min-w-0">
            <legend className="text-sm font-medium">Contenuto</legend>
            {draft.contents.length > 0 ? (
              <ul className="mt-2">
                {draft.contents.map((raw) => {
                  const slot = contentId(raw);
                  const coin = byId[slot.id];
                  const unit = slotUnit(coin, draft.grade, slot.mint);
                  const name = coin
                    ? `${coin.country} ${coin.year}${slot.mint ? ` ${slot.mint}` : ""} — ${coin.title}`
                    : raw;
                  return (
                    <li
                      key={raw}
                      className="mt-2 flex min-h-11 items-center gap-2 rounded-full bg-raised px-3 text-sm ring-1 ring-line"
                    >
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <span className="shrink-0 tabular-nums text-gold">
                        {unit == null ? "non calcolabile" : formatEUR(unit)}
                      </span>
                      <button
                        type="button"
                        className="min-h-11 px-2 text-sm text-muted"
                        aria-label={`Togli ${name}`}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            contents: prev.contents.filter((item) => item !== raw),
                          }))
                        }
                      >
                        Togli
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <input
              value={contentQuery}
              onChange={(event) => setContentQuery(event.target.value)}
              placeholder="Cerca moneta, paese, anno"
              aria-label="Cerca monete da collegare"
              className={control}
            />
            <ul className="mt-2 max-h-64 overflow-y-auto">
              {picks.map((coin) => {
                const plan = mintPlan(coin.id);
                if (!plan) {
                  const on = hasSlot(draft.contents, coin.id, null);
                  const unit = catalogUnitInSet(coin, draft.grade, null);
                  return (
                    <li key={coin.id}>
                      <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={on}
                          aria-label={`Collega ${coin.country} ${coin.year} ${coin.title}`}
                          onChange={() => toggleSlot(coin.id, null)}
                        />
                        <span className="tabular-nums text-muted">{coin.year}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {coin.country} — {coin.title}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted">{formatEUR(unit)}</span>
                      </label>
                    </li>
                  );
                }
                return (
                  <li key={coin.id} className="mt-2">
                    <p className="text-sm">
                      <span className="tabular-nums text-muted">{coin.year}</span> {coin.country} — {coin.title}
                    </p>
                    <ul>
                      {plan.map((row) => {
                        const on = hasSlot(draft.contents, coin.id, row.letter);
                        const unit = catalogUnitInSet(coin, draft.grade, row.letter);
                        return (
                          <li key={row.letter}>
                            <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={on}
                                aria-label={`Collega ${coin.country} ${coin.year} ${coin.title} lettera ${row.letter}`}
                                onChange={() => toggleSlot(coin.id, row.letter)}
                              />
                              <span>
                                {row.letter} · {row.label}
                              </span>
                              <span className="ml-auto shrink-0 tabular-nums text-muted">{formatEUR(unit)}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
              {picks.length === 0 ? <li className="text-sm text-muted">Nessuna moneta.</li> : null}
            </ul>
          </fieldset>
          <fieldset className="mt-4 min-w-0">
            <legend className="text-sm font-medium">Pezzi che non sono da 2 euro</legend>
            <ul>
              {(draft.freePieces ?? []).map((piece) => {
                const floor = metalFloor(piece, metal);
                const worth = freePieceValue(piece, metal);
                return (
                  <li key={piece.id} className="mt-3 rounded-3xl bg-raised p-3 ring-1 ring-line">
                    {piece.thumb ? <img src={piece.thumb} alt="" className="set-coin mb-3 size-16 rounded-full object-cover" /> : null}
                    <label className="block text-sm font-medium" htmlFor={`cf-pz-desc-${piece.id}`}>
                      Descrizione
                      <input
                        id={`cf-pz-desc-${piece.id}`}
                        value={piece.description}
                        onChange={(event) => {
                          // Se il nome è di una moneta nota (sterlina, marengo…), peso, titolo e metallo si compilano da soli.
                          const next = fillKnown({ ...piece, description: event.target.value });
                          patchPiece(piece.id, { description: next.description, metal: next.metal, weight: next.weight, fineness: next.fineness });
                        }}
                        className={control}
                      />
                    </label>
                    {knownPiece(piece.description) ? (
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        Riconosciuta dal nome: {knownPiece(piece.description)?.name}. Peso e titolo sono quelli del tipo; il valore qui sotto è quello del metallo al prezzo di oggi.
                      </p>
                    ) : null}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="block text-sm font-medium" htmlFor={`cf-pz-face-${piece.id}`}>
                        Valore facciale
                        <NumInput id={`cf-pz-face-${piece.id}`} value={piece.face ?? null} parse={money} onValue={(n) => patchPiece(piece.id, { face: n })} className={control} />
                      </label>
                      <label className="block text-sm font-medium" htmlFor={`cf-pz-metal-${piece.id}`}>
                        Metallo
                        <select
                          id={`cf-pz-metal-${piece.id}`}
                          value={piece.metal}
                          onChange={(event) =>
                            patchPiece(piece.id, { metal: event.target.value as MetalKind })
                          }
                          className={control}
                        >
                          {METALS.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="block text-sm font-medium" htmlFor={`cf-pz-peso-${piece.id}`}>
                        Peso, grammi
                        <NumInput id={`cf-pz-peso-${piece.id}`} value={piece.weight ?? null} parse={grams} onValue={(n) => patchPiece(piece.id, { weight: n })} className={control} />
                      </label>
                      <label className="block text-sm font-medium" htmlFor={`cf-pz-milli-${piece.id}`}>
                        Millesimi
                        <NumInput id={`cf-pz-milli-${piece.id}`} value={piece.fineness ?? null} parse={millesimi} onValue={(n) => patchPiece(piece.id, { fineness: n })} mode="numeric" className={control} />
                      </label>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <label className="block text-sm font-medium" htmlFor={`cf-pz-qty-${piece.id}`}>
                        Quantità
                        <NumInput id={`cf-pz-qty-${piece.id}`} value={piece.qty} parse={(raw) => { const n = Math.round(Number(raw)); return raw.trim() !== "" && Number.isFinite(n) ? Math.max(1, Math.min(99, n)) : null; }} onValue={(n) => patchPiece(piece.id, { qty: n ?? 1 })} mode="numeric" className={control} />
                      </label>
                      <label className="block text-sm font-medium" htmlFor={`cf-pz-vale-${piece.id}`}>
                        Vale secondo me
                        <NumInput id={`cf-pz-vale-${piece.id}`} value={piece.value ?? null} parse={money} onValue={(n) => patchPiece(piece.id, { value: n })} className={control} />
                      </label>
                    </div>
                    <label className="mt-3 block text-sm font-medium" htmlFor={`cf-pz-data-${piece.id}`}>
                      Data del valore
                      <input
                        id={`cf-pz-data-${piece.id}`}
                        type="date"
                        value={piece.valueDate}
                        onChange={(event) => patchPiece(piece.id, { valueDate: event.target.value })}
                        className={control}
                      />
                    </label>
                    <label className="mt-3 block text-sm font-medium" htmlFor={`cf-pz-fonte-${piece.id}`}>
                      Fonte
                      <input
                        id={`cf-pz-fonte-${piece.id}`}
                        value={piece.valueSource}
                        onChange={(event) => patchPiece(piece.id, { valueSource: event.target.value })}
                        className={control}
                      />
                    </label>
                    <p className="mt-2 text-sm tabular-nums">
                      {worth == null ? "non calcolabile" : formatEUR(worth)}
                      {floor != null ? ` · metallo ${formatEUR(floor)}` : ""}
                    </p>
                    <button
                      type="button"
                      className="mt-2 min-h-11 text-sm text-muted"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          freePieces: (prev.freePieces ?? []).filter((item) => item.id !== piece.id),
                        }))
                      }
                    >
                      Togli pezzo
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="mt-3 min-h-11 w-full rounded-full text-sm ring-1 ring-line"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  freePieces: [...(prev.freePieces ?? []), blankPiece()],
                }))
              }
            >
              Aggiungi pezzo libero
            </button>
          </fieldset>
          {bullionOnly(draft) ? (
          <span data-bullion="1" />
          ) : (
          <AutoPrices
            subject={{ kind: autoKind(draft.kind), country: draft.country, year: draft.year, title: draft.title, extras: seen?.guess?.extras ?? "", search: pieceSearch }}
            run={formRun}
            local={localPrice(draft, byId)}
            autoUse
            onUse={(found) => setDraft((prev) => withFound(prev, found))}
          />
          )}
          <div className="mt-4 rounded-2xl bg-raised p-3 ring-1 ring-line">
            <SetFigures set={preview} byId={byId} metal={metal} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="min-h-11 rounded-full text-sm ring-1 ring-line"
              onClick={() => setOpen(false)}
            >
              Annulla
            </button>
            <button type="submit" className="min-h-11 rounded-full bg-gold text-sm font-medium text-ink">
              Salva cofanetto
            </button>
          </div>
        </form>
      ) : null}
      {kindsPresent.length > 1 ? (
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Filtra per tipo">
          {[{ id: "tutti" as const, plural: "Tutti", n: sets.length }, ...kindsPresent].map((kind) => {
            const active = (kindFilter === "tutti" || !kindsPresent.some((item) => item.id === kindFilter) ? "tutti" : kindFilter) === kind.id;
            return (
              <button key={kind.id} type="button" aria-pressed={active} className={"min-h-10 shrink-0 rounded-full px-3.5 text-sm whitespace-nowrap " + (active ? "bg-gold font-medium text-ink" : "bg-ink/40 text-cream ring-1 ring-line")} onClick={() => setKindFilter(kind.id)}>
                {kind.plural} <span className={"tabular-nums " + (active ? "text-ink/70" : "text-muted")}>{kind.n}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <ul className="set-grid mt-3">
        {sets.length === 0 ? (
          <li className="col-span-2 mt-8 text-center">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-raised ring-1 ring-line">
              <svg viewBox="0 0 48 48" className="size-8 text-gold" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="8" y="12" width="32" height="24" rx="3" />
                <circle cx="24" cy="24" r="6" />
              </svg>
            </div>
            <p className="mt-3 font-display text-lg">Non hai ancora cofanetti</p>
            <button type="button" className="mt-4 min-h-11 rounded-full bg-gold px-5 text-sm font-medium text-ink" onClick={startNew}>
              Aggiungi il primo
            </button>
          </li>
        ) : null}
        {shown.map((set) => {
          const pieces = set.freePieces ?? [];
          // Dal più recente al più vecchio: l'anno fa da intestazione al primo cofanetto di ogni annata.
          return (
            <li key={set.id} data-set={set.id} className={"set-card" + (feature === set.id ? " set-card-wide" : "") + (openId === set.id ? " set-card-open" : "")}>
              {feature === set.id ? <p className="px-3 pt-2.5 text-[12px] text-muted">Il più prezioso</p> : null}
              <button type="button" className="w-full text-left" aria-haspopup="dialog" onClick={() => {
                // Aprire la scheda fa partire da sola la ricerca dei prezzi.
                setOpenId(set.id);
                setCardRun((prev) => ({ id: set.id, n: prev.n + 1 }));
              }}>
                {(() => {
                  const faces = orderFaces([
                    ...set.contents.map((raw) => ({ key: raw, src: `/coins/sm/${contentId(raw).id}.webp` })),
                    ...pieces.filter((piece) => piece.thumb).map((piece) => ({ key: piece.id, src: piece.thumb as string })),
                  ], set.faceOrder);
                  const count = set.contents.length + pieces.reduce((sum, piece) => sum + Math.max(1, piece.qty), 0);
                  const shownFaces = faces.slice(0, 3);
                  const metals = [...new Set(pieces.map((piece) => piece.metal).filter((item) => item !== "altro"))];
                  return (
                    <div className="set-tile">
                      <div className="set-well" data-faces={shownFaces.length}>
                        {shownFaces.length === 0 ? (
                          <span className="font-display text-3xl text-gold/70" aria-hidden="true">
                            {(SET_KINDS.find((kind) => kind.id === set.kind)?.label ?? "?").slice(0, 1)}
                          </span>
                        ) : (
                          shownFaces.map((face) => <img key={face.key} src={face.src} alt="" loading="lazy" className="set-coin rounded-full bg-cream object-cover" />)
                        )}
                        {count > 3 ? <span className="set-well-more tabular-nums">+{count - 3}</span> : null}
                      </div>
                      <div className="set-tile-text flex min-w-0 flex-col">
                        <p className="flex items-center justify-between gap-1.5 text-[11.5px]">
                          <span className="min-w-0 truncate rounded-full bg-gold/15 px-2 py-0.5 font-semibold text-gold">{SET_KINDS.find((kind) => kind.id === set.kind)?.label}</span>
                          <span className="shrink-0 text-muted tabular-nums">
                            {set.year}
                            {count > 1 ? ` · ${count} pezzi` : ""}
                          </span>
                        </p>
                        <h3 className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[14px] leading-tight font-semibold [overflow-wrap:anywhere]">{set.title}</h3>
                        {(() => {
                          const worth = worthOf.get(set.id) ?? null;
                          // Crescita: dal prezzo pagato, oppure dal primo prezzo trovato se ce ne sono almeno due.
                          const history = set.history ?? [];
                          const base = set.paid != null && set.paid > 0 ? set.paid : history.length > 1 ? history[0].price : null;
                          const pct = worth != null && base != null && base > 0 ? Math.round(((worth - base) / base) * 100) : null;
                          return (
                            <p className="mt-1.5 flex items-center justify-between gap-2">
                              {worth == null ? <span className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-gold ring-1 ring-gold/50">manca il prezzo</span> : pct != null && pct !== 0 ? <span className={"text-[11.5px] font-semibold tabular-nums " + (pct > 0 ? "text-[#7fd6a0]" : "text-[#ff9a8a]")}>{pct > 0 ? "+" : ""}{pct}%</span> : <span />}
                              <span className={"font-bold text-gold tabular-nums " + (feature === set.id ? "text-[20px]" : "text-[15px]")}>{worth == null ? "—" : formatEUR(worth)}</span>
                            </p>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })()}
              </button>
              {openId === set.id ? (
                <BottomSheet title={set.title} onClose={() => { setOpenId(null); setHero(null); setPieceOpen(null); setPhotoNote(""); }} tall>
                  {pieces.some((piece) => piece.id === pieceOpen) ? (
                    <PieceCard set={set} piece={pieces.find((piece) => piece.id === pieceOpen) as FreePiece} metal={metal} note={photoNote} onBack={() => { setPieceOpen(null); setPhotoNote(""); }} onPhoto={(side) => askPhoto(set.id, pieceOpen as string, side)} onPiece={(patch) => {
                      const { id: setId, ...rest } = freshSet(set);
                      onUpdate(setId, { ...rest, freePieces: (rest.freePieces ?? []).map((row) => (row.id === pieceOpen ? { ...row, ...patch } : row)) });
                    }} onFront={() => {
                      const { id: setId, ...rest } = freshSet(set);
                      const keys = [...rest.contents, ...(rest.freePieces ?? []).map((row) => row.id)];
                      const order = orderFaces(keys.map((key) => ({ key })), rest.faceOrder).map((row) => row.key);
                      onUpdate(setId, { ...rest, faceOrder: [pieceOpen as string, ...order.filter((key) => key !== pieceOpen)] });
                    }} />
                  ) : null}
                  <div hidden={pieces.some((piece) => piece.id === pieceOpen)}>
                  {(() => {
                    const allFaces = orderFaces([
                      ...set.contents.map((raw) => ({ key: raw, src: `/coins/${contentId(raw).id}.webp` })),
                      ...pieces.filter((piece) => piece.thumb).map((piece) => ({ key: piece.id, src: piece.thumb as string })),
                    ], set.faceOrder);
                    const faces = allFaces.slice(0, 3);
                    const count = set.contents.length + pieces.reduce((sum, piece) => sum + Math.max(1, piece.qty), 0);
                    return (
                      <>
                        <input ref={photoInput} type="file" accept="image/*" hidden data-piece-photo="1" onChange={(event) => { void onPhotoFile(event.target.files?.[0]); event.target.value = ""; }} />
                        {(() => {
                          const withPhoto = pieces.filter((piece) => piece.thumb);
                          const shown = pieces.find((piece) => piece.id === hero && piece.thumb) ?? (set.contents.length === 0 && withPhoto.length === 1 ? withPhoto[0] : null);
                          if (!shown?.thumb) return null;
                          return (
                            <div className="coin-stage relative -mx-5 -mt-3 px-4 pt-7 pb-2" data-piece-3d={shown.id}>
                              <Coin3D key={`${shown.thumb.length}-${shown.thumbBack?.length ?? 0}`} front={shown.thumb} back={shown.thumbBack ?? shown.thumb} title={shown.description || set.title} />
                              <p className="mt-1 text-center text-[13px] text-muted">
                                {shown.thumbBack ? "Le tue foto, tocca per girarla" : "La tua foto su entrambi i lati: aggiungi quella del retro qui sotto"}
                              </p>
                              <div className="mt-2 flex flex-wrap justify-center gap-2 pb-2">
                                <button type="button" className="min-h-10 rounded-full px-4 text-sm ring-1 ring-line" onClick={() => askPhoto(set.id, shown.id, "fronte")}>
                                  Cambia foto
                                </button>
                                <button type="button" className="min-h-10 rounded-full px-4 text-sm text-gold ring-1 ring-gold/60" onClick={() => askPhoto(set.id, shown.id, "retro")}>
                                  {shown.thumbBack ? "Cambia il retro" : "Aggiungi il retro"}
                                </button>
                              </div>
                              {photoNote ? <p className="pb-2 text-center text-sm text-cream" role="status">{photoNote}</p> : null}
                            </div>
                          );
                        })()}
                        <div className={"coin-stage relative -mx-5 -mt-3 min-h-[176px] items-center justify-center px-5 pt-5 pb-9 " + (pieces.some((piece) => piece.id === hero && piece.thumb) || (set.contents.length === 0 && pieces.filter((piece) => piece.thumb).length === 1) ? "hidden" : "flex")}>
                          {faces.length > 0 ? (
                            <FaceRow
                              faces={faces}
                              onOrder={(keys) => {
                                const { id: setId, ...rest } = freshSet(set);
                                onUpdate(setId, { ...rest, faceOrder: [...keys, ...allFaces.map((face) => face.key).filter((key) => !keys.includes(key))] });
                              }}
                            />
                          ) : (
                            <span className="grid size-28 place-items-center rounded-full bg-ink/60 font-display text-3xl text-gold ring-1 ring-line">{String(set.year).slice(-2)}</span>
                          )}
                        </div>
                        {faces.length > 1 ? <p className="-mt-6 mb-3 text-center text-[12.5px] text-muted">Tieni premuta una moneta e trascinala per cambiare l'ordine</p> : null}
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                          <span className="rounded-full bg-gold/15 px-2.5 py-1 font-medium text-gold">{SET_KINDS.find((kind) => kind.id === set.kind)?.label}</span>
                          <span className="tabular-nums">
                            {set.country ? `${set.country}, ` : ""}
                            {set.year}
                          </span>
                          <span className="tabular-nums">{count === 1 ? "1 pezzo" : `${count} pezzi`}</span>
                          {set.qty > 1 ? <span className="tabular-nums">ne hai {set.qty}</span> : null}
                        </p>
                        <div className="worth-slab mt-3 flex items-center justify-between gap-3 rounded-[18px] p-3.5">
                          <p className="text-[13px] text-muted">Vale, nel tuo totale</p>
                          <SetFigures set={{ ...set, freePieces: pieces }} byId={byId} metal={metal} />
                        </div>
                        <div className="mt-2 flex items-center gap-2" role="group" aria-label="Stato di conservazione">
                          {(
                            [
                              [null, "Circolato"],
                              ["fdc", "Fior di conio"],
                            ] as const
                          ).map(([grade, label]) => {
                            const on = grade === null ? set.grade !== "fdc" && set.grade !== "fs" : set.grade === "fdc" || set.grade === "fs";
                            return (
                              <button
                                key={label}
                                type="button"
                                aria-pressed={on}
                                className={"min-h-10 flex-1 rounded-full px-3 text-sm " + (on ? "bg-gold font-semibold text-ink" : "text-cream ring-1 ring-line")}
                                onClick={() => {
                                  if (on) return;
                                  const { id: setId, ...rest } = freshSet(set);
                                  const toMint = grade === "fdc";
                                  // Se l'ultima ricerca ha già i due prezzi, il cambio è immediato; altrimenti si cerca di nuovo, anche se oggi è già stato fatto.
                                  const freePieces = (rest.freePieces ?? []).map((piece) => regrade(piece, toMint));
                                  try {
                                    localStorage.removeItem(`album:auto:pezzi2:${set.id}:${toMint ? "mediana" : "più basso"}`);
                                  } catch {
                                    // senza memoria del browser la ricerca parte comunque alla prossima apertura
                                  }
                                  onUpdate(setId, { ...rest, freePieces, grade });
                                  // Il prezzo si ricalcola con la nuova regola: più basso da circolato, pieno da fior di conio.
                                  setCardRun((prev) => ({ id: set.id, n: prev.n + 1 }));
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted">
                          {wholeSet(set) ? "Confezione di zecca: il valore è quello della confezione intera, se è fior di conio o fondo specchio. Le voci si cercano una per una: una voce resta senza prezzo se il suo nome non dice che moneta è (per esempio «2 euro») o se gli annunci trovati sono della confezione intera." : pieces.length > 0 && set.contents.length === 0 && pieces.every((piece) => !searchable(piece.description)) ? (pieces.some((piece) => piece.metal === "oro" || piece.metal === "argento") ? "Medaglia o lingotto: vale il suo metallo al prezzo di oggi, uguale in entrambi i casi. Non esistono annunci da confrontare." : "Medaglia senza metallo prezioso: non ha un prezzo di listino. Conta il valore che scrivi tu in Modifica.") : bullionOnly(set) ? "Moneta da investimento: vale la quotazione dell'oro di oggi, uguale da circolata e da fior di conio." : set.grade === "fdc" || set.grade === "fs" ? "Fior di conio: conta il prezzo pieno degli annunci." : "Circolato: conta l'annuncio più basso, mai sotto il valore del metallo; le 2 euro contano 2 €."}
                        </p>
                      </>
                    );
                  })()}
              {set.contents.length === 0 && pieces.length === 0 ? (
                <p className="mt-2 text-sm text-cream">Nessuna moneta collegata</p>
              ) : (
                <ul className="mt-2 text-sm">
                  {set.contents.map((raw) => {
                    const slot = contentId(raw);
                    const coin = byId[slot.id];
                    const unit = slotUnit(coin, set.grade, slot.mint, holdings[slot.id]);
                    const name = coin
                      ? `${coin.country} ${coin.year}${slot.mint ? ` ${slot.mint}` : ""} — ${coin.title}`
                      : raw;
                    return (
                      <li key={raw} className="mt-2">
                        <button
                          type="button"
                          className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
                          aria-label={`Apri la scheda di ${name}`}
                          onClick={() => {
                            if (!coin || !onOpenCoin) return;
                            setOpenId(null);
                            onOpenCoin(slot.id);
                          }}
                        >
                        <span className="flex min-w-0 items-center gap-2">
                          <img
                            src={`/coins/sm/${slot.id}.webp`}
                            alt=""
                            className="size-11 shrink-0 rounded-full bg-ink object-cover ring-1 ring-line"
                          />
                          <span className="min-w-0 truncate">{name}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted">
                          {unit == null ? "non calcolabile" : formatEUR(unit)} ›
                        </span>
                        </button>
                      </li>
                    );
                  })}
                  {pieces.map((piece) => {
                    const floor = metalFloor(piece, metal);
                    const worth = freePieceValue(piece, metal);
                    return (
                      <li key={piece.id} className="mt-1">
                        <span className="flex items-center justify-between gap-3">
                          <span className="flex min-w-0 items-center gap-2">
                            {piece.thumb ? (
                              <button type="button" className="shrink-0 rounded-full" aria-label={`Apri la scheda: ${piece.description || set.title}`} onClick={() => setPieceOpen(piece.id)}>
                                <img src={piece.thumb} alt="" className="size-9 rounded-full object-cover ring-1 ring-line" />
                              </button>
                            ) : (
                              <button type="button" className="grid size-9 shrink-0 place-items-center rounded-full text-[11px] text-gold ring-1 ring-gold/50" aria-label={`Aggiungi una foto: ${piece.description || set.title}`} onClick={() => askPhoto(set.id, piece.id, "fronte")}>
                                Foto
                              </button>
                            )}
                            <button type="button" className="min-h-9 min-w-0 truncate text-left underline decoration-line underline-offset-4" data-piece-open={piece.id} onClick={() => setPieceOpen(piece.id)}>
                              {piece.description || set.title || "Pezzo senza descrizione"}
                            </button>
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {worth == null ? (wholeSet(set) ? "senza prezzo" : "non calcolabile") : formatEUR(worth)}
                          </span>
                        </span>
                        {floor != null || piece.valueSource || pieceMintage(piece.description) ? (
                          <span className="block text-xs text-muted">
                            {[
                              pieceMintage(piece.description) ? `tiratura ${pieceMintage(piece.description)?.toLocaleString("it-IT")}` : "",
                              piece.qty > 1 && piece.value != null ? `${piece.qty} × ${formatEUR(piece.value)}` : "",
                              piece.valueSource ? `${piece.valueSource}${piece.valueDate ? `, ${piece.valueDate.split("-").reverse().join("/")}` : ""}` : "",
                              floor != null ? `solo metallo ${formatEUR(floor)}` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
              {set.mintage != null ? <p className="mt-1 text-xs text-muted">Tiratura del cofanetto: {set.mintage.toLocaleString("it-IT")}</p> : null}
              {set.contents.length > 0 ? (
                <section className="mt-5 border-t border-line pt-4" aria-label="Informazioni">
                  <h3 className="font-display text-xl">Informazioni</h3>
                  {(() => {
                    const coins = set.contents.map((raw) => byId[contentId(raw).id]).filter(Boolean);
                    const countries = new Set(coins.map((coin) => coin.country)).size;
                    const known = coins.filter((coin) => coin.mintage != null);
                    const total = known.reduce((sum, coin) => sum + (coin.mintage ?? 0), 0);
                    return (
                      <>
                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                          <dt className="text-muted">Monete</dt>
                          <dd className="text-cream">{coins.length}{countries > 1 ? `, di ${countries} paesi` : ""}</dd>
                          {known.length > 0 ? (
                            <>
                              <dt className="text-muted">Tiratura</dt>
                              <dd className="text-cream">{total.toLocaleString("it-IT")}{known.length < coins.length ? ` (nota per ${known.length} su ${coins.length})` : ""}</dd>
                            </>
                          ) : null}
                        </dl>
                        {coins[0]?.description ? <p className="mt-2 line-clamp-5 text-sm leading-relaxed text-cream">{coins[0].description}</p> : null}
                        <p className="mt-2 text-xs text-muted">Dati del catalogo dell'app. Tocca una moneta qui sopra per la sua scheda, il grafico e i prezzi di oggi.</p>
                      </>
                    );
                  })()}
                </section>
              ) : (
              <SetInfoBlock
                set={set}
                onInfo={(info, fill) => {
                  const { id: setId, ...rest } = freshSet(set);
                  const list = rest.freePieces ?? [];
                  // Un solo pezzo senza peso: lo prende dalla scheda tecnica appena letta.
                  const known = knownPiece(`${list[0]?.description ?? ""} ${rest.title}`);
                  const freePieces = list.map((piece, index) => {
                    // Metallo, peso e titolo del tipo, dove mancano; poi il peso letto dalla scheda, se c'è un pezzo solo.
                    const type = info ? knownMedal(rest.title, list.map((row) => row.description)) : null;
                    // Medaglia di un modello noto: metallo, peso e millesimi del modello, solo dove non hai scritto i tuoi.
                    const filled = type && type.metal && info?.url === type.url ? { ...piece, metal: piece.metal === "altro" ? type.metal : piece.metal, weight: piece.weight ?? type.weight, fineness: piece.fineness ?? type.fineness } : fillHint(fillKnown(piece), rest.title);
                    return index === 0 && list.length === 1 && filled.weight == null && fill != null ? { ...filled, weight: fill } : filled;
                  });
                  // Il paese: quello del tipo (la sterlina è del Regno Unito), se non l'hai già scritto.
                  // La voce può descrivere un'altra versione dello stesso valore (la 500 lire bimetallica invece di quella d'argento):
                  // se il peso letto non è quello del tipo, valgono i dati del tipo.
                  const off = info && known && fill != null && Math.abs(fill - known.weight) / known.weight > 0.05;
                  const fixed = info && off ? { ...info, rows: [["Peso", `${String(known.weight).replace(".", ",")} g`], ["Lega", `${known.metal} ${String(known.fineness).replace(".", ",")}‰`]] as [string, string][] } : info;
                  onUpdate(setId, { ...rest, country: rest.country || (info ? (known?.country ?? "") : ""), freePieces, info: fixed ?? undefined });
                }}
              />
              )}
              <section className="mt-5 border-t border-line pt-4" aria-label="Prezzi nel tempo">
                <h3 className="font-display text-xl">Prezzi nel tempo</h3>
                {(() => {
                  const move = historyMove(seriesOf(set, metal));
                  const first = seriesOf(set, metal)[0];
                  return move && first ? (
                    <p className="mt-1 text-sm text-cream">
                      Dal {first.date.slice(0, 4)}: da {formatEUR(move.from)} a {formatEUR(move.to)},{" "}
                      <span className={"font-semibold tabular-nums " + (move.up ? "text-[#7fd6a0]" : "text-[#ff9a8a]")}>
                        {move.up ? "+" : ""}
                        {Math.round(move.pct).toLocaleString("it-IT")}%
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-muted">La percentuale parte dal prezzo pagato, se lo scrivi in Modifica con la data d'acquisto; altrimenti dal primo prezzo trovato.</p>
                  );
                })()}
              <PriceChart points={seriesOf(set, metal)} />
              {set.contents.length > 1 ? (
                <p className="mt-3 text-sm leading-relaxed text-cream">Il valore è la somma delle monete dentro. Ognuna ha il suo prezzo: toccala nell'elenco per la scheda e i prezzi di oggi.</p>
              ) : set.contents.length === 0 && pieces.length > 1 && !samePieces(pieces) && !bullionOnly(set) && !wholeSet(set) ? (
                <PiecePrices
                  set={set}
                  onDone={(next, total, date) => {
                    const { id: setId, ...rest } = freshSet(set);
                    onUpdate(setId, {
                      ...rest,
                      value: null,
                      valueSource: "",
                      valueDate: "",
                      freePieces: (rest.freePieces ?? []).map((piece) => {
                        const priced = next.find((row) => row.id === piece.id);
                        return priced ? { ...piece, value: priced.value, valueSource: priced.valueSource, valueDate: priced.valueDate, low: priced.low ?? null, mid: priced.mid ?? null } : piece;
                      }),
                      history: [...(rest.history ?? []).filter((row) => row.date !== date), { date, price: total, source: "somma dei pezzi" }].sort((x, y) => x.date.localeCompare(y.date)),
                    });
                  }}
                />
              ) : !wholeSet(set) && (bullionOnly(set) || (set.contents.length === 0 && pieces.length > 0 && pieces.every((piece) => !searchable(piece.description)) && !searchable(set.title))) ? (
              <span data-bullion="1" />
              ) : (
              <>
              {wholeSet(set) && pieces.length > 0 ? (
                <PiecePrices
                  set={set}
                  onDone={(next) => {
                    const { id: setId, ...rest } = freshSet(set);
                    // Il valore resta quello della confezione: qui si aggiornano solo i prezzi delle singole voci.
                    // Un prezzo alto quanto la confezione viene da annunci della confezione intera, non della singola voce: non si applica.
                    const cap = rest.value != null ? rest.value * 0.8 : Infinity;
                    onUpdate(setId, { ...rest, freePieces: (rest.freePieces ?? []).map((piece) => { const priced = next.find((row) => row.id === piece.id && (row.value == null || row.value < cap)); return priced ? { ...piece, value: priced.value, valueSource: priced.valueSource, valueDate: priced.valueDate, low: priced.low ?? null, mid: priced.mid ?? null } : piece; }) });
                  }}
                />
              ) : null}
              <AutoPrices
                label="Cerca i prezzi online dalla descrizione"
                subject={{ kind: wholeSet(set) ? (setKindFromTitle(set.title) ?? autoKind(set.kind)) : autoKind(set.kind), country: set.country, year: set.contents.length === 0 && !wholeSet(set) ? (pieceYear(pieces[0]?.description ?? "") ?? set.year) : set.year, title: set.title, search: set.contents.length === 0 && !wholeSet(set) ? shopSearchWords({ title: set.title, country: set.country, year: set.year, pieces: pieces.map((piece) => piece.description) }) : "" }}
                run={cardRun.id === set.id ? cardRun.n : 0}
                local={localPrice(set, byId)}
                autoUse={set.contents.length > 0 || wholeSet(set) ? set.grade === "fdc" || set.grade === "fs" : samePieces(pieces) && (searchable(pieces[0]?.description ?? "") || searchable(set.title))}
                pick={set.grade === "fdc" || set.grade === "fs" ? "median" : "lowest"}
                onUse={(found) => {
                  const { id: setId, ...rest } = freshSet(set);
                  // Solo pezzi liberi tutti uguali: il prezzo trovato è di un pezzo, quindi va su ogni pezzo e il totale li somma.
                  if (set.contents.length === 0 && samePieces(pieces) && !wholeSet(set)) {
                    const now = rest.freePieces ?? [];
                    const whole = Math.round(found.price * now.reduce((sum, piece) => sum + Math.max(1, piece.qty), 0) * 100) / 100;
                    onUpdate(setId, {
                      ...rest,
                      value: null,
                      valueSource: "",
                      valueDate: "",
                      freePieces: now.map((piece) => ({ ...piece, value: found.price, valueSource: found.source, valueDate: found.date })),
                      history: [...(rest.history ?? []).filter((row) => row.date !== found.date), { date: found.date, price: whole, source: found.source }].sort((x, y) => x.date.localeCompare(y.date)),
                    });
                    return;
                  }
                  onUpdate(setId, withFound({ ...rest, freePieces: rest.freePieces ?? [] }, found));
                }}
              />
              </>
              )}
              </section>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-full px-4 text-sm ring-1 ring-line"
                  onClick={() => {
                    setOpenId(null);
                    startEdit(set);
                  }}
                >
                  Modifica
                </button>
                <button
                  type="button"
                  className="min-h-11 px-3 text-sm text-muted"
                  onClick={() => onRemove(set.id)}
                >
                  Elimina
                </button>
              </div>
                  </div>
                </BottomSheet>
              ) : null}
            </li>
          );
        })}
      </ul>
      <details className="album-worth mt-2 text-sm text-muted">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-cream">
          <span className="grid size-6 place-items-center rounded-full text-xs text-muted ring-1 ring-line" aria-hidden="true">
            i
          </span>
          Come si calcola il valore
        </summary>
        <p className="pb-2">
          Il valore è quello che scrivi tu. Se lo lasci vuoto uso la somma del contenuto, per ogni cofanetto. Se
          manca anche quella, uso il prezzo pagato, una volta sola. Se non c’è un prezzo, il cofanetto resta fuori
          dal totale. Una moneta collegata conta come posseduta, ma non si somma un’altra volta.
        </p>
      </details>
      <MetalPrices />
    </div>
  );
}
