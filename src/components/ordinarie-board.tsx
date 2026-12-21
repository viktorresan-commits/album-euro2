import { Flag } from "@/components/flags";
import { ORDINARY_FACES } from "@/data/ordinarie";
import { ordinaryImg } from "@/data/ordinarie-img";
import { MINT_CITY } from "@/data/facts";
import { holdingOf, type Holding } from "@/lib/collection";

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
  return (
    <div className="mt-4">
      <h2 className="font-display text-2xl">Ordinarie</h2>
      <p className="mt-1 text-sm text-muted">
        Faccia nazionale, non commemorativa. Il valore è 2 €, salvo un prezzo tuo o una quotazione. Per ogni faccia vedi dritto e rovescio; aprendo un anno la moneta si gira in 3D. Foto delle facce nazionali: Banca centrale europea.
      </p>
      <ul className="mt-3">
        {visible.map((face) => {
          const ownedYears = face.years.filter((item) => holdingOf(holdings, `${face.id}-${item}`).qty > 0).length;
          return (
            <li key={face.id} className="mt-3 rounded-3xl border border-line bg-surface p-3.5">
              <div className="flex items-start gap-3">
                <span className="flex shrink-0 items-center" aria-hidden="true">
                  {ordinaryImg(face.id) ? <img src={ordinaryImg(face.id, true) as string} alt="" loading="lazy" className="set-coin relative z-[1] size-16 rounded-full bg-cream object-cover" /> : null}
                  <img src={face.start < 2007 ? "/coins/common-2002.webp" : "/coins/common-2007.webp"} alt="" loading="lazy" className={"size-14 rounded-full bg-cream object-cover ring-1 ring-line" + (ordinaryImg(face.id) ? " -ml-4" : "")} />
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
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">{face.note}</p>
              {face.designer ? <p className="mt-1 text-xs text-muted-2">Disegnatore: {face.designer}</p> : null}
              <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`Anni ${face.country} ${face.title}`}>
                {face.years
                  .filter((item) => year === "tutti" || year === "prima" || item === year)
                  .map((item) => {
                    const id = `${face.id}-${item}`;
                    const holding = holdingOf(holdings, id);
                    const on = holding.qty > 0;
                    const setOnly = (face.setOnly ?? []).includes(item);
                    return (
                      <span key={id} className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          aria-pressed={on}
                          aria-label={`${face.country} ${item}`}
                          className={
                            "grid size-11 place-items-center rounded-xl text-sm leading-none tabular-nums " +
                            (on ? "bg-gold font-semibold text-ink" : "bg-raised text-cream") +
                            (setOnly ? " ring-1 ring-dashed ring-line" : on ? "" : " ring-1 ring-line")
                          }
                          onClick={() => onQty(id, on ? 0 : 1)}
                        >
                          <span>
                            <span aria-hidden="true">’{String(item).slice(2)}</span>
                            <span className="sr-only">{item}</span>
                            {setOnly ? <span className="block text-[9px] font-semibold uppercase tracking-wide">cof</span> : null}
                          </span>
                        </button>
                        {on ? (
                          <button
                            type="button"
                            className="min-h-11 px-1 text-xs text-gold"
                            onClick={() => onOpen(id)}
                          >
                            Scheda
                          </button>
                        ) : null}
                      </span>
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
    </div>
  );
}
