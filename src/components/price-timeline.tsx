import { useEffect, useState } from "react";
import { onceToday } from "@/lib/once-today";
import { AutoPrices } from "@/components/auto-prices";
import { PriceSeries } from "@/components/price-series";
import type { Entry } from "@/data/entries";
import type { Holding, Sighting } from "@/lib/collection";
import { countryDe } from "@/lib/open-listings";
import { historyMove, seriesPoints } from "@/lib/price-history";
import { shopSearchWords } from "@/lib/set-match";

/**
 * In fondo a ogni scheda: quanto è cambiato il prezzo dall'emissione, il grafico, e la ricerca dei prezzi di oggi.
 * Il prezzo che scegli viene salvato con la data: è così che il grafico si allunga nel tempo.
 */
export function PriceTimeline({
  coin,
  holding,
  onSighting,
}: {
  coin: Entry;
  holding: Holding;
  onSighting: (id: string, sighting: Sighting) => void;
}) {
  // Se la moneta è tua, i prezzi di oggi si cercano e si salvano da soli, una volta al giorno.
  const [auto, setAuto] = useState(0);
  useEffect(() => {
    if (coin.medal || holding.qty < 1) return;
    if (onceToday(`moneta:${coin.id}`)) setAuto(1);
  }, [coin.id, coin.medal, holding.qty]);
  if (coin.medal) return null;
  const points = seriesPoints(coin, holding, null);
  const move = historyMove(points);
  // Commemorative: la scheda del catalogo. Ordinarie e fuori catalogo: ricerca libera nei negozi, con parole tedesche.
  const inCatalog = !coin.ordinary && !coin.custom;
  const de = coin.code ? countryDe(coin.code) : "";
  const search = inCatalog ? "" : coin.ordinary ? [de, "2 Euro", String(coin.year), "Kursmünze"].filter(Boolean).join(" ") : shopSearchWords({ title: coin.title, country: coin.country, year: coin.year });
  return (
    <section className="mx-5 mt-2 mb-6 border-t border-line pt-4" aria-label="Prezzi nel tempo">
      <h3 className="font-display text-xl">Prezzi nel tempo</h3>
      {move ? null : (
        <p className="mt-1 text-sm text-muted">Ancora un solo prezzo: la percentuale compare dal secondo. Cerca i prezzi qui sotto e usane uno.</p>
      )}
      <PriceSeries coin={coin} holding={holding} letter={null} />
      <AutoPrices
        run={auto}
        autoUse
        subject={{ kind: inCatalog ? "moneta" : "altro", country: coin.country, year: coin.year, title: coin.title, id: inCatalog ? coin.id : "", search }}
        label="Cerca i prezzi di oggi"
        onUse={(found) => onSighting(coin.id, { price: found.price, date: found.date, source: found.source })}
      />
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Se la moneta è tua il prezzo di oggi si cerca e si salva da solo, una volta al giorno, ed entra nel grafico e nella percentuale. Nel valore dell'album entra solo se segni la moneta fior di conio o fondo specchio: altrimenti conta 2 €.
        {coin.ordinary ? " Per una moneta ordinaria tengo solo gli annunci della moneta normale di quell'anno. Sono prezzi di negozio per monete mai circolate: se la tua ha girato, non usarli e resta a 2 €." : ""}
      </p>
    </section>
  );
}
