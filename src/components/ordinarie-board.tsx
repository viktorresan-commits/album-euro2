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
  // Ogni faccia è una tessera: chiusa mostra moneta, nome e quanti anni hai; aperta mostra gli anni uno per uno.
  const [openFaces, setOpenFaces] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<"completi" | "preziosi" | "nome">("completi");
  const [filter, setFilter] = useState<"tutti" | "miei" | "completare" | "rari">("tutti");
  // «Segna più anni»: toccando le caselline degli anni li spunti di fila, senza aprire le schede.
  const [marking, setMarking] = useState(false);
  const q = query.trim().toLocaleLowerCase("it");
  const faces = ORDINARY_FACES.filter((face) => {
    if (country !== "tutti" && face.country !== country) return false;
    if (year !== "tutti" && year !== "prima" && !face.years.includes(year)) return false;
    if (!q) return true;
    const hay = `${face.title} ${face.country} ${face.code} ${face.years.join(" ")}`.toLocaleLowerCase("it");
    return q.split(/\s+/).every((token) => hay.includes(token));
  });
  const has = (id: string) => holdingOf(holdings, id).qty > 0;
  // Raro: vale almeno 10 € da fior di conio, oppure tiratura sotto il milione, oppure uscito solo in cofanetto.
  const isRare = (face: (typeof ORDINARY_FACES)[number], item: number) => {
    const cat = ordinaryCat(`${face.id}-${item}`);
    return (face.setOnly ?? []).includes(item) || Boolean(cat && (cat.price >= 10 || (cat.mintage != null && cat.mintage < 1_000_000)));
  };
  const worthOfId = (id: string) => {
    const h = holdingOf(holdings, id);
    if (h.qty <= 0) return 0;
    // Una ordinaria segnata fior di conio (o fondo specchio) conta al valore di catalogo; le altre 2 €. Un tuo prezzo vince sempre.
    if (h.valueOverride != null) return h.qty * h.valueOverride;
    const st = pieceStates(h);
    return st.circolate * 2 + st.fdc * (ordinaryCat(id)?.price ?? 2) + st.errori * (h.split?.erroriValue ?? 2);
  };
  const rows = faces.map((face) => {
    const ids = face.years.map((item) => `${face.id}-${item}`);
    const owned = ids.filter(has).length;
    return { face, owned, worth: ids.reduce((sum, id) => sum + worthOfId(id), 0), rare: face.years.some((item) => isRare(face, item)) };
  });
  const base = albumOnly ? rows.filter((row) => row.owned > 0) : rows;
  const counts = { tutti: base.length, miei: base.filter((row) => row.owned > 0).length, completare: base.filter((row) => row.owned > 0 && row.owned < row.face.years.length).length, rari: base.filter((row) => row.rare).length };
  const visible = base
    .filter((row) => (filter === "miei" ? row.owned > 0 : filter === "completare" ? row.owned > 0 && row.owned < row.face.years.length : filter === "rari" ? row.rare : true))
    .sort((x, y) =>
      sortBy === "nome"
        ? x.face.country.localeCompare(y.face.country, "it") || x.face.start - y.face.start
        : sortBy === "preziosi"
          ? y.worth - x.worth || y.owned - x.owned
          : y.owned / y.face.years.length - x.owned / x.face.years.length || y.owned - x.owned || x.face.country.localeCompare(y.face.country, "it"),
    );
  // Con un filtro o una ricerca restano poche facce: le apro tutte.
  const narrowed = Boolean(q) || country !== "tutti" || base.length <= 2;
  const isOpen = (id: string) => narrowed || openFaces.has(id);
  const shownIds = base.flatMap((row) => row.face.years.map((item) => `${row.face.id}-${item}`));
  const mine = shownIds.filter(has);
  const minePieces = mine.reduce((sum, id) => sum + holdingOf(holdings, id).qty, 0);
  const mineWorth = mine.reduce((sum, id) => sum + worthOfId(id), 0);
  const mineStates = mine.reduce(
    (sum, id) => {
      const st = pieceStates(holdingOf(holdings, id));
      return { circolate: sum.circolate + st.circolate, fdc: sum.fdc + st.fdc, errori: sum.errori + st.errori };
    },
    { circolate: 0, fdc: 0, errori: 0 },
  );
  const mineMint = mine.reduce((sum, id) => sum + holdingOf(holdings, id).qty * (ordinaryCat(id)?.price ?? 2), 0);
  const read = shownIds.filter((id) => ordinaryCat(id)).length;
  // Gli anni che ti mancano e valgono di più, da fior di conio.
  const wanted = base
    .flatMap((row) => row.face.years.map((item) => ({ face: row.face, year: item, id: `${row.face.id}-${item}`, cat: ordinaryCat(`${row.face.id}-${item}`) })))
    .filter((row) => row.cat && !has(row.id))
    .sort((x, y) => (y.cat as OrdinaryCat).price - (x.cat as OrdinaryCat).price)
    .slice(0, 8);
  if (base.length === 0) {
    return <p className="mt-6 text-sm text-muted">Nessuna faccia ordinaria con questi filtri.</p>;
  }
  const pills: [typeof filter, string][] = [
    ["tutti", "Tutte"],
    ["miei", "Mie"],
    ["completare", "Da completare"],
    ["rari", "Con anni rari"],
  ];
  return (
    <div className="mt-1">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl">Ordinarie</h2>
        <button type="button" aria-pressed={marking} data-marking={marking ? "1" : "0"} className={"min-h-10 rounded-full px-3.5 text-[13px] font-semibold " + (marking ? "bg-cyan text-ink" : "text-cyan ring-1 ring-cyan/50")} onClick={() => setMarking(!marking)}>
          {marking ? "Fine" : "Segna più anni"}
        </button>
      </div>
      {marking ? <p className="mt-2 rounded-xl px-3 py-2 text-[13px] text-cream ring-1 ring-cyan/40" role="status">Apri una faccia e tocca le caselline degli anni: ogni tocco aggiunge o toglie quell'anno.</p> : null}
      <section className="ord-sum mt-3 grid grid-cols-3 gap-2" aria-label="Le tue ordinarie">
        <div>
          <p className="font-display text-xl tabular-nums">{minePieces}</p>
          <p className="text-[11.5px] text-muted">pezzi tuoi</p>
          <p className="text-[10px] leading-tight text-muted-2 tabular-nums">{mineStates.circolate} circ. · {mineStates.fdc} fdc{mineStates.errori > 0 ? ` · ${mineStates.errori} err.` : ""}</p>
        </div>
        <div>
          <p className="font-display text-xl tabular-nums text-gold">{formatEUR(Math.round(mineWorth * 100) / 100)}</p>
          <p className="text-[11.5px] text-muted">valgono</p>
          <p className="text-[10px] leading-tight text-muted-2 tabular-nums">{read > 0 && minePieces > 0 ? `se fdc ${formatEUR(mineMint)}` : ""}</p>
        </div>
        <div>
          <p className="font-display text-xl tabular-nums">
            {counts.miei} <span className="text-xs text-muted">su {base.length}</span>
          </p>
          <p className="text-[11.5px] text-muted">facce iniziate</p>
        </div>
      </section>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Filtra le facce">
          {pills.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} data-ord-filter={id} className="quick-pill min-h-9 shrink-0 rounded-full px-3 text-[13px] whitespace-nowrap tabular-nums" onClick={() => setFilter(id)}>
              {label} <span className="opacity-70">{counts[id]}</span>
            </button>
          ))}
        </div>
        <label className="shrink-0">
          <span className="sr-only">Ordina</span>
          <select value={sortBy} data-ord-sort="1" onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="search-glass min-h-9 rounded-xl px-2 text-[13px] text-cream outline-none">
            <option value="completi">Più complete</option>
            <option value="preziosi">Più preziose</option>
            <option value="nome">Per paese</option>
          </select>
        </label>
      </div>
      {wanted.length > 0 && filter === "tutti" && !narrowed ? (
        <section className="mt-4" aria-label="Le più preziose che ti mancano">
          <h3 className="text-[13px] text-muted">Le più preziose che ti mancano</h3>
          <ul className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {wanted.map((row) => (
              <li key={row.id} className="ord-want w-[128px] shrink-0">
                <button type="button" className="block w-full text-left" data-want={row.id} onClick={() => onOpen(row.id)}>
                  <span className="coin-spot">
                    <img className="case-art" src="/piedistallo-oro.webp" alt="" aria-hidden="true" loading="lazy" />
                    {ordinaryImg(row.face.id, true) ? <img className="coin-spot-coin rounded-full bg-cream object-cover" src={ordinaryImg(row.face.id, true) as string} alt="" loading="lazy" /> : <span className="coin-spot-coin ord-blank" aria-hidden="true"><b>{row.face.code}</b><i>foto non ancora pubblicata</i></span>}
                  </span>
                  <span className="block truncate px-2.5 text-[12.5px] font-semibold text-cream">{row.face.country} <span className="tabular-nums">{row.year}</span></span>
                  <span className="block truncate px-2.5 text-[11px] text-muted tabular-nums">{(row.face.setOnly ?? []).includes(row.year) ? "solo cofanetto" : (row.cat as OrdinaryCat).mintage ? `${shortMintage((row.cat as OrdinaryCat).mintage as number)} pezzi` : "tiratura non nota"}</span>
                  <span className="block px-2.5 pb-2 text-[14px] font-bold text-gold tabular-nums">{formatEUR((row.cat as OrdinaryCat).price)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {visible.length === 0 ? <p className="mt-6 text-sm text-muted">Nessuna faccia con questo filtro.</p> : null}
      <ul className="ord-grid mt-4">
        {visible.map(({ face, owned: ownedYears, worth }) => {
          const cats = face.years.map((item) => ({ year: item, cat: ordinaryCat(`${face.id}-${item}`) })).filter((row) => row.cat);
          const prices = cats.map((row) => (row.cat as OrdinaryCat).price);
          const best = cats.length > 0 ? cats.reduce((top, row) => ((row.cat as OrdinaryCat).price > (top.cat as OrdinaryCat).price ? row : top)) : null;
          const front = ordinaryImg(face.id, true);
          const opened = isOpen(face.id);
          const toggle = () => setOpenFaces((prev) => { const next = new Set(prev); if (next.has(face.id)) next.delete(face.id); else next.add(face.id); return next; });
          const pct = Math.round((ownedYears / Math.max(1, face.years.length)) * 100);
          const span = `${face.start}${face.end == null ? "–oggi" : face.end === face.start ? "" : `–${face.end}`}`;
          if (!opened) {
            return (
              <li key={face.id} className="ord-tile" data-face={face.id} data-open="0">
                <button type="button" aria-expanded={false} className="block w-full text-left" onClick={toggle}>
                  <span className="coin-spot">
                    <img className="case-art" src="/piedistallo-oro.webp" alt="" aria-hidden="true" loading="lazy" />
                    {front ? <img className={"coin-spot-coin rounded-full bg-cream object-cover" + (ownedYears > 0 ? "" : " opacity-50")} src={front} alt="" loading="lazy" /> : <span className="coin-spot-coin ord-blank" aria-hidden="true"><b>{face.code}</b><i>foto non ancora pubblicata</i></span>}
                  </span>
                  <span className="block px-2.5 pb-2.5">
                    <span className="flex items-center gap-1.5">
                      <Flag code={face.code} className="h-3.5 w-5 shrink-0" />
                      <span className="min-w-0 truncate text-[15px] font-bold text-cream">{face.country}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-muted">{face.title}</span>
                    <span className="ord-bar mt-2 block" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                    <span className="mt-1 flex items-center justify-between gap-1 text-[11.5px] text-muted tabular-nums">
                      <span>{ownedYears} {ownedYears === 1 ? "anno" : "anni"} su {face.years.length}</span>
                      <span className="text-[13px] font-bold text-gold">{worth > 0 ? formatEUR(Math.round(worth * 100) / 100) : "—"}</span>
                    </span>
                  </span>
                </button>
              </li>
            );
          }
          return (
            <li key={face.id} className="ord-tile ord-open" data-face={face.id} data-open="1">
              <button type="button" aria-expanded className="block w-full text-left" onClick={toggle}>
                <span className="flex items-center gap-2">
                  <Flag code={face.code} className="h-4 w-6 shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-[17px] font-bold text-cream">{face.country} <span className="text-[12.5px] font-normal text-muted">· {face.title}</span></span>
                  <ChevronDown className="size-5 shrink-0 rotate-180 text-muted" aria-hidden="true" />
                </span>
                <span className="ord-bar mt-2 block" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                <span className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted tabular-nums">
                  <span>{ownedYears} {ownedYears === 1 ? "anno" : "anni"} su {face.years.length} · {span}</span>
                  <span className="text-[14px] font-bold text-gold">{worth > 0 ? formatEUR(Math.round(worth * 100) / 100) : "—"}</span>
                </span>
              </button>
              <div className="ord-years mt-2.5" role="group" aria-label={`Caselline degli anni: ${face.country} ${face.title}`}>
                {face.years.map((item) => {
                  const id = `${face.id}-${item}`;
                  const on = has(id);
                  return (
                    <button key={id} type="button" data-year-chip={id} data-on={on ? "1" : "0"} data-rare={isRare(face, item) ? "1" : "0"} aria-pressed={on} aria-label={`${face.country} ${item}${on ? ", ce l'hai" : ", ti manca"}`} disabled={!marking} onClick={() => onQty(id, on ? 0 : 1)}>
                      {String(item).slice(2)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-[10.5px] text-muted">Azzurro: ce l'hai · bordo oro: anno raro{marking ? " · tocca per aggiungere o togliere" : ""}</p>
              {prices.length > 0 && best ? (
                <p className="mt-2 text-xs leading-relaxed text-cream">
                  Fior di conio: da {formatEUR(Math.min(...prices))} a {formatEUR(Math.max(...prices))}. L'anno che vale di più è il {best.year}
                  {(best.cat as OrdinaryCat).mintage ? ` (${shortMintage((best.cat as OrdinaryCat).mintage as number)} pezzi)` : ""}.
                </p>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-muted">{face.code === "DE" ? "La Germania conia in cinque zecche (A, D, F, G, J), ognuna con il suo valore: non le ho ancora lette." : "Valore di catalogo e tiratura di questa faccia non sono ancora nel mio archivio."}</p>
              )}
              <p className="mt-1 text-xs leading-relaxed text-muted">{face.note}</p>
              {face.designer ? <p className="mt-1 text-xs text-muted-2">Disegnatore: {face.designer}</p> : null}
              <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Anni ${face.country} ${face.title}`}>
                {face.years
                  .filter((item) => (year === "tutti" || year === "prima" || item === year) && (filter !== "rari" || isRare(face, item)))
                  .map((item) => {
                    const id = `${face.id}-${item}`;
                    const on = has(id);
                    const setOnly = (face.setOnly ?? []).includes(item);
                    const cat = ordinaryCat(id);
                    const rare = isRare(face, item);
                    return (
                      <div key={id} className={"ord-year relative text-center " + (on ? "ord-year-on" : "")}>
                        <button type="button" aria-pressed={on} aria-label={`${face.country} ${item}`} className="block w-full" onClick={() => onQty(id, on ? 0 : 1)}>
                          <span className="ord-mark" aria-hidden="true">{on ? "✓" : "+"}</span>
                          <span className="coin-spot">
                            <img className="case-art" src="/piedistallo-oro.webp" alt="" aria-hidden="true" loading="lazy" />
                            {front ? <img className="coin-spot-coin rounded-full bg-cream object-cover" src={front} alt="" loading="lazy" /> : <span className="coin-spot-coin ord-blank" aria-hidden="true"><b>{face.code}</b><i>foto non ancora pubblicata</i></span>}
                          </span>
                          <span className="block text-[13px] font-bold tabular-nums text-cream">{item}</span>
                          <span className="block text-[12.5px] leading-tight font-semibold tabular-nums text-gold">{cat ? formatEUR(cat.price) : "—"}</span>
                          <span className="block px-1 text-[10.5px] leading-tight text-muted tabular-nums">
                            {setOnly ? "solo cofanetto" : cat?.mintage ? `${shortMintage(cat.mintage)} pezzi` : cat ? "tiratura non nota" : face.code === "DE" ? "5 zecche, non letto" : "non in catalogo"}
                          </span>
                          {rare ? <span className="mt-0.5 inline-block rounded-full px-1.5 text-[9.5px] text-gold ring-1 ring-gold/50">raro</span> : null}
                        </button>
                        {on ? (
                          <button type="button" className="min-h-9 w-full text-xs font-medium text-cyan" onClick={() => onOpen(id)}>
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
            </li>
          );
        })}
      </ul>
      <details className="mt-4 text-xs leading-relaxed text-muted">
        <summary className="min-h-10 cursor-pointer text-[13px] text-cream">Come leggo valori e tirature</summary>
        <p className="pb-2">
          Ogni anno è una moneta: vedi il valore di catalogo da fior di conio e la tiratura, dove li ho letti ({read} anni su {shownIds.length}; fonte {ORD_CAT_SOURCE}, {ORD_CAT_AS_OF.split("-").reverse().join("/")}). Una moneta che ha circolato vale 2 €. Raro vuol dire: almeno 10 € da fior di conio, tiratura sotto il milione, oppure uscita solo in cofanetto. La foto è quella del disegno (Banca centrale europea): l'anno inciso può essere un altro, quello giusto è scritto sotto.
        </p>
      </details>
    </div>
  );
}
