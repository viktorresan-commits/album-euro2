import assert from "node:assert/strict";
import test from "node:test";
import { COINS } from "../data/coins.ts";
import { QUOTE_REVIEW } from "../data/issue-prices.ts";
import { MARKET } from "../data/quotes.ts";
import { holdingOf } from "./collection.ts";
import { albumQuoteCoverage, applyHistoricalRows, gapIsLong, historyMove, parseHistoricalImport, seriesPoints, setSeriesPoints } from "./price-history.ts";

const empty = holdingOf({}, "mc-2007-1");

test("Grace Kelly parte dal 2007 e dal prezzo vero di emissione, non dal facciale", () => {
  const points = seriesPoints({ id: "mc-2007-1", year: 2007, face: 2 }, empty, null);
  assert.equal(points[0].date, "2007-07-12");
  // Uscita solo in confezione a 110 €: una fonte lo dice, quindi lo storico non parte da 2 €.
  assert.equal(points[0].price, 110);
  assert.equal(points[0].source, "azurphilatelie.com");
  assert.equal(points.some((point) => point.date === "2019-07-15" && point.price === 1400), true);
  assert.equal(points.at(-1)?.price, 3217.45);
  const move = historyMove(points);
  assert.ok(move);
  assert.equal(move?.up, true);
  assert.ok((move?.pct ?? 0) > 2000);
});

test("lo storico della lettera F non compare sulla A", () => {
  const holding = holdingOf(
    {
      "de-2008-1": {
        ...empty,
        qty: 2,
        variants: {
          A: { ...empty, qty: 1, history: [{ date: "2016-01-01", price: 4, source: "A", note: "", mint: "A", grade: null }] },
          F: { ...empty, qty: 1, history: [{ date: "2016-01-01", price: 9, source: "F", note: "", mint: "F", grade: null }] },
        },
      },
    },
    "de-2008-1",
  );
  const a = seriesPoints({ id: "de-2008-1", year: 2008, face: 2 }, holding, "A");
  const f = seriesPoints({ id: "de-2008-1", year: 2008, face: 2 }, holding, "F");
  assert.equal(a.some((point) => point.price === 9), false);
  assert.equal(f.some((point) => point.price === 9), true);
  assert.equal(a.some((point) => point.price === 4), true);
});

test("le quotazioni contano le monete in album, non il catalogo", () => {
  const coins = [{ id: "mc-2007-1" }, { id: "it-2004-1" }];
  const none = albumQuoteCoverage(coins, {});
  assert.equal(none.owned, 0);
  assert.equal(none.quoted, 0);
  assert.equal(none.latest, "");
  const owned = albumQuoteCoverage(coins, {
    "mc-2007-1": { ...empty, qty: 1 },
    "it-2004-1": { ...empty, qty: 1 },
  });
  assert.equal(owned.owned, 2);
  // Dal 20 dicembre 2026 il database dei valori di catalogo copre tutte le commemorative: anche l'Italia 2004 ha un prezzo con fonte e data.
  assert.equal(owned.quoted, 2);
  assert.equal(owned.latest, "2026-12-20");
});

test("un cofanetto non inventa un secondo prezzo", () => {
  const points = setSeriesPoints({ paid: 30, boughtAt: "2016-06-01" });
  assert.equal(points.length, 1);
  assert.equal(points[0].price, 30);
  assert.equal(points[0].source, "pagato");
  assert.equal(setSeriesPoints({ paid: 30, boughtAt: "ieri" }).length, 0);
  const found = setSeriesPoints({
    paid: 30,
    boughtAt: "2016-06-01",
    history: [
      { date: "2026-12-20", price: 41, source: "eBay" },
      { date: "2026-11-02", price: 38, source: "euro-coins.tv" },
      { date: "brutta", price: 9, source: "x" },
    ],
  });
  assert.deepEqual(found.map((row) => [row.date, row.price, row.source]), [
    ["2016-06-01", 30, "pagato"],
    ["2026-11-02", 38, "euro-coins.tv"],
    ["2026-12-20", 41, "eBay"],
  ]);
  assert.equal(setSeriesPoints({ paid: null, boughtAt: "2016-06-01" }).length, 0);
});

test("importa tre righe buone e ne scarta una", () => {
  const known = new Set(["de-2008-1", "mc-2007-1"]);
  const parsed = parseHistoricalImport(
    JSON.stringify({
      app: "album-euro2",
      tipo: "prezzi-storici",
      prezzi: [
        { id: "de-2008-1", zecca: "F", data: "2015-06-01", prezzo: 9, conservazione: "fdc", fonte: "listino", nota: "" },
        { id: "de-2008-1", zecca: "A", data: "2015-06-01", prezzo: 4, fonte: "listino" },
        { id: "mc-2007-1", data: "2010-01-01", prezzo: 100, fonte: "asta" },
        { id: "inesistente", data: "2010-01-01", prezzo: 3, fonte: "x" },
      ],
    }),
    known,
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.rejected.length, 1);
  const next = applyHistoricalRows({}, parsed.rows);
  const a = seriesPoints({ id: "de-2008-1", year: 2008, face: 2 }, holdingOf(next, "de-2008-1"), "A");
  assert.equal(a.some((point) => point.price === 9), false);
  assert.equal(a.some((point) => point.price === 4), true);
});

test("un buco più lungo di due anni è tratteggiato", () => {
  assert.equal(gapIsLong("2008-01-01", "2011-01-01"), true);
  assert.equal(gapIsLong("2008-01-01", "2009-06-01"), false);
});

test("ogni quotazione salvata ha id, prezzo, data e fonte", () => {
  const ids = new Set(COINS.map((coin) => coin.id));
  for (const [key, quote] of Object.entries(MARKET)) {
    const id = key.split("@")[0];
    assert.equal(ids.has(id), true, key);
    assert.ok(quote.price > 0);
    assert.match(quote.asOf, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(quote.source.length > 0);
  }
  assert.equal(QUOTE_REVIEW.length, 0);
});

test("un file di un'altra app non entra nei prezzi", () => {
  const parsed = parseHistoricalImport(JSON.stringify({ app: "altro", tipo: "prezzi-storici", prezzi: [] }), new Set());
  assert.equal(parsed.ok, false);
});
