/**
 * Vero la prima volta che lo chiedi oggi per quella chiave, falso le successive: serve a far partire da sole,
 * una volta al giorno, le ricerche di prezzi e informazioni quando apri una scheda.
 */
export function onceToday(key: string): boolean {
  const today = new Date().toISOString().slice(0, 10);
  const name = `album:auto:${key}`;
  try {
    if (localStorage.getItem(name) === today) return false;
    localStorage.setItem(name, today);
    return true;
  } catch {
    return true;
  }
}
