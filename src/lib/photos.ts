export type Shot = { dataUrl: string; note: string; at: string };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("album-euro2-foto", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("foto")) req.result.createObjectStore("foto");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadShot(key: string): Promise<Shot | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction("foto").objectStore("foto").get(key);
    req.onsuccess = () => resolve((req.result as Shot | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveShot(key: string, shot: Shot): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction("foto", "readwrite").objectStore("foto").put(shot, key);
    req.onsuccess = () => {
      window.dispatchEvent(new CustomEvent("album:foto", { detail: key }));
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function dropShot(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction("foto", "readwrite").objectStore("foto").delete(key);
    req.onsuccess = () => {
      window.dispatchEvent(new CustomEvent("album:foto", { detail: key }));
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

/** Riduce la foto prima di salvarla sul dispositivo. */
/** Copia più grande, solo per far leggere le scritte al riconoscimento. Non viene salvata. */
export function readableCopy(file: File): Promise<string> {
  return compressFile(file, 1400, 0.82);
}

export function compressFile(file: File, edge = 640, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, edge / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("canvas"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("immagine"));
    };
    img.src = url;
  });
}
