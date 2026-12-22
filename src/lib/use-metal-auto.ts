import { useEffect } from "react";
import { useCollection } from "@/lib/collection";
import { metalPrices } from "@/lib/metal-prices";

let asked = false;

/** Una volta per apertura dell'app: se il prezzo di oro o argento non è di oggi, lo aggiorna da solo. */
export function useMetalAuto() {
  useEffect(() => {
    if (asked) return;
    asked = true;
    const today = new Date().toISOString().slice(0, 10);
    const now = useCollection.getState().metal;
    if (now?.oro?.date === today && now?.argento?.date === today) return;
    metalPrices()
      .then((result) => {
        if (!result.ok) return;
        const store = useCollection.getState();
        if (store.metal?.oro?.date !== result.date) store.setMetal("oro", { price: result.oro, date: result.date });
        if (store.metal?.argento?.date !== result.date) store.setMetal("argento", { price: result.argento, date: result.date });
      })
      .catch(() => {
        asked = false;
      });
  }, []);
}
