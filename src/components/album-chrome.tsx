import { Close as DialogClose, Content as DialogContent, Description as DialogDescription, Overlay as DialogOverlay, Portal as DialogPortal, Root as Dialog, Title as DialogTitle } from "@radix-ui/react-dialog";
import { ArrowLeftRight, Camera, ChevronRight, Compass, Download, LayoutGrid, List, MoreHorizontal, Package, PenLine, Plus, RefreshCw, Search, SlidersHorizontal, TrendingUp, X } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { COIN_YEARS } from "@/data/coins";
import { Flag } from "@/components/flags";
import { useBackClose } from "@/lib/back-stack";

export type AlbumScope = "commemorative" | "ordinarie" | "cofanetti";
export type AlbumSort = "anno" | "paese" | "valore" | "rarita";
export type MainView = "album" | "esplora" | "valore" | "scambi";

const chipOn = "bg-gold font-medium text-ink ring-1 ring-gold";
const chipOff = "bg-surface text-cream ring-1 ring-line";

/** Come salgono i pannelli dal basso: una molla corta, senza rimbalzo. */
export const SHEET_SPRING = { type: "spring", stiffness: 340, damping: 34, mass: 0.9 } as const;

/** Pannello che sale dal basso: titolo, chiusura, contenuto che scorre, piede fisso. */
export function BottomSheet({
  title,
  description,
  onClose,
  action,
  footer,
  tall,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  action?: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
  children: ReactNode;
}) {
  useBackClose(onClose);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPortal>
        <DialogOverlay className="sheet-veil fixed inset-0 z-40" />
        <DialogContent asChild>
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          transition={SHEET_SPRING}
          className={
            "sheet-body fixed inset-x-0 bottom-0 z-50 mx-auto flex w-full max-w-lg flex-col rounded-t-3xl outline-none " +
            (tall ? "h-[92dvh]" : "max-h-[88dvh]")
          }
        >
          <span className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#3a4d80]" aria-hidden="true" />
          <div className="flex shrink-0 items-center justify-between gap-2 pt-1 pr-2 pl-5">
            <DialogTitle className="font-display text-[22px] leading-tight">{title}</DialogTitle>
            <span className="flex items-center">
              {action}
              <DialogClose className="grid size-11 place-items-center rounded-full text-cream" aria-label="Chiudi">
                <X className="size-5" aria-hidden="true" />
              </DialogClose>
            </span>
          </div>
          <DialogDescription className={description ? "shrink-0 px-5 text-sm text-muted" : "sr-only"}>
            {description ?? title}
          </DialogDescription>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-5">{children}</div>
          {footer ? <div className="shrink-0 border-t border-line px-5 pt-3 pb-5">{footer}</div> : null}
        </motion.div>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

export function ProgressRing({ share }: { share: number }) {
  const r = 15;
  const len = 2 * Math.PI * r;
  const part = Math.max(0, Math.min(share, 1));
  return (
    <span className="relative grid size-10 shrink-0 place-items-center" aria-hidden="true">
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full">
        <circle cx="18" cy="18" r={r} fill="none" stroke="#24376b" strokeWidth="3.5" />
        {part > 0 ? (
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            stroke="#00e5ff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${Math.max(part * len, 2).toFixed(1)} ${len.toFixed(1)}`}
            transform="rotate(-90 18 18)"
          />
        ) : null}
      </svg>
      <span className="text-[11px] font-semibold tabular-nums text-cyan">{Math.round(part * 100)}%</span>
    </span>
  );
}

/** Intestazione su una riga: quante ne hai, quanto valgono, menu. */
export function AppHeader({
  owned,
  total,
  valueLine,
  onValue,
  onMore,
}: {
  owned: number;
  total: number;
  valueLine: string;
  onValue: () => void;
  onMore: () => void;
}) {
  const headRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const put = () => document.documentElement.style.setProperty("--head-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Gli importi in oro, il resto del sottotitolo in grigio.
  const parts = valueLine.split(/(\d[\d.,]*\s?€)/);
  return (
    <header ref={headRef} className="app-head sticky top-0 z-20">
      <div className="mx-auto flex max-w-3xl items-center gap-3 py-2 pr-1 pl-4">
        <h1 className="sr-only">Album €2</h1>
        <ProgressRing share={total > 0 ? owned / total : 0} />
        <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={onValue} aria-label="Apri il valore dell'album">
          <span className="block truncate font-display text-lg leading-tight tabular-nums">
            {owned} di {total} in album
          </span>
          <span className="block truncate text-[13px] tabular-nums text-muted">{parts.map((part, i) => (i % 2 ? <b key={i} className="font-semibold text-gold">{part}</b> : part))}</span>
        </button>
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-cream" aria-label="Altro: esporta, backup, prezzi" onClick={onMore}>
          <MoreHorizontal className="size-6" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

/** Icona dell'album: il libro con la moneta, dal disegno Sapphire Vault. */
function AlbumIcon({ className, strokeWidth = 1.8 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

const NAV: { id: MainView; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: "album", label: "Album", icon: AlbumIcon },
  { id: "esplora", label: "Esplora", icon: Compass },
  { id: "valore", label: "Valore", icon: TrendingUp },
  { id: "scambi", label: "Scambi", icon: ArrowLeftRight },
];

/** Barra in basso: quattro sezioni e il + al centro. */
export function BottomNav({ active, onGo, onPlus }: { active: MainView | null; onGo: (view: MainView) => void; onPlus: () => void }) {
  const item = (entry: (typeof NAV)[number]) => {
    const Icon = entry.icon;
    const on = active === entry.id;
    return (
      <button
        key={entry.id}
        type="button"
        className={"relative flex min-h-[68px] flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold tracking-wide " + (on ? "nav-on text-cyan" : "text-[#8ea4c8]")}
        aria-current={on ? "page" : undefined}
        onClick={() => onGo(entry.id)}
      >
        {on ? <motion.span layoutId="nav-glow" className="nav-glow absolute inset-x-1.5 inset-y-1.5 rounded-[18px]" transition={{ type: "spring", stiffness: 420, damping: 34 }} aria-hidden="true" /> : null}
        <Icon className="relative size-[22px]" strokeWidth={1.8} aria-hidden="true" />
        <span className="relative">{entry.label}</span>
      </button>
    );
  };
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(16px,env(safe-area-inset-bottom))]" aria-label="Sezioni">
      <div className="app-nav pointer-events-auto mx-auto grid h-[68px] max-w-md grid-cols-5 items-center rounded-[28px] px-2">
        {item(NAV[0])}
        {item(NAV[1])}
        <span className="grid place-items-center">
          <button
            type="button"
            className="plus-coin -mt-9 grid size-14 place-items-center rounded-full"
            aria-label="Aggiungi"
            onClick={onPlus}
          >
            <Plus className="size-[26px]" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </span>
        {item(NAV[2])}
        {item(NAV[3])}
      </div>
    </nav>
  );
}

/** Commemorative, ordinarie e cofanetti nello stesso posto. */
export function AlbumSegments({
  scope,
  setScope,
  counts,
}: {
  scope: AlbumScope;
  setScope: (scope: AlbumScope) => void;
  counts: Record<AlbumScope, number>;
}) {
  const rows: [AlbumScope, string][] = [
    ["commemorative", "Commemorative"],
    ["ordinarie", "Ordinarie"],
    ["cofanetti", "Cofanetti"],
  ];
  return (
    <div className="seg-tabs flex" role="group" aria-label="Tipo di moneta">
      {rows.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={scope === id} className="seg-tab min-h-11 flex-auto px-1 text-[13.5px] whitespace-nowrap tabular-nums" onClick={() => setScope(id)}>
          {label} · {counts[id]}
        </button>
      ))}
    </div>
  );
}

export type QuickCounts = { tutte: number; album: number; mancanti: number; doppioni: number };

/** Una sola barra: cerca, filtri, vista, e i quattro stati più usati. */
export function AlbumToolbar({
  scope,
  query,
  setQuery,
  bucket,
  setBucket,
  counts,
  activeFilters,
  onFilters,
  layout,
  setLayout,
  tags,
}: {
  scope: AlbumScope;
  query: string;
  setQuery: (value: string) => void;
  bucket: string;
  setBucket: (value: string) => void;
  counts: QuickCounts;
  activeFilters: number;
  onFilters: () => void;
  layout: "elenco" | "vetrina";
  setLayout: (value: "elenco" | "vetrina") => void;
  tags: { label: string; onRemove: () => void }[];
}) {
  const quick: [string, string, number | null][] = [
    ["tutte", "Tutte", null],
    ["album", "Mie", counts.album],
    ["mancanti", "Mancanti", counts.mancanti],
    ["doppioni", "Doppioni", counts.doppioni],
  ];
  return (
    <div className="mt-2.5">
      <div className="flex gap-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Cerca moneta, paese o anno</span>
          <Search className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted" aria-hidden="true" />
          <input
            id="album-cerca"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Titolo, paese, anno"
            className="search-glass min-h-11 w-full rounded-xl bg-surface pr-9 pl-10 text-[15px] text-cream ring-1 ring-line outline-none placeholder:text-muted focus:ring-gold"
          />
          {query ? (
            <button type="button" className="absolute top-0 right-0 grid size-11 place-items-center text-muted" aria-label="Cancella la ricerca" onClick={() => setQuery("")}>
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </label>
        <button type="button" className="search-glass relative grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-cream ring-1 ring-line" aria-label={activeFilters > 0 ? `Filtri, ${activeFilters} attivi` : "Filtri"} onClick={onFilters}>
          <SlidersHorizontal className="size-5" aria-hidden="true" />
          {activeFilters > 0 ? (
            <span className="absolute -top-1 -right-1 grid size-[18px] place-items-center rounded-full bg-gold text-[11px] font-semibold text-ink">{activeFilters}</span>
          ) : null}
        </button>
        {scope === "commemorative" ? (
          <button
            type="button"
            className="search-glass grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-cream ring-1 ring-line"
            aria-label={layout === "vetrina" ? "Passa a elenco" : "Passa a vetrina"}
            onClick={() => setLayout(layout === "vetrina" ? "elenco" : "vetrina")}
          >
            {layout === "vetrina" ? <List className="size-5" aria-hidden="true" /> : <LayoutGrid className="size-5" aria-hidden="true" />}
          </button>
        ) : null}
      </div>
      {scope === "commemorative" ? (
        <div className="mt-2.5 flex gap-2 overflow-x-auto" role="group" aria-label="Stato">
          {quick.map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              aria-pressed={bucket === id}
              className="quick-pill min-h-9 rounded-full px-3 text-[13.5px] whitespace-nowrap tabular-nums"
              onClick={() => setBucket(id)}
            >
              {label}
              {count != null ? <span className="opacity-70"> {count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {tags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <button key={tag.label} type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#16264f] pr-2.5 pl-3 text-[13px] text-gold ring-1 ring-line" onClick={tag.onRemove} aria-label={`Togli il filtro ${tag.label}`}>
              {tag.label}
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="mt-5 first:mt-0">
      <legend className="text-[12px] tracking-[0.12em] text-gold uppercase">{label}</legend>
      <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} className={"inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap " + (on ? chipOn : chipOff)} onClick={onClick}>
      {children}
    </button>
  );
}

/** Tutti i filtri in un solo pannello. Si applicano subito: il bottone in fondo dice quante monete restano. */
export function FilterSheet({
  scope,
  bucket,
  setBucket,
  country,
  setCountry,
  countries,
  year,
  setYear,
  sort,
  setSort,
  onlyCommon,
  setOnlyCommon,
  shown,
  onReset,
  onClose,
}: {
  scope: AlbumScope;
  bucket: string;
  setBucket: (value: string) => void;
  country: string;
  setCountry: (value: string) => void;
  countries: { country: string; code: string }[];
  year: number | "tutti" | "prima";
  setYear: (value: number | "tutti" | "prima") => void;
  sort: AlbumSort;
  setSort: (value: AlbumSort) => void;
  onlyCommon: boolean;
  setOnlyCommon: (value: boolean) => void;
  shown: number;
  onReset: () => void;
  onClose: () => void;
}) {
  const commemorative = scope === "commemorative";
  const years = commemorative ? [...COIN_YEARS].sort((a, b) => b - a) : [...new Set([...COIN_YEARS, 1999, 2000, 2001, 2002, 2003])].sort((a, b) => b - a);
  return (
    <BottomSheet
      title="Filtri"
      onClose={onClose}
      action={
        <button type="button" className="min-h-11 px-3 text-sm text-gold" onClick={onReset}>
          Azzera
        </button>
      }
      footer={
        <button type="button" className="min-h-[50px] w-full rounded-full bg-gold text-base font-semibold text-ink" onClick={onClose}>
          {commemorative ? `Mostra ${shown} monet${shown === 1 ? "a" : "e"}` : "Applica"}
        </button>
      }
    >
      {commemorative ? (
        <Group label="Stato">
          {(
            [
              ["tutte", "Tutte"],
              ["album", "In album"],
              ["mancanti", "Mancanti"],
              ["doppioni", "Doppioni"],
              ["scambio", "In scambio"],
              ["zecca", "Mi manca una zecca"],
            ] as const
          ).map(([id, label]) => (
            <Chip key={id} on={bucket === id} onClick={() => setBucket(id)}>
              {label}
            </Chip>
          ))}
        </Group>
      ) : null}
      <Group label="Paese">
        <Chip on={country === "tutti"} onClick={() => setCountry("tutti")}>
          Tutti
        </Chip>
        {countries.map((item) => (
          <Chip key={item.code + item.country} on={country === item.country} onClick={() => setCountry(country === item.country ? "tutti" : item.country)}>
            <Flag code={item.code} className="h-3.5 w-5" />
            {item.country}
          </Chip>
        ))}
      </Group>
      <Group label="Anno">
        <Chip on={year === "tutti"} onClick={() => setYear("tutti")}>
          Tutti
        </Chip>
        {years.map((y) => (
          <Chip key={y} on={year === y} onClick={() => setYear(year === y ? "tutti" : y)}>
            <span className="tabular-nums">{y}</span>
          </Chip>
        ))}
        {commemorative ? (
          <Chip on={year === "prima"} onClick={() => setYear(year === "prima" ? "tutti" : "prima")}>
            Prima del 2004
          </Chip>
        ) : null}
      </Group>
      {commemorative ? (
        <>
          <Group label="Ordina per">
            {(
              [
                ["anno", "Anno"],
                ["paese", "Paese"],
                ["valore", "Valore"],
                ["rarita", "Rarità"],
              ] as const
            ).map(([id, label]) => (
              <Chip key={id} on={sort === id} onClick={() => setSort(id)}>
                {label}
              </Chip>
            ))}
          </Group>
          <label className="mt-5 flex min-h-11 items-center justify-between gap-3">
            <span className="text-[15px]">Solo emissioni comuni</span>
            <span className="relative h-7 w-12 shrink-0">
              <input type="checkbox" className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0" checked={onlyCommon} aria-label="Solo emissioni comuni" onChange={(event) => setOnlyCommon(event.target.checked)} />
              <span className="pointer-events-none absolute inset-0 rounded-full bg-[#24376b] peer-checked:bg-gold" />
              <span className="pointer-events-none absolute top-[3px] left-[3px] size-[22px] rounded-full bg-cream peer-checked:left-[23px] peer-checked:bg-ink" />
            </span>
          </label>
        </>
      ) : null}
    </BottomSheet>
  );
}

function ActionRow({
  icon: Icon,
  title,
  text,
  primary,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  text: string;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="flex min-h-[68px] w-full items-center gap-3.5 rounded-[18px] bg-[#16264f] px-3 py-2.5 text-left ring-1 ring-line" onClick={onClick}>
      <span className={"grid size-[46px] shrink-0 place-items-center rounded-full " + (primary ? "bg-gold text-ink" : "bg-ink text-gold")}>
        <Icon className="size-[22px]" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium">{title}</span>
        <span className="block text-[13px] text-muted">{text}</span>
      </span>
      <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden="true" />
    </button>
  );
}

/** Il + al centro: tutti i modi di aggiungere. */
export function PlusSheet({
  onPhoto,
  onSearch,
  onSet,
  onCustom,
  onClose,
}: {
  onPhoto: () => void;
  onSearch: () => void;
  onSet: () => void;
  onCustom: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title="Aggiungi" onClose={onClose}>
      <div className="flex flex-col gap-2.5">
        <ActionRow icon={Camera} title="Riconosci da foto" text="Scatta o carica: ti propongo i candidati" primary onClick={onPhoto} />
        <ActionRow icon={Search} title="Cerca nel catalogo" text="Titolo, paese o anno, poi tocca +" onClick={onSearch} />
        <ActionRow icon={Package} title="Nuovo cofanetto" text="Divisionale, folder, coincard" onClick={onSet} />
        <ActionRow icon={PenLine} title="Moneta fuori catalogo" text="Medaglie, prove, pezzi che non trovo" onClick={onCustom} />
      </div>
    </BottomSheet>
  );
}

/** Il menu ⋯: quello che non serve tutti i giorni. */
export function MoreSheet({
  release,
  priceLine,
  onExport,
  onPrices,
  onHistory,
  onClose,
}: {
  release: string;
  priceLine: string;
  onExport: () => void;
  onPrices: () => void;
  onHistory: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet title="Altro" onClose={onClose}>
      <div className="flex flex-col gap-2.5">
        <ActionRow icon={Download} title="Esporta e backup" text="Elenco, salvataggio, ripristino, foto offline" onClick={onExport} />
        <ActionRow icon={RefreshCw} title="Aggiorna i prezzi" text={priceLine} onClick={onPrices} />
        <ActionRow icon={TrendingUp} title="Storico e database" text="Prezzi anno per anno, da scaricare" onClick={onHistory} />
      </div>
      <p className="mt-5 text-center text-xs text-muted-2">{release}</p>
    </BottomSheet>
  );
}
