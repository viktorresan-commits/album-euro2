import { useEffect, useRef, useState } from "react";

type Props = {
  front: string;
  back: string;
  title: string;
  /** Lato mostrato: l'esterno lo usa per la didascalia e per l'ingrandimento. */
  onSide?: (side: "fronte" | "retro") => void;
};

const TAU = Math.PI * 2;
const FACE = 1024;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });
}

/**
 * Prepara una faccia: ritaglia la moneta sul suo bordo (le foto hanno margini bianchi diversi, e fronte e retro
 * devono combaciare), la porta a 1024 punti, ne rinforza i contorni e ricava dal chiaroscuro una mappa del rilievo.
 */
async function prepareFace(src: string): Promise<{ color: HTMLCanvasElement; relief: HTMLCanvasElement }> {
  const img = await loadImage(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const probe = document.createElement("canvas");
  probe.width = w;
  probe.height = h;
  const pctx = probe.getContext("2d", { willReadFrequently: true });
  if (!pctx) throw new Error("canvas");
  pctx.drawImage(img, 0, 0);
  const px = pctx.getImageData(0, 0, w, h).data;
  let x0 = w;
  let x1 = -1;
  let y0 = h;
  let y1 = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (Math.min(px[i], px[i + 1], px[i + 2]) < 232) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) {
    x0 = 0;
    y0 = 0;
    x1 = w - 1;
    y1 = h - 1;
  }
  // Una moneta tagliata dal bordo della foto dà un riquadro non quadrato: vale il lato più lungo.
  const r = (Math.max(x1 - x0, y1 - y0) + 1) / 2 * 0.99;
  const cx = x1 - x0 >= y1 - y0 ? (x0 + x1 + 1) / 2 : x0 === 0 ? x1 + 1 - r / 0.99 : x0 + r / 0.99;
  const cy = y1 - y0 >= x1 - x0 ? (y0 + y1 + 1) / 2 : y0 === 0 ? y1 + 1 - r / 0.99 : y0 + r / 0.99;

  const color = document.createElement("canvas");
  color.width = FACE;
  color.height = FACE;
  const ctx = color.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#b9b4a6";
  ctx.fillRect(0, 0, FACE, FACE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2, 0, 0, FACE, FACE);

  // Contorni più netti: maschera di contrasto su un passaggio sfocato dello stesso disegno.
  const soft = document.createElement("canvas");
  soft.width = FACE;
  soft.height = FACE;
  const sctx = soft.getContext("2d", { willReadFrequently: true });
  if (!sctx) throw new Error("canvas");
  sctx.filter = "blur(2.2px)";
  sctx.drawImage(color, 0, 0);
  const sharp = ctx.getImageData(0, 0, FACE, FACE);
  const blur = sctx.getImageData(0, 0, FACE, FACE).data;
  const relief = document.createElement("canvas");
  relief.width = FACE;
  relief.height = FACE;
  const rctx = relief.getContext("2d");
  if (!rctx) throw new Error("canvas");
  const high = rctx.createImageData(FACE, FACE);
  const d = sharp.data;
  for (let i = 0; i < d.length; i += 4) {
    let detail = 0;
    for (let c = 0; c < 3; c += 1) {
      const diff = d[i + c] - blur[i + c];
      detail += diff;
      d[i + c] = Math.max(0, Math.min(255, d[i + c] + diff * 0.9));
    }
    // Rilievo: il chiaroscuro largo più il dettaglio fine, così le incisioni prendono luce quando la giri.
    const lum = (blur[i] * 3 + blur[i + 1] * 6 + blur[i + 2]) / 10;
    const v = Math.max(0, Math.min(255, 128 + (lum - 128) * 0.55 + detail * 0.9));
    high.data[i] = v;
    high.data[i + 1] = v;
    high.data[i + 2] = v;
    high.data[i + 3] = 255;
  }
  ctx.putImageData(sharp, 0, 0);
  rctx.putImageData(high, 0, 0);
  return { color, relief };
}

/**
 * La moneta vera in 3D: due facce, bordo zigrinato, riflessi. Si gira col dito; un tocco la ribalta.
 * Se il 3D non parte (telefono vecchio, WebGL spento) resta l'immagine piatta: nessuna schermata vuota.
 */
/** Media e scarto del colore in una corona della faccia (raggi in frazione del raggio della moneta). */
function zoneStats(px: Uint8ClampedArray, from: number, to: number) {
  const sum = [0, 0, 0];
  let lumSum = 0;
  let lumSq = 0;
  let n = 0;
  const half = FACE / 2;
  for (let y = 0; y < FACE; y += 4) {
    for (let x = 0; x < FACE; x += 4) {
      const d = Math.hypot(x - half, y - half) / half;
      if (d < from || d > to) continue;
      const i = (y * FACE + x) * 4;
      sum[0] += px[i];
      sum[1] += px[i + 1];
      sum[2] += px[i + 2];
      const l = (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10;
      lumSum += l;
      lumSq += l * l;
      n += 1;
    }
  }
  const count = Math.max(1, n);
  const mean = lumSum / count;
  return { rgb: sum.map((v) => v / count), spread: Math.sqrt(Math.max(1, lumSq / count - mean * mean)) };
}

/**
 * Fronte e retro arrivano da foto fatte con luci diverse: il retro viene portato ai toni del fronte,
 * separatamente per l'anello esterno e per il disco centrale, così sembrano le due facce della stessa moneta.
 * Cambia luce e colore, non il disegno.
 */
function matchTone(front: HTMLCanvasElement, back: HTMLCanvasElement) {
  const fctx = front.getContext("2d", { willReadFrequently: true });
  const bctx = back.getContext("2d", { willReadFrequently: true });
  if (!fctx || !bctx) return;
  const f = fctx.getImageData(0, 0, FACE, FACE).data;
  const image = bctx.getImageData(0, 0, FACE, FACE);
  const b = image.data;
  const zones = ([[0, 0.6], [0.8, 0.96]] as const).map(([from, to]) => {
    const want = zoneStats(f, from, to);
    const have = zoneStats(b, from, to);
    return { want, have, gain: Math.max(0.8, Math.min(2.4, want.spread / have.spread)) };
  });
  const half = FACE / 2;
  for (let y = 0; y < FACE; y += 1) {
    for (let x = 0; x < FACE; x += 1) {
      const d = Math.hypot(x - half, y - half) / half;
      if (d > 1.02) continue;
      // 0 al centro, 1 sull'anello, con un passaggio morbido al confine tra i due metalli.
      const w = Math.max(0, Math.min(1, (d - 0.64) / 0.12));
      const i = (y * FACE + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const inner = (b[i + c] - zones[0].have.rgb[c]) * zones[0].gain + zones[0].want.rgb[c];
        const outer = (b[i + c] - zones[1].have.rgb[c]) * zones[1].gain + zones[1].want.rgb[c];
        b[i + c] = Math.max(0, Math.min(255, inner * (1 - w) + outer * w));
      }
    }
  }
  bctx.putImageData(image, 0, 0);
}

export function Coin3D({ front, back, title, onSide }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [side, setSide] = useState<"fronte" | "retro">("fronte");
  const flip = useRef<() => void>(() => {});
  // Se il 3D non parte (telefono senza WebGL, file non scaricato) la moneta gira lo stesso, in piano.
  const [flat, setFlat] = useState(false);
  const flipFlat = () => {
    setFlat((was) => {
      const next = !was;
      const now = next ? "retro" : "fronte";
      setSide(now);
      sideCb.current?.(now);
      return next;
    });
  };
  const sideCb = useRef(onSide);
  sideCb.current = onSide;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let dead = false;
    let cleanup = () => {};
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
      if (dead) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.92;
      const canvas = renderer.domElement;
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      canvas.setAttribute("aria-hidden", "true");

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
      camera.position.set(0, 0, 5.2);
      const key = new THREE.DirectionalLight(0xfff1cf, 1.5);
      key.position.set(-2.5, 3, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x8fb2ff, 1.1);
      rim.position.set(3, -1.5, -3);
      scene.add(rim);

      const [frontFace, backFace] = await Promise.all([prepareFace(front), prepareFace(back)]);
      matchTone(frontFace.color, backFace.color);
      if (dead) {
        renderer.dispose();
        return;
      }
      const sharpness = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      const asMap = (canvas: HTMLCanvasElement, colour: boolean) => {
        const map = new THREE.CanvasTexture(canvas);
        if (colour) map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = sharpness;
        return map;
      };
      const frontMap = asMap(frontFace.color, true);
      const backMap = asMap(backFace.color, true);
      const frontRelief = asMap(frontFace.relief, false);
      const backRelief = asMap(backFace.relief, false);

      // Zigrinatura del bordo: righe verticali fitte, come sul contorno della 2 euro.
      const reed = document.createElement("canvas");
      reed.width = 8;
      reed.height = 2;
      const rctx = reed.getContext("2d");
      if (rctx) {
        rctx.fillStyle = "#9a9a9a";
        rctx.fillRect(0, 0, 8, 2);
        rctx.fillStyle = "#ffffff";
        rctx.fillRect(0, 0, 4, 2);
      }
      const reedMap = new THREE.CanvasTexture(reed);
      reedMap.wrapS = THREE.RepeatWrapping;
      reedMap.repeat.set(150, 1);

      const thick = 0.17;
      const coin = new THREE.Group();
      const faceMat = (map: import("three").Texture, relief: import("three").Texture) =>
        new THREE.MeshStandardMaterial({ map, bumpMap: relief, bumpScale: 2.4, metalness: 0.48, roughness: 0.4, envMapIntensity: 0.85 });
      const face = new THREE.CircleGeometry(1, 96);
      const a = new THREE.Mesh(face, faceMat(frontMap, frontRelief));
      a.position.z = thick / 2;
      const b = new THREE.Mesh(face, faceMat(backMap, backRelief));
      b.position.z = -thick / 2;
      b.rotation.y = Math.PI;
      const edgeGeo = new THREE.CylinderGeometry(1, 1, thick, 96, 1, true);
      edgeGeo.rotateX(Math.PI / 2);
      const edgeMat = new THREE.MeshStandardMaterial({ color: 0xcfd2d6, metalness: 0.95, roughness: 0.3, bumpMap: reedMap, bumpScale: 0.6, map: reedMap, envMapIntensity: 1.3 });
      const edge = new THREE.Mesh(edgeGeo, edgeMat);
      coin.add(a, b, edge);
      scene.add(coin);

      const size = () => {
        const w = el.clientWidth || 1;
        const h = el.clientHeight || 1;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      size();
      const watcher = new ResizeObserver(size);
      watcher.observe(el);
      el.appendChild(canvas);

      // Stato: angolo attorno all'asse verticale (y) e inclinazione (x). «target» è la faccia su cui si posa.
      let ry = calm ? 0 : -TAU * 1.25;
      let rx = calm ? 0 : 0.5;
      let vy = 0;
      let target = 0;
      let dragging = false;
      let moved = 0;
      let lastX = 0;
      let lastY = 0;
      let lastT = 0;
      let visible = true;
      let frame = 0;
      let shown: "fronte" | "retro" = "fronte";
      const t0 = performance.now();

      const tell = () => {
        const turned = Math.abs(Math.round(target / Math.PI)) % 2 === 1;
        const next = turned ? "retro" : "fronte";
        if (next !== shown) {
          shown = next;
          setSide(next);
          sideCb.current?.(next);
        }
      };
      flip.current = () => {
        target += Math.PI;
        tell();
        wake();
      };

      const down = (e: PointerEvent) => {
        dragging = true;
        moved = 0;
        lastX = e.clientX;
        lastY = e.clientY;
        lastT = performance.now();
        vy = 0;
        wake();
      };
      const move = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        const now = performance.now();
        moved += Math.abs(dx) + Math.abs(dy);
        ry += dx * 0.012;
        rx = Math.max(-0.6, Math.min(0.6, rx + dy * 0.006));
        // Slancio: mediato e con un tetto, altrimenti due eventi ravvicinati la farebbero girare dieci volte.
        vy = vy * 0.5 + Math.max(-0.008, Math.min(0.008, (dx * 0.012) / Math.max(8, now - lastT))) * 0.5;
        lastX = e.clientX;
        lastY = e.clientY;
        lastT = now;
      };
      const up = () => {
        if (!dragging) return;
        dragging = false;
        if (moved < 6) {
          target += Math.PI;
        } else {
          // Si posa sulla faccia più vicina a dove la porterebbe lo slancio.
          target = Math.round((ry + vy * 120) / Math.PI) * Math.PI;
        }
        tell();
      };
      el.addEventListener("pointerdown", down);
      // Movimento e rilascio si ascoltano sulla finestra: il dito esce spesso dal riquadro mentre gira la moneta.
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);

      const seen = new IntersectionObserver((rows) => {
        visible = rows[0]?.isIntersecting ?? true;
        if (visible) wake();
      });
      seen.observe(el);

      let last = performance.now();
      const tick = (now: number) => {
        frame = 0;
        const dt = Math.min(48, now - last);
        last = now;
        if (!dragging) {
          const k = 1 - Math.exp(-dt / 190);
          ry += (target - ry) * k;
          rx += (0 - rx) * k;
        }
        const idle = calm ? 0 : Math.sin((now - t0) / 1700) * 0.16;
        coin.rotation.y = ry + (dragging ? 0 : idle);
        coin.rotation.x = rx + (calm ? 0 : Math.sin((now - t0) / 2300) * 0.05);
        renderer.render(scene, camera);
        const settled = !dragging && Math.abs(target - ry) < 0.002 && Math.abs(rx) < 0.002;
        if (visible && !document.hidden && !(calm && settled)) frame = requestAnimationFrame(tick);
      };
      function wake() {
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(tick);
        }
      }
      const onShow = () => {
        if (!document.hidden) wake();
      };
      document.addEventListener("visibilitychange", onShow);
      wake();
      el.dataset.coin3d = "on";
      setReady(true);

      cleanup = () => {
        cancelAnimationFrame(frame);
        watcher.disconnect();
        seen.disconnect();
        document.removeEventListener("visibilitychange", onShow);
        el.removeEventListener("pointerdown", down);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        canvas.remove();
        face.dispose();
        edgeGeo.dispose();
        edgeMat.dispose();
        (a.material as import("three").Material).dispose();
        (b.material as import("three").Material).dispose();
        frontMap.dispose();
        backMap.dispose();
        frontRelief.dispose();
        backRelief.dispose();
        reedMap.dispose();
        envTarget.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        delete el.dataset.coin3d;
      };
      if (dead) cleanup();
    })().catch(() => {
      if (!dead && el) el.dataset.coin3d = "off";
    });

    return () => {
      dead = true;
      cleanup();
    };
  }, [front, back]);

  return (
    <div
      ref={host}
      role="button"
      tabIndex={0}
      aria-label={`${title}: stai guardando il ${side}. Tocca per girarla, trascina per ruotarla.`}
      className="coin-stage-3d relative mx-auto size-[252px] cursor-grab touch-pan-y select-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-gold"
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (ready) flip.current();
          else flipFlat();
        }
      }}
      onClick={() => {
        if (!ready) flipFlat();
      }}
    >
      <span className="coin-orbit" aria-hidden="true" />
      <span className="coin-beam" aria-hidden="true" />
      {ready ? null : (
        <span className="coin-flat absolute inset-[32px]" data-flipped={flat ? "1" : "0"}>
          <span className="coin-hero absolute inset-0 grid place-items-center overflow-hidden rounded-full bg-cream">
            <img src={front} alt="" className="size-full object-cover" />
          </span>
          <span className="coin-flat-back absolute inset-0 grid place-items-center overflow-hidden rounded-full bg-cream">
            <img src={back} alt="" className="size-full object-cover" />
          </span>
        </span>
      )}
    </div>
  );
}
