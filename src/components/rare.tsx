import { useMemo, useState } from "react";
import { Bell, BellOff, ChevronLeft, Search } from "lucide-react";
import { CoinThumb } from "@/components/coin-thumb";
import { FACTS, formatIssued } from "@/data/facts";
import type { Entry } from "@/data/entries";
import { formatMintage, RARITY_NAME, rarityOf } from "@/data/rarity";
import { formatEUR, quotedUnit } from "@/data/values";
import { holdingOf, useCollection, type Holding } from "@/lib/collection";
import { dbProof, dbRows, VARIANT_LABEL } from "@/lib/price-db";

type Tier = 5 | 4;
type Own = "tutte" | "mancano" | "ho" | "seguo";
type Sort = "tiratura" | "prezzo";

const chipOn = "bg-gold font-medium text-ink ring-1 ring-gold";
const chipOff = "bg-surface text-cream ring-1 ring-line";

/** Perché questa moneta è rara, solo con quello che il catalogo sa davvero. */
function whyRare(coin: Entry, rank: number, sameCountry: number): string[] {
  const out: string[] = [];
  if (coin.mintage) out.push(`${formatMintage(coin.mintage)} pezzi: è la ${rank}ª tiratura più bassa del catalogo.`);
  if (sameCountry > 1) out.push(`${coin.country} ha ${sameCountry} monete tra le rare: le sue emissioni sono sempre piccole.`);
  const rows = dbRows(coin.id);
  const loose = rows.some((row) => row.v === "std" || row.v.length === 1);
  if (rows.length > 0 && !loose) {
    const kinds = [...new Set(rows.filter((row) => row.v !== "set" && row.v !== "errore").map((row) => (VARIANT_LABEL[row.v] ?? row.v).toLocaleLowerCase("it")))];
    out.push(`Non è uscita sciolta in rotolino: si trova solo come ${kinds.join(" o ")}.`);
  }
  const issued = FACTS[coin.id]?.issued;
  if (issued) out.push(`Emessa il ${formatIssued(issued)}.`);
  return out;
}

export function Rare({
  entries,
  holdings,
  onOpen,
  onCompare,
  onBack,
}: {
  entries: Entry[];
  holdings: Record<string, Holding>;
  onOpen: (id: string) => void;
  onCompare: (id: string) => void;
  onBack: () => void;
}) {
  const watch = useCollection((s) => s.watch ?? []);
  const toggleWatch = useCollection((s) => s.toggleWatch);
  const [tier, setTier] = useState<Tier>(5);
  const [own, setOwn] = useState<Own>("tutte");
  const [sort, setSort] = useState<Sort>("tiratura");
  const [openId, setOpenId] = useState<string | null>(null);
  const [shown, setShown] = useState(30);

  const ranked = useMemo(() => {
    const pool = entries.filter((coin) => !coin.custom && !coin.ordinary && !coin.medal && coin.mintage && coin.mintage > 0);
    return [...pool].sort((a, b) => (a.mintage ?? 0) - (b.mintage ?? 0) || a.year - b.year);
  }, [entries]);
  const rankOf = useMemo(() => new Map(ranked.map((coin, index) => [coin.id, index + 1])), [ranked]);
  const tiers = useMemo(() => {
    const of = (n: Tier) => ranked.filter((coin) => rarityOf(coin.mintage) === n);
    return { 5: of(5), 4: of(4) };
  }, [ranked]);
  const list = tiers[tier];
  const countryCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const coin of [...tiers[5], ...tiers[4]]) map.set(coin.code, (map.get(coin.code) ?? 0) + 1);
    return map;
  }, [tiers]);
  const priceOf = (coin: Entry) => {
    const holding = holdingOf(holdings, coin.id);
    return quotedUnit(coin, holding, holding.grade);
  };
  const ownedCount = list.filter((coin) => holdingOf(holdings, coin.id).qty > 0).length;
  const missingCost = list.filter((coin) => holdingOf(holdings, coin.id).qty < 1).reduce((sum, coin) => sum + priceOf(coin).price, 0);
  const rows = useMemo(() => {
    const filtered = list.filter((coin) => {
      const has = holdingOf(holdings, coin.id).qty > 0;
      if (own === "mancano") return !has;
      if (own === "ho") return has;
      if (own === "seguo") return watch.includes(coin.id);
      return true;
    });
    if (sort === "prezzo") return [...filtered].sort((a, b) => priceOf(b).price - priceOf(a).price);
    return filtered;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- priceOf legge solo holdings
  }, [holdings, list, own, sort, watch]);

  return (
    <div>
      <button type="button" className="-ml-2 flex min-h-11 items-center gap-1 pr-2 text-sm text-gold" onClick={onBack}>
        <ChevronLeft className="size-5" aria-hidden="true" />
        Esplora
      </button>
      <h2 className="font-display text-[26px] leading-tight">Le più rare</h2>

      <div className="mt-3 flex gap-0.5 rounded-[13px] bg-ink p-[3px] ring-1 ring-line" role="group" aria-label="Fascia di rarità">
        {([5, 4] as const).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={tier === n}
            className={"min-h-10 flex-1 rounded-[10px] text-sm tabular-nums " + (tier === n ? "bg-[#16264f] font-semibold text-gold" : "text-muted")}
            onClick={() => {
              setTier(n);
              setShown(30);
              setOpenId(null);
            }}
          >
            {"★".repeat(n)} {RARITY_NAME[n]} · {tiers[n].length}
          </button>
        ))}
      </div>

      <div className="worth-slab mt-3 flex items-center gap-3.5 rounded-[18px] p-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">{tier === 5 ? "Meno di 50.000 pezzi" : "Da 50.000 a 150.000 pezzi"}</p>
          <p className="font-display text-[22px] leading-tight tabular-nums text-gold">
            {ownedCount} di {list.length} in album
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#24376b]">
            <div className="h-1.5 rounded-full bg-gold" style={{ width: `${list.length ? Math.round((ownedCount / list.length) * 100) : 0}%` }} />
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-muted">Per averle tutte</p>
          <p className="text-[15px] font-semibold tabular-nums">{missingCost > 0 ? formatEUR(missingCost) : "fatto"}</p>
        </div>
      </div>

      <div className="mt-3 flex gap-1.5" role="group" aria-label="Quali vedere">
        {(
          [
            ["tutte", "Tutte"],
            ["mancano", "Mi mancano"],
            ["ho", "Le ho"],
            ["seguo", `Seguo ${watch.length || ""}`.trim()],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={own === id} className={"min-h-10 flex-auto rounded-full px-2 text-[13.5px] whitespace-nowrap tabular-nums " + (own === id ? chipOn : chipOff)} onClick={() => setOwn(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-[13px] text-muted">
        <span>Ordina per</span>
        <span className="flex gap-1.5" role="group" aria-label="Ordine">
          {(
            [
              ["tiratura", "Tiratura"],
              ["prezzo", "Prezzo"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={sort === id} className={"min-h-10 rounded-full px-3.5 text-[13.5px] " + (sort === id ? chipOn : chipOff)} onClick={() => setSort(id)}>
              {label}
            </button>
          ))}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{own === "seguo" ? "Non segui ancora nessuna moneta. Aprine una e tocca «Segui»." : own === "ho" ? "Non ne hai ancora in questa fascia." : "Nessuna moneta qui."}</p>
      ) : (
        <ul className="mt-1">
          {rows.slice(0, shown).map((coin, index) => {
            const holding = holdingOf(holdings, coin.id);
            const has = holding.qty > 0;
            const quote = priceOf(coin);
            const open = openId === coin.id;
            const follows = watch.includes(coin.id);
            const proof = dbProof(coin.id);
            return (
              <li key={coin.id} className="border-b border-line/60">
                <button type="button" aria-expanded={open} className="flex min-h-[76px] w-full items-center gap-2.5 py-2 text-left" onClick={() => setOpenId(open ? null : coin.id)}>
                  <span className="w-6 shrink-0 text-center font-display text-lg tabular-nums text-gold">{sort === "tiratura" && own === "tutte" ? index + 1 : (rankOf.get(coin.id) ?? "")}</span>
                  <CoinThumb id={coin.id} code={coin.code} owned={has} className="size-[52px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{coin.title}</span>
                    <span className="block truncate text-[13px] tabular-nums text-muted">
                      {coin.country} {coin.year} · {formatMintage(coin.mintage ?? 0)} pezzi
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      <span className={"rounded-md px-1.5 py-px text-xs " + (has ? "bg-gold font-semibold text-ink" : "text-muted ring-1 ring-[#3a4d80]")}>{has ? "Ce l'hai" : "Ti manca"}</span>
                      {follows ? <Bell className="size-3.5 text-gold" aria-label="La segui" /> : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[15px] font-semibold tabular-nums text-gold">{formatEUR(quote.price)}</span>
                    <span className="block text-xs text-muted">{quote.kind === "stima" ? "stima" : quote.kind === "vista" ? "vista da te" : "catalogo"}</span>
                  </span>
                </button>
                {open ? (
                  <div className="mb-3 ml-8 rounded-2xl bg-surface p-3 ring-1 ring-line">
                    <p className="text-[12px] tracking-[0.12em] text-gold uppercase">Perché è rara</p>
                    <ul className="mt-1.5 space-y-1 text-[13px] leading-snug text-cream">
                      {whyRare(coin, rankOf.get(coin.id) ?? 0, countryCount.get(coin.code) ?? 0).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    {proof && quote.price !== proof.p ? <p className="mt-2 text-[13px] tabular-nums text-muted">In fondo specchio: {formatEUR(proof.p)}.</p> : null}
                    <div className="mt-3 flex gap-2">
                      <button type="button" className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-gold text-sm font-semibold text-ink" onClick={() => onCompare(coin.id)}>
                        <Search className="size-4" aria-hidden="true" />
                        Confronta prezzi
                      </button>
                      <button type="button" aria-pressed={follows} className="flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm text-gold ring-1 ring-gold" onClick={() => toggleWatch(coin.id)}>
                        {follows ? <BellOff className="size-4" aria-hidden="true" /> : <Bell className="size-4" aria-hidden="true" />}
                        {follows ? "Non seguire" : "Segui"}
                      </button>
                    </div>
                    <button type="button" className="mt-1 min-h-11 w-full text-sm text-gold" onClick={() => onOpen(coin.id)}>
                      Apri la scheda
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > shown ? (
        <button type="button" className="mt-3 min-h-11 w-full rounded-full text-sm text-gold ring-1 ring-line" onClick={() => setShown(shown + 40)}>
          Mostra altre {Math.min(40, rows.length - shown)}
        </button>
      ) : null}
    </div>
  );
}
