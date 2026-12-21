import assert from "node:assert/strict";
import test from "node:test";
import { applyBackup, parseBackup, serializeBackup, type BackupData, type CollectionSlice } from "./backup.ts";
import { APP_RELEASE } from "./release.ts";

const empty: CollectionSlice = { holdings: {}, trades: [], customCoins: [] };

function holding(qty: number, note = "") {
  return {
    qty,
    grade: null,
    forTrade: false,
    note,
    valueOverride: null,
    paid: null,
    paidAt: null,
    sightings: [],
    mints: [],
    addedAt: null,
    variants: {},
    history: [],
    mintReview: false,
  };
}

function sample(over: Partial<BackupData> = {}): BackupData {
  return {
    app: "album-euro2",
    version: 1,
    exportedAt: "2026-12-19T12:00:00.000Z",
    holdings: { "it-2004-1": holding(2, "breve") },
    trades: [
      {
        id: "t1",
        partner: "Anna",
        status: "proposto",
        offerIds: [],
        wantIds: ["it-2004-1"],
        note: "",
        createdAt: "2026-12-19T12:00:00.000Z",
      },
    ],
    customCoins: [],
    sets: [],
    valueHistory: [],
    ...over,
  };
}

test("parseBackup accetta un backup valido", () => {
  const parsed = parseBackup(JSON.stringify(sample()));
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.data.holdings["it-2004-1"].qty, 2);
});

test("parseBackup rifiuta un'altra app", () => {
  const parsed = parseBackup(JSON.stringify({ ...sample(), app: "altro" }));
  assert.equal(parsed.ok, false);
  if (!parsed.ok) assert.match(parsed.error, /Album €2/);
});

test("parseBackup rifiuta JSON corrotto", () => {
  const parsed = parseBackup("{non è json");
  assert.equal(parsed.ok, false);
  if (!parsed.ok) assert.match(parsed.error, /JSON/);
});

test("unisci non somma dove il dato c'è già, tiene la nota più lunga e non duplica lo scambio", () => {
  const current: CollectionSlice = {
    holdings: { "it-2004-1": holding(1, "nota corta") },
    trades: sample().trades,
    customCoins: [],
  };
  const incoming = sample({
    holdings: {
      "it-2004-1": holding(5, "una nota molto più lunga del telefono"),
      "va-2005-1": holding(1, ""),
    },
    trades: [
      ...sample().trades,
      {
        id: "t2",
        partner: "Luca",
        status: "concordato",
        offerIds: ["it-2004-1"],
        wantIds: [],
        note: "",
        createdAt: "2026-12-19T13:00:00.000Z",
      },
    ],
  });
  const next = applyBackup(current, incoming, "unisci");
  assert.equal(next.holdings["it-2004-1"].qty, 1);
  assert.equal(next.holdings["it-2004-1"].note, "una nota molto più lunga del telefono");
  assert.equal(next.holdings["va-2005-1"].qty, 1);
  assert.equal(next.trades.length, 2);
  assert.deepEqual(
    next.trades.map((trade) => trade.id),
    ["t1", "t2"],
  );
});

test("sostituisci azzera e carica", () => {
  const current: CollectionSlice = {
    holdings: { "fr-2008-1": holding(4, "mia") },
    trades: [],
    customCoins: [{ id: "cx-1", year: 1998, country: "Austria", title: "Sci", face: 0.25, mintage: null, note: "" }],
  };
  const next = applyBackup(current, sample(), "sostituisci");
  assert.equal(next.holdings["fr-2008-1"], undefined);
  assert.equal(next.holdings["it-2004-1"].qty, 2);
  assert.equal(next.customCoins.length, 0);
});

test("parseBackup tiene una medaglia e una moneta vecchia senza kind", () => {
  const parsed = parseBackup(
    JSON.stringify(
      sample({
        customCoins: [
          { id: "cx-m", year: 1991, country: "Italia", title: "Colombo", face: 0, mintage: null, note: "", kind: "medaglia" },
          { id: "cx-q", year: 2025, country: "Italia", title: "Duomo", face: 0.25, mintage: null, note: "" },
        ],
      }),
    ),
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.customCoins[0].kind, "medaglia");
  assert.equal(parsed.data.customCoins[1].kind, undefined);
});

test("il backup versione 2 porta addedAt e lo storico del valore", () => {
  const parsed = parseBackup(
    JSON.stringify(
      sample({
        version: 2,
        holdings: { "it-2004-1": { ...holding(1, "ok"), addedAt: "2026-12-01" } },
        valueHistory: [{ date: "2026-12-01", nominal: 2, estimated: 8, pieces: 1 }],
      }),
    ),
  );
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.holdings["it-2004-1"].addedAt, "2026-12-01");
  assert.equal(parsed.data.valueHistory[0].estimated, 8);
});

test("unisci su collezione vuota prende le quantità del file", () => {
  const next = applyBackup(empty, sample(), "unisci");
  assert.equal(next.holdings["it-2004-1"].qty, 2);
  assert.equal(next.trades.length, 1);
});

test("un backup di oggi riporta zecche, storico, pezzi liberi e metallo", () => {
  const slice: CollectionSlice = {
    holdings: {
      "de-2008-1": {
        qty: 1,
        grade: "fdc",
        forTrade: false,
        note: "A",
        valueOverride: null,
        paid: 4,
        paidAt: "2020-05-01",
        sightings: [],
        mints: ["A"],
        addedAt: "2020-05-01",
        variants: {
          A: {
            qty: 1,
            grade: null,
            forTrade: false,
            note: "",
            valueOverride: 4,
            paid: null,
            paidAt: null,
            sightings: [],
            addedAt: "2020-05-01",
            history: [{ date: "2015-06-01", price: 4, source: "listino", note: "", mint: "A", grade: "fdc" }],
          },
        },
        history: [],
        mintReview: false,
      },
    },
    trades: [],
    customCoins: [],
    sets: [
      {
        id: "cf-1",
        kind: "divisionale",
        country: "Italia",
        year: 2016,
        title: "FDC",
        grade: "fdc",
        mintage: null,
        paid: 30,
        value: null,
        boughtAt: "2016-06-01",
        place: "",
        note: "",
        qty: 1,
        forTrade: false,
        contents: ["it-2016-1"],
        valueSource: "eBay, Catawiki",
        valueDate: "2026-12-20",
        history: [{ date: "2026-12-20", price: 41, source: "eBay, Catawiki" }],
        freePieces: [
          {
            id: "pz-1",
            description: "20 euro argento",
            face: 20,
            metal: "argento",
            weight: 18,
            fineness: 925,
            qty: 1,
            value: 40,
            valueDate: "2026-12-01",
            valueSource: "tu",
          },
        ],
      },
    ],
    valueHistory: [],
    metal: { argento: { price: 0.8, date: "2026-12-19" }, oro: null },
  };
  const raw = serializeBackup(slice, new Date("2026-12-20T10:00:00.000Z"));
  const parsed = parseBackup(raw.body);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.data.version, 4);
  assert.equal(parsed.data.release, APP_RELEASE);
  assert.equal(parsed.data.holdings["de-2008-1"].variants.A.history[0].price, 4);
  assert.equal(parsed.data.sets[0].freePieces[0].description, "20 euro argento");
  assert.equal(parsed.data.sets[0].valueSource, "eBay, Catawiki");
  assert.deepEqual(parsed.data.sets[0].history, [{ date: "2026-12-20", price: 41, source: "eBay, Catawiki" }]);
  const sheet = parseBackup(raw.body.replace('"kind":"divisionale"', '"kind":"serie"'));
  assert.equal(sheet.ok && sheet.data.sets[0].kind, "serie");
  assert.equal(parsed.data.metal?.argento?.price, 0.8);
  const old = parseBackup(JSON.stringify(sample()));
  assert.equal(old.ok, true);
});

