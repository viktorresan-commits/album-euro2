import { useEffect, useRef, useState, type PointerEvent } from "react";
import { COINS } from "@/data/coins";
import { MINTAGE } from "@/data/mintages";
import { catalogValue, formatEUR, marketQuote } from "@/data/values";
import { compressFile, dropShot, loadShot, readableCopy, saveShot, type Shot } from "@/lib/photos";
import { countCoinsInPhoto, cropCoins, matchPhoto, narrowCoins, nearestSheets, type CircleMatch } from "@/lib/recognize";
import { commonIssueContents } from "@/lib/set-match";

const TITLES = new Map(COINS.map((coin) => [coin.id, `${coin.country} ${coin.year} — ${coin.title}`]));
const LABEL = COINS.map((coin) => ({ id: coin.id, country: coin.country, year: coin.year, title: coin.title }));

/** I fogli delle emissioni comuni: anno, titolo e quante tasche hanno (la Germania ne occupa cinque). */
const SHEETS = [...new Set(COINS.filter((coin) => coin.series === "comune").map((coin) => coin.year))]
  .sort((a, b) => a - b)
  .map((year) => ({
    year,
    title: COINS.find((coin) => coin.year === year && coin.series === "comune")?.title ?? "",
    coins: commonIssueContents(COINS, year).length,
  }));

type Manual = { cx: number; cy: number; r: number };

type Props = {
  slot: string;
  mode: "album" | "scheda" | "cofanetto";
  expectId?: string;
  country?: string;
  year?: number | null;
  onCoin?: (id: string) => void;
  /** Cofanetti: la foto va al riconoscimento automatico. Se c'è, il cerchio della moneta si cerca solo con «Ritaglia». */
  onPhoto?: (dataUrl: string) => void;
  /** Cofanetti: la foto è un foglio intero di un'emissione comune e l'utente ha scelto quale. */
  onSheet?: (year: number, title: string, coins: number) => void;
  /** Cofanetti: miniature ritagliate dalla foto, per i pezzi che il catalogo non ha. */
  onThumbs?: (thumbs: string[]) => void;
  /** Cofanetti: foto appena scelta, in copia leggibile e in copia piccola, per il riconoscimento automatico. */
  onShot?: (big: string, small: string) => void;
};

function worthLabel(id: string): string {
  const market = marketQuote(id);
  if (market) return `quotazione ${formatEUR(market.price)}`;
  const coin = COINS.find((item) => item.id === id);
  const mintage = MINTAGE[id];
  if (!coin || mintage == null) return "valore non noto";
  const stima = catalogValue({
    id,
    code: coin.code,
    year: coin.year,
    face: 2,
    mintage,
    custom: false,
    medal: false,
    ordinary: false,
  });
  return `stima ${formatEUR(stima)}`;
}

function Choices({ ids, onPick }: { ids: { id: string }[]; onPick: (id: string) => void }) {
  return (
    <ul className="mt-2">
      {ids.map((row) => (
        <li key={row.id}>
          <button type="button" className="flex min-h-11 w-full items-center gap-3 py-1 text-left" onClick={() => onPick(row.id)}>
            <img src={`/coins/sm/${row.id}.webp`} alt="" className="size-12 shrink-0 rounded-full bg-ink object-cover" />
            <span className="min-w-0">
              <span className="block text-sm text-gold">{TITLES.get(row.id) ?? row.id}</span>
              <span className="block text-xs text-cream tabular-nums">{worthLabel(row.id)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PhotoMatch({ slot, mode, expectId, country, year, onCoin, onPhoto, onSheet, onThumbs, onShot }: Props) {
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<CircleMatch | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<number | null>(null);
  const [sheetDone, setSheetDone] = useState("");
  const [thumbs, setThumbs] = useState<{ src: string; on: boolean }[] | null>(null);
  const [thumbNote, setThumbNote] = useState("");

  async function findThumbs(crop: Manual | null) {
    if (!shot) return;
    setThumbNote("");
    try {
      const found = await cropCoins(shot.dataUrl, crop);
      setThumbs(found.map((src) => ({ src, on: true })));
      if (found.length === 0) setThumbNote("Non trovo tondi in questa foto. Tocca Ritaglia, metti il cerchio sulla moneta e poi «Miniatura da qui».");
      if (crop) setCropping(false);
    } catch {
      setThumbNote("Non riesco a leggere la foto su questo dispositivo.");
    }
  }
  const [cropping, setCropping] = useState(false);
  const [manual, setManual] = useState<Manual>({ cx: 0.5, cy: 0.62, r: 0.16 });
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const token = useRef(0);

  const pool = mode === "cofanetto" ? narrowCoins(LABEL, country ?? "", year ?? null) : [];

  useEffect(() => {
    let live = true;
    loadShot(slot)
      .then((row) => {
        if (!live || !row) return;
        setShot(row);
        setNote(row.note);
      })
      .catch(() => {
        if (live) setError("La foto non si apre su questo dispositivo.");
      });
    return () => {
      live = false;
    };
  }, [slot]);

  async function run(file: File | undefined, crop: Manual | null) {
    if (file && !file.type.startsWith("image/")) {
      setError("Serve una foto.");
      return;
    }
    if (file && file.size > 12_000_000) {
      setError("Foto troppo grande.");
      return;
    }
    const mine = ++token.current;
    setBusy(true);
    setError("");
    setFailed(false);
    setResult(null);
    setSheet(null);
    setSheetDone("");
    setThumbs(null);
    setThumbNote("");
    try {
      let dataUrl = shot?.dataUrl ?? "";
      if (file) {
        // La foto della scheda diventa il dritto della moneta 3D: si tiene più grande delle altre.
        dataUrl = mode === "scheda" ? await compressFile(file, 1280, 0.82) : await compressFile(file);
        const next = { dataUrl, note, at: new Date().toISOString().slice(0, 10) };
        await saveShot(slot, next);
        if (mine !== token.current) return;
        setShot(next);
        if (onShot) {
          const copy = dataUrl;
          void readableCopy(file)
            .catch(() => copy)
            .then((big) => onShot(big, copy));
        }
        if (onPhoto) {
          const big = await readableCopy(file).catch(() => dataUrl);
          if (mine !== token.current) return;
          onPhoto(big);
          return;
        }
      }
      if (!dataUrl) return;
      if (onSheet && !crop) {
        const many = await countCoinsInPhoto(dataUrl).catch(() => 0);
        if (mine !== token.current) return;
        if (many >= 8) {
          setSheet(many);
          return;
        }
      }
      const found = await Promise.race([
        matchPhoto(dataUrl, LABEL, {
          country: mode === "cofanetto" && country?.trim() ? country : undefined,
          year: mode === "cofanetto" && country?.trim() ? year : null,
          manual: crop,
        }),
        new Promise<CircleMatch>((resolve) => setTimeout(() => resolve({ top: [], circle: false, timedOut: true }), 10000)),
      ]);
      if (mine !== token.current) return;
      setResult(found);
      setFailed(Boolean(found.timedOut) || !found.circle || found.top.length === 0);
    } catch {
      if (mine === token.current) setFailed(true);
    } finally {
      if (mine === token.current) setBusy(false);
    }
  }

  async function saveNote(value: string) {
    setNote(value);
    if (!shot) return;
    const next = { ...shot, note: value };
    setShot(next);
    await saveShot(slot, next);
  }

  function place(event: PointerEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const cx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const cy = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    setManual((prev) => ({ ...prev, cx, cy }));
  }

  const showPick = failed || (result != null && !result.circle);
  const picked = result?.circle ? result.top : [];

  return (
    <section className="mt-3 rounded-2xl bg-raised p-3 ring-1 ring-line">
      <h3 className="text-[11px] tracking-[0.16em] text-gold uppercase">
        {mode === "cofanetto" ? "Foto del cofanetto" : mode === "scheda" ? "La tua foto" : "Riconosci da foto"}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {mode === "scheda"
          ? "La foto resta su questo dispositivo. L'app non certifica un errore di conio."
          : onPhoto
            ? "Fotografa il fronte, con le scritte leggibili. Riconosco la confezione e cerco i prezzi da solo. Per riconoscerla la foto viene inviata al servizio online."
            : mode === "cofanetto"
              ? "Una moneta sola: cerco il cerchio e ti mostro i candidati. Un foglio intero di una serie comune: conto le monete e ti chiedo quale serie è."
              : "Cerco il cerchio della moneta e ti mostro i candidati. La scelta è tua: non ne aggiungo una da solo."}
      </p>
      {shot && !cropping ? <img src={shot.dataUrl} alt="Foto tua" className="mt-2 h-28 w-full rounded-xl object-contain bg-ink" /> : null}
      {shot && cropping ? (
        <div className="mt-2">
          <button type="button" className="relative block w-full" onPointerDown={place} aria-label="Sposta il cerchio sulla moneta">
            <img src={shot.dataUrl} alt="" className="max-h-72 w-full rounded-xl object-contain bg-ink" />
            <span
              className="pointer-events-none absolute rounded-full border-2 border-gold"
              style={{
                left: `${manual.cx * 100}%`,
                top: `${manual.cy * 100}%`,
                width: `${manual.r * 70}%`,
                aspectRatio: "1",
                transform: "translate(-50%, -50%)",
              }}
            />
          </button>
          {onThumbs ? (
            <button type="button" className="mt-2 min-h-11 w-full rounded-full text-sm text-gold ring-1 ring-gold/50" disabled={busy} onClick={() => void findThumbs(manual)}>
              Miniatura da qui, per un pezzo fuori catalogo
            </button>
          ) : null}
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button type="button" className="min-h-11 rounded-full text-sm ring-1 ring-line" onClick={() => setManual((prev) => ({ ...prev, r: Math.max(0.08, prev.r - 0.03) }))}>
              Più stretto
            </button>
            <button type="button" className="min-h-11 rounded-full text-sm ring-1 ring-line" onClick={() => setManual((prev) => ({ ...prev, r: Math.min(0.42, prev.r + 0.03) }))}>
              Più largo
            </button>
            <button type="button" className="min-h-11 rounded-full bg-gold text-sm font-medium text-ink" disabled={busy} onClick={() => void run(undefined, manual)}>
              Usa ritaglio
            </button>
          </div>
        </div>
      ) : null}
      <div className="mt-2 grid grid-cols-3 gap-2">
        <button type="button" className="min-h-11 rounded-full bg-gold text-sm font-medium text-ink" disabled={busy} onClick={() => camera.current?.click()}>
          {busy && !onPhoto ? "Cerco…" : "Scatta"}
        </button>
        <button type="button" className="min-h-11 rounded-full text-sm ring-1 ring-line" disabled={busy} onClick={() => library.current?.click()}>
          Carica
        </button>
        <button type="button" className="min-h-11 rounded-full text-sm ring-1 ring-line" disabled={!shot || busy} onClick={() => setCropping((value) => !value)}>
          Ritaglia
        </button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => void run(event.target.files?.[0], null)} />
        <input ref={library} type="file" accept="image/*" className="hidden" onChange={(event) => void run(event.target.files?.[0], null)} />
      </div>
      {mode === "scheda" ? (
        <label className="mt-2 block text-xs text-muted">
          Cosa vedi
          <textarea
            value={note}
            onChange={(event) => void saveNote(event.target.value)}
            rows={2}
            placeholder="Differenza rispetto al catalogo, se ne vedi una"
            className="mt-1 w-full rounded-xl bg-ink px-3 py-2 text-sm text-cream outline-none ring-1 ring-line"
          />
        </label>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[#ff9a8a]">{error}</p> : null}
      {busy && !onPhoto ? <p className="mt-2 text-sm text-cream">Cerco il cerchio della moneta, su questo telefono.</p> : null}
      {result && !result.circle && !result.timedOut ? <p className="mt-2 text-sm text-cream">Non vedo il cerchio della moneta.</p> : null}
      {sheet != null && onSheet && !sheetDone ? (
        <div className="mt-2" data-sheet={sheet}>
          <p className="text-sm text-cream">
            Vedo circa {sheet} monete: è un foglio intero, non una moneta sola. Quale serie è? Le metto tutte nel cofanetto.
          </p>
          <ul className="mt-2 grid gap-2">
            {nearestSheets(sheet, SHEETS).map((row) => (
              <li key={row.year}>
                <button
                  type="button"
                  className="min-h-11 w-full rounded-2xl px-3 py-2 text-left text-sm text-cream ring-1 ring-line"
                  onClick={() => {
                    onSheet(row.year, row.title, row.coins);
                    setSheetDone(`Ho messo le ${row.coins} monete della serie ${row.year}. Controlla l'elenco: togli quelle che non hai.`);
                  }}
                >
                  {row.year} — {row.title}
                  <span className="block text-xs text-muted">{row.coins} monete</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Il conteggio può sbagliare di due o tre monete e non leggo le monete una per una: la serie la scegli tu. Per una moneta sola usa Ritaglia.</p>
        </div>
      ) : null}
      {sheetDone ? <p className="mt-2 text-sm text-cream" role="status">{sheetDone}</p> : null}
      {showPick ? <p className="mt-2 text-sm text-cream">Non l'ho riconosciuta: scegli tu</p> : null}
      {shot && onThumbs && !cropping ? (
        <div className="mt-3 rounded-2xl bg-ink/40 p-3 ring-1 ring-line" data-thumbs={thumbs ? thumbs.length : "idle"}>
          <p className="text-sm text-cream">Medaglie, lire, argento: quello che il catalogo non ha</p>
          <p className="mt-1 text-xs text-muted">Ritaglio le monete dalla foto e le metto nel cofanetto come pezzi liberi, con la miniatura. Che moneta è lo scrivi tu: non la riconosco.</p>
          {thumbs && thumbs.length > 0 ? (
            <>
              <ul className="mt-2 grid grid-cols-4 gap-2">
                {thumbs.map((thumb, index) => (
                  <li key={index}>
                    <button
                      type="button"
                      aria-pressed={thumb.on}
                      aria-label={`Miniatura ${index + 1}, ${thumb.on ? "scelta" : "scartata"}`}
                      className={"relative block w-full rounded-full " + (thumb.on ? "ring-2 ring-gold" : "opacity-35 ring-1 ring-line")}
                      onClick={() => setThumbs((prev) => (prev ? prev.map((row, at) => (at === index ? { ...row, on: !row.on } : row)) : prev))}
                    >
                      <img src={thumb.src} alt="" className="aspect-square w-full rounded-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">Tocca una miniatura per scartarla.</p>
              <button
                type="button"
                className="mt-2 min-h-11 w-full rounded-full bg-gold text-sm font-medium text-ink disabled:opacity-40"
                disabled={!thumbs.some((row) => row.on)}
                onClick={() => {
                  const chosen = thumbs.filter((row) => row.on).map((row) => row.src);
                  onThumbs(chosen);
                  setThumbs(null);
                  setThumbNote(chosen.length === 1 ? "Aggiunto un pezzo libero con la miniatura: scrivi sotto che cos'è." : `Aggiunti ${chosen.length} pezzi liberi con la miniatura: scrivi sotto che cosa sono.`);
                }}
              >
                Aggiungi {thumbs.filter((row) => row.on).length} {thumbs.filter((row) => row.on).length === 1 ? "pezzo" : "pezzi"} al cofanetto
              </button>
            </>
          ) : (
            <button type="button" className="mt-2 min-h-11 w-full rounded-full text-sm text-gold ring-1 ring-gold/50" disabled={busy} onClick={() => void findThumbs(null)}>
              Trova le monete nella foto
            </button>
          )}
          {thumbNote ? <p className="mt-2 text-sm text-cream" role="status">{thumbNote}</p> : null}
        </div>
      ) : null}
      {picked.length > 0 && onCoin ? (
        <div className="mt-2">
          <p className="text-sm text-cream">Ho ritagliato la moneta. Scegli tu: il numero entra nel cofanetto.</p>
          <Choices ids={picked} onPick={onCoin} />
          <p className="text-xs text-muted">Se c'è scritto stima, non è una quotazione di mercato. Il prezzo dell'intero cofanetto, se non lo hai messo tu, resta non noto.</p>
          {mode === "scheda" && expectId && picked[0]?.id === expectId ? (
            <p className="text-xs text-muted">Il primo candidato è questa scheda.</p>
          ) : null}
        </div>
      ) : null}
      {showPick && pool.length > 0 && onCoin ? <Choices ids={pool} onPick={onCoin} /> : null}
      {shot && onPhoto && !cropping ? (
        <button type="button" className="mt-2 min-h-11 w-full rounded-full text-sm ring-1 ring-line" disabled={busy} onClick={() => onPhoto(shot.dataUrl)}>
          Riconosci di nuovo da questa foto
        </button>
      ) : null}
      {shot ? (
        <button
          type="button"
          className="mt-2 min-h-11 text-sm text-muted"
          onClick={() => {
            token.current += 1;
            setShot(null);
            setResult(null);
            setSheet(null);
            setSheetDone("");
            setFailed(false);
            setBusy(false);
            setCropping(false);
            void dropShot(slot);
          }}
        >
          Togli foto
        </button>
      ) : null}
    </section>
  );
}
