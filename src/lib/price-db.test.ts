import assert from "node:assert/strict";
import { test } from "node:test";
import { COINS } from "../data/coins.ts";
import { PRICE_DB, PRICE_DB_URL } from "../data/price-db.ts";
import { circulatedUnit, gradeUnit, marketQuote, quotedUnit, worthOf, worthSpan } from "../data/values.ts";
import { coinLines, linesToCsv, linesToImportJson, yearTableCsv } from "./database-export.ts";
import { parseHistoricalImport } from "./price-history.ts";
import { dbBase, dbLetter, dbProof } from "./price-db.ts";

test("ogni commemorativa del catalogo ha almeno un prezzo nel database", () => {
  // Le annunciate (dal 2027) non hanno ancora un prezzo: entrano nel database quando escono.
  const issued = COINS.filter((coin) => coin.year < 2027);
  assert.equal(COINS.length - issued.length, 25);
  const missing = issued.filter((coin) => !(PRICE_DB[coin.id]?.length > 0)).map((coin) => coin.id);
  assert.deepEqual(missing, []);
  assert.equal(Object.keys(PRICE_DB).filter((id) => !COINS.some((coin) => coin.id === id)).length, 0);
  for (const rows of Object.values(PRICE_DB)) for (const row of rows) assert.ok(row.p >= 2 && row.p < 10000, `prezzo fuori scala: ${row.p}`);
  assert.equal(Object.keys(PRICE_DB_URL).length, issued.length);
});

test("la moneta base è la sciolta, o la lettera meno cara, o l'unica variante", () => {
  assert.equal(dbBase("it-2004-1")?.v, "std");
  const de = dbBase("de-2006-1");
  assert.ok(de && ["A", "D", "F", "G", "J"].includes(de.v));
  assert.equal(de.p, Math.min(...PRICE_DB["de-2006-1"].filter((row) => row.v.length === 1).map((row) => row.p)));
  assert.equal(dbBase("mc-2015-1")?.v, "proof");
  assert.equal(dbLetter("de-2006-1", "G")?.m, 4200000);
  assert.equal(dbBase("xx-0000-0"), null);
});

test("la valutazione usa il catalogo, ma lascia stare la moneta circolata e il prezzo tuo", () => {
  const coin = { id: "it-2004-1", code: "IT", year: 2004 };
  const base = dbBase("it-2004-1")!;
  assert.deepEqual(quotedUnit(coin, null, null), { price: base.p, kind: "mercato" });
  const empty = { qty: 1, grade: null, forTrade: false, note: "", valueOverride: null, paid: null, paidAt: null, sightings: [], mints: [], addedAt: null, history: [] };
  // Circolata: vale il facciale finché non c'è un prezzo vero.
  assert.deepEqual(quotedUnit(coin, { ...empty, grade: "circolata" } as never, "circolata"), { price: circulatedUnit(coin), kind: "stima" });
  assert.equal(circulatedUnit(coin), 2);
  assert.equal(quotedUnit(coin, { ...empty, valueOverride: 9 } as never, null).price, 9);
  const proof = dbProof("it-2019-1");
  assert.ok(proof);
  assert.equal(quotedUnit({ id: "it-2019-1", code: "IT", year: 2019 }, null, "fs").price, proof.p);
  assert.equal(marketQuote("de-2006-1@F")?.price, dbLetter("de-2006-1", "F")?.p);
  assert.equal(marketQuote("mc-2007-1")?.source, "euro-muenzen.tv");
});

test("una moneta circolata vale il facciale, anche se rara; fior di conio vale la quotazione", () => {
  const grace = { id: "mc-2007-1", code: "MC", year: 2007 };
  const worn = circulatedUnit(grace);
  assert.equal(worn, 2);
  const held = { qty: 1, grade: "circolata", forTrade: false, note: "", valueOverride: null, paid: null, paidAt: null, sightings: [], mints: [], addedAt: null, history: [] };
  assert.deepEqual(quotedUnit(grace, held as never, "circolata"), { price: worn, kind: "stima" });
  assert.equal(gradeUnit(grace, "fdc"), marketQuote("mc-2007-1")!.price);
  const common = { id: "de-2025-1", code: "DE", year: 2025 };
  assert.equal(circulatedUnit(common), 2);
  assert.equal(circulatedUnit({ id: "x", code: "IT", year: 2002, ordinary: true }), 2);
  const worth = worthOf([grace, common], { "mc-2007-1": { ...held, grade: null } as never, "de-2025-1": { ...held, grade: null } as never });
  assert.equal(worth.nominal, 4);
  assert.equal(worth.floor, worn + 2);
  assert.equal(worthSpan(worth).low, worn + 2);
  // Senza stato segnato valgono il facciale: il mercato conta solo da fior di conio in su.
  assert.equal(worthSpan(worth).high, worth.floor);
  const mint = worthOf([grace, common], { "mc-2007-1": { ...held, grade: "fdc" } as never, "de-2025-1": { ...held, grade: null } as never });
  assert.equal(mint.valued, marketQuote("mc-2007-1")!.price + 2);
  // Un prezzo visto online non alza una moneta che non è segnata fior di conio.
  const seen = { ...held, grade: null, sightings: [{ price: 11, date: "2026-12-21", source: "MA-Shops" }] };
  assert.equal(quotedUnit(common, seen as never, null).price, 2);
  assert.equal(quotedUnit(common, { ...seen, grade: "fdc" } as never, "fdc").price, 11);
});

test("il database scaricato si può ricaricare nell'app", () => {
  const coins = COINS.filter((coin) => coin.year < 2027).slice(0, 60).map((coin) => ({ ...coin, face: 2, mintage: null }));
  const lines = coins.flatMap((coin) => coinLines(coin, null, "2026-12-20"));
  assert.ok(lines.some((row) => row.tipo === "emissione"));
  assert.ok(lines.some((row) => row.tipo === "catalogo" && row.zecca === "A"));
  const csv = linesToCsv(lines);
  assert.ok(csv.startsWith("\uFEFFId;Paese;Anno;Titolo"));
  assert.equal(csv.trim().split("\r\n").length, lines.length + 1);
  const parsed = parseHistoricalImport(linesToImportJson(lines), new Set(coins.map((coin) => coin.id)));
  assert.ok(parsed.ok);
  if (parsed.ok) {
    assert.equal(parsed.rejected.length, 0);
    assert.ok(parsed.rows.length >= coins.length);
  }
  const wide = yearTableCsv(coins, {}, "2026-12-20").trim().split("\r\n");
  assert.equal(wide.length, coins.length + 1);
  assert.ok(wide[0].endsWith("2026;Fonte dell'ultimo prezzo"));
  const cols = wide[0].split(";").length;
  for (const row of wide.slice(1, 6)) assert.ok(row.split(";").length >= cols);
});

import { pieceStates as _pieceStates, quotedUnit as _quotedUnit } from "../data/values.ts";

test("divisione per stato: il prezzo per pezzo è la media dei pezzi", () => {
  const coin = { id: "fi-2004-1", code: "FI", year: 2004, face: 2, mintage: 1_000_000 };
  const base = { qty: 3, grade: null, forTrade: false, note: "", valueOverride: null, paid: null, paidAt: null, sightings: [], mints: [], addedAt: null, variants: {}, history: [], mintReview: false };
  const worn = _quotedUnit(coin, base, null).price;
  const mint = _quotedUnit(coin, { ...base, grade: "fdc" as const }, "fdc").price;
  assert.equal(worn, 2);
  const split = { ...base, split: { fdc: 1, errori: 1, erroriValue: 30, erroriNote: "" } };
  assert.deepEqual(_pieceStates(split), { circolate: 1, fdc: 1, errori: 1 });
  assert.ok(Math.abs(_quotedUnit(coin, split, null).price * 3 - (2 + mint + 30)) < 0.01);
  // oltre la quantità: si ferma
  assert.deepEqual(_pieceStates({ ...base, qty: 1, split: { fdc: 5, errori: 0, erroriValue: null, erroriNote: "" } }), { circolate: 0, fdc: 1, errori: 0 });
  assert.deepEqual(_pieceStates({ ...base, grade: "fdc" as const }), { circolate: 0, fdc: 3, errori: 0 });
});
