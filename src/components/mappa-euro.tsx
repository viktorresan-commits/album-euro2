import { useEffect, useMemo, useRef, useState } from "react";
import { Flag } from "@/components/flags";
import { setsContaining, setContribution } from "@/data/album-totals";
import { codeForCountry, type Entry } from "@/data/entries";
import { formatEUR, quotedUnit } from "@/data/values";
import { rarityOf } from "@/data/rarity";
import { holdingOf, type CoinSet, type Holding } from "@/lib/collection";

const MICRO = ["AD", "MC", "SM", "VA", "MT"];
const CALLOUT = new Set(["LU", "SI", "SK", "CY"]);

type Rank = {
  code: string;
  country: string;
  all: number;
  owned: number;
  ordinaryAll: number;
  ordinaryOwned: number;
  sets: number;
  value: number;
  quoted: number;
  /** Commemorative a 4 o 5 stelle emesse dal paese, e quante ne hai. */
  rare: number;
  rareOwned: number;
  /** Prezzo più basso tra le commemorative che ti mancano. */
  cheapest: number | null;
};

/** Zero resta blu come il mare di carta; da lì in su va dal bronzo all'oro, senza passare dal grigio. */
function mapColor(share: number): string {
  // Mappa olografica: dal blu spento di chi non ha monete all'azzurro acceso di chi è quasi completo.
  if (!(share > 0)) return "rgb(20,46,88)";
  const k = Math.sqrt(Math.min(1, share));
  const tone = (from: number, to: number) => Math.round(from + (to - from) * k);
  return `rgb(${tone(30, 96)},${tone(84, 204)},${tone(150, 255)})`;
}

/** Centro e ingombro di ogni paese, in coordinate della mappa: serve per avvicinarsi a quello scelto. */
function boxesOf(raw: string): Record<string, { x: number; y: number; w: number; h: number }> {
  const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
  const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
  for (const el of doc.querySelectorAll("#emittenti path, #micro-stati path, #micro-stati circle")) {
    const box = shapeOf(el);
    if (box && el.id) out[el.id] = box;
  }
  return out;
}

function ranksOf(entries: Entry[], holdings: Record<string, Holding>, sets: CoinSet[]): Rank[] {
  const contained = setsContaining(sets);
  const map = new Map<string, Rank>();
  const ensure = (code: string, country: string) => {
    const row = map.get(code) ?? {
      code,
      country,
      all: 0,
      owned: 0,
      ordinaryAll: 0,
      ordinaryOwned: 0,
      sets: 0,
      value: 0,
      quoted: 0,
      rare: 0,
      rareOwned: 0,
      cheapest: null,
    };
    map.set(code, row);
    return row;
  };
  for (const coin of entries) {
    if (coin.custom || !coin.code) continue;
    const row = ensure(coin.code, coin.country);
    const holding = holdingOf(holdings, coin.id);
    const loose = holding.qty > 0;
    const inSet = contained.has(coin.id);
    if (coin.ordinary) {
      row.ordinaryAll += 1;
      if (loose || inSet) row.ordinaryOwned += 1;
    } else {
      row.all += 1;
      if (loose || inSet) row.owned += 1;
      const stars = rarityOf(coin.mintage ?? null);
      if (stars != null && stars >= 4) {
        row.rare += 1;
        if (loose || inSet) row.rareOwned += 1;
      }
      if (!loose && !inSet && !coin.medal) {
        const price = quotedUnit(coin, holding, holding.grade).price;
        if (row.cheapest == null || price < row.cheapest) row.cheapest = price;
      }
    }
    if (loose && !inSet && !coin.medal) {
      const quote = quotedUnit(coin, holding, holding.grade);
      row.value += quote.price * holding.qty;
      if (quote.kind !== "stima") row.quoted += holding.qty;
    }
  }
  for (const set of sets) {
    if (set.qty < 1) continue;
    const code = codeForCountry(set.country);
    if (!code) continue;
    const row = ensure(code, set.country.trim());
    row.sets += 1;
    const contribution = setContribution(set, {
      byId: Object.fromEntries(entries.map((coin) => [coin.id, coin])),
      metal: { argento: null, oro: null },
    });
    if (contribution != null) row.value += contribution;
  }
  return [...map.values()].sort((a, b) => b.owned - a.owned || b.value - a.value || a.country.localeCompare(b.country, "it"));
}

function shapeOf(el: Element): { x: number; y: number; w: number; h: number } | null {
  if (el.tagName.toLowerCase() === "circle") {
    return { x: Number(el.getAttribute("cx")), y: Number(el.getAttribute("cy")), w: 16, h: 16 };
  }
  const nums = (el.getAttribute("d") ?? "").match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (nums.length < 4) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < nums.length - 1; i += 2) {
    minX = Math.min(minX, nums[i]);
    maxX = Math.max(maxX, nums[i]);
    minY = Math.min(minY, nums[i + 1]);
    maxY = Math.max(maxY, nums[i + 1]);
  }
  const cx = Number(el.getAttribute("data-cx"));
  const cy = Number(el.getAttribute("data-cy"));
  return {
    x: Number.isFinite(cx) ? cx : (minX + maxX) / 2,
    y: Number.isFinite(cy) ? cy : (minY + maxY) / 2,
    w: maxX - minX,
    h: maxY - minY,
  };
}

function paint(raw: string, fractions: Record<string, number>, selected: string | null, notes: Record<string, string> = {}): string {
  const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
  const svg = doc.querySelector("svg");
  if (!svg) return "";
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svg.setAttribute("width", "100%");
  svg.removeAttribute("height");
  svg.style.display = "block";
  for (const el of doc.querySelectorAll("#emittenti path, #micro-stati path, #micro-stati circle")) {
    const id = el.id;
    const fraction = fractions[id] ?? 0;
    el.setAttribute("fill", mapColor(fraction));
    el.setAttribute("stroke", "#8fd8ff");
    el.setAttribute("stroke-opacity", "0.75");
    el.setAttribute("stroke-width", "1.6");
    el.setAttribute("style", "cursor:pointer");
    if (id === selected) {
      el.setAttribute("stroke", "#ffffff");
      el.setAttribute("stroke-opacity", "1");
      el.setAttribute("stroke-width", el.tagName.toLowerCase() === "circle" ? "8" : "5");
      el.setAttribute("stroke-linejoin", "round");
    }
    const box = shapeOf(el);
    if (!box || el.tagName.toLowerCase() === "circle") continue;
    const small = box.w < 70 || box.h < 70;
    if (small && !CALLOUT.has(id)) continue;
    const x = small ? box.x + 36 : box.x;
    const y = small ? box.y - 22 : box.y;
    if (small) {
      const line = doc.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", box.x.toFixed(1));
      line.setAttribute("y1", box.y.toFixed(1));
      line.setAttribute("x2", x.toFixed(1));
      line.setAttribute("y2", y.toFixed(1));
      line.setAttribute("stroke", "#8fd8ff");
      line.setAttribute("stroke-width", "2");
      line.setAttribute("pointer-events", "none");
      svg.appendChild(line);
    }
    // Targhetta di vetro dietro sigla e numero, come nel disegno.
    const labelNote = notes[id];
    const tagW = Math.max(id.length * 19, (labelNote ?? "").length * 12.5) + 22;
    const tagH = labelNote ? 60 : 36;
    const tag = doc.createElementNS("http://www.w3.org/2000/svg", "rect");
    tag.setAttribute("x", (x - tagW / 2).toFixed(1));
    tag.setAttribute("y", (y - 19).toFixed(1));
    tag.setAttribute("width", tagW.toFixed(1));
    tag.setAttribute("height", String(tagH));
    tag.setAttribute("rx", "8");
    tag.setAttribute("fill", id === selected ? "#eaf7ff" : "rgba(10,28,58,0.82)");
    tag.setAttribute("stroke", "#8fd8ff");
    tag.setAttribute("stroke-opacity", "0.85");
    tag.setAttribute("stroke-width", "1.4");
    tag.setAttribute("pointer-events", "none");
    svg.appendChild(tag);
    const text = doc.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", x.toFixed(1));
    text.setAttribute("y", y.toFixed(1));
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("dominant-baseline", "middle");
    text.setAttribute("fill", id === selected ? "#06142b" : "#ffffff");
    text.setAttribute("font-weight", "700");
    text.setAttribute("stroke", "none");
    text.setAttribute("stroke-width", "0");
    text.setAttribute("paint-order", "stroke");
    text.setAttribute("font-size", "25");
    text.setAttribute("font-family", "'Plus Jakarta Sans', system-ui, sans-serif");
    text.setAttribute("pointer-events", "none");
    text.textContent = id;
    svg.appendChild(text);
    const note = notes[id];
    if (note) {
      // Sotto la sigla, il numero che conta per la vista scelta: quante ne hai, quanto vale, quante mancano.
      const sub = text.cloneNode(false) as SVGTextElement;
      sub.setAttribute("y", (y + 27).toFixed(1));
      sub.setAttribute("font-size", "21");
      sub.setAttribute("fill", id === selected ? "#0b3a7a" : "#9fe2ff");
      sub.setAttribute("font-weight", "500");
      sub.textContent = note;
      svg.appendChild(sub);
    }
  }
  return svg.outerHTML;
}

function anchorsOf(raw: string): Record<string, { x: number; y: number }> {
  const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
  const out: Record<string, { x: number; y: number }> = {};
  for (const el of doc.querySelectorAll("[data-cx]")) {
    out[el.id] = { x: Number(el.getAttribute("data-cx")), y: Number(el.getAttribute("data-cy")) };
  }
  return out;
}

export function MappaEuro({
  entries,
  holdings,
  sets,
  onCountry,
}: {
  entries: Entry[];
  holdings: Record<string, Holding>;
  sets: CoinSet[];
  onCountry: (country: string, bucket?: string) => void;
}) {
  const ranks = useMemo(() => ranksOf(entries, holdings, sets), [entries, holdings, sets]);
  const byCode = useMemo(() => Object.fromEntries(ranks.map((rank) => [rank.code, rank])), [ranks]);
  const [raw, setRaw] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [mode, setMode] = useState<"completamento" | "valore" | "rare" | "mancanti">("completamento");
  const [glide, setGlide] = useState(false);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ moved: false, x: 0, y: 0, ox: 0, oy: 0, dist: 0, scale: 1 });
  useEffect(() => {
    let live = true;
    fetch("/mappa-area-euro.svg")
      .then((res) => res.text())
      .then((text) => {
        if (live) setRaw(text);
      })
      .catch(() => {
        if (live) setRaw("");
      });
    return () => {
      live = false;
    };
  }, []);
  const maxValue = Math.max(1, ...ranks.map((rank) => rank.value));
  const maxRare = Math.max(1, ...ranks.map((rank) => rank.rare));
  const maxMissing = Math.max(1, ...ranks.map((rank) => rank.all - rank.owned));
  const fractions = useMemo(() => {
    const out: Record<string, number> = {};
    for (const rank of ranks) {
      if (mode === "valore") out[rank.code] = rank.value / maxValue;
      else if (mode === "rare") out[rank.code] = rank.rare / maxRare;
      else if (mode === "mancanti") out[rank.code] = (rank.all - rank.owned) / maxMissing;
      else out[rank.code] = rank.all > 0 ? rank.owned / rank.all : 0;
    }
    return out;
  }, [ranks, mode, maxValue, maxRare, maxMissing]);
  const notes = useMemo(() => {
    const out: Record<string, string> = {};
    for (const rank of ranks) {
      if (mode === "valore") out[rank.code] = rank.value > 0 ? `${Math.round(rank.value)} €` : "";
      else if (mode === "rare") out[rank.code] = rank.rare > 0 ? `${rank.rareOwned}/${rank.rare}` : "";
      else if (mode === "mancanti") out[rank.code] = String(rank.all - rank.owned);
      else out[rank.code] = rank.all > 0 ? `${rank.owned}/${rank.all}` : "";
    }
    return out;
  }, [ranks, mode]);
  const html = useMemo(() => (raw ? paint(raw, fractions, code, notes) : ""), [raw, fractions, code, notes]);
  const anchors = useMemo(() => (raw ? anchorsOf(raw) : {}), [raw]);
  const boxes = useMemo(() => (raw ? boxesOf(raw) : {}), [raw]);
  const selected = code ? byCode[code] : undefined;
  const cardRef = useRef<HTMLDivElement>(null);
  const fromList = useRef(false);
  const rare = useMemo(() => {
    if (!code) return null;
    let best: Entry | null = null;
    let mint = Number.POSITIVE_INFINITY;
    for (const coin of entries) {
      if (coin.code !== code || coin.custom || coin.ordinary) continue;
      if (holdingOf(holdings, coin.id).qty > 0 || setsContaining(sets).has(coin.id)) continue;
      const next = coin.mintage ?? Number.POSITIVE_INFINITY;
      if (next < mint) {
        mint = next;
        best = coin;
      }
    }
    return best;
  }, [code, entries, holdings, sets]);

  useEffect(() => {
    if (!code || !fromList.current) return;
    fromList.current = false;
    frame.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [code]);

  function selectFrom(target: EventTarget | null) {
    const node = (target as Element | null)?.closest?.("[id]");
    const id = node?.id ?? "";
    if (byCode[id]) pick(id);
  }

  /** Sceglie un paese e ci si avvicina: resta nella metà alta, sopra la scheda che sale dal basso. */
  function pick(id: string, fromRanking = false) {
    setCode(id);
    fromList.current = fromRanking;
    const box = boxes[id];
    const width = frame.current?.clientWidth ?? 0;
    if (!box || !width) return;
    const unit = width / 1000;
    const height = width * 1.479;
    const next = MICRO.includes(id) ? 2.2 : Math.min(3.2, Math.max(1.5, 380 / Math.max(box.w, box.h, 110)));
    const x = Math.min(0, Math.max(width - width * next, width / 2 - box.x * unit * next));
    const y = Math.min(0, Math.max(height - height * next, height * 0.36 - box.y * unit * next));
    setGlide(true);
    setScale(next);
    setPan({ x, y });
  }

  function zoomBy(factor: number) {
    const width = frame.current?.clientWidth ?? 0;
    const height = width * 1.479;
    const next = Math.min(6, Math.max(1, scale * factor));
    const ratio = next / scale;
    setGlide(true);
    setScale(next);
    setPan(
      next === 1
        ? { x: 0, y: 0 }
        : {
            x: Math.min(0, Math.max(width - width * next, width / 2 - (width / 2 - pan.x) * ratio)),
            y: Math.min(0, Math.max(height - height * next, height / 2 - (height / 2 - pan.y) * ratio)),
          },
    );
  }

  const modes = [
    ["completamento", "Completamento", "Quanta parte delle commemorative hai"],
    ["valore", "Valore", "Dove sta il valore del tuo album"],
    ["rare", "Rarità", "Chi ha emesso più monete rare (4 e 5 stelle)"],
    ["mancanti", "Mancanti", "Dove te ne mancano di più"],
  ] as const;
  const modeHint = modes.find((row) => row[0] === mode)?.[2] ?? "";
  const metric = (rank: Rank) =>
    mode === "valore"
      ? rank.value > 0
        ? formatEUR(rank.value)
        : "—"
      : mode === "rare"
        ? `${rank.rareOwned} di ${rank.rare}`
        : mode === "mancanti"
          ? String(rank.all - rank.owned)
          : `${rank.all ? Math.round((rank.owned / rank.all) * 100) : 0}%`;
  const top = [...ranks]
    .filter((rank) => (mode === "rare" ? rank.rare > 0 : mode === "valore" ? rank.value > 0 : rank.all > 0))
    .sort((a, b) => (fractions[b.code] ?? 0) - (fractions[a.code] ?? 0) || a.country.localeCompare(b.country, "it"))
    .slice(0, 5);
  const missing = selected ? selected.all - selected.owned : 0;

  return (
    <div>
      <div className="flex gap-1.5" role="group" aria-label="Colore della mappa">
        {modes.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            className={"min-h-10 flex-auto rounded-full px-2 text-[13.5px] whitespace-nowrap " + (mode === id ? "bg-gold font-medium text-ink ring-1 ring-gold" : "bg-surface text-cream ring-1 ring-line")}
            onClick={() => setMode(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-muted">{modeHint}</p>
      {html ? (
        <div
          ref={frame}
          className="holo-map relative -mx-4 mt-2 overflow-hidden border-y border-line sm:mx-0 sm:rounded-3xl sm:border"
          style={{ touchAction: scale > 1 ? "none" : "pan-y" }}
          onPointerDown={(event) => {
            if ((event.target as Element).closest("[data-inset], button")) return;
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            drag.current = { moved: false, x: event.clientX, y: event.clientY, ox: pan.x, oy: pan.y, dist: 0, scale };
            if (pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              drag.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
              drag.current.scale = scale;
            }
          }}
          onPointerMove={(event) => {
            if (!pointers.current.has(event.pointerId)) return;
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pointers.current.size === 2 && drag.current.dist > 0) {
              const [a, b] = [...pointers.current.values()];
              const dist = Math.hypot(a.x - b.x, a.y - b.y);
              const next = Math.min(6, Math.max(1, drag.current.scale * (dist / drag.current.dist)));
              setGlide(false);
              setScale(next);
              if (next === 1) setPan({ x: 0, y: 0 });
              drag.current.moved = true;
              return;
            }
            const dx = event.clientX - drag.current.x;
            const dy = event.clientY - drag.current.y;
            if (Math.hypot(dx, dy) > 6) drag.current.moved = true;
            if (drag.current.moved && scale > 1) {
              setGlide(false);
              setPan({ x: drag.current.ox + dx, y: drag.current.oy + dy });
            }
          }}
          onPointerUp={(event) => {
            pointers.current.delete(event.pointerId);
            if (!drag.current.moved) selectFrom(event.target);
          }}
          onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        >
          <div className="relative" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`, transformOrigin: "0 0", transition: glide ? "transform 320ms ease" : "none" }}>
            <div dangerouslySetInnerHTML={{ __html: html }} />
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 1479" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              {MICRO.map((iso) => {
                const point = anchors[iso];
                if (!point) return null;
                return <line key={iso} x1={point.x} y1={point.y} x2={point.x + 40} y2={point.y - 16} stroke="#00e5ff" strokeWidth="2" />;
              })}
            </svg>
            {MICRO.map((iso) => {
              const point = anchors[iso];
              if (!point) return null;
              const on = code === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  data-inset={iso}
                  aria-label={byCode[iso]?.country ?? iso}
                  aria-pressed={on}
                  className={"absolute grid size-9 place-items-center rounded-full text-[11px] font-semibold ring-1 ring-gold " + (on ? "bg-gold text-ink" : "bg-ink text-gold")}
                  style={{ left: `${((point.x + 40) / 1000) * 100}%`, top: `${((point.y - 16) / 1479) * 100}%`, transform: `translate(-50%, -50%) scale(${(1 / Math.sqrt(scale)).toFixed(3)})`, backgroundColor: on ? undefined : mapColor(fractions[iso] ?? 0), color: on ? undefined : (fractions[iso] ?? 0) > 0.35 ? "#060d20" : "#f2ede3" }}
                  onClick={() => pick(iso)}
                >
                  {iso}
                </button>
              );
            })}
          </div>
          <div className="absolute top-3 right-3 flex flex-col gap-2">
            <button type="button" className="grid size-11 place-items-center rounded-full bg-ink/90 text-xl text-cream ring-1 ring-line" aria-label="Ingrandisci" onClick={() => zoomBy(1.5)}>
              +
            </button>
            <button type="button" className="grid size-11 place-items-center rounded-full bg-ink/90 text-xl text-cream ring-1 ring-line disabled:opacity-40" aria-label="Riduci" disabled={scale <= 1} onClick={() => zoomBy(1 / 1.5)}>
              −
            </button>
            {scale > 1 ? (
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full bg-ink/90 text-[11px] leading-tight text-cream ring-1 ring-line"
                aria-label="Torna alla mappa intera"
                onClick={() => {
                  setGlide(true);
                  setScale(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                Tutta
              </button>
            ) : null}
          </div>
          <div className="pointer-events-none absolute top-3 left-3 rounded-xl bg-ink/85 px-2.5 py-2 text-[12px] text-cream ring-1 ring-line" aria-label="Legenda">
            <span className="block h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg, rgb(20,46,88) 0 12%, rgb(30,84,150) 12%, rgb(96,204,255))" }} />
            <span className="mt-1 flex justify-between">
              <span>{mode === "completamento" ? "0%" : "poco"}</span>
              <span>{mode === "completamento" ? "100%" : "tanto"}</span>
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">{raw === null ? "Carico la mappa." : "La mappa non si è caricata."}</p>
      )}
      {selected ? (
        <div ref={cardRef} className="worth-slab relative z-10 -mt-24 rounded-[22px] p-4 shadow-[0_-8px_30px_rgba(0,0,0,0.55)]">
          <div className="flex items-center gap-2.5">
            <Flag code={selected.code} className="h-[18px] w-[26px] shrink-0" />
            <h3 className="min-w-0 flex-1 truncate font-display text-xl">{selected.country}</h3>
            <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-cream" aria-label="Chiudi il paese" onClick={() => setCode(null)}>
              ✕
            </button>
          </div>
          <div className="flex justify-between text-sm tabular-nums">
            <span>
              {selected.owned} di {selected.all} commemorative
            </span>
            <span className="font-semibold text-gold">{selected.all ? Math.round((selected.owned / selected.all) * 100) : 0}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#24376b]">
            <div className="h-1.5 rounded-full bg-gold" style={{ width: `${selected.all ? Math.round((selected.owned / selected.all) * 100) : 0}%` }} />
          </div>
          <dl className="mt-3 grid grid-cols-4 gap-2 text-sm tabular-nums">
            {(
              [
                ["Ordinarie", `${selected.ordinaryOwned} di ${selected.ordinaryAll}`],
                ["Cofanetti", String(selected.sets)],
                ["Rare", `${selected.rareOwned} di ${selected.rare}`],
                ["Valore", selected.value > 0 ? formatEUR(selected.value) : "—"],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="truncate text-xs text-muted">{label}</dt>
                <dd className="truncate font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[13px] leading-snug text-muted">
            {missing > 0
              ? `Te ne mancano ${missing}${selected.cheapest != null ? `, a partire da ${formatEUR(selected.cheapest)}` : ""}.${rare ? ` La più rara: ${rare.title}.` : ""}`
              : selected.all > 0
                ? "Commemorative complete."
                : "Questo paese non ha ancora emesso commemorative."}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="min-h-12 flex-1 rounded-full bg-gold text-[15px] font-semibold text-ink" onClick={() => onCountry(selected.country)}>
              Vedi le monete
            </button>
            {missing > 0 ? (
              <button type="button" className="min-h-12 rounded-full px-5 text-[15px] text-gold ring-1 ring-gold" onClick={() => onCountry(selected.country, "mancanti")}>
                Mancanti
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">Tocca un paese: la mappa si avvicina e ti dice cosa hai e cosa ti manca.</p>
      )}
      {top.length > 0 ? (
        <>
          <h3 className="mt-6 text-[12px] tracking-[0.12em] text-gold uppercase">I primi cinque · {modes.find((row) => row[0] === mode)?.[1]}</h3>
          <ul className="mt-1">
            {top.map((rank, index) => (
              <li key={rank.code}>
                <button type="button" aria-pressed={code === rank.code} onClick={() => pick(rank.code, true)} className="flex min-h-12 w-full items-center gap-3 border-b border-line/60 py-2 text-left">
                  <span className="w-4 text-center font-display text-gold tabular-nums">{index + 1}</span>
                  <Flag code={rank.code} className="h-[18px] w-[26px] shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-[15px]">{rank.country}</span>
                  <span className="shrink-0 text-sm tabular-nums text-gold">{metric(rank)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
