import assert from "node:assert/strict";
import test from "node:test";
import { holdingOf, migrateCollection } from "./collection.ts";
import { looseValue, splitChecked, variantUnit } from "./mint-variants.ts";

const plan = ["A", "D", "F", "G", "J"];

test("tre pezzi su A e F: il resto va sulla prima lettera del piano", () => {
  const split = splitChecked(3, ["A", "F"], plan);
  assert.equal(split.A, 2);
  assert.equal(split.F, 1);
});

test("un pezzo su A e F resta sulla prima", () => {
  const split = splitChecked(1, ["A", "F"], plan);
  assert.equal(split.A, 1);
  assert.equal(split.F, 0);
});

test("Germania 2008: A a 4 € e F a 9 € si sommano, il prezzo del genitore non si moltiplica", () => {
  const coin = { id: "de-2008-1", year: 2008, face: 2, mintage: 30_625_000, ordinary: false, custom: false, medal: false };
  const parent = holdingOf(
    {
      "de-2008-1": {
        qty: 2,
        grade: null,
        forTrade: false,
        note: "",
        valueOverride: 10,
        paid: null,
        paidAt: null,
        sightings: [],
        mints: ["A", "F"],
        addedAt: null,
        variants: {
          A: { qty: 1, grade: null, forTrade: false, note: "", valueOverride: 4, paid: null, paidAt: null, sightings: [], addedAt: null, history: [] },
          F: { qty: 1, grade: null, forTrade: false, note: "", valueOverride: 9, paid: null, paidAt: null, sightings: [], addedAt: null, history: [] },
        },
        history: [],
        mintReview: false,
      },
    },
    "de-2008-1",
  );
  assert.equal(variantUnit(coin, parent, "A").price, 4);
  assert.equal(variantUnit(coin, parent, "F").price, 9);
  assert.equal(looseValue(coin, parent).valued, 13);
  const shared = holdingOf(
    {
      "de-2008-1": {
        ...parent,
        variants: {
          A: { ...parent.variants.A, valueOverride: null },
          F: { ...parent.variants.F, valueOverride: null },
        },
      },
    },
    "de-2008-1",
  );
  assert.equal(variantUnit(coin, shared, "A").price, 10);
  assert.equal(variantUnit(coin, shared, "D").price, 10);
  assert.equal(looseValue(coin, shared).valued, 20);
});

test("la divisione delle zecche vecchie non moltiplica il prezzo e si fa una volta", () => {
  const stored = {
    holdings: {
      "de-2008-1": {
        qty: 3,
        grade: null,
        forTrade: false,
        note: "",
        valueOverride: 10,
        paid: null,
        sightings: [],
        mints: ["A", "F"],
        addedAt: "2026-01-01",
      },
    },
    trades: [],
    customCoins: [],
    sets: [],
    valueHistory: [],
  };
  const next = migrateCollection(stored, 3);
  const row = next.holdings["de-2008-1"];
  assert.equal(row.variants.A.qty, 2);
  assert.equal(row.variants.F.qty, 1);
  assert.equal(row.valueOverride, 10);
  assert.equal(row.paid, null);
  assert.equal(row.mintReview, true);
  const one = migrateCollection(
    {
      ...stored,
      holdings: { "de-2008-1": { ...stored.holdings["de-2008-1"], qty: 1 } },
    },
    3,
  );
  assert.equal(one.holdings["de-2008-1"].variants.A.qty, 1);
  assert.equal(one.holdings["de-2008-1"].variants.F.qty, 0);
  const again = migrateCollection(next, 4);
  assert.equal(again.holdings["de-2008-1"].variants.A.qty, 2);
  assert.equal(again.holdings["de-2008-1"].mintReview, true);
});

