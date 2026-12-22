import { Flag } from "@/components/flags";
import { ORDINARY_FACES } from "@/data/ordinarie";
import { ordinaryBack, ordinaryImg } from "@/data/ordinarie-img";
import { MINT_CITY } from "@/data/facts";
import { ORD_CAT_AS_OF, ORD_CAT_SOURCE, ordinaryCat, type OrdinaryCat } from "@/data/ordinarie-cat";
import { formatEUR, pieceStates } from "@/data/values";
import { holdingOf, type Holding } from "@/lib/collection";
import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** 4.990.000 → «4,99 mln»; 250.000 → «250 mila». */
function shortMintage(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("it-IT", { maximumFractionDigits: n >= 10_000_000 ? 0 : 2 })} mln`;
  if (n >= 1_000) return `${Math.round(n / 1_000).toLocaleString("it-IT")} mila`;
  return n.toLocaleString("it-IT");
}

const LETTERS = ["A", "D", "F", "G", "J"];

export function OrdinaryBoard({
  holdings,
  year,
  country,
  query,
  albumOnly,
  onQty,
  onOpen,
  onMint,
}: {
  holdings: Record<string, Holding>;
  year: number | "tutti" | "prima";
  country: string;
  query: string;
  albumOnly: boolean;
  onQty: (id: string, qty: number) => void;
  onOpen: (id: string) => void;
  onMint: (id: string, letter: string) => void;
}) {
  // Ogni paese è una tendina: chiusa mostra moneta, nome e quanti anni hai; aperta mostra gli anni uno per uno.
  const [openFaces, setOpenFaces] = useState<Set<string>>(new Set());
  const q = query.trim().toLocaleLowerCase("it");
  const faces = ORDINARY_FACES.filter((face) => {
    if (country !== "tutti" && face.country !== country) return false;
    if (year !== "tutti" && year !== "prima" && !face.years.includes(year)) return false;
    if (!q) return true;
    const hay = `${face.title} ${face.country} ${face.code} ${face.years.join(" ")}`.toLocaleLowerCase("it");
    return q.split(/\s+/).every((token) => hay.includes(token));
  });
  const visible = albumOnly
    ? faces.filter((face) => face.years.some((item) => holdingOf(holdings, `${face.id}-${item}`).qty > 0))
    : faces;
  if (visible.length === 0) {
    return <p className="mt-6 text-sm text-muted">Nessuna faccia ordinaria con questi filtri.</p>;
  }
  // Con un filtro o una ricerca restano poche facce: le apro tutte.
  const narrowed = Boolean(q) || country !== "tutti" || visible.length <= 2;
  const isOpen = (id: string) => narrowed || openFaces.has(id);
  const shownIds = visible.flatMap((face) => face.years.map((item) => `${face.id}-${item}`));
  const mine = shownIds.filter((id) => holdingOf(holdings, id).qty > 0);
  const minePieces = mine.reduce((sum, id) => sum + holdingOf(holdings, id).qty, 0);
  // Una ordinaria segnata fior di conio (o fondo specchio) conta al valore di catalogo; le altre 2 €. Un tuo prezzo vince sempre.
  const mineWorth = mine.reduce((sum, id) => {
    const h = holdingOf(holdings, id);
    if (h.valueOverride != null) return sum + h.qty * h.valueOverride;
    const st = pieceStates(h);
    return sum + st.circolate * 2 + st.fdc * (ordinaryCat(id)?.price ?? 2) + st.errori * (h.split?.erroriValue ?? 2);
  }, 0);
  const mineStates = mine.reduce(
    (sum, id) => {
      const st = pieceStates(holdingOf(holdings, id));
      return { circolate: sum.circolate + st.circolate, fdc: sum.fdc + st.fdc, errori: sum.errori + st.errori };
    },
    { circolate: 0, fdc: 0, errori: 0 },
  );
  const mineMint = mine.reduce((sum, id) => sum + holdingOf(holdings, id).qty * (ordinaryCat(id)?.price ?? 2), 0);
  const read = shownIds.filter((id) => ordinaryCat(id)).length;
  return (
    <div className="mt-4">
      <h2 className="font-display text-2xl">Ordinarie</h2>
      <section className="set-summary mt-3 grid grid-cols-3 gap-2 rounded-3xl p-3" aria-label="Le tue ordinarie">
        <div>
          <p className="text-[11px] text-muted">Pezzi tuoi</p>
          <p className="font-display text-xl tabular-nums">{minePieces}</p>
          <p className="text-[10px] leading-tight text-muted-2 tabular-nums">{mineStates.circolate} circolate · {mineStates.fdc} fdc{mineStates.errori > 0 ? ` · ${mineStates.errori} con errore` : ""}</p>
        </div>
        <div>
          <p className="text-[11px] text-muted">Valgono</p>
          <p className="font-display text-xl tabular-nums text-gold">{formatEUR(Math.round(mineWorth * 100) / 100)}</p>
        </div>
        <div>
          <p className="text-[11px] text-muted">Se fior di conio</p>
          <p className="font-display text-xl tabular-nums text-[#7fd6a0]">{read > 0 && minePieces > 0 ? formatEUR(mineMint) : "—"}</p>
        </div>
      </section>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Ogni anno è una moneta: sotto vedi il valore di catalogo da fior di conio e la tiratura, dove li ho letti ({read} anni su {shownIds.length}; fonte {ORD_CAT_SOURCE}, {ORD_CAT_AS_OF.split("-").reverse().join("/")}). Una moneta che ha circolato vale 2 €. La foto è quella del disegno (Banca centrale europea): l'anno inciso può essere un altro, quello giusto è scritto sotto.
      </p>
      <ul className="mt-3">
        {visible.map((face) => {
          const ownedYears = face.years.filter((item) => holdingOf(holdings, `${face.id}-${item}`).qty > 0).length;
          const cats = face.years.map((item) => ({ year: item, cat: ordinaryCat(`${face.id}-${item}`) })).filter((row) => row.cat);
          const prices = cats.map((row) => (row.cat as OrdinaryCat).price);
          const best = cats.length > 0 ? cats.reduce((top, row) => ((row.cat as OrdinaryCat).price > (top.cat as OrdinaryCat).price ? row : top)) : null;
          const front = ordinaryImg(face.id, true);
          return (
            <li key={face.id} className="mt-3 rounded-3xl border border-line bg-surface p-3.5" data-face={face.id}>
              <button type="button" aria-expanded={isOpen(face.id)} className="block w-full text-left" onClick={() => setOpenFaces((prev) => { const next = new Set(prev); if (next.has(face.id)) next.delete(face.id); else next.add(face.id); return next; })}>
              <div className="flex items-start gap-3">
                <span className="flex shrink-0 items-center" aria-hidden="true">
                  {front ? <img src={front} alt="" loading="lazy" className="set-coin relative z-[1] size-16 rounded-full bg-cream object-cover" /> : null}
                  <img src={ordinaryBack(face.id, face.start < 2007, true) ?? (face.start < 2007 ? "/coins/common-2002.webp" : "/coins/common-2007.webp")} alt="" loading="lazy" className={"size-14 rounded-full bg-cream object-cover ring-1 ring-line" + (front ? " -ml-4" : "")} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Flag code={face.code} className="h-4 w-6" />
                    <h3 className="font-display text-lg leading-tight">
                      {face.country}
                      <span className="mt-0.5 block text-base text-cream">{face.title}</span>
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-muted tabular-nums">
                    {face.start}
                    {face.end == null ? "–oggi" : face.end === face.start ? "" : `–${face.end}`}
                    {" · "}
                    {ownedYears} {ownedYears === 1 ? "anno" : "anni"} su {face.years.length}
                  </p>
                </div>
                <ChevronDown className={"mt-1 size-5 shrink-0 text-gold transition-transform " + (isOpen(face.id) ? "rotate-180" : "")} aria-hidden="true" />
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/60" aria-hidden="true">
                <div className="h-full rounded-full bg-gold" style={{ width: `${Math.round((ownedYears / Math.max(1, face.years.length)) * 100)}%` }} />
              </div>
              </button>
              <div hidden={!isOpen(face.id)}>
              {prices.length > 0 && best ? (
                <p className="mt-2 text-xs leading-relaxed text-cream">
                  Fior di conio: da {formatEUR(Math.min(...prices))} a {formatEUR(Math.max(...prices))}. L'anno che vale di più è il {best.year}
                  {(best.cat as OrdinaryCat).mintage ? ` (${shortMintage((best.cat as OrdinaryCat).mintage as number)} pezzi)` : ""}.
                </p>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-muted">{face.code === "DE" ? "La Germania conia in cinque zecche (A, D, F, G, J), ognuna con il suo valore: non le ho ancora lette." : "Valore di catalogo e tiratura di questa faccia non sono nel catalogo che ho letto."}</p>
              )}
              <p className="mt-1 text-xs leading-relaxed text-muted">{face.note}</p>
              {face.designer ? <p className="mt-1 text-xs text-muted-2">Disegnatore: {face.designer}</p> : null}
              <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Anni ${face.country} ${face.title}`}>
                {face.years
                  .filter((item) => year === "tutti" || year === "prima" || item === year)
                  .map((item) => {
                    const id = `${face.id}-${item}`;
                    const holding = holdingOf(holdings, id);
                    const on = holding.qty > 0;
                    const setOnly = (face.setOnly ?? []).includes(item);
                    const cat = ordinaryCat(id);
                    const rare = Boolean(cat && (cat.price >= 10 || (cat.mintage != null && cat.mintage < 1_000_000)));
                    return (
                      <div key={id} className={"year-coin relative rounded-2xl px-1.5 pt-2 pb-1.5 text-center " + (on ? "year-coin-on" : "")}>
                        <button type="button" aria-pressed={on} aria-label={`${face.country} ${item}`} className="block w-full" onClick={() => onQty(id, on ? 0 : 1)}>
                          <span className="relative mx-auto block size-[58px]">
                            {front ? (
                              <img src={front} alt="" loading="lazy" className={"size-[58px] rounded-full bg-cream object-cover " + (on ? "set-coin" : "opacity-55 grayscale-[35%] ring-1 ring-line")} />
                            ) : (
                              <span className="grid size-[58px] place-items-center rounded-full bg-raised text-xs text-muted ring-1 ring-line">2 €</span>
                            )}
                            {on ? <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-gold text-[11px] font-bold text-ink" aria-hidden="true">✓</span> : null}
                          </span>
                          <span className={"mx-auto -mt-2.5 relative block w-fit rounded-full px-2 py-0.5 text-[13px] font-semibold tabular-nums " + (on ? "bg-gold text-ink" : "bg-ink text-cream ring-1 ring-line")}>{item}</span>
                          <span className={"mt-1 block text-[12.5px] leading-tight tabular-nums " + (rare ? "font-semibold text-gold" : "text-cream")}>
                            {cat ? formatEUR(cat.price) : "—"}
                          </span>
                          <span className="block text-[10.5px] leading-tight text-muted tabular-nums">
                            {setOnly ? "solo cofanetto" : cat?.mintage ? `${shortMintage(cat.mintage)} pezzi` : cat ? "tiratura non nota" : face.code === "DE" ? "5 zecche, non letto" : "non in catalogo"}
                          </span>
                        </button>
                        {on ? (
                          <button type="button" className="mt-0.5 min-h-9 w-full text-xs font-medium text-gold" onClick={() => onOpen(id)}>
                            Scheda
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
              </div>
              {face.mints
                ? face.years
                    .filter((item) => holdingOf(holdings, `${face.id}-${item}`).qty > 0)
                    .map((item) => {
                      const id = `${face.id}-${item}`;
                      const owned = holdingOf(holdings, id).mints;
                      return (
                        <div key={id} className="mt-3">
                          <p className="text-xs text-muted">
                            Zecche {item}. Tiratura per lettera non nota.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {LETTERS.map((letter) => {
                              const on = owned.includes(letter);
                              return (
                                <button
                                  key={letter}
                                  type="button"
                                  aria-pressed={on}
                                  className={
                                    "min-h-11 min-w-11 rounded-full px-3 text-sm " +
                                    (on ? "bg-gold text-ink" : "text-cream ring-1 ring-line")
                                  }
                                  onClick={() => onMint(id, letter)}
                                >
                                  {letter}
                                  <span className="sr-only"> {MINT_CITY[letter]}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
