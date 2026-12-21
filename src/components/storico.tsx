import { useMemo, useState } from "react";
import { ChevronLeft, Download, Search, Upload } from "lucide-react";
import { CoinThumb } from "@/components/coin-thumb";
import { Flag } from "@/components/flags";
import { formatIssued } from "@/data/facts";
import { HISTORY } from "@/data/history";
import type { Entry } from "@/data/entries";
import { formatEUR } from "@/data/values";
import { todayISO } from "@/lib/album-insights";
import { holdingOf, type CoinSet, type Holding } from "@/lib/collection";
import { coinLines, coinMove, linesToCsv, linesToImportJson, seriesLines, setLines, yearTableCsv } from "@/lib/database-export";
import { downloadText } from "@/lib/export";
import { dbCoverage, dbRows, dbStamp } from "@/lib/price-db";

type Scope = "mie" | "tutte";
type Sort = "salita" | "valore" | "anno";
type Format = "elenco" | "anni" | "app";

const chipOn = "bg-gold font-medium text-ink ring-1 ring-gold";
const chipOff = "bg-surface text-cream ring-1 ring-line";

export function Storico({
  entries,
  holdings,
  sets,
  onOpen,
  onBack,
  onImport,
}: {
  entries: Entry[];
  holdings: Record<string, Holding>;
  sets: CoinSet[];
  onOpen: (id: string) => void;
  onBack: () => void;
  onImport: () => void;
}) {
  const today = todayISO();
  const stamp = dbStamp();
  const catalog = useMemo(() => entries.filter((coin) => !coin.custom && !coin.ordinary && !coin.medal), [entries]);
  const mine = useMemo(() => entries.filter((coin) => !coin.medal && holdingOf(holdings, coin.id).qty > 0), [entries, holdings]);
  const [scope, setScope] = useState<Scope>(mine.length > 0 ? "mie" : "tutte");
  const [sort, setSort] = useState<Sort>("salita");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(40);
  const [dbScope, setDbScope] = useState<Scope>("tutte");
  const [format, setFormat] = useState<Format>("elenco");
  const [done, setDone] = useState("");

  const past = useMemo(() => ({ coins: Object.keys(HISTORY).length, rows: Object.values(HISTORY).reduce((sum, list) => sum + list.length, 0) }), []);
  const covered = useMemo(() => dbCoverage(catalog.map((coin) => coin.id)), [catalog]);
  const variants = useMemo(() => catalog.reduce((sum, coin) => sum + dbRows(coin.id).length, 0), [catalog]);

  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("it");
    const pool = (scope === "mie" ? mine : catalog).filter((coin) => !coin.ordinary && !coin.custom);
    const list = pool
      .filter((coin) => !q || `${coin.title} ${coin.country} ${coin.year}`.toLocaleLowerCase("it").includes(q))
      .map((coin) => ({ coin, move: coinMove(coin, holdings[coin.id] ?? null, today) }));
    if (sort === "valore") list.sort((a, b) => b.move.to - a.move.to);
    else if (sort === "anno") list.sort((a, b) => b.coin.year - a.coin.year || a.coin.country.localeCompare(b.coin.country, "it"));
    else list.sort((a, b) => b.move.pct - a.move.pct);
    return list;
  }, [catalog, holdings, mine, query, scope, sort, today]);

  function download() {
    const coins = dbScope === "mie" ? mine : catalog;
    const stampName = today;
    if (format === "anni") {
      downloadText(`album-euro2-anno-per-anno-${stampName}.csv`, yearTableCsv(coins, holdings, today), "text/csv;charset=utf-8");
    } else {
      const lines = coins.flatMap((coin) => coinLines(coin, holdings[coin.id] ?? null, today));
      if (dbScope === "mie") for (const set of sets) lines.push(...setLines(set));
      else if (format === "elenco") lines.push(...seriesLines());
      if (format === "app") downloadText(`album-euro2-prezzi-${stampName}.json`, linesToImportJson(lines), "application/json");
      else downloadText(`album-euro2-database-${stampName}.csv`, linesToCsv(lines), "text/csv;charset=utf-8");
    }
    setDone(`Scaricato: ${coins.length} monete.`);
  }

  return (
    <div>
      <button type="button" className="-ml-2 flex min-h-11 items-center gap-1 pr-2 text-sm text-gold" onClick={onBack}>
        <ChevronLeft className="size-5" aria-hidden="true" />
        Valore
      </button>
      <h2 className="font-display text-[26px] leading-tight">Storico prezzi</h2>
      <p className="mt-1.5 text-sm text-muted">
        {covered > 0 ? (
          <>
            Prezzo con fonte e data per <span className="tabular-nums text-cream">{covered}</span> monete su <span className="tabular-nums">{catalog.length}</span>, <span className="tabular-nums">{variants}</span> varianti. Aggiornato al {formatIssued(stamp.asOf)}, da {stamp.source}. In più <span className="tabular-nums text-cream">{past.rows}</span> prezzi veri del passato (prezzi di emissione e quotazioni datate) per <span className="tabular-nums">{past.coins}</span> monete.
          </>
        ) : (
          "Il database dei prezzi non è ancora caricato: per ora lo storico parte dal facciale e usa i prezzi che segni tu."
        )}
      </p>

      <section className="worth-slab mt-4 rounded-[22px] p-4">
        <h3 className="flex items-center gap-2.5 font-display text-[19px]">
          <Download className="size-5 text-gold" aria-hidden="true" />
          Scarica il database
        </h3>
        <p className="mt-1.5 text-sm leading-snug text-muted">Ogni moneta dall'emissione a oggi: prezzo, variante, zecca, fonte e data. Si apre con Excel.</p>
        <div className="mt-3 flex gap-1.5" role="group" aria-label="Quali monete">
          {(
            [
              ["tutte", `Tutte le ${catalog.length}`],
              ["mie", `Solo le mie (${mine.length})`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={dbScope === id} className={"min-h-10 flex-1 rounded-full px-2 text-[13.5px] whitespace-nowrap tabular-nums " + (dbScope === id ? chipOn : chipOff)} onClick={() => setDbScope(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-1.5" role="group" aria-label="Formato">
          {(
            [
              ["elenco", "Elenco prezzi"],
              ["anni", "Anno per anno"],
              ["app", "File per l'app"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={format === id} className={"min-h-10 flex-auto rounded-full px-2 text-[13.5px] whitespace-nowrap " + (format === id ? chipOn : chipOff)} onClick={() => setFormat(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] leading-snug text-muted">
          {format === "elenco"
            ? "CSV: una riga per ogni prezzo, comprese coincard, fondo specchio e zecche."
            : format === "anni"
              ? "CSV: una riga per moneta e una colonna per anno. Gli anni senza un prezzo vero restano vuoti."
              : "JSON da ricaricare con «Importa» su un altro telefono."}
        </p>
        <div className="mt-3 flex gap-2">
          <button type="button" className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-gold text-[15px] font-semibold text-ink" onClick={download}>
            <Download className="size-[18px]" aria-hidden="true" />
            Scarica
          </button>
          <button type="button" className="flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] text-gold ring-1 ring-gold" onClick={onImport}>
            <Upload className="size-[18px]" aria-hidden="true" />
            Importa
          </button>
        </div>
        {done ? (
          <p className="mt-2 text-[13px] text-cream" role="status">
            {done}
          </p>
        ) : null}
      </section>

      <div className="mt-5 flex gap-0.5 rounded-[13px] bg-ink p-[3px] ring-1 ring-line" role="group" aria-label="Quali monete vedere">
        {(
          [
            ["mie", `Le mie · ${mine.filter((coin) => !coin.ordinary && !coin.custom).length}`],
            ["tutte", `Catalogo · ${catalog.length}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={scope === id}
            className={"min-h-10 flex-1 rounded-[10px] text-sm tabular-nums " + (scope === id ? "bg-[#16264f] font-semibold text-gold" : "text-muted")}
            onClick={() => {
              setScope(id);
              setShown(40);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="relative mt-2.5 block">
        <span className="sr-only">Cerca nello storico</span>
        <Search className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Titolo, paese, anno" className="min-h-11 w-full rounded-full bg-surface pr-4 pl-10 text-[15px] text-cream ring-1 ring-line outline-none placeholder:text-muted focus:ring-gold" />
      </label>
      <div className="mt-2.5 flex gap-1.5" role="group" aria-label="Ordine">
        {(
          [
            ["salita", "Più salite"],
            ["valore", "Più care"],
            ["anno", "Per anno"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sort === id} className={"min-h-10 flex-1 rounded-full px-2 text-[13.5px] " + (sort === id ? chipOn : chipOff)} onClick={() => setSort(id)}>
            {label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{scope === "mie" && !query ? "Non hai ancora commemorative in album. Guarda il catalogo." : "Niente con queste parole."}</p>
      ) : (
        <ul className="mt-2">
          {rows.slice(0, shown).map(({ coin, move }) => (
            <li key={coin.id}>
              <button type="button" className="flex min-h-16 w-full items-center gap-3 border-b border-line/60 py-2 text-left" onClick={() => onOpen(coin.id)}>
                <CoinThumb id={coin.id} code={coin.code} owned={holdingOf(holdings, coin.id).qty > 0} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{coin.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted">
                    <Flag code={coin.code} className="h-3 w-4 shrink-0" />
                    <span className="truncate tabular-nums">
                      {coin.country} · {coin.year} · da {formatEUR(move.from)}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-semibold tabular-nums text-gold">{formatEUR(move.to)}</span>
                  <span className={"block text-xs tabular-nums " + (!move.real ? "text-muted-2" : move.pct > 0.5 ? "text-[#7fd6a0]" : move.pct < -0.5 ? "text-[#f0a0a0]" : "text-muted")}>
                    {!move.real ? "stima" : `${move.pct > 0 ? "+" : ""}${Math.round(move.pct).toLocaleString("it-IT")}%`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {rows.length > shown ? (
        <button type="button" className="mt-3 min-h-11 w-full rounded-full text-sm text-gold ring-1 ring-line" onClick={() => setShown(shown + 60)}>
          Mostra altre {Math.min(60, rows.length - shown)}
        </button>
      ) : null}
    </div>
  );
}
