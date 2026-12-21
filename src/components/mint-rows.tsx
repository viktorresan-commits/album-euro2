import { useState } from "react";
import { formatMintage } from "@/data/rarity";
import { formatEUR } from "@/data/values";
import { PriceSeries } from "@/components/price-series";
import type { Entry } from "@/data/entries";
import type { Holding } from "@/lib/collection";
import { looseValue, mintPlan, sourceLabel, variantUnit } from "@/lib/mint-variants";

export function MintRows({
  coin,
  holding,
  onQty,
  onValue,
  part = "all",
}: {
  /** «rows»: solo le quantità per zecca. «series»: solo lo storico. */
  part?: "all" | "rows" | "series";
  coin: Entry;
  holding: Holding;
  onQty: (id: string, letter: string, qty: number) => void;
  onValue: (id: string, letter: string, value: number | null) => void;
}) {
  const plan = mintPlan(coin.id);
  const [letter, setLetter] = useState<string | null>(null);
  if (!plan) return part === "rows" ? null : <PriceSeries coin={coin} holding={holding} letter={null} />;
  if (part === "series")
    return (
      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Storico per zecca">
          <button type="button" aria-pressed={letter === null} className={"min-h-10 rounded-full px-3 text-sm " + (letter === null ? "bg-gold font-medium text-ink" : "text-cream ring-1 ring-line")} onClick={() => setLetter(null)}>
            Tutte
          </button>
          {plan.map((row) => (
            <button key={row.letter} type="button" aria-pressed={letter === row.letter} className={"min-h-10 min-w-10 rounded-full px-3 text-sm " + (letter === row.letter ? "bg-gold font-medium text-ink" : "text-cream ring-1 ring-line")} onClick={() => setLetter(row.letter)}>
              {row.letter}
            </button>
          ))}
        </div>
        <PriceSeries coin={coin} holding={holding} letter={letter} />
      </div>
    );
  const owned = plan.filter((row) => (holding.variants?.[row.letter]?.qty ?? 0) > 0).length;
  const total = looseValue(coin, holding);
  return (
    <div className="mt-4">
      <p className="text-sm text-cream">
        Serie complete: {coin.country} {coin.year}: {owned} {owned === 1 ? "lettera" : "lettere"} su {plan.length}
      </p>
      <ul className="mt-2">
        {plan.map((row) => {
          const qty = holding.variants?.[row.letter]?.qty ?? 0;
          const unit = variantUnit(coin, holding, row.letter);
          const known = row.mintage != null;
          return (
            <li key={row.letter} className="mt-2 rounded-2xl bg-raised p-3 ring-1 ring-line">
              <div className="flex items-center gap-2">
                <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={() => setLetter(row.letter)}>
                  <span className="font-medium">
                    {row.letter} · {row.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {known ? formatMintage(row.mintage ?? 0) : "Tiratura per zecca non nota"}
                    {" · "}
                    {formatEUR(unit.price)} · {sourceLabel(unit.source, known)}
                  </span>
                </button>
                <button
                  type="button"
                  className="grid size-11 place-items-center rounded-full ring-1 ring-line"
                  aria-label={`Meno ${row.letter}`}
                  onClick={() => onQty(coin.id, row.letter, qty - 1)}
                >
                  −
                </button>
                <span className="w-6 text-center tabular-nums">{qty}</span>
                <button
                  type="button"
                  className="grid size-11 place-items-center rounded-full ring-1 ring-line"
                  aria-label={`Più ${row.letter}`}
                  onClick={() => onQty(coin.id, row.letter, qty + 1)}
                >
                  +
                </button>
              </div>
              <label className="mt-2 block text-xs text-muted">
                Vale secondo me, lettera {row.letter}
                <input
                  inputMode="decimal"
                  defaultValue={holding.variants?.[row.letter]?.valueOverride ?? ""}
                  key={`${row.letter}-${holding.variants?.[row.letter]?.valueOverride ?? ""}`}
                  placeholder="vuoto = quotazione o facciale"
                  onBlur={(event) => {
                    const text = event.target.value.trim().replace(",", ".");
                    if (!text) {
                      onValue(coin.id, row.letter, null);
                      return;
                    }
                    const value = Number(text);
                    if (Number.isFinite(value) && value >= 0) onValue(coin.id, row.letter, value);
                  }}
                  className="mt-1 min-h-11 w-full rounded-full bg-ink px-3 text-sm text-cream ring-1 ring-line outline-none"
                />
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-cream tabular-nums">
        Totale di questa scheda: {formatEUR(total.valued)} su {total.pieces} {total.pieces === 1 ? "pezzo" : "pezzi"}
      </p>
      {part === "rows" ? null : <PriceSeries coin={coin} holding={holding} letter={letter} />}
      {part === "rows" ? null : letter ? (
        <button type="button" className="mt-1 min-h-11 text-sm text-gold" onClick={() => setLetter(null)}>
          Storico senza lettera
        </button>
      ) : (
        <p className="mt-1 text-xs text-muted">Lo storico senza lettera non usa i prezzi delle altre zecche. Tocca una lettera per il suo.</p>
      )}
    </div>
  );
}
