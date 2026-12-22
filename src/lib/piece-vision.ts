// Riconoscimento dalla foto dei pezzi che il catalogo non ha: lire, argento, medaglie, cofanetti.
// Passa per l'AI Gateway di Vercel con l'identità del progetto (OIDC): non c'è nessuna chiave da creare o custodire.
// Ogni foto costa una frazione di centesimo del credito AI Gateway dell'account; senza credito risponde «credito».
import { createServerFn } from "@tanstack/react-start";

export type SeenPiece = {
  description: string;
  kind: "moneta" | "medaglia";
  country: string;
  year: number | null;
  /** Valore facciale scritto com'è: «1000 lire», «5 euro». Vuoto per le medaglie. */
  face: string;
  metal: "argento" | "oro" | "bronzo" | "bimetallica" | "altro";
  weight: number | null;
  fineness: number | null;
  qty: number;
  /** È una 2 euro commemorativa: quella la gestisce il catalogo dell'app. */
  euro2: boolean;
};

export type SeenResult =
  | { ok: true; title: string; packaging: string; search: string; pieces: SeenPiece[] }
  | { ok: false; reason: "spento" | "credito" | "nessuna" | "errore"; error: string };

const MODEL = "google/gemini-3-flash";
const PROMPT = `Sei un perito numismatico italiano. Guardi la foto di una o più monete o medaglie (sfuse, in capsula, in cofanetto, in un foglio d'album) e le identifichi leggendo legende, date, stemmi e scritte della confezione.
Rispondi SOLO con un oggetto JSON, senza altro testo:
{"title": "titolo breve del cofanetto o del pezzo, in italiano, con paese e anno",
 "packaging": "sfusa" | "capsula" | "cofanetto" | "folder" | "foglio" | "altro",
 "search": "3-6 parole per cercarlo nei negozi di numismatica tedeschi, es. 'Italien 1000 Lire 1996 Olympia Atlanta'",
 "pieces": [{"description": "nome completo del pezzo in italiano", "kind": "moneta" | "medaglia", "country": "paese emittente in italiano", "year": anno o null, "face": "valore facciale, es. '500 lire' o '' se medaglia", "metal": "argento" | "oro" | "bronzo" | "bimetallica" | "altro", "weight": grammi o null, "fineness": millesimi o null, "qty": quanti pezzi uguali si vedono, "euro2": true solo se è una 2 euro commemorativa}]}
Regole: un elemento di "pieces" per ogni tipo diverso; pezzi uguali si contano in "qty". Peso e titolo solo se li conosci con sicurezza per quel tipo, altrimenti null. Se un dato non si legge e non lo sai, lascia null o stringa vuota: non inventare. Se nella foto non ci sono monete né medaglie, "pieces" è vuoto.`;

let calls: number[] = [];

function clean(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function num(value: unknown, min: number, max: number): number | null {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

/** Mette in ordine quello che il modello ha scritto: tipi giusti, niente campi inattesi. Esportata per i test. */
export function readSeen(text: string): SeenResult {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, reason: "errore", error: "La risposta non si legge." };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ok: false, reason: "errore", error: "La risposta non si legge." };
  }
  const list = Array.isArray(raw.pieces) ? raw.pieces.slice(0, 24) : [];
  const metals = ["argento", "oro", "bronzo", "bimetallica", "altro"] as const;
  const pieces: SeenPiece[] = [];
  for (const item of list as Record<string, unknown>[]) {
    const description = clean(item?.description, 140);
    if (!description) continue;
    const year = num(item.year, 1, 2100);
    pieces.push({
      description,
      kind: item.kind === "medaglia" ? "medaglia" : "moneta",
      country: clean(item.country, 60),
      year: year == null ? null : Math.round(year),
      face: clean(item.face, 30),
      metal: metals.includes(item.metal as (typeof metals)[number]) ? (item.metal as (typeof metals)[number]) : "altro",
      weight: num(item.weight, 0.1, 5000),
      fineness: num(item.fineness, 1, 1000),
      qty: Math.round(num(item.qty, 1, 99) ?? 1),
      euro2: item.euro2 === true,
    });
  }
  if (pieces.length === 0) return { ok: false, reason: "nessuna", error: "Nella foto non riconosco monete o medaglie." };
  return { ok: true, title: clean(raw.title, 120) || pieces[0].description, packaging: clean(raw.packaging, 20), search: clean(raw.search, 80), pieces };
}

export const identifyPhoto = createServerFn({ method: "POST" })
  .validator((input: { image: string }) => {
    const image = String(input?.image ?? "");
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > 1_900_000) throw new Error("Foto non valida o troppo grande.");
    return { image };
  })
  .handler(async ({ data }): Promise<SeenResult> => {
    // Freno: l'indirizzo è pubblico e ogni chiamata consuma credito di chi ospita l'app.
    const now = Date.now();
    calls = calls.filter((at) => now - at < 3_600_000);
    if (calls.length >= 40) return { ok: false, reason: "errore", error: "Troppe foto in un'ora: riprova più tardi." };
    calls.push(now);

    // Tre strade, nell'ordine: una chiave gratuita di Groq, una gratuita di OpenRouter, oppure l'AI Gateway di Vercel.
    // Le chiavi stanno solo nelle variabili d'ambiente di Vercel: qui non ne passa nessuna in chiaro.
    let url = "https://ai-gateway.vercel.sh/v1/chat/completions";
    let model = MODEL;
    let strict = true;
    let fallbacks: string[] = [];
    let token = "";
    if (process.env.GROQ_API_KEY) {
      url = "https://api.groq.com/openai/v1/chat/completions";
      model = process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b";
      token = process.env.GROQ_API_KEY;
      strict = false;
    } else if (process.env.OPENROUTER_API_KEY) {
      url = "https://openrouter.ai/api/v1/chat/completions";
      // Modelli gratuiti che leggono le immagini, in ordine: se il primo non risponde OpenRouter passa al successivo.
      model = process.env.OPENROUTER_VISION_MODEL || "google/gemma-4-31b-it:free";
      fallbacks = ["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "nvidia/nemotron-3.5-super-vl:free", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"].filter((id) => id !== model);
      token = process.env.OPENROUTER_API_KEY;
      strict = false;
    } else {
      token = process.env.AI_GATEWAY_API_KEY ?? "";
      if (!token) {
        try {
          const { getRequest } = await import("@tanstack/react-start/server");
          token = getRequest().headers.get("x-vercel-oidc-token") ?? "";
        } catch {
          token = "";
        }
      }
      if (!token) token = process.env.VERCEL_OIDC_TOKEN ?? "";
    }
    if (!token) return { ok: false, reason: "spento", error: "Il riconoscimento automatico funziona solo sull'app pubblicata su Vercel." };

    // I modelli gratuiti sono spesso occupati: si provano uno dopo l'altro, e poi un secondo giro dopo una pausa.
    // Un giro solo: anche i tentativi falliti consumano il limite gratuito della giornata.
    // Dopo il primo giro andato a vuoto, una pausa e un secondo tentativo sui primi due: spesso si liberano in pochi secondi.
    const queue = fallbacks.length > 0 ? [model, ...fallbacks, model, fallbacks[0]] : [model];
    let last: SeenResult = { ok: false, reason: "errore", error: "Il servizio non ha risposto in tempo." };
    for (let turn = 0; turn < queue.length; turn += 1) {
      if (turn > 0) await new Promise((resolve) => setTimeout(resolve, turn === fallbacks.length + 1 ? 6000 : 1200));
      last = await askOnce(url, token, queue[turn], strict, data.image);
      if (last.ok || last.reason !== "errore") return last;
    }
    return last;
  });

async function askOnce(url: string, token: string, model: string, strict: boolean, image: string): Promise<SeenResult> {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 1500,
          ...(strict ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: PROMPT },
            { role: "user", content: [{ type: "text", text: "Che cosa c'è in questa foto? Rispondi solo con il JSON." }, { type: "image_url", image_url: { url: image } }] },
          ],
        }),
        signal: AbortSignal.timeout(28_000),
      });
      if (!res.ok) {
        const body = (await res.text().catch(() => "")).slice(0, 300);
        // Nei registri di Vercel resta il motivo esatto del rifiuto: serve a capire se manca il credito o altro.
        console.warn("[riconoscimento]", model, res.status, body.slice(0, 200));
        if (res.status === 402 || /credit|insufficient|payment|quota|billing|customer_verification/i.test(body)) {
          return { ok: false, reason: "credito", error: "Il credito AI Gateway dell'account Vercel è finito o non è attivo." };
        }
        if (res.status === 429) return { ok: false, reason: "errore", error: "I modelli gratuiti che leggono le foto sono occupati in questo momento: riprova tra un po'." };
        if (res.status === 401 || res.status === 403) return { ok: false, reason: "spento", error: `Vercel non ha accettato l'identità del progetto (${res.status}).` };
        if (res.status === 503) return { ok: false, reason: "errore", error: "I modelli gratuiti che leggono le foto sono fermi in questo momento: riprova tra un po'." };
        return { ok: false, reason: "errore", error: `Il servizio ha risposto ${res.status}.` };
      }
      const json = (await res.json()) as { model?: string; choices?: { message?: { content?: unknown } }[] };
      const content = json.choices?.[0]?.message?.content;
      const seen = readSeen(typeof content === "string" ? content : JSON.stringify(content ?? ""));
      // Quale modello ha risposto e se la risposta era leggibile: serve a scegliere quello giusto.
      console.info("[riconoscimento]", json.model ?? model, seen.ok ? `ok ${seen.pieces.length}` : `${seen.reason}: ${String(content ?? "").slice(0, 160)}`);
      return seen;
    } catch {
      return { ok: false, reason: "errore", error: "Il servizio non ha risposto in tempo." };
    }
}
