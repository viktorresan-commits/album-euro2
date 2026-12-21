import assert from "node:assert/strict";
import test from "node:test";
import { COINS } from "../data/coins.ts";
import { countCoinBlobs, findCircles, findCoinCircle, narrowCoins, nearestSheets, pickTop, printDistance, printFromRGBA, rankLabel } from "./recognize.ts";

function solid(width: number, height: number, rgb: [number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }
  return data;
}

function disk(data: Uint8ClampedArray, width: number, height: number, cx: number, cy: number, radius: number, rgb: [number, number, number]) {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius) continue;
      const i = (y * width + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
    }
  }
}

test("due immagini uguali hanno distanza zero", () => {
  const pixels = solid(8, 8, [20, 40, 200]);
  pixels[0] = 250;
  const a = printFromRGBA(pixels, 8, 8);
  const b = printFromRGBA(pixels, 8, 8);
  assert.equal(printDistance(a, b), 0);
});

const label = COINS.map((coin) => ({ id: coin.id, country: coin.country, year: coin.year, title: coin.title }));

test("la scritta del cofanetto Vaticano 2024 indica Tommaso d'Aquino", () => {
  const text =
    "Stato della Citta del Vaticano Zecca. Moneta commemorativa anno 2024. 750 anniversario della morte di San Tommaso D'Aquino. Valore nominale 2 euro.";
  const found = rankLabel(text, label);
  assert.equal(found.verdict, "sicura");
  assert.equal(found.top[0]?.id, "va-2024-2");
});

test("Vaticano 2024 sono due monete, non tutto il catalogo", () => {
  const rows = narrowCoins(label, "Città del Vaticano", 2024).map((coin) => coin.id).sort();
  assert.deepEqual(rows, ["va-2024-1", "va-2024-2"]);
  assert.equal(narrowCoins(label, "", 2024).length, 0);
});

test("una coincard ha un cerchio scuro sul rosso", () => {
  const data = solid(80, 130, [176, 28, 36]);
  disk(data, 80, 130, 40, 96, 16, [48, 46, 40]);
  const circle = findCoinCircle(data, 80, 130);
  assert.ok(circle);
  assert.ok(Math.abs(circle.cx - 40) < 10);
  assert.ok(Math.abs(circle.cy - 96) < 10);
});

test("una moneta sciolta ha l'anello chiaro", () => {
  const data = solid(100, 100, [232, 230, 226]);
  disk(data, 100, 100, 58, 46, 26, [168, 168, 172]);
  disk(data, 100, 100, 58, 46, 15, [132, 102, 42]);
  const circle = findCoinCircle(data, 100, 100);
  assert.ok(circle);
  assert.ok(Math.abs(circle.cx - 58) < 10);
  assert.ok(Math.abs(circle.cy - 46) < 10);
});

test("una foto storta tiene il cerchio", () => {
  const data = solid(110, 90, [170, 32, 40]);
  disk(data, 110, 90, 70, 40, 18, [36, 34, 32]);
  const circle = findCoinCircle(data, 110, 90);
  assert.ok(circle);
  assert.ok(Math.abs(circle.cx - 70) < 10);
});

test("senza monete non trova un cerchio", () => {
  const data = solid(90, 90, [244, 242, 236]);
  for (let x = 8; x < 70; x += 1) {
    const i = (20 * 90 + x) * 4;
    data[i] = 20;
    data[i + 1] = 20;
    data[i + 2] = 20;
  }
  assert.equal(findCoinCircle(data, 90, 90), null);
});

test("i tre candidati restano anche se la somiglianza è bassa", () => {
  const top = pickTop(
    [
      { id: "a", distance: 0.72 },
      { id: "b", distance: 0.41 },
      { id: "c", distance: 0.9 },
      { id: "d", distance: 0.55 },
    ],
    3,
  );
  assert.deepEqual(top.map((row) => row.id), ["b", "d", "a"]);
});

function sheetImage(cols: number, rows: number): { data: Uint8ClampedArray; width: number; height: number } {
  const width = 160;
  const height = 180;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) data.set([40, 70, 140, 255], i * 4);
  const dx = width / cols;
  const dy = height / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cx = dx * (c + 0.5);
      const cy = dy * (r + 0.65);
      // bandierina satura sopra la tasca: non deve contare
      for (let y = Math.round(cy - 18); y < cy - 12; y += 1) for (let x = Math.round(cx - 6); x < cx + 6; x += 1) data.set([230, 30, 30, 255], (y * width + x) * 4);
      for (let y = Math.round(cy - 8); y <= cy + 8; y += 1) {
        for (let x = Math.round(cx - 8); x <= cx + 8; x += 1) {
          if ((x - cx) ** 2 + (y - cy) ** 2 <= 49) data.set([190, 170, 110, 255], (y * width + x) * 4);
        }
      }
    }
  }
  return { data, width, height };
}

test("countCoinBlobs conta le monete di un foglio e ignora le bandierine", () => {
  const page = sheetImage(5, 4);
  assert.equal(countCoinBlobs(page.data, page.width, page.height), 20);
});

test("countCoinBlobs: una moneta sola non è un foglio", () => {
  const page = sheetImage(1, 1);
  assert.equal(countCoinBlobs(page.data, page.width, page.height), 1);
  assert.deepEqual(nearestSheets(1, [{ coins: 20 }]), []);
});

test("nearestSheets mette prima il foglio più vicino al conteggio", () => {
  const sheets = [{ year: 2007, coins: 17 }, { year: 2009, coins: 20 }, { year: 2015, coins: 23 }];
  assert.equal(nearestSheets(19, sheets)[0].year, 2009);
  assert.equal(nearestSheets(24, sheets)[0].year, 2015);
});

function discImage(width: number, height: number, discs: [number, number, number][], bg: [number, number, number], fg: [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = discs.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
      data.set([...(inside ? fg : bg), 255], (y * width + x) * 4);
    }
  }
  return data;
}

test("findCircles trova una moneta chiara su fondo chiaro e una scura su fondo scuro", () => {
  const pale = findCircles(discImage(160, 240, [[80, 130, 48]], [235, 235, 230], [170, 172, 176]), 160, 240);
  assert.equal(pale.length, 1);
  assert.ok(Math.abs(pale[0].cx - 80) <= 3 && Math.abs(pale[0].cy - 130) <= 3 && Math.abs(pale[0].r - 48) <= 3);
  const dark = findCircles(discImage(160, 240, [[70, 100, 40]], [20, 30, 80], [150, 120, 50]), 160, 240);
  assert.equal(dark.length, 1);
});

test("findCircles: un foglio dà un cerchio per moneta, senza doppioni", () => {
  const discs: [number, number, number][] = [];
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 3; col += 1) discs.push([30 + col * 50, 40 + row * 60, 20]);
  const found = findCircles(discImage(160, 200, discs, [225, 225, 220], [120, 122, 128]), 160, 200);
  assert.equal(found.length, 9);
});

test("findCircles: nessun tondo, nessun risultato", () => {
  assert.equal(findCircles(discImage(120, 120, [], [200, 200, 200], [0, 0, 0]), 120, 120).length, 0);
});
