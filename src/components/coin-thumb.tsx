import { useState } from "react";

/** Miniatura di catalogo; se l'immagine manca resta la sigla del paese. */
export function CoinThumb({ id, code, owned, className = "size-12", plain = false }: { id: string; code: string; owned: boolean; className?: string; plain?: boolean }) {
  const [failed, setFailed] = useState(plain);
  return (
    <span className={"grid shrink-0 place-items-center overflow-hidden rounded-full " + className + " " + (owned ? "coin-well bg-cream" : "coin-ghost")} aria-hidden="true">
      {failed ? (
        <span className={"font-display text-xs font-semibold " + (owned ? "!text-ink" : "")}>{code || "2€"}</span>
      ) : (
        <img src={`/coins/sm/${id}.webp`} alt="" loading="lazy" decoding="async" className="size-full object-cover" onError={() => setFailed(true)} />
      )}
    </span>
  );
}
