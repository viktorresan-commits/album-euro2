import assert from "node:assert/strict";
import test from "node:test";
import { issueTimeline, priceAt } from "./issue-timeline.ts";

test("priceAt: retta tra due prezzi, fermo fuori", () => {
  const rows = [
    { date: "2010-01-01", price: 2 },
    { date: "2020-01-01", price: 12 },
  ];
  assert.equal(priceAt(rows, "2005-01-01"), 2);
  assert.equal(priceAt(rows, "2025-01-01"), 12);
  assert.ok(Math.abs((priceAt(rows, "2015-01-01") as number) - 7) < 0.01);
  assert.equal(priceAt([], "2015-01-01"), null);
});

test("issueTimeline: ogni anno contano solo i pezzi già usciti, l'ultimo punto è oggi", () => {
  const flat = (n: number) => () => n;
  const points = issueTimeline(
    [
      { year: 2007, pieces: 1, sure: 2, valueAt: flat(2), marketAt: (date) => (date >= "2009-01-01" ? 10 : 2) },
      { year: 2009, pieces: 2, sure: 4, valueAt: flat(4), marketAt: flat(6) },
      { year: 1871, pieces: 1, sure: 73, valueAt: flat(73), marketAt: flat(73) },
    ],
    "2010-06-15",
  );
  assert.deepEqual(points.map((row) => row.date), ["2007-12-31", "2008-12-31", "2009-12-31", "2010-06-15"]);
  assert.deepEqual(points.map((row) => row.nominal), [75, 75, 79, 79]);
  assert.deepEqual(points.map((row) => row.valued), [75, 75, 79, 79]);
  assert.deepEqual(points.map((row) => row.estimated), [75, 75, 89, 89]);
  assert.equal(points[3].pieces, 4);
  assert.deepEqual(issueTimeline([], "2010-06-15"), []);
});
