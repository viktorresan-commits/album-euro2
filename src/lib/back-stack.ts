import { useEffect, useRef } from "react";

/**
 * Tasto indietro del telefono: chiude prima quello che è aperto sopra (ingrandimento, scheda, pannello),
 * poi torna alla sezione di prima, nel punto in cui eri. Solo quando non c'è più niente da chiudere esce.
 *
 * In cronologia c'è un solo passo «di guardia». Indietro lo consuma: se c'era qualcosa da chiudere lo chiudo
 * e rimetto la guardia. Chiudere con la ✕ non tocca la cronologia, così non c'è niente da tenere allineato.
 */
type Layer = { close: () => void; y: number };
type Step = { view: string; y: number };

const layers: Layer[] = [];
const views: Step[] = [];
let wired = false;
let guarded = false;
let onView: ((step: Step) => void) | null = null;

/** Il router riporta la pagina in cima a ogni passo di cronologia: per qualche istante la tengo dov'era. */
export function holdScroll(y: number): void {
  const until = performance.now() + 450;
  const step = () => {
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    if (performance.now() < until) requestAnimationFrame(step);
  };
  step();
}

function guard() {
  if (guarded) return;
  guarded = true;
  window.history.pushState({ ...(window.history.state ?? {}), albumGuard: true }, "");
}

function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  window.addEventListener("popstate", () => {
    if (!guarded) return;
    guarded = false;
    const top = layers.pop();
    if (top) {
      // Sotto un pannello la pagina non scorre: il punto giusto è quello di quando si è aperto.
      top.close();
      guard();
      holdScroll(top.y);
      return;
    }
    const before = views.pop();
    if (before && onView) {
      onView(before);
      guard();
      return;
    }
    // Niente da chiudere: la guardia è consumata, il prossimo indietro esce davvero.
  });
}

/** Da usare in un componente che esiste solo finché è aperto: indietro lo chiude. */
export function useBackClose(onClose: () => void): void {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    wire();
    const below = layers[layers.length - 1];
    const layer: Layer = { close: () => latest.current(), y: below ? below.y : window.scrollY };
    layers.push(layer);
    guard();
    holdScroll(layer.y);
    return () => {
      const at = layers.indexOf(layer);
      if (at >= 0) layers.splice(at, 1);
    };
  }, []);
}

/** Prima di cambiare sezione: ricorda quella che lasci e dove eri. */
export function leaveView(view: string, y: number): void {
  wire();
  views.push({ view, y });
  if (views.length > 30) views.shift();
  guard();
}

/** La sezione principale dice come tornare indietro. */
export function onViewBack(listener: (step: Step) => void): () => void {
  wire();
  onView = listener;
  return () => {
    if (onView === listener) onView = null;
  };
}
