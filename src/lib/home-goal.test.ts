import assert from "node:assert/strict";
import test from "node:test";
import { nearestGoal } from "./home-goal.ts";
import { maShopsForSet, maShopsSetUrl } from "./open-listings.ts";

test("il traguardo è il gruppo iniziato a cui mancano meno monete", () => {
  assert.equal(nearestGoal([{ key: "2026", owned: 17, all: 39 }, { key: "2004", owned: 4, all: 6 }, { key: "2005", owned: 8, all: 8 }, { key: "2006", owned: 0, all: 7 }])?.key, "2004");
  assert.equal(nearestGoal([{ key: "a", owned: 1, all: 3 }, { key: "b", owned: 5, all: 7 }])?.key, "b");
  assert.equal(nearestGoal([{ key: "a", owned: 0, all: 3 }, { key: "b", owned: 7, all: 7 }]), null);
  assert.equal(nearestGoal([]), null);
});

test("MA-Shops per le serie: divisionale e fondo specchio non si mescolano", () => {
  const rows = [
    { title: "Italien KMS 2015 stgl. im Folder", price: 39, url: "https://www.ma-shops.de/a/item.php?id=1" },
    { title: "Italien Kursmünzensatz 2015 PP im Etui", price: 120, url: "https://www.ma-shops.de/a/item.php?id=2" },
    { title: "Italien KMS 2014 stgl.", price: 35, url: "https://www.ma-shops.de/a/item.php?id=3" },
    { title: "Frankreich KMS 2015", price: 30, url: "https://www.ma-shops.de/a/item.php?id=4" },
    { title: "Italien 2 Euro 2015 Expo", price: 5, url: "https://www.ma-shops.de/a/item.php?id=5" },
    { title: "Italien KMS 2015 Leerfolder ohne Münzen", price: 3, url: "https://www.ma-shops.de/a/item.php?id=6" },
  ];
  assert.deepEqual(maShopsForSet(rows, { code: "it", year: 2015, kind: "divisionale" }).map((row) => row.price), [39]);
  assert.deepEqual(maShopsForSet(rows, { code: "it", year: 2015, kind: "proof" }).map((row) => row.price), [120]);
  assert.deepEqual(maShopsForSet(rows, { code: "xx", year: 2015, kind: "proof" }), []);
  assert.equal(maShopsSetUrl("it", 2015, "divisionale"), "https://www.ma-shops.de/shops/search.php?searchstr=KMS+Italien+2015");
  assert.equal(maShopsSetUrl("va", 2010, "proof"), "https://www.ma-shops.de/shops/search.php?searchstr=KMS+Vatikan+2010+PP");
});
