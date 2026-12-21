import assert from "node:assert/strict";
import test from "node:test";
import { addedValueOf, decomposeValue, groupSearch, planPriceRun, pushHistory, topRisers } from "./album-insights.ts";
import { migrateCollection } from "./collection.ts";

test("la coda dei prezzi salta le monete aggiornate da meno di 30 giorni", () => {
  const today = "2026-12-19";
  const fresh = { sightings: [{ price: 4, date: "2026-12-01", source: "euro-muenzen.tv" }] };
  const stale = { sightings: [{ price: 4, date: "2026-10-01", source: "euro-muenzen.tv" }] };
  const none = { sightings: [] };
  const plan = planPriceRun(["a", "b", "c"], { a: fresh, b: stale, c: none }, today);
  assert.deepEqual(plan.fresh, ["a"]);
  assert.deepEqual(plan.todo, ["b", "c"]);
});

test("la scomposizione separa monete nuove e prezzi, e tace se manca addedAt", () => {
  const withDates = addedValueOf(
    [
      { qty: 1, estimated: 10, addedAt: "2026-01-01" },
      { qty: 2, estimated: 4, addedAt: "2026-11-01" },
    ],
    "2026-06-01",
  );
  assert.equal(withDates, 8);
  const split = decomposeValue(100, 180, withDates);
  assert.equal(split.delta, 80);
  assert.equal(split.added, 8);
  assert.equal(split.movement, 72);

  const hidden = addedValueOf([{ qty: 1, estimated: 10, addedAt: null }], "2026-06-01");
  assert.equal(hidden, null);
  const quiet = decomposeValue(100, 180, hidden);
  assert.equal(quiet.delta, 80);
  assert.equal(quiet.added, null);
  assert.equal(quiet.movement, null);
});

test("la migrate da versione 1 a 2 non inventa date e non perde le quantità", () => {
  const next = migrateCollection(
    {
      holdings: {
        "it-2004-1": {
          qty: 2,
          grade: "fdc",
          forTrade: false,
          note: "zecca",
          valueOverride: null,
          paid: 6,
          sightings: [{ price: 5, date: "2026-01-01", source: "negozio" }],
          mints: [],
        },
      },
      trades: [],
      customCoins: [],
    },
    1,
  );
  assert.equal(next.holdings["it-2004-1"].qty, 2);
  assert.equal(next.holdings["it-2004-1"].note, "zecca");
  assert.equal(next.holdings["it-2004-1"].paid, 6);
  assert.equal(next.holdings["it-2004-1"].addedAt, null);
  assert.equal(next.holdings["it-2004-1"].sightings.length, 1);
  assert.deepEqual(next.valueHistory, []);
});

test("lo storico tiene una voce al giorno e compatta gli anni passati", () => {
  let history = pushHistory([], { date: "2024-01-02", nominal: 1, estimated: 1, pieces: 1 });
  history = pushHistory(history, { date: "2024-01-20", nominal: 2, estimated: 2, pieces: 1 });
  history = pushHistory(history, { date: "2026-12-19", nominal: 3, estimated: 3, pieces: 1 });
  history = pushHistory(history, { date: "2026-12-19", nominal: 4, estimated: 9, pieces: 2 });
  assert.equal(history.filter((point) => point.date === "2026-12-19").length, 1);
  assert.equal(history.find((point) => point.date === "2026-12-19")?.estimated, 9);
  const stuffed = Array.from({ length: 420 }, (_, index) => ({
    date: `2020-01-${String((index % 28) + 1).padStart(2, "0")}`,
    nominal: index,
    estimated: index,
    pieces: 1,
  }));
  const compact = stuffed.reduce((acc, point) => pushHistory(acc, point, 30), [] as typeof stuffed);
  assert.ok(compact.length <= 30);
});

test("Grace Kelly e Slovenia 2022 escono dal testo, anche senza accenti", () => {
  const coins = [
    {
      id: "mc-2007-1",
      title: "25° anniversario della morte di principessa Grace",
      country: "Monaco",
      code: "MC",
      year: 2007,
      description: "Principessa Grace",
    },
    {
      id: "si-2022-1",
      title: "150 anni della nascita di Jože Plečnik",
      country: "Slovenia",
      code: "SI",
      year: 2022,
      description: "Lubiana",
    },
  ];
  assert.equal(groupSearch(coins, "Grace Kelly").exact[0]?.id, "mc-2007-1");
  assert.equal(groupSearch(coins, "slovenia 2022").exact[0]?.id, "si-2022-1");
  assert.equal(groupSearch(coins, "sotto 5 €").priceMax, 5);
});

test("le salite usano solo prezzi con data, non una differenza inventata", () => {
  const rows = topRisers(
    [
      {
        id: "a",
        title: "A",
        country: "Italia",
        sightings: [
          { price: 4, date: "2026-01-01", source: "euro-muenzen.tv" },
          { price: 9, date: "2026-12-01", source: "euro-muenzen.tv" },
        ],
      },
      { id: "b", title: "B", country: "Italia", sightings: [{ price: 3, date: "2026-12-01", source: "x" }] },
    ],
    "2026-12-19",
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].delta, 5);
});
