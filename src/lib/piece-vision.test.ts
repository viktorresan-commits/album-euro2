import assert from "node:assert/strict";
import test from "node:test";
import { readSeen } from "./piece-vision.ts";

test("readSeen legge una risposta pulita e corregge i tipi", () => {
  const seen = readSeen('```json\n{"title":"Italia 1996 — 1000 lire Atlanta","packaging":"folder","search":"Italien 1000 Lire 1996 Atlanta","pieces":[{"description":"1000 lire XXVI Olimpiade di Atlanta","kind":"moneta","country":"Italia","year":"1996","face":"1000 lire","metal":"argento","weight":"14,6","fineness":835,"qty":1,"euro2":false}]}\n```');
  assert.equal(seen.ok, true);
  if (!seen.ok) return;
  assert.equal(seen.pieces[0].year, 1996);
  assert.equal(seen.pieces[0].weight, 14.6);
  assert.equal(seen.pieces[0].metal, "argento");
});

test("readSeen: valori fuori scala o inventati non passano", () => {
  const seen = readSeen('{"title":"x","pieces":[{"description":"Medaglia","kind":"boh","metal":"platino","year":99999,"weight":-3,"qty":500}]}');
  assert.equal(seen.ok, true);
  if (!seen.ok) return;
  assert.deepEqual([seen.pieces[0].kind, seen.pieces[0].metal, seen.pieces[0].year, seen.pieces[0].weight, seen.pieces[0].qty], ["moneta", "altro", null, null, 1]);
});

test("readSeen: nessun pezzo o testo rotto danno un errore chiaro", () => {
  assert.deepEqual(readSeen('{"title":"","pieces":[]}').ok, false);
  assert.deepEqual(readSeen("non lo so").ok, false);
});
