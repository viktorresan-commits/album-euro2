import { useEffect, useRef, useState } from "react";

type Props = {
  front: string;
  back: string;
  title: string;
  /** Lato mostrato: l'esterno lo usa per la didascalia e per l'ingrandimento. */
  onSide?: (side: "fronte" | "retro") => void;
};

const TAU = Math.PI * 2;

/**
 * La moneta vera in 3D: due facce, bordo zigrinato, riflessi. Si gira col dito; un tocco la ribalta.
 * Se il 3D non parte (telefono vecchio, WebGL spento) resta l'immagine piatta: nessuna schermata vuota.
 */
export function Coin3D({ front, back, title, onSide }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [side, setSide] = useState<"fronte" | "retro">("fronte");
  const flip = useRef<() => void>(() => {});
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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

      const loader = new THREE.TextureLoader();
      const load = (src: string) =>
        new Promise<import("three").Texture>((resolve, reject) => loader.load(src, resolve, undefined, reject));
      const [frontMap, backMap] = await Promise.all([load(front), load(back)]);
      if (dead) {
        renderer.dispose();
        return;
      }
      for (const map of [frontMap, backMap]) {
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }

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
      const faceMat = (map: import("three").Texture) =>
        new THREE.MeshStandardMaterial({ map, metalness: 0.42, roughness: 0.42, envMapIntensity: 0.85 });
      const face = new THREE.CircleGeometry(1, 96);
      const a = new THREE.Mesh(face, faceMat(frontMap));
      a.position.z = thick / 2;
      const b = new THREE.Mesh(face, faceMat(backMap));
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
      className="coin-stage-3d relative mx-auto size-[212px] cursor-grab touch-pan-y select-none outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-gold"
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (ready) flip.current();
        }
      }}
    >
      {ready ? null : (
        <span className="coin-hero absolute inset-[26px] grid place-items-center overflow-hidden rounded-full bg-cream">
          <img src={front} alt="" className="size-full object-cover" />
        </span>
      )}
    </div>
  );
}
