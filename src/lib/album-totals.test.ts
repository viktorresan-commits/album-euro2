import { ordinaryCat } from "../data/ordinarie-cat.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { albumTotals } from "../data/album-totals.ts";
import { parseBackup } from "./backup.ts";
import { migrateCollection } from "./collection.ts";

function holding(over: Partial<{ qty: number; paid: number | null; valueOverride: number | null; sightings: { price: number; date: string; source: string }[] }> = {}) {
  return {
    qty: over.qty ?? 1,
    grade: "fdc" as const,
    forTrade: false,
    note: "",
    valueOverride: over.valueOverride ?? null,
    paid: over.paid ?? null,
    paidAt: null,
    sightings: over.sightings ?? [],
    mints: [],
    addedAt: "2026-12-19",
    variants: {},
    history: [],
    mintReview: false,
  };
}

const loose = {
  id: "it-2004-1",
  year: 2004,
  code: "IT",
  country: "Italia",
  title: "Prova",
  series: null,
  common: null,
  face: 2,
  mintage: 10_000,
  custom: false,
  medal: false,
  ordinary: false,
  description: "",
};

const ordinary = {
  ...loose,
  id: "ord-fr-1-1999",
  year: 1999,
  code: "FR",
  country: "Francia",
  title: "Albero nell’esagono",
  ordinary: true,
  mintage: null,
};

test("una moneta sciolta e la stessa nel cofanetto non raddoppiano il valore", () => {
  const totals = albumTotals(
    [loose],
    { "it-2004-1": holding({ paid: 10 }) },
    [
      {
        id: "cf-1",
        kind: "divisionale",
        country: "Italia",
        year: 2004,
        title: "Divisionale",
        grade: "fdc",
        mintage: null,
        paid: 25,
        value: 30,
        boughtAt: "",
        place: "",
        note: "",
        qty: 1,
        forTrade: false,
        contents: ["it-2004-1"],
        freePieces: [],
      },
    ],
  );
  assert.equal(totals.commemorativeOwned, 1);
  assert.equal(totals.commemorative.valued, 0);
  assert.equal(totals.sets.value, 30);
  assert.equal(totals.valued, 30);
});

test("due monete solo nel cofanetto contano nel completamento e non nel loro valore", () => {
  const second = { ...loose, id: "it-2005-1" };
  const totals = albumTotals(
    [loose, second],
    {},
    [
      {
        id: "cf-2",
        kind: "folder",
        country: "Italia",
        year: 2004,
        title: "Folder",
        grade: "fdc",
        mintage: null,
        paid: null,
        value: 12,
        boughtAt: "",
        place: "",
        note: "",
        qty: 1,
        forTrade: false,
        contents: ["it-2004-1", "it-2005-1"],
        freePieces: [],
      },
    ],
  );
  assert.equal(totals.commemorativeOwned, 2);
  assert.equal(totals.commemorative.valued, 0);
  assert.equal(totals.sets.value, 12);
  assert.equal(totals.valued, 12);
});

test("senza un tuo valore il cofanetto vale la somma del contenuto e non raddoppia la moneta sciolta", () => {
  const second = { ...ordinary, id: "ord-it-1-2002", country: "Italia", code: "IT", year: 2002 };
  const totals = albumTotals(
    [ordinary, second],
    { "ord-fr-1-1999": holding({ qty: 1, paid: 2 }) },
    [
      {
        id: "cf-argento",
        kind: "divisionale",
        country: "Italia",
        year: 2016,
        title: "Argento",
        grade: "fdc",
        mintage: null,
        paid: 50,
        value: null,
        boughtAt: "2016-06-01",
        place: "",
        note: "",
        qty: 1,
        forTrade: false,
        contents: ["ord-fr-1-1999", "ord-it-1-2002"],
        freePieces: [
          {
            id: "pz-ag",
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
    { argento: { price: 1, date: "2026-12-19" }, oro: null },
  );
  assert.equal(totals.ordinary.valued, 0);
  assert.equal(totals.sets.value, 44);
  assert.equal(totals.valued, 44);
});

test("l’ordinaria vale il facciale, non la stima da tiratura", () => {
  const totals = albumTotals([ordinary], { "ord-fr-1-1999": { ...holding(), grade: null } }, []);
  assert.equal(totals.ordinary.valued, 2);
  assert.equal(totals.ordinary.nominal, 2);
  // Segnata fior di conio vale il catalogo di quell'anno, se è stato letto.
  const mint = albumTotals([ordinary], { "ord-fr-1-1999": holding() }, []);
  assert.equal(mint.ordinary.valued, ordinaryCat("ord-fr-1-1999")?.price ?? 2);
  const withMine = albumTotals([ordinary], { "ord-fr-1-1999": holding({ valueOverride: 9 }) }, []);
  assert.equal(withMine.ordinary.valued, 9);
  const quoted = albumTotals(
    [ordinary],
    { "ord-fr-1-1999": holding({ sightings: [{ price: 4.5, date: "2026-12-19", source: "vista" }] }) },
    [],
  );
  assert.equal(quoted.ordinary.valued, 4.5);
});

test("un backup versione 1 o 2 si carica e i cofanetti partono vuoti", () => {
  const v1 = parseBackup(
    JSON.stringify({
      app: "album-euro2",
      version: 1,
      exportedAt: "2026-01-01T00:00:00.000Z",
      holdings: { "it-2004-1": holding() },
      trades: [],
      customCoins: [],
    }),
  );
  assert.equal(v1.ok, true);
  if (!v1.ok) return;
  assert.equal(v1.data.holdings["it-2004-1"].qty, 1);
  assert.deepEqual(v1.data.sets, []);
  const migrated = migrateCollection({ holdings: v1.data.holdings, trades: [], customCoins: [] }, 2);
  assert.equal(migrated.holdings["it-2004-1"].qty, 1);
  assert.deepEqual(migrated.sets, []);
});

test("guadagno o perdita solo sui pezzi con il prezzo pagato", () => {
  const totals = albumTotals(
    [loose, ordinary],
    {
      "it-2004-1": holding({ paid: 10, valueOverride: 40 }),
      "ord-fr-1-1999": holding(),
    },
    [],
  );
  assert.equal(totals.spentOn, 1);
  assert.equal(totals.spent, 10);
  assert.equal(totals.gain, 30);
});
