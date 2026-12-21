/** Impronta locale: 64 bit di luce e 16 toni. Non esce dal dispositivo. */
export type Print = { bits: Uint8Array; gray: Uint8Array };

export type Verdict = "sicura" | "incerta" | "non riconosciuta";

export type MatchResult = {
  top: { id: string; distance: number }[];
  verdict: Verdict;
  /** Da dove arriva il nome. */
  via: "testo" | "immagine" | "niente";
};

export type LabelCoin = { id: string; country: string; year: number; title: string };

const STOP = new Set([
  "della",
  "delle",
  "degli",
  "dell",
  "anno",
  "anni",
  "morte",
  "nascita",
  "anniversario",
  "commemorativa",
  "moneta",
  "euro",
  "con",
  "dal",
  "dalla",
  "nel",
  "nella",
  "sul",
  "sulla",
  "per",
  "una",
  "uno",
]);

export function fold(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Il testo letto sulla foto, confrontato con i titoli del catalogo. Nessun prezzo inventato. */
export function rankLabel(text: string, coins: readonly LabelCoin[]): MatchResult {
  const blob = ` ${fold(text)} `;
  if (blob.trim().length < 8) return { top: [], verdict: "non riconosciuta", via: "niente" };
  const tokens = coins.map((coin) =>
    [...new Set(fold(`${coin.title} ${coin.country}`).split(" ").filter((token) => token.length >= 5 && !STOP.has(token)))],
  );
  const df = new Map<string, number>();
  for (const row of tokens) for (const token of row) df.set(token, (df.get(token) ?? 0) + 1);
  const scored = coins.map((coin, index) => {
    let score = 0;
    if (blob.includes(` ${coin.year} `) || blob.includes(String(coin.year))) score += 2;
    const country = fold(coin.country);
    if (country.length > 3 && blob.includes(country)) score += 2;
    for (const token of tokens[index]) {
      if (!blob.includes(token)) continue;
      const n = df.get(token) ?? 1;
      score += n === 1 ? 4 : n <= 3 ? 2 : 1;
    }
    return { id: coin.id, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const second = scored[1];
  if (!best || best.score < 8) return { top: [], verdict: "non riconosciuta", via: "niente" };
  const gap = best.score - (second?.score ?? 0);
  return {
    top: scored.slice(0, 3).filter((row) => row.score >= 6).map((row) => ({ id: row.id, distance: 1 - Math.min(row.score, 14) / 14 })),
    verdict: gap >= 3 ? "sicura" : "incerta",
    via: "testo",
  };
}

export function printFromRGBA(data: Uint8ClampedArray, width: number, height: number): Print {
  const cells: number[] = [];
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const x0 = Math.floor((x * width) / 8);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / 8));
      const y0 = Math.floor((y * height) / 8);
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / 8));
      let sum = 0;
      let n = 0;
      for (let py = y0; py < y1; py += 1) {
        for (let px = x0; px < x1; px += 1) {
          const i = (py * width + px) * 4;
          sum += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          n += 1;
        }
      }
      cells.push(n ? sum / n : 0);
    }
  }
  const sorted = [...cells].sort((a, b) => a - b);
  const mid = sorted[32] ?? 0;
  const bits = new Uint8Array(64);
  const gray = new Uint8Array(16);
  for (let i = 0; i < 64; i += 1) bits[i] = cells[i] > mid ? 1 : 0;
  let g = 0;
  for (let y = 0; y < 8; y += 2) {
    for (let x = 0; x < 8; x += 2) {
      gray[g] = Math.max(0, Math.min(255, Math.round(cells[y * 8 + x])));
      g += 1;
    }
  }
  return { bits, gray };
}

/** 0 identiche, 1 lontanissime. */
export function printDistance(a: Print, b: Print): number {
  let ham = 0;
  for (let i = 0; i < 64; i += 1) if (a.bits[i] !== b.bits[i]) ham += 1;
  let tone = 0;
  for (let i = 0; i < 16; i += 1) tone += Math.abs(a.gray[i] - b.gray[i]);
  return (ham / 64) * 0.65 + (tone / 16 / 255) * 0.35;
}

export function narrowCoins(coins: readonly LabelCoin[], country: string, year: number | null): LabelCoin[] {
  const name = fold(country);
  if (!name || year == null || !Number.isFinite(year)) return [];
  return coins.filter((coin) => coin.year === year && fold(coin.country) === name);
}

export type Circle = { cx: number; cy: number; r: number };

function lum(r: number, g: number, b: number): number {
  return r * 0.299 + g * 0.587 + b * 0.114;
}

function isRed(r: number, g: number, b: number): boolean {
  return r > 110 && r > g * 1.35 && r > b * 1.35 && g < 150;
}

function isCoinish(r: number, g: number, b: number): boolean {
  const y = lum(r, g, b);
  return y < 175 && !isRed(r, g, b) && !(r > 190 && g > 190 && b > 190);
}

function isSilver(r: number, g: number, b: number): boolean {
  const y = lum(r, g, b);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max ? (max - min) / max : 0;
  return y > 60 && y < 215 && sat < 0.35;
}

function sampleAt(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
): [number, number, number] | null {
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

function ringFraction(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  pred: (r: number, g: number, b: number) => boolean,
): number {
  let n = 0;
  let hit = 0;
  for (let i = 0; i < 28; i += 1) {
    const a = (Math.PI * 2 * i) / 28;
    const pixel = sampleAt(data, width, height, Math.round(cx + Math.cos(a) * radius), Math.round(cy + Math.sin(a) * radius));
    if (!pixel) continue;
    n += 1;
    if (pred(pixel[0], pixel[1], pixel[2])) hit += 1;
  }
  return n >= 16 ? hit / n : 0;
}

function ringLum(data: Uint8ClampedArray, width: number, height: number, cx: number, cy: number, radius: number): number {
  let n = 0;
  let sum = 0;
  for (let i = 0; i < 28; i += 1) {
    const a = (Math.PI * 2 * i) / 28;
    const pixel = sampleAt(data, width, height, Math.round(cx + Math.cos(a) * radius), Math.round(cy + Math.sin(a) * radius));
    if (!pixel) continue;
    n += 1;
    sum += lum(pixel[0], pixel[1], pixel[2]);
  }
  return n >= 16 ? sum / n : 0;
}

/** Cerca il cerchio della moneta. Null se nella foto non c'è. */
export function findCoinCircle(data: Uint8ClampedArray, width: number, height: number): Circle | null {
  let best = 0;
  let found: Circle | null = null;
  const limit = Math.min(width, height) * 0.46;
  const minR = Math.max(10, Math.round(Math.min(width, height) * 0.09));
  for (let r = minR; r <= limit; r += 3) {
    for (let cy = r; cy < height - r; cy += 4) {
      for (let cx = r; cx < width - r; cx += 4) {
        const red = ringFraction(data, width, height, cx, cy, r * 1.16, isRed) * ringFraction(data, width, height, cx, cy, r * 0.42, isCoinish);
        const silver = ringFraction(data, width, height, cx, cy, r * 0.86, isSilver);
        const contrast = Math.min(1, Math.abs(ringLum(data, width, height, cx, cy, r * 0.4) - ringLum(data, width, height, cx, cy, r * 0.86)) / 70);
        const loose = silver * contrast;
        const score = Math.max(red, loose);
        if (score > best) {
          best = score;
          found = { cx, cy, r };
        }
      }
    }
  }
  if (!found || best < 0.55) return null;
  return found;
}

export function pickTop(rows: { id: string; distance: number }[], count = 3): { id: string; distance: number }[] {
  return [...rows].sort((a, b) => a.distance - b.distance).slice(0, count);
}

type StoredPrint = { id: string; b: string; g: number[] };

let printsPromise: Promise<Map<string, Print>> | null = null;

function decodePrint(row: StoredPrint): Print {
  const bits = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) bits[i] = row.b.charCodeAt(i) === 49 ? 1 : 0;
  return { bits, gray: Uint8Array.from(row.g) };
}

function catalogPrints(): Promise<Map<string, Print>> {
  if (!printsPromise) {
    const pending = fetch("/coins/prints.json")
      .then((response) => {
        if (!response.ok) throw new Error("prints");
        return response.json() as Promise<StoredPrint[]>;
      })
      .then((rows) => new Map(rows.map((row) => [row.id, decodePrint(row)])));
    printsPromise = pending;
    pending.catch(() => {
      printsPromise = null;
    });
  }
  return printsPromise;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => reject(new Error("tempo")), 8000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error(src));
    };
    img.src = src;
  });
}

function sample(img: CanvasImageSource, width: number, height: number, sx: number, sy: number, sw: number, sh: number): Print {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 32, 32);
  return printFromRGBA(ctx.getImageData(0, 0, 32, 32).data, 32, 32);
}

function raster(img: CanvasImageSource, width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(img, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, width: w, height: h };
}

/**
 * Quante monete si vedono in una foto: serve a capire che è un foglio d'album e non una moneta sola.
 * Conta le macchie tonde più chiare dello sfondo e non troppo colorate (le bandierine sono sature e rettangolari).
 * È una stima: su un foglio da venti può dire 18 o 21, quindi chi la usa propone e non decide.
 */
export function countCoinBlobs(data: Uint8ClampedArray, width: number, height: number): number {
  const total = width * height;
  if (total === 0) return 0;
  const lum = new Uint8Array(total);
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i += 1) {
    const value = Math.round((data[i * 4] * 3 + data[i * 4 + 1] * 6 + data[i * 4 + 2]) / 10);
    lum[i] = value;
    hist[value] += 1;
  }
  let acc = 0;
  let median = 0;
  for (let value = 0; value < 256; value += 1) {
    acc += hist[value];
    if (acc >= total / 2) {
      median = value;
      break;
    }
  }
  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    const red = data[i * 4];
    const green = data[i * 4 + 1];
    const blue = data[i * 4 + 2];
    const sat = Math.max(red, green, blue) - Math.min(red, green, blue);
    if (lum[i] > median + 28 && red >= blue - 6 && sat < 110) mask[i] = 1;
  }
  const widths: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < total; start += 1) {
    if (mask[start] !== 1) continue;
    mask[start] = 2;
    stack.push(start);
    let count = 0;
    let x0 = width;
    let x1 = 0;
    let y0 = height;
    let y1 = 0;
    while (stack.length > 0) {
      const at = stack.pop() as number;
      const x = at % width;
      const y = (at - x) / width;
      count += 1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && mask[at - 1] === 1) { mask[at - 1] = 2; stack.push(at - 1); }
      if (x < width - 1 && mask[at + 1] === 1) { mask[at + 1] = 2; stack.push(at + 1); }
      if (y > 0 && mask[at - width] === 1) { mask[at - width] = 2; stack.push(at - width); }
      if (y < height - 1 && mask[at + width] === 1) { mask[at + width] = 2; stack.push(at + width); }
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const fill = count / (w * h);
    if (count >= 12 && w / h >= 0.7 && w / h <= 1.4 && fill >= 0.5 && fill <= 0.95) widths.push(w);
  }
  if (widths.length === 0) return 0;
  const typical = [...widths].sort((a, b) => a - b)[Math.floor(widths.length / 2)];
  return widths.filter((w) => w >= 0.6 * typical && w <= 1.6 * typical).length;
}

/** I fogli possibili, dal più vicino al numero contato. Sotto le otto monete non è un foglio. */
export function nearestSheets<T extends { coins: number }>(count: number, sheets: readonly T[]): T[] {
  if (count < 8) return [];
  return [...sheets].sort((a, b) => Math.abs(a.coins - count) - Math.abs(b.coins - count));
}

export async function countCoinsInPhoto(dataUrl: string): Promise<number> {
  const img = await loadImage(dataUrl);
  // Il conteggio cambia di una o due monete con la grandezza: prendo quello di mezzo su tre grandezze.
  const counts = [160, 200, 240].map((edge) => {
    const small = raster(img, img.naturalWidth || img.width, img.naturalHeight || img.height, edge);
    return countCoinBlobs(small.data, small.width, small.height);
  });
  return counts.sort((a, b) => a - b)[1];
}

export type PhotoQuery = {
  country?: string;
  year?: number | null;
  /** Ritaglio a mano, in frazione della foto. */
  manual?: { cx: number; cy: number; r: number } | null;
};

export type CircleMatch = {
  top: { id: string; distance: number }[];
  circle: boolean;
  timedOut?: boolean;
};

/** Ritaglia il cerchio e lo confronta solo con le monete indicate. Nessuna scelta automatica. */
export async function matchPhoto(dataUrl: string, coins: readonly LabelCoin[], query: PhotoQuery = {}): Promise<CircleMatch> {
  const named = query.country?.trim() ? narrowCoins(coins, query.country, query.year ?? null) : coins;
  const limited = named.length > 0 ? named : coins;
  const img = await loadImage(dataUrl);
  const fullW = img.naturalWidth || img.width;
  const fullH = img.naturalHeight || img.height;
  const small = raster(img, fullW, fullH, 180);
  const circle = query.manual
    ? {
        cx: query.manual.cx * small.width,
        cy: query.manual.cy * small.height,
        r: Math.max(8, query.manual.r * Math.min(small.width, small.height)),
      }
    : findCoinCircle(small.data, small.width, small.height);
  if (!circle || limited.length === 0) return { top: [], circle: false };
  const sx = ((circle.cx - circle.r) / small.width) * fullW;
  const sy = ((circle.cy - circle.r) / small.height) * fullH;
  const sw = ((circle.r * 2) / small.width) * fullW;
  const sh = ((circle.r * 2) / small.height) * fullH;
  const mine = sample(img, fullW, fullH, sx, sy, sw, sh);
  const catalog = await catalogPrints();
  const ranks: { id: string; distance: number }[] = [];
  for (const coin of limited) {
    const print = catalog.get(coin.id);
    if (!print) continue;
    ranks.push({ id: coin.id, distance: printDistance(mine, print) });
  }
  return { top: pickTop(ranks, 3), circle: true };
}
