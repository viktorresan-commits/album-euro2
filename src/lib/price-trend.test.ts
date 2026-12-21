import assert from "node:assert/strict";
import test from "node:test";
import { COINS } from "../data/coins.ts";
import { HISTORY } from "../data/history.ts";
import { ISSUE } from "../data/issue-prices.ts";
import { holdingOf } from "./collection.ts";
import { coinLines, coinMove, linesToImportJson, yearTableCsv } from "./database-export.ts";
import { dbRows } from "./price-db.ts";
import { seriesPoints, variantSeries } from "./price-history.ts";
import { addYears, estimateBetween, forecastOf, niceCeil, TREND_MAX_RATE, yearsBetween, yearTicks } from "./price-trend.ts";

const p = (date: string, price: number, source = "fonte") => ({ date, price, source });

test("la stima fra due prezzi veri cresce della stessa percentuale ogni anno e tocca i due estremi", () => {
  const a = p("2010-01-01", 10);
  const b = p("2020-01-01", 40);
  assert.equal(estimateBetween(a, b, a.date), 10);
  assert.equal(estimateBetween(a, b, b.date), 40);
  const mid = estimateBetween(a, b, addYears(a.date, yearsBetween(a.date, b.date) / 2));
  assert.ok(Math.abs(mid - 20) < 0.05, String(mid));
  assert.equal(estimateBetween(a, b, "2030-01-01"), 40);
  assert.equal(estimateBetween(p("2010-01-01", 0), p("2020-01-01", 40), "2015-01-01") > 19, true);
});

test("la previsione del Vaticano 2005 prolunga il ritmo 2019-2026", () => {
  const points = seriesPoints({ id: "va-2005-1", year: 2005, face: 2 }, holdingOf({}, "va-2005-1"), null);
  assert.deepEqual(points.map((point) => [point.date, point.price]), [
    ["2005-12-06", 11],
    ["2010-12-31", 160],
    ["2019-12-31", 200],
    ["2026-12-20", 236.05],
  ]);
  const result = forecastOf(points);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.forecast.from.date, "2019-12-31");
  assert.equal(result.forecast.weak, false);
  assert.equal(result.forecast.capped, false);
  const five = result.forecast.at(5);
  assert.equal(Math.round(five.mid), 266);
  assert.equal(Math.round(five.high), 299);
  assert.equal(Math.round(five.low), 210);
  assert.equal(result.forecast.at(0).mid, 236.05);
});

test("due prezzi a un giorno di distanza non decidono il ritmo", () => {
  const result = forecastOf([p("2007-07-12", 110), p("2020-07-01", 2750), p("2026-12-19", 3217.45), p("2026-12-20", 3249.62)]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.forecast.from.date, "2020-07-01");
  assert.ok(result.forecast.rate > 0.02 && result.forecast.rate < 0.03, String(result.forecast.rate));
});

test("una moneta troppo recente non ha previsione, e il prezzo pagato non conta", () => {
  assert.deepEqual(forecastOf([p("2024-11-19", 20), p("2026-12-20", 1369.11)]), { ok: false, reason: "recente" });
  assert.deepEqual(forecastOf([p("2015-01-01", 2), p("2026-12-20", 30, "pagato")]), { ok: false, reason: "pochi" });
});

test("un ritmo esagerato viene tagliato al 15% l'anno, e con due soli prezzi è segnato debole", () => {
  const result = forecastOf([p("2017-01-04", 10), p("2026-12-20", 2239.16)]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.forecast.capped, true);
  assert.equal(result.forecast.weak, true);
  assert.equal(result.forecast.rate, TREND_MAX_RATE);
  assert.ok(Math.abs(result.forecast.at(1).mid / 2239.16 - 1.15) < 1e-9);
});

test("se il prezzo scende, la previsione centrale scende e la fascia resta ordinata", () => {
  const result = forecastOf([p("2015-11-01", 32.25), p("2026-12-20", 28.13)]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const v = result.forecast.at(5);
  assert.ok(v.mid < 28.13);
  assert.ok(v.low < v.mid && v.mid < v.high);
  assert.ok(v.high > 28.13);
});

test("asse: numeri tondi e non più di cinque anni scritti", () => {
  assert.equal(niceCeil(236), 250);
  assert.equal(niceCeil(3412), 5000);
  assert.equal(niceCeil(7.1), 10);
  assert.equal(niceCeil(100), 100);
  assert.equal(niceCeil(0), 1);
  for (const [from, to] of [["2005-12-06", "2031-12-20"], ["2024-01-01", "2026-12-20"], ["2004-03-01", "2036-12-20"], ["2026-01-10", "2026-12-20"]]) {
    const ticks = yearTicks(from, to);
    assert.ok(ticks.length <= 5, `${from} ${to} ${ticks}`);
  }
});

test("ogni prezzo storico vero ha moneta, variante del database, data, prezzo e fonte", () => {
  const ids = new Set(COINS.map((coin) => coin.id));
  let rows = 0;
  for (const [id, list] of Object.entries(HISTORY)) {
    assert.equal(ids.has(id), true, id);
    for (const row of list) {
      rows += 1;
      assert.match(row.d, /^\d{4}-\d{2}-\d{2}$/, id);
      assert.ok(row.p > 0, id);
      assert.ok(row.s.length > 0 && row.s !== "stima" && row.s !== "facciale", id);
      assert.equal(dbRows(id).some((db) => db.v === row.v && db.l === row.l), true, `${id} ${row.v} ${row.l}`);
    }
  }
  assert.equal(rows, 259);
  assert.equal(Object.keys(HISTORY).length, 148);
  assert.equal(ISSUE["va-2005-1"].price, 11);
  assert.equal(ISSUE["it-2015-3"], undefined);
});

test("le confezioni hanno il loro storico, dal prezzo di emissione al catalogo", () => {
  const expo = variantSeries("it-2015-3");
  assert.deepEqual(expo.map((item) => [item.label, item.points.map((point) => point.price)]), [
    ["Coincard", [12, 27.04]],
    ["Fondo specchio", [20, 78.77]],
  ]);
  const va = variantSeries("va-2005-1");
  assert.deepEqual(va.map((item) => [item.label, item.points.map((point) => point.price)]), [["Numiscover", [45, 130, 175, 224.15]]]);
  assert.deepEqual(variantSeries("at-2005-1"), []);
  for (const coin of COINS) {
    for (const item of variantSeries(coin.id)) {
      assert.ok(item.points.length >= 2, coin.id);
      for (let i = 1; i < item.points.length; i += 1) assert.ok(item.points[i - 1].date <= item.points[i].date, coin.id);
    }
  }
});

test("la moneta sciolta dei paesi grandi parte ancora dal facciale", () => {
  const points = seriesPoints({ id: "it-2015-3", year: 2015, face: 2 }, holdingOf({}, "it-2015-3"), null);
  assert.deepEqual(points.map((point) => point.price), [2, 6.8]);
});

test("l'esportazione porta i prezzi storici senza mischiare le confezioni con la moneta", () => {
  const coin = { id: "va-2005-1", year: 2005, country: "Vaticano", code: "va", title: "GMG", face: 2 };
  const lines = coinLines(coin, null, "2026-12-20");
  assert.equal(lines.filter((row) => row.tipo === "storico").length, 4);
  assert.equal(lines.filter((row) => row.tipo === "emissione").length, 2);
  const move = coinMove(coin, null, "2026-12-20");
  assert.equal(move.from, 11);
  assert.equal(move.to, 236.05);
  const table = yearTableCsv([coin], {}, "2026-12-20").split("\r\n")[1].split(";");
  const head = yearTableCsv([coin], {}, "2026-12-20").split("\r\n")[0].split(";");
  assert.equal(table[head.indexOf("Emissione €")], "11");
  assert.equal(table[head.indexOf("2010")], "160");
  assert.equal(table[head.indexOf("2019")], "200");
  assert.equal(table[head.indexOf("2026")], "236,05");
  assert.equal(table[head.indexOf("2015")], "");
  const json = JSON.parse(linesToImportJson(lines)) as { prezzi: { prezzo: number }[] };
  assert.deepEqual(json.prezzi.map((row) => row.prezzo).sort((a, b) => a - b), [160, 200, 236.05]);
  const expo = coinMove({ id: "it-2015-3", year: 2015, country: "Italia", code: "it", title: "Expo", face: 2 }, null, "2026-12-20");
  assert.equal(expo.from, 2);
  assert.equal(expo.to, 6.8);
});

test("una moneta uscita solo in fondo specchio parte dal prezzo di quella confezione", () => {
  assert.equal(ISSUE["mc-2015-1"].price, 95);
  const points = seriesPoints({ id: "mc-2015-1", year: 2015, face: 2 }, holdingOf({}, "mc-2015-1"), null);
  assert.equal(points[0].price, 95);
  assert.equal(points.some((point) => point.price === 2), false);
  assert.deepEqual(variantSeries("mc-2015-1"), []);
  const move = coinMove({ id: "mc-2015-1", year: 2015, country: "Monaco", code: "mc", title: "Rocca", face: 2 }, null, "2026-12-20");
  assert.equal(move.from, 95);
});

test("nessun prezzo storico vero resta fuori: o è della moneta, o di una sua confezione", () => {
  let used = 0;
  for (const coin of COINS) {
    const list = HISTORY[coin.id] ?? [];
    if (list.length === 0) continue;
    const base = seriesPoints({ id: coin.id, year: coin.year, face: 2 }, holdingOf({}, coin.id), null);
    const inVariants = variantSeries(coin.id).flatMap((item) => item.points);
    for (const row of list) {
      const hit = [...base, ...inVariants].some((point) => point.date === row.d && point.price === row.p && point.source === row.s);
      if (hit) used += 1;
      else assert.equal(row.t, "storico", `${coin.id} ${row.v} ${row.l}`);
    }
  }
  assert.ok(used >= 250, String(used));
});
