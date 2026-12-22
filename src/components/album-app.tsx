/* eslint-disable @typescript-eslint/ban-ts-comment -- il file è stato ricostruito dal bundle: i tipi espliciti non ci sono più, il controllo sta nei moduli importati */
// @ts-nocheck
import { ordinaryCat } from "@/data/ordinarie-cat";
import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { Close as DialogClose, Content as DialogContent, Description as DialogDescription, Overlay as DialogOverlay, Portal as DialogPortal, Root as Dialog, Title as DialogTitle } from "@radix-ui/react-dialog";
import { Check, ChevronDown, ChevronLeft, Minus, Plus, X, ZoomIn } from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import { AlbumSegments, AlbumToolbar, AppHeader, BottomNav, BottomSheet, FilterSheet, MoreSheet, PlusSheet, SHEET_SPRING } from "@/components/album-chrome";
import { Coin3D } from "@/components/coin-3d";
import { PriceTimeline } from "@/components/price-timeline";
import { holdScroll, leaveView, onViewBack, useBackClose } from "@/lib/back-stack";
import { COINS } from "@/data/coins";
import { mergeEntries, ordinaryEntries } from "@/data/entries";
import { ORDINARY_FACES } from "@/data/ordinarie";
import { ordinaryImg, ordinaryBack } from "@/data/ordinarie-img";
import { albumTotals, setContribution } from "@/data/album-totals";
import { UPCOMING_PHOTOS, UPCOMING_YEAR, circulatedUnit, formatEUR, formatFace, gradeUnit, latestSighting, marketQuote, pieceStates, quotedUnit, valueOrigin } from "@/data/values";
import { backupSummary, exportBackup, parseBackup } from "@/lib/backup";
import { FACTS, formatIssued, MINT_CITY } from "@/data/facts";
import { formatMintage, RARITY_NAME, rarityDetail, rarityOf } from "@/data/rarity";
import { Flag } from "@/components/flags";
import { HomeHero } from "@/components/home-hero";
import { SET_KINDS, orderFaces } from "@/lib/collection";
import { MappaEuro } from "@/components/mappa-euro";
import { OrdinaryBoard } from "@/components/ordinarie-board";
import { Cofanetti } from "@/components/cofanetti";
import { MintRows } from "@/components/mint-rows";
import { Trova } from "@/components/trova";
import { Storico } from "@/components/storico";
import { Rare } from "@/components/rare";
import { PriceCompare } from "@/components/price-compare";
import { Valore } from "@/components/valore";
import { Spark } from "@/components/value-chart";
import { todayISO } from "@/lib/album-insights";
import { APP_RELEASE_LABEL } from "@/lib/release";
import { duplicatesOf, GRADES, gradeLabel, holdingOf, TRADE_STATUSES, useCollection } from "@/lib/collection";
import { lookupAskingPrice, priceSearchAvailable } from "@/lib/price-lookup";
import { filterAlbum } from "@/lib/album-filter";
import { coinsToCsv, coinsToText, downloadText, setsToCsv, setsToText, tradesToText, variantsToCsv, variantsToText } from "@/lib/export";
import { importSummary, parseHistoricalImport } from "@/lib/price-history";
import { PhotoMatch } from "@/components/photo-match";
import { loadShot } from "@/lib/photos";
import { ownCoinFace } from "@/lib/recognize";
import { mintPlan, ownedMintLetters } from "@/lib/mint-variants";

const COUNTRY_CHIPS = Array.from([...COINS, ...ORDINARY_FACES].reduce((map, coin) => map.set(coin.country, coin.code), new Map()), ([country, code]) => ({
	country,
	code
})).sort((a, b) => a.country.localeCompare(b.country, "it"));
function coinSrc(id) {
	return `/coins/${id}.webp`;
}
function coinSrcSet(id) {
	return `/coins/sm/${id}.webp 192w, /coins/${id}.webp 512w`;
}
/** Carta vecchia fino al 2006; San Marino e Vaticano l'hanno tenuta anche sulle commemorative del 2007. */
function oldMap(year, id = "") {
	// Sulle monete ordinarie la carta nuova arriva nel 2008 per Italia, San Marino, Vaticano, Austria e Portogallo (fonte: BCE).
	return year < 2007 || (year === 2007 && /^((sm|va)-|ord-(it|sm|va|at|pt)-)/.test(id));
}
function commonSrc(year, id = "") {
	return ordinaryBack(id, oldMap(year, id)) ?? (oldMap(year, id) ? "/coins/common-2002.webp" : "/coins/common-2007.webp");
}
function CoinFace({ id, alt, owned, className, mark, sizes = "96px", hero = false, year }) {
	// Annunciata e non ancora uscita: la foto non esiste, si mostra subito la sigla.
	const upcoming = /^[a-z]{2}-(\d{4})-\d+$/.test(id) && Number(id.slice(3, 7)) >= UPCOMING_YEAR && !UPCOMING_PHOTOS.has(id);
	const [failed, setFailed] = useState(upcoming);
	// Un'immagine che non arriva si riprova da sola tre volte prima di mostrare la sigla: sul telefono capita spesso.
	const [attempt, setAttempt] = useState(0);
	const imgRef = useRef(null);
	const retryTimer = useRef(0);
	const code = mark || id.slice(0, 2).toUpperCase();
	const src = ordinaryImg(id) ?? (mark && year ? commonSrc(year) : coinSrc(id));
	const retry = () => {
		window.clearTimeout(retryTimer.current);
		if (attempt >= 3) {
			setFailed(true);
			return;
		}
		retryTimer.current = window.setTimeout(() => setAttempt((n) => n + 1), 900 * (attempt + 1));
	};
	useEffect(() => {
		setFailed(upcoming);
		setAttempt(0);
		return () => window.clearTimeout(retryTimer.current);
	}, [id, src]);
	useEffect(() => {
		const img = imgRef.current;
		if (img?.complete && img.naturalWidth === 0) retry();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [id, src, attempt]);
	return jsx("span", {
		className: (hero ? "coin-hero" : owned === false ? "coin-missing" : "coin-well") + " grid min-w-0 shrink-0 place-items-center overflow-hidden rounded-full bg-cream" + (className ? ` ${className}` : " size-24"),
		children: failed ? jsx("span", {
			className: "font-display text-sm font-semibold text-ink",
			children: code
		}) : jsx("img", {
			ref: imgRef,
			src,
			srcSet: mark ? void 0 : coinSrcSet(id),
			sizes,
			alt,
			loading: "lazy",
			decoding: "async",
			className: "size-full min-w-0 object-cover",
			onError: retry
		}, attempt)
	});
}
function clamp(n, min, max) {
	return Math.min(max, Math.max(min, n));
}
let zoomTouchedAt = 0;
function CoinZoom({ shot, onClose }) {
	useBackClose(onClose);
	const [scale, setScale] = useState(1);
	const [origin, setOrigin] = useState({
		x: 0,
		y: 0
	});
	const scaleRef = useRef(1);
	const originRef = useRef({
		x: 0,
		y: 0
	});
	const pointers = useRef(new Map());
	const pinch = useRef({
		dist: 0,
		scale: 1
	});
	const pan = useRef({
		x: 0,
		y: 0,
		ox: 0,
		oy: 0
	});
	const lastTap = useRef(0);
	const [lowRes, setLowRes] = useState(false);
	useEffect(() => {
		function onKey(e) {
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				onClose();
			}
			if (e.key === "+" || e.key === "=") applyScale(scaleRef.current + .4);
			if (e.key === "-") applyScale(scaleRef.current - .4);
		}
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [onClose]);
	function applyScale(next) {
		const value = clamp(next, 1, 5);
		scaleRef.current = value;
		setScale(value);
		if (value === 1) {
			originRef.current = {
				x: 0,
				y: 0
			};
			setOrigin({
				x: 0,
				y: 0
			});
		}
	}
	function pairDist() {
		const pts = [...pointers.current.values()];
		if (pts.length < 2) return 0;
		return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
	}
	function onPointerDown(e) {
		e.currentTarget.setPointerCapture(e.pointerId);
		pointers.current.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY
		});
		if (pointers.current.size >= 2) {
			pinch.current = {
				dist: pairDist(),
				scale: scaleRef.current
			};
			return;
		}
		pan.current = {
			x: e.clientX,
			y: e.clientY,
			ox: originRef.current.x,
			oy: originRef.current.y
		};
		const now = Date.now();
		if (now - lastTap.current < 280) applyScale(scaleRef.current > 1.2 ? 1 : 2.6);
		lastTap.current = now;
	}
	function onPointerMove(e) {
		if (!pointers.current.has(e.pointerId)) return;
		pointers.current.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY
		});
		if (pointers.current.size >= 2 && pinch.current.dist > 0) {
			applyScale(pinch.current.scale * (pairDist() / pinch.current.dist));
			return;
		}
		if (pointers.current.size === 1 && scaleRef.current > 1) {
			const next = {
				x: pan.current.ox + (e.clientX - pan.current.x),
				y: pan.current.oy + (e.clientY - pan.current.y)
			};
			originRef.current = next;
			setOrigin(next);
		}
	}
	function onPointerUp(e) {
		pointers.current.delete(e.pointerId);
		if (pointers.current.size < 2) pinch.current.dist = 0;
	}
	return jsxs("div", {
		className: "pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-ink/95",
		"data-coin-zoom": "",
		// Segno ogni tocco sull'ingrandimento: la scheda sotto lo riceve come «tocco fuori» solo a click finito.
		onPointerDownCapture: () => {
			zoomTouchedAt = Date.now();
		},
		role: "dialog",
		"aria-modal": "true",
		"aria-label": shot.alt,
		children: [
			jsxs("div", {
				className: "flex items-center justify-between gap-3 px-4 pt-4",
				children: [jsxs("p", {
					className: "flex min-w-0 items-center gap-2 text-sm",
					children: [jsx(Flag, {
						code: shot.code,
						className: "h-3.5 w-5"
					}), jsx("span", {
						className: "truncate",
						children: shot.caption
					})]
				}), jsx("button", {
					type: "button",
					className: "grid size-11 shrink-0 place-items-center rounded-full text-cream",
					onClick: onClose,
					"aria-label": "Chiudi ingrandimento",
					children: jsx(X, { className: "size-5" })
				})]
			}),
			lowRes ? jsx("p", {
				className: "px-4 pt-1 text-xs text-muted",
				children: "Immagine a bassa risoluzione"
			}) : null,
			jsx("div", {
				className: "flex flex-1 touch-none items-center justify-center overflow-hidden",
				onPointerDown,
				onPointerMove,
				onPointerUp,
				onPointerCancel: onPointerUp,
				children: jsx("img", {
					src: shot.src,
					alt: shot.alt,
					draggable: false,
					className: "coin-well size-[min(88vw,68dvh)] rounded-full bg-cream object-cover",
					style: { transform: `translate(${origin.x}px, ${origin.y}px) scale(${scale})` },
					onLoad: (event) => {
						const image = event.currentTarget;
						setLowRes(image.naturalWidth < 400 || image.naturalHeight < 400);
					}
				})
			}),
			jsxs("div", {
				className: "flex items-center justify-center gap-3 px-4 pb-8",
				children: [
					jsx("button", {
						type: "button",
						className: "grid size-11 place-items-center rounded-full bg-raised ring-1 ring-line",
						"aria-label": "Riduci",
						onClick: () => applyScale(scale - .5),
						children: jsx(Minus, { className: "size-4" })
					}),
					jsxs("span", {
						className: "w-16 text-center text-sm tabular-nums text-muted",
						children: [Math.round(scale * 100), "%"]
					}),
					jsx("button", {
						type: "button",
						className: "grid size-11 place-items-center rounded-full bg-gold text-ink",
						"aria-label": "Ingrandisci ancora",
						onClick: () => applyScale(scale + .5),
						children: jsx(Plus, { className: "size-4" })
					})
				]
			})
		]
	});
}
function Stars({ n }) {
	return jsx("span", {
		className: "inline-flex gap-0.5",
		"aria-label": `Rarità ${n} su 5, ${RARITY_NAME[n]}, ${rarityDetail(n)}`,
		children: [
			1,
			2,
			3,
			4,
			5
		].map((i) => jsx("span", {
			"aria-hidden": "true",
			className: i <= n ? "text-gold" : "text-muted-2/45",
			children: "★"
		}, i))
	});
}
/** Riga sotto la moneta in vetrina: stelle di rarità e prezzo. */
function groupOf(coin) {
	if (!coin.custom) return coin.country;
	return coin.year < 2004 ? "Prima del 2004" : "Altre emissioni";
}
function matchesQuery(coin, query) {
	if (!query) return true;
	return `${coin.title} ${coin.description} ${coin.country} ${coin.code} ${coin.year}`.toLocaleLowerCase("it").includes(query);
}
export function AlbumApp() {
	const holdings = useCollection((s) => s.holdings);
	const setQty = useCollection((s) => s.setQty);
	const setGrade = useCollection((s) => s.setGrade);
	const setForTrade = useCollection((s) => s.setForTrade);
	const setNote = useCollection((s) => s.setNote);
	const setValue = useCollection((s) => s.setValue);
	const setPaid = useCollection((s) => s.setPaid);
	const addSighting = useCollection((s) => s.addSighting);
	const removeSighting = useCollection((s) => s.removeSighting);
	const toggleMint = useCollection((s) => s.toggleMint);
	const customCoins = useCollection((s) => s.customCoins ?? []);
	const sets = useCollection((s) => s.sets ?? []);
	useEffect(() => {
		let done = [];
		try {
			done = JSON.parse(window.localStorage.getItem("album:sets:messe") || "[]");
		} catch {
			done = [];
		}
		const seen = new Set(Array.isArray(done) ? done : []);
		let changed = false;
		for (const set of sets) {
			for (const raw of set.contents ?? []) {
				const id = String(raw).split("@")[0];
				if (!id) continue;
				const key = `${set.id}:${id}`;
				if (seen.has(key)) continue;
				seen.add(key);
				changed = true;
				const cur = holdings[id];
				if (cur && cur.qty > 0) continue;
				setQty(id, 1);
				if (set.grade) setGrade(id, set.grade);
			}
		}
		if (changed) {
			try {
				window.localStorage.setItem("album:sets:messe", JSON.stringify([...seen].slice(-4000)));
			} catch {
				// memoria piena: si riprova al prossimo cambio
			}
		}
	}, [sets, holdings, setQty, setGrade]);
	const addCustom = useCollection((s) => s.addCustom);
	const updateCustom = useCollection((s) => s.updateCustom);
	const removeCustom = useCollection((s) => s.removeCustom);
	const addSet = useCollection((s) => s.addSet);
	const updateSet = useCollection((s) => s.updateSet);
	const removeSet = useCollection((s) => s.removeSet);
	const metal = useCollection((s) => s.metal ?? {
		argento: null,
		oro: null
	});
	const dismissMintReview = useCollection((s) => s.dismissMintReview);
	const recordSnapshot = useCollection((s) => s.recordSnapshot);
	const priceJob = useCollection((s) => s.priceJob);
	const [view, setView] = useState("album");
	const [layout, setLayout] = useState("vetrina");
	const [query, setQuery] = useState("");
	const [year, setYear] = useState("tutti");
	const [country, setCountry] = useState("tutti");
	const [bucket, setBucket] = useState("tutte");
	const [scope, setScope] = useState("commemorative");
	const [focus, setFocus] = useState(null);
	const [onlyCommon, setOnlyCommon] = useState(false);
	const [openId, setOpenId] = useState(null);
	const [exportOpen, setExportOpen] = useState(false);
	const [zoom, setZoom] = useState(null);
	const [addOpen, setAddOpen] = useState(false);
	const [offline, setOffline] = useState(false);
	const [uiReady, setUiReady] = useState(false);
	const [sort, setSort] = useState("anno");
	const [exploreTab, setExploreTab] = useState("paesi");
	const [filterOpen, setFilterOpen] = useState(false);
	const [plusOpen, setPlusOpen] = useState(false);
	const [moreOpen, setMoreOpen] = useState(false);
	const [photoOpen, setPhotoOpen] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);
	const [newSet, setNewSet] = useState(0);
	const [compareId, setCompareId] = useState(null);
	const [canSearch, setCanSearch] = useState(false);
	useEffect(() => {
		try {
			const raw = localStorage.getItem("album-euro2-ui");
			if (raw) {
				const saved = JSON.parse(raw);
				const moved = { catalogo: "album", trova: "esplora", mappa: "esplora", cofanetti: "album", doppioni: "album" };
				const next = moved[saved.view] ?? saved.view;
				if (["album", "esplora", "valore", "classifica", "scambi", "rare", "storico"].includes(next)) setView(next);
				if (saved.view === "mappa") setExploreTab("mappa");
				else if (["paesi", "anni", "mappa"].includes(saved.exploreTab)) setExploreTab(saved.exploreTab);
				if (saved.view === "doppioni") setBucket("doppioni");
				else if (["tutte", "album", "mancanti", "doppioni", "scambio", "zecca"].includes(saved.bucket)) setBucket(saved.bucket);
				if (["anno", "paese", "valore", "rarita"].includes(saved.sort)) setSort(saved.sort);
				if (saved.year !== void 0) setYear(saved.year);
				if (saved.country) setCountry(saved.country);
				if (saved.layout === "elenco" || saved.layout === "vetrina") setLayout(saved.layout);
				if (saved.view === "cofanetti" || saved.scope === "cofanetti") setScope("cofanetti");
				else if (saved.scope === "ordinarie") setScope("ordinarie");
			}
		} catch {
			/* preferenze illeggibili: si resta sui filtri di partenza */
		}
		setUiReady(true);
	}, []);
	useEffect(() => {
		if (!uiReady) return;
		localStorage.setItem("album-euro2-ui", JSON.stringify({
			view,
			year,
			country,
			bucket,
			layout,
			scope,
			sort,
			exploreTab
		}));
	}, [
		uiReady,
		view,
		year,
		country,
		bucket,
		layout,
		scope,
		sort,
		exploreTab
	]);
	useEffect(() => {
		let live = true;
		priceSearchAvailable().then((on) => {
			if (live) setCanSearch(on === true);
		}).catch(() => {
			if (live) setCanSearch(false);
		});
		return () => {
			live = false;
		};
	}, []);
	useEffect(() => {
		navigator.storage?.persist?.();
		if ("serviceWorker" in navigator) {
			if (import.meta.env.DEV) {
				navigator.serviceWorker.getRegistrations().then((regs) => {
					for (const reg of regs) void reg.unregister();
				});
			} else {
				void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
			}
		}
		const sync = () => setOffline(!navigator.onLine);
		sync();
		window.addEventListener("online", sync);
		window.addEventListener("offline", sync);
		return () => {
			window.removeEventListener("online", sync);
			window.removeEventListener("offline", sync);
		};
	}, []);
	const q = query.trim().toLocaleLowerCase("it");
	const entries = useMemo(() => [...mergeEntries(customCoins), ...ordinaryEntries()], [customCoins]);
	const byId = useMemo(() => Object.fromEntries(entries.map((coin) => [coin.id, coin])), [entries]);
	// Cofanetti in home: dal più recente, con la prima moneta come copertina e quanto aggiungono al totale.
	const homeBoxes = useMemo(() => [...sets].sort((x, y) => y.year - x.year || x.title.localeCompare(y.title, "it")).map((set) => {
		const pieces = set.freePieces ?? [];
		const faces = orderFaces([...set.contents.map((raw) => ({ key: raw, src: `/coins/sm/${String(raw).split("@")[0]}.webp` })), ...pieces.filter((piece) => piece.thumb).map((piece) => ({ key: piece.id, src: piece.thumb }))], set.faceOrder).map((face) => face.src);
		const count = set.contents.length + pieces.reduce((sum, piece) => sum + Math.max(1, piece.qty), 0);
		return {
			id: set.id,
			title: set.title,
			year: set.year,
			cover: faces[0] ?? null,
			covers: faces.slice(0, 3),
			count,
			kind: SET_KINDS.find((kind) => kind.id === set.kind)?.label ?? "",
			value: setContribution({ ...set, freePieces: pieces }, { byId, metal: { argento: metal?.argento ?? null, oro: metal?.oro ?? null }, holdings }),
		};
	}), [sets, byId, metal, holdings]);
	const totals = useMemo(() => albumTotals(entries, holdings, sets, metal), [
		entries,
		holdings,
		metal,
		sets
	]);
	const [storeReady, setStoreReady] = useState(false);
	useEffect(() => {
		setStoreReady(useCollection.persist.hasHydrated());
		return useCollection.persist.onFinishHydration(() => setStoreReady(true));
	}, []);
	useEffect(() => {
		if (!storeReady) return;
		recordSnapshot({
			date: todayISO(),
			nominal: totals.nominal,
			estimated: totals.estimated,
			valued: totals.valued,
			pieces: totals.pieces
		});
	}, [
		storeReady,
		totals.nominal,
		totals.estimated,
		totals.valued,
		totals.pieces,
		recordSnapshot
	]);
	const filterBase = useMemo(() => ({
		scope: scope === "ordinarie" ? "ordinarie" : "commemorative",
		view: "catalogo",
		year,
		country,
		bucket,
		layout,
		onlyCommon,
		query: q,
		focus
	}), [bucket, country, focus, layout, onlyCommon, q, scope, year]);
	const filtered = useMemo(() => filterAlbum(entries, holdings, sets, filterBase).filter((coin) => !coin.ordinary), [entries, filterBase, holdings, sets]);
	const quickCounts = useMemo(() => {
		const count = (b) => filterAlbum(entries, holdings, sets, { ...filterBase, scope: "commemorative", bucket: b }).filter((coin) => !coin.ordinary).length;
		return { tutte: count("tutte"), album: count("album"), mancanti: count("mancanti"), doppioni: count("doppioni") };
	}, [entries, filterBase, holdings, sets]);
	const officialOwned = totals.commemorativeOwned;
	const dupCount = entries.reduce((n, c) => n + duplicatesOf(holdingOf(holdings, c.id)), 0);
	const openCoin = openId ? byId[openId] : void 0;
	const dupLine = dupCount > 0 ? ` · ${dupCount} doppion${dupCount > 1 ? "i" : "e"}` : "";
	const valueLine = totals.low === 0 && totals.high === 0 ? "Tocca + per segnare la prima moneta" : (Math.abs(totals.low - totals.high) < 0.005 ? `vale ${formatEUR(totals.high)}` : `vale da ${formatEUR(totals.low)} a ${formatEUR(totals.high)}`) + dupLine;
	const ordinaryOwned = totals.ordinaryOwned ?? 0;
	const scopeCounts = { commemorative: officialOwned, ordinarie: ordinaryOwned, cofanetti: sets.length };
	const mainView = view === "classifica" || view === "storico" ? "valore" : view === "rare" ? "esplora" : view;
	const countryChips = COUNTRY_CHIPS;
	function resetFilters() {
		setFocus(null);
		setYear("tutti");
		setCountry("tutti");
		setBucket("tutte");
		setOnlyCommon(false);
		setSort("anno");
	}
	// Indietro tra le sezioni: torna a quella di prima, nel punto in cui eri.
	useEffect(() => onViewBack((step) => {
		setView(step.view);
		requestAnimationFrame(() => requestAnimationFrame(() => holdScroll(step.y)));
	}), []);
	function remember(next) {
		if (next !== view) leaveView(view, window.scrollY);
	}
	function showAlbum(patch = {}) {
		remember("album");
		setQuery("");
		setFocus(patch.focus ?? null);
		setYear(patch.year ?? "tutti");
		setCountry(patch.country ?? "tutti");
		setBucket(patch.bucket ?? "tutte");
		setOnlyCommon(false);
		setScope(patch.scope ?? "commemorative");
		setView("album");
		window.scrollTo(0, 0);
	}
	function go(next) {
		remember(next);
		setView(next);
		window.scrollTo(0, 0);
	}
	const activeFilters = (country !== "tutti" ? 1 : 0) + (year !== "tutti" ? 1 : 0) + (onlyCommon ? 1 : 0) + (bucket === "scambio" || bucket === "zecca" ? 1 : 0) + (sort !== "anno" ? 1 : 0);
	const tags = [];
	if (focus) tags.push({ label: focus === "rare" ? "Le più rare" : focus === "cheap" ? "Sotto i 5 €" : "Quasi complete", onRemove: () => setFocus(null) });
	if (country !== "tutti") tags.push({ label: country, onRemove: () => setCountry("tutti") });
	if (year !== "tutti") tags.push({ label: year === "prima" ? "Prima del 2004" : String(year), onRemove: () => setYear("tutti") });
	if (scope === "commemorative" && bucket === "scambio") tags.push({ label: "In scambio", onRemove: () => setBucket("tutte") });
	if (scope === "commemorative" && bucket === "zecca") tags.push({ label: "Mi manca una zecca", onRemove: () => setBucket("tutte") });
	if (scope === "commemorative" && onlyCommon) tags.push({ label: "Emissioni comuni", onRemove: () => setOnlyCommon(false) });
	if (scope === "commemorative" && sort !== "anno") tags.push({ label: sort === "paese" ? "Per paese" : sort === "valore" ? "Per valore" : "Per rarità", onRemove: () => setSort("anno") });
	const lastRun = useCollection((st) => st.lastPriceRun);
	const priceLine = priceJob ? `Interrotto: ne restano ${priceJob.ids.length}` : lastRun?.at ? `Ultimo giro completo: ${formatIssued(lastRun.at)}` : "Cerca online i prezzi delle monete in album";
	return (
		<MotionConfig reducedMotion="user">
		<div className="min-h-dvh text-cream">
			{offline ? <p className="bg-raised px-4 py-1 text-center text-xs text-muted">Sei senza rete. L'album funziona lo stesso.</p> : null}
			<AppHeader owned={officialOwned} total={COINS.filter((coin) => coin.year < UPCOMING_YEAR || (holdings[coin.id]?.qty ?? 0) > 0).length} valueLine={valueLine} onValue={() => go("valore")} onMore={() => setMoreOpen(true)} />
			<motion.main key={mainView} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: [0.2, 0.7, 0.2, 1] }} className="mx-auto max-w-3xl px-4 pt-3 pb-32">
				{!uiReady ? null : (
					<>
						{Object.values(holdings).some((row) => row.mintReview) ? (
							<div className="mb-3 flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 ring-1 ring-line">
								<p className="min-w-0 flex-1 text-sm text-cream">Controlla le quantità per zecca.</p>
								<button type="button" className="min-h-11 shrink-0 text-sm text-gold" onClick={() => dismissMintReview()}>
									Ho controllato
								</button>
							</div>
						) : null}
						{priceJob && view !== "esplora" ? (
							<button
								type="button"
								className="mb-3 min-h-11 w-full rounded-2xl bg-surface px-3 text-left text-sm text-cream ring-1 ring-line"
								onClick={() => {
									setExploreTab("paesi");
									go("esplora");
									setTimeout(() => document.getElementById("prezzi")?.scrollIntoView({ block: "start" }), 80);
								}}
							>
								Aggiornamento prezzi interrotto: ne restano {priceJob.ids.length}. Tocca per riprendere.
							</button>
						) : null}
						{view === "scambi" ? (
							<Trades entries={entries} />
						) : view === "classifica" ? (
							<Ranking entries={entries} holdings={holdings} onOpen={setOpenId} onBack={() => go("valore")} />
						) : view === "esplora" ? (
							<Trova
								mode="esplora"
								entries={entries}
								holdings={holdings}
								canSearch={canSearch}
								tab={exploreTab}
								setTab={setExploreTab}
								onOpen={setOpenId}
								onYear={(next) => showAlbum({ year: next, scope: next < 2004 ? "ordinarie" : "commemorative" })}
								onCountry={(next) => showAlbum({ country: next })}
								onAlmost={() => showAlbum({ focus: "quasi", bucket: "mancanti" })}
								onRare={() => go("rare")}
								onCheap={() => showAlbum({ focus: "cheap", bucket: "mancanti" })}
								onZecca={() => showAlbum({ bucket: "zecca" })}
								map={<MappaEuro entries={entries} holdings={holdings} sets={sets} onCountry={(next, nextBucket) => showAlbum({ country: next, bucket: nextBucket })} />}
							/>
						) : view === "rare" ? (
							<Rare entries={entries} holdings={holdings} onOpen={setOpenId} onCompare={setCompareId} onBack={() => go("esplora")} />
						) : view === "storico" ? (
							<Storico entries={entries} holdings={holdings} sets={sets} onOpen={setOpenId} onBack={() => go("valore")} onImport={() => setExportOpen(true)} />
						) : view === "valore" ? (
							<Valore
								entries={entries}
								holdings={holdings}
								totals={totals}
								sets={sets}
								onOpen={setOpenId}
								onRanking={() => go("classifica")}
								onHistory={() => go("storico")}
								onYear={(next) => showAlbum({ year: next })}
							/>
						) : (
							<>
								{scope === "cofanetti" ? (
									<div>
										<div className="album-sticky"><AlbumSegments scope={scope} setScope={setScope} counts={scopeCounts} /></div>
										<div className="h-4" />
										<Cofanetti sets={sets} entries={entries.filter((coin) => !coin.medal)} onAdd={addSet} onUpdate={updateSet} onRemove={removeSet} autoNew={newSet} onOpenCoin={setOpenId} />
									</div>
								) : (
									<Catalog
										head={<AlbumSegments scope={scope} setScope={setScope} counts={scopeCounts} />}
										top={view === "album" && scope === "commemorative" && !q && year === "tutti" && country === "tutti" && bucket === "tutte" && !focus ? (
											<HomeHero
								compact
								entries={entries}
								holdings={holdings}
								low={totals.low}
								high={totals.high}
								onOpen={setOpenId}
								onYear={(next) => showAlbum({ year: Number(next) })}
								onCountry={(next) => showAlbum({ country: next })}
								onMap={() => {
									setExploreTab("mappa");
									go("esplora");
								}}
								onExplore={() => go("esplora")}
								onValue={() => go("valore")}
								boxes={homeBoxes}
								onBoxes={() => {
									setScope("cofanetti");
									window.scrollTo(0, 0);
								}}
							/>
										) : null}
										coins={filtered}
										holdings={holdings}
										query={query}
										setQuery={setQuery}
										year={year}
										country={country}
										bucket={bucket}
										setBucket={(next) => {
											setFocus(null);
											setBucket(next);
										}}
										scope={scope}
										sort={sort}
										counts={quickCounts}
										activeFilters={activeFilters}
										tags={tags}
										onFilters={() => setFilterOpen(true)}
										onMint={toggleMint}
										onOpen={setOpenId}
										onQty={setQty}
										onAdd={() => setAddOpen(true)}
										onReset={resetFilters}
										layout={layout}
										setLayout={setLayout}
									/>
								)}
							</>
						)}
					</>
				)}
			</motion.main>
			<BottomNav active={mainView} onGo={go} onPlus={() => setPlusOpen(true)} />
			{filterOpen ? (
				<FilterSheet
					scope={scope}
					bucket={bucket}
					setBucket={(next) => {
						setFocus(null);
						setBucket(next);
					}}
					country={country}
					setCountry={setCountry}
					countries={countryChips}
					year={year}
					setYear={setYear}
					sort={sort}
					setSort={setSort}
					onlyCommon={onlyCommon}
					setOnlyCommon={setOnlyCommon}
					shown={filtered.length}
					onReset={resetFilters}
					onClose={() => setFilterOpen(false)}
				/>
			) : null}
			{plusOpen ? (
				<PlusSheet
					onClose={() => setPlusOpen(false)}
					onPhoto={() => {
						setPlusOpen(false);
						setPhotoOpen(true);
					}}
					onSearch={() => {
						setPlusOpen(false);
						setSearchOpen(true);
					}}
					onSet={() => {
						setPlusOpen(false);
						setScope("cofanetti");
						go("album");
						setNewSet((n) => n + 1);
					}}
					onCustom={() => {
						setPlusOpen(false);
						setAddOpen(true);
					}}
				/>
			) : null}
			{moreOpen ? (
				<MoreSheet
					release={APP_RELEASE_LABEL}
					priceLine={priceLine}
					onClose={() => setMoreOpen(false)}
					onExport={() => {
						setMoreOpen(false);
						setExportOpen(true);
					}}
					onPrices={() => {
						setMoreOpen(false);
						setExploreTab("paesi");
						go("esplora");
						setTimeout(() => document.getElementById("prezzi")?.scrollIntoView({ block: "start" }), 80);
					}}
					onHistory={() => {
						setMoreOpen(false);
						go("storico");
					}}
				/>
			) : null}
			{photoOpen ? (
				<BottomSheet title="Riconosci da foto" description="Cerco il cerchio della moneta e ti mostro i candidati. La scelta è tua." onClose={() => setPhotoOpen(false)} tall>
					<PhotoMatch
						slot="riconosci"
						mode="album"
						onCoin={(id) => {
							if (holdingOf(holdings, id).qty < 1) setQty(id, 1);
							setPhotoOpen(false);
							setOpenId(id);
						}}
					/>
				</BottomSheet>
			) : null}
			{searchOpen ? (
				<BottomSheet title="Cerca nel catalogo" onClose={() => setSearchOpen(false)} tall>
					<Trova mode="cerca" entries={entries} holdings={holdings} canSearch={false} onOpen={setOpenId} />
				</BottomSheet>
			) : null}
			{openCoin ? (
				<CoinSheet
					key={openCoin.id}
					coin={openCoin}
					holding={holdingOf(holdings, openCoin.id)}
					onClose={() => setOpenId(null)}
					onQty={setQty}
					onGrade={setGrade}
					onTrade={setForTrade}
					onNote={setNote}
					onValue={setValue}
					onPaid={setPaid}
					onSighting={addSighting}
					onDropSighting={removeSighting}
					onMint={toggleMint}
					onZoom={setZoom}
					onUpdate={updateCustom}
					onDelete={(id) => {
						removeCustom(id);
						setOpenId(null);
					}}
					customNote={customCoins.find((coin) => coin.id === openCoin.id)?.note ?? ""}
					canSearch={canSearch}
					sets={sets}
					onOpen={setOpenId}
					onCompare={(id) => setCompareId(id)}
				/>
			) : null}
			{compareId && byId[compareId] ? <PriceCompare coin={byId[compareId]} holding={holdingOf(holdings, compareId)} onSighting={addSighting} onDropSighting={removeSighting} onClose={() => setCompareId(null)} /> : null}
			{exportOpen ? <ExportSheet coins={filtered} all={entries} onClose={() => setExportOpen(false)} /> : null}
			{addOpen ? (
				<AddCoinSheet
					initialYear={year === "prima" ? "2002" : undefined}
					onClose={() => setAddOpen(false)}
					onSave={(draft) => {
						const id = addCustom(draft);
						setAddOpen(false);
						setOpenId(id);
						setScope("commemorative");
						setView("album");
					}}
				/>
			) : null}
			{zoom ? <CoinZoom shot={zoom} onClose={() => setZoom(null)} /> : null}
		</div>
		</MotionConfig>
	);
}
/** Intestazione di gruppo: anno o paese, con quante ne hai. */
function GroupHead({ label, code, owned, all, wide, open, onToggle }) {
	return (
		<li className={(wide ? "col-span-2 " : "") + "group-head mt-2 first:mt-0"} data-group={label} data-open={open ? "1" : "0"}>
			<button type="button" aria-expanded={open} className="flex min-h-12 w-full flex-wrap items-end justify-between gap-x-3 gap-y-2 text-left" onClick={onToggle}>
				<h2 className="flex items-center gap-2 font-display text-[22px] leading-none">
					{code ? <Flag code={code} className="h-4 w-6" /> : null}
					{label}
				</h2>
				<span className="flex items-center gap-1.5 text-[13px] text-muted tabular-nums">
					{owned} di {all}
					<ChevronDown className={"size-5 text-gold transition-transform " + (open ? "rotate-180" : "")} aria-hidden="true" />
				</span>
				<span className="group-bar" aria-hidden="true">
					<span style={{ width: `${all > 0 ? Math.round((owned / all) * 100) : 0}%` }} />
				</span>
			</button>
		</li>
	);
}
/** Segno in alto a destra sulla moneta: spunta se c'è, ×N se sono più d'una. */
function OwnedBadge({ qty }) {
	if (qty > 1)
		return <span className="pointer-events-none absolute -top-0.5 -right-0.5 grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1.5 text-xs font-semibold tabular-nums text-ink">×{qty}</span>;
	return (
		<span className="pointer-events-none absolute -top-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-gold text-ink">
			<Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
		</span>
	);
}
const CoinRow = memo(function CoinRow({ id, title, country, code, year, custom, medal, face, mintage, qty, grade, forTrade, mintLetters, shownValue, shownKind, onOpen, onQty }) {
	const owned = qty > 0;
	const mark = medal ? "Med" : custom ? formatFace(face).replace(/\s*€/, "") : void 0;
	const stars = rarityOf(mintage);
	const extras = [owned && grade ? gradeLabel(grade) : "", forTrade ? "in scambio" : "", mintLetters ? `zecche ${mintLetters}` : ""].filter(Boolean).join(" · ");
	return (
		<li className="flex items-center gap-3 border-b border-line/60 py-2.5">
			<button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpen(id)}>
				<span className="relative shrink-0">
					<CoinFace id={id} alt="" owned={owned} mark={mark} className={"size-14" + (owned ? "" : " coin-ghost")} sizes="56px" />
					{owned ? <OwnedBadge qty={qty} /> : null}
				</span>
				<span className="min-w-0 flex-1">
					<span className={"block truncate text-[15px] font-medium " + (owned ? "text-cream" : "text-muted")}>{title}</span>
					<span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
						{code ? <Flag code={code} className="h-3 w-4 shrink-0" /> : null}
						<span className="truncate">
							{country} · <span className="tabular-nums">{year}</span>
							{mintage ? <span className="tabular-nums"> · {formatMintage(mintage)}</span> : null}
						</span>
					</span>
					<span className="mt-0.5 block truncate text-xs">
						{medal ? (
							<span className="text-muted-2">medaglia, fuori dal valore</span>
						) : (
							<>
								{stars ? <span className="text-gold">{"★".repeat(stars)} </span> : null}
								<span className="tabular-nums text-gold">{formatEUR(shownValue)}</span> <span className="text-muted-2">{shownKind}</span>
							</>
						)}
						{extras ? <span className="text-cream"> · {extras}</span> : null}
					</span>
				</span>
			</button>
			{owned ? null : (
				<button type="button" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#16264f] text-gold ring-1 ring-line" aria-label={`Segna ${title} in album`} onClick={() => onQty(id, 1)}>
					<Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
				</button>
			)}
		</li>
	);
});
function Catalog({ head, top, coins, holdings, query, setQuery, year, country, bucket, setBucket, scope, sort, counts, activeFilters, tags, onFilters, onMint, onOpen, onQty, onAdd, onReset, layout, setLayout }) {
	const listKey = coins.map((coin) => coin.id).join("\n") + sort;
	const [page, setPage] = useState(45);
	const [seenKey, setSeenKey] = useState(listKey);
	if (seenKey !== listKey) {
		setSeenKey(listKey);
		setPage(45);
	}
	const sentinel = useRef(null);
	useEffect(() => {
		const node = sentinel.current;
		if (!node) return;
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) setPage((current) => current + 45);
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, [page, listKey, layout]);
	const shown = useMemo(() => {
		const price = (coin) => {
			const h = holdingOf(holdings, coin.id);
			return quotedUnit(coin, h, h.grade).price;
		};
		const byTitle = (a, b) => a.country.localeCompare(b.country, "it") || a.title.localeCompare(b.title, "it");
		const list = [...coins];
		if (sort === "paese") list.sort((a, b) => Number(a.custom) - Number(b.custom) || a.country.localeCompare(b.country, "it") || b.year - a.year || a.title.localeCompare(b.title, "it"));
		else if (sort === "valore") list.sort((a, b) => price(b) - price(a) || byTitle(a, b));
		else if (sort === "rarita") list.sort((a, b) => (a.mintage || Number.POSITIVE_INFINITY) - (b.mintage || Number.POSITIVE_INFINITY) || byTitle(a, b));
		else list.sort((a, b) => b.year - a.year || byTitle(a, b));
		return list;
	}, [coins, holdings, sort]);
	const grouped = sort === "anno" || sort === "paese";
	const keyOf = (coin) => (sort === "paese" ? groupOf(coin) : String(coin.year));
	const stats = useMemo(() => {
		const map = new Map();
		for (const coin of coins) {
			const key = sort === "paese" ? groupOf(coin) : String(coin.year);
			const stat = map.get(key) ?? { all: 0, owned: 0, code: coin.custom ? "" : coin.code };
			stat.all += 1;
			if (holdingOf(holdings, coin.id).qty > 0) stat.owned += 1;
			map.set(key, stat);
		}
		return map;
	}, [coins, holdings, sort]);
	// Gruppi a tendina (anni o paesi): si apre quello che tocchi. Con una ricerca scritta sono tutti aperti.
	const [openGroups, setOpenGroups] = useState({ sort: "", keys: null });
	const openAll = !grouped || query.trim() !== "";
	const firstOwned = useMemo(() => {
		if (!grouped) return "";
		const hit = shown.find((coin) => holdingOf(holdings, coin.id).qty > 0) ?? shown[0];
		return hit ? keyOf(hit) : "";
		// eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambio di ordinamento o di elenco
	}, [listKey]);
	const openKeys = openGroups.sort === sort && openGroups.keys ? openGroups.keys : new Set(firstOwned ? [firstOwned] : []);
	const toggleGroup = (key) => {
		const next = new Set(openKeys);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		setOpenGroups({ sort, keys: next });
	};
	const display = useMemo(() => {
		if (!grouped) return shown;
		const rows = [];
		let last = null;
		for (const coin of shown) {
			const key = keyOf(coin);
			if (key !== last) {
				last = key;
				rows.push({ __head: key });
			}
			if (openAll || openKeys.has(key)) rows.push(coin);
		}
		return rows;
		// eslint-disable-next-line react-hooks/exhaustive-deps -- keyOf dipende solo da sort
	}, [shown, grouped, openAll, openGroups, firstOwned, sort]);
	const visible = display.slice(0, page);
	const vetrina = layout === "vetrina";
	const empty =
		coins.length > 0 ? null : year === "prima" ? (
			<div className="mt-8">
				<p className="font-display text-2xl leading-tight">Prima del 2004 non ci sono commemorative da 2 euro.</p>
				<p className="mt-3 text-sm leading-relaxed text-muted">La prima è greca, marzo 2004, Olimpiadi di Atene. Le facce nazionali dal 1999 stanno in Ordinarie. Un pezzo più vecchio lo aggiungi tu: resta fuori dal conteggio delle 626.</p>
				<button type="button" className="mt-4 min-h-11 rounded-full bg-gold px-4 text-sm font-medium text-ink" onClick={onAdd}>
					Aggiungi una moneta precedente
				</button>
			</div>
		) : (
			<div className="mt-8">
				<p className="font-display text-xl text-cream">Nessuna moneta con questi filtri.</p>
				<button type="button" className="mt-3 min-h-11 rounded-full px-4 text-sm text-gold ring-1 ring-gold" onClick={() => { setQuery(""); onReset(); }}>
					Azzera filtri e ricerca
				</button>
			</div>
		);
	return (
		<div>
			<div className="album-sticky">
				{head}
				<AlbumToolbar scope={scope} query={query} setQuery={setQuery} bucket={bucket} setBucket={setBucket} counts={counts} activeFilters={activeFilters} onFilters={onFilters} layout={layout} setLayout={setLayout} tags={tags} />
			</div>
			{top}
			{scope === "ordinarie" ? (
				<OrdinaryBoard holdings={holdings} year={year} country={country} query={query} albumOnly={false} onQty={onQty} onOpen={onOpen} onMint={onMint} />
			) : (
				empty ?? (
					<>
						{grouped ? null : (
							<p className="mt-4 text-[13px] text-muted tabular-nums">
								{coins.length} monet{coins.length === 1 ? "a" : "e"}, {sort === "valore" ? "dalla più cara" : "dalla più rara"}
							</p>
						)}
						<ul className={vetrina ? "album-grid mt-4 grid grid-cols-2 gap-3" : "mt-3"}>
							{visible.flatMap((coin) => {
								if (coin.__head) {
									const stat = stats.get(coin.__head);
									return [<GroupHead key={`gruppo-${coin.__head}`} label={coin.__head} code={sort === "paese" ? stat?.code : ""} owned={stat?.owned ?? 0} all={stat?.all ?? 0} wide={vetrina} open={openAll || openKeys.has(coin.__head)} onToggle={() => toggleGroup(coin.__head)} />];
								}
								const h = holdingOf(holdings, coin.id);
								const qty = h.qty;
								const owned = qty > 0;
								const items = [];
								if (!vetrina) {
									const quote = quotedUnit(coin, h, h.grade);
									const shownKind = quote.kind === "vista" ? "vista da te" : quote.kind === "mercato" ? "media di mercato" : h.valueOverride != null && owned ? "tuo prezzo" : coin.ordinary || coin.custom ? "facciale" : "stima";
									items.push(
										<CoinRow
											key={coin.id}
											id={coin.id}
											title={coin.title}
											country={coin.country}
											code={coin.code}
											year={coin.year}
											custom={Boolean(coin.custom)}
											medal={coin.medal}
											face={coin.face}
											mintage={coin.mintage}
											qty={qty}
											grade={h.grade}
											forTrade={h.forTrade}
											mintLetters={h.mints.slice().sort().join(" ")}
											shownValue={quote.price}
											shownKind={shownKind}
											onOpen={onOpen}
											onQty={onQty}
										/>,
									);
									return items;
								}
								const code = coin.medal ? "Med" : coin.code || coin.country.slice(0, 2).toUpperCase();
								items.push(
									<li key={coin.id} className="coin-case min-w-0" data-owned={owned ? "1" : "0"}>
										<button type="button" className="coin-case-main" aria-label={`Apri ${coin.title}`} onClick={() => onOpen(coin.id)}>
											<span className="flex items-center gap-1.5 pr-[84px] text-[12.5px] leading-[22px] text-muted">
											{coin.code && !coin.medal ? <Flag code={coin.code} className="h-3.5 w-5 shrink-0" /> : <span className="min-w-0 truncate">{coin.country}</span>}
											<span className="shrink-0 font-semibold tabular-nums text-cream">{coin.year}</span>
										</span>
											<span className="mt-0.5 line-clamp-2 min-h-[2.5em] text-[14px] leading-tight font-semibold text-cream">{coin.title}</span>
											<span className="coin-spot">
												<img className="case-art" src="/piedistallo-oro.webp" alt="" aria-hidden="true" draggable={false} loading="lazy" />
												<CoinFace id={coin.id} alt="" owned={owned} className={"coin-spot-coin" + (owned ? "" : " coin-ghost")} sizes="92px" mark={coin.custom ? (coin.medal ? "Med" : owned ? formatFace(coin.face).replace(/\s*€/, "") : code) : void 0} />
											</span>
											<span className="flex items-center justify-between gap-1">
												{coin.medal ? <span className="rarity-pill">Medaglia</span> : rarityOf(coin.mintage) ? <span className="rarity-pill" data-r={rarityOf(coin.mintage)}>{RARITY_NAME[rarityOf(coin.mintage)]}</span> : <span />}
												{coin.medal ? null : <span className="price-pill tabular-nums">{formatEUR(quotedUnit(coin, h, h.grade).price)}</span>}
											</span>
										</button>
										{owned ? (
											<span className="case-chip" data-in="1">
												In album {qty > 1 ? <b className="tabular-nums">×{qty}</b> : <Check className="size-3" strokeWidth={2.6} aria-hidden="true" />}
											</span>
										) : (
											<button type="button" className="case-chip case-chip-add" aria-label={`Segna ${coin.title} in album`} onClick={() => onQty(coin.id, 1)}>
												<Plus className="size-3" strokeWidth={2.6} aria-hidden="true" /> Aggiungi
											</button>
										)}
									</li>,
								);
								return items;
							})}
							{visible.length < display.length ? <li ref={sentinel} className={(vetrina ? "col-span-2 " : "") + "h-8"} aria-hidden="true" /> : null}
						</ul>
					</>
				)
			)}
		</div>
	);
}
function YearChip({ active, onClick, children }) {
	return (
		<button type="button" onClick={onClick} aria-pressed={active} className={"min-h-11 shrink-0 rounded-full px-3 text-sm tabular-nums " + (active ? "bg-gold text-ink" : "bg-raised text-cream ring-1 ring-line")}>
			{children}
		</button>
	);
}
function SheetRow({ label, hint, children }) {
	return (
		<div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line/60 py-2">
			<div className="min-w-0">
				<p className="text-[15px]">{label}</p>
				{hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
			</div>
			{children}
		</div>
	);
}
function CoinSheet({ coin, holding, onClose, onQty, onGrade, onTrade, onNote, onValue, onPaid, onSighting, onDropSighting, onMint, onZoom, onUpdate, onDelete, customNote, canSearch, sets, onOpen, onCompare }) {
	useBackClose(onClose);
	const qty = holding.qty;
	const dups = duplicatesOf({ ...holding, qty });
	const setVariantQty = useCollection((s) => s.setVariantQty);
	const setVariantValue = useCollection((s) => s.setVariantValue);
	const setSplit = useCollection((s) => s.setSplit);
	const states = pieceStates(holding);
	const [errDraft, setErrDraft] = useState(holding.split?.erroriValue != null ? String(holding.split.erroriValue).replace(".", ",") : "");
	const [errNote, setErrNote] = useState(holding.split?.erroriNote ?? "");
	const writeSplit = (patch) => setSplit(coin.id, { fdc: states.fdc, errori: states.errori, erroriValue: holding.split?.erroriValue ?? null, erroriNote: holding.split?.erroriNote ?? "", ...patch });
	const quote = quotedUnit(coin, holding, holding.grade);
	const worn = circulatedUnit(coin);
	const mint = gradeUnit(coin, "fdc");
	const rangeLow = Math.min(worn, mint, quote.price);
	const rangeHigh = Math.max(worn, mint, quote.price);
	const grades = GRADES.filter((g) => g.id !== "fs" || holding.grade === "fs");
	const stars = rarityOf(coin.mintage);
	const origin = valueOrigin(coin, holding);
	const seen = latestSighting(holding);
	const market = marketQuote(coin.id);
	const provenance = coin.medal ? "Non entra nel totale" : origin.source === "quotazione" ? `Quotazione${seen ? ` del ${formatIssued(seen.date)}` : market ? ` del ${formatIssued(market.asOf)}` : ""}` : origin.source === "tuo" ? "Prezzo tuo" : origin.source === "facciale" ? "Facciale" : "Stima";
	const boxes = sets.filter((item) => item.qty > 0 && item.contents.includes(coin.id));
	const [tab, setTab] = useState(qty > 0 ? "mia" : "scheda");
	const [shownSide, setShownSide] = useState("fronte");
	// Le ordinarie con la foto della faccia nazionale hanno la stessa moneta 3D delle commemorative.
	// Se hai fotografato il tuo pezzo, il dritto è la tua foto: così l'anno inciso è proprio il tuo.
	const [ownFront, setOwnFront] = useState(null);
	useEffect(() => {
		let live = true;
		const read = () => loadShot(`coin:${coin.id}`).then((shot) => (shot ? ownCoinFace(shot.dataUrl) : null)).then((face) => { if (live) setOwnFront(face); }).catch(() => { if (live) setOwnFront(null); });
		void read();
		const onShot = (event) => { if (event.detail === `coin:${coin.id}`) void read(); };
		window.addEventListener("album:foto", onShot);
		return () => { live = false; window.removeEventListener("album:foto", onShot); };
	}, [coin.id]);
	const stockFront = coin.ordinary ? ordinaryImg(coin.id) : !coin.custom && coin.year >= UPCOMING_YEAR && !UPCOMING_PHOTOS.has(coin.id) ? null : coinSrc(coin.id);
	const frontSrc = ownFront ?? stockFront;
	const has3d = !coin.custom && Boolean(frontSrc);
	const [priceDraft, setPriceDraft] = useState(holding.valueOverride != null ? String(holding.valueOverride).replace(".", ",") : "");
	const [paidDraft, setPaidDraft] = useState(holding.paid != null ? String(holding.paid).replace(".", ",") : "");
	useEffect(() => {
		setPriceDraft(holding.valueOverride != null ? String(holding.valueOverride).replace(".", ",") : "");
		setPaidDraft(holding.paid != null ? String(holding.paid).replace(".", ",") : "");
	}, [coin.id, holding.valueOverride, holding.paid]);
	function commitPrice(raw) {
		const text = raw.trim().replace(",", ".");
		if (!text) {
			onValue(coin.id, null);
			return;
		}
		const n = Number(text);
		if (!Number.isFinite(n) || n < 0 || n > 1e5) return;
		if (qty < 1) onQty(coin.id, 1);
		onValue(coin.id, n);
	}
	function commitPaid(raw) {
		const text = raw.trim().replace(",", ".");
		if (!text) {
			onPaid(coin.id, null);
			return;
		}
		const n = Number(text);
		if (!Number.isFinite(n) || n < 0 || n > 1e5) return;
		onPaid(coin.id, n);
	}
	const inputClass = "h-10 w-[120px] shrink-0 rounded-xl bg-ink px-3 text-right text-[15px] tabular-nums ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold";
	const tabs = [
		["mia", "La mia"],
		["valore", "Valore"],
		["scheda", "Scheda"],
	];
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogPortal>
				<DialogOverlay className="sheet-veil fixed inset-0 z-40" />
				<DialogContent
					asChild
					onInteractOutside={(event) => {
						// L'ingrandimento sta sopra la scheda ma fuori da lei: toccarlo non deve chiuderla.
						// Vale anche per l'attimo dopo la sua chiusura, quando il fuoco torna alla pagina.
						if (document.querySelector("[data-coin-zoom]")) zoomTouchedAt = Date.now();
						if (Date.now() - zoomTouchedAt < 600) event.preventDefault();
					}}
				>
				<motion.div initial={{ y: "100%" }} animate={{ y: 0 }} transition={SHEET_SPRING} className="sheet-body fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl outline-none">
					<span className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#3a4d80]" aria-hidden="true" />
					<div className="min-h-0 flex-1 overflow-y-auto">
						{!has3d ? null : (
							<div className="coin-stage relative -mt-4 px-4 pt-7 pb-2">
								<Coin3D front={frontSrc} back={commonSrc(coin.year, coin.id)} title={coin.title} onSide={setShownSide} />
								<div className="mt-1 flex items-center justify-between gap-2">
									<p className="text-[13px] text-muted" aria-live="polite">
										{shownSide === "fronte" ? (ownFront ? "La tua foto" : "Lato nazionale") : oldMap(coin.year, coin.id) ? "Lato comune 2002" : "Lato comune 2007"}
										<span className="text-muted-2">, tocca per girarla</span>
										{coin.ordinary && !ownFront && shownSide === "fronte" ? (
											<span className="mt-0.5 block text-xs text-muted-2">
												Foto d'archivio della BCE: il disegno è questo, ma l'anno inciso può non essere il {coin.year}. Per vedere il tuo pezzo, fotografalo in «La mia».
												{ordinaryCat(coin.id) ? (
													<a href={ordinaryCat(coin.id).url} target="_blank" rel="noreferrer" className="mt-1 block min-h-9 font-medium text-gold underline underline-offset-4">
														Vedi la foto vera del {coin.year} su euro-coins.tv
													</a>
												) : null}
											</span>
										) : null}
									</p>
									<button
										type="button"
										className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-ink/60 px-3 text-[13px] text-cream ring-1 ring-line"
										aria-label={shownSide === "fronte" ? `Ingrandisci il lato nazionale di ${coin.title}` : "Ingrandisci il retro, il lato comune"}
										onClick={() =>
											shownSide === "fronte"
												? onZoom({ src: frontSrc, alt: `Lato nazionale di ${coin.title}`, caption: `${coin.country} ${coin.year} — lato nazionale`, code: coin.code })
												: onZoom({ src: commonSrc(coin.year, coin.id), alt: "Lato comune da 2 euro", caption: `${oldMap(coin.year, coin.id) ? "Lato comune 2002" : "Lato comune 2007"}`, code: "EU" })
										}
									>
										<ZoomIn className="size-3.5" aria-hidden="true" />
										Ingrandisci
									</button>
								</div>
							</div>
						)}
						<div className="flex items-start gap-3.5 pt-1 pr-2 pl-5">
							{!has3d ? (
								<span className="mt-2 shrink-0">
									<CoinFace id={coin.id} alt="" hero className="size-24" sizes="96px" mark={coin.ordinary ? coin.code : coin.medal ? "Med" : formatFace(coin.face).replace(/\s*€/, "")} year={coin.year} />
								</span>
							) : null}
							<div className="min-w-0 flex-1 pt-3">
								<p className="flex items-center gap-2 text-[12px] tracking-[0.12em] text-gold uppercase">
									{coin.code ? <Flag code={coin.code} className="h-3.5 w-5 shrink-0" /> : null}
									<span className="truncate">
										{coin.country} · {coin.year}
									</span>
								</p>
								<DialogTitle className="mt-1 font-display text-xl leading-tight">{coin.title}</DialogTitle>
								<p className="mt-1 text-[13px] text-muted">
									{coin.medal ? (
										"Medaglia"
									) : (
										<>
											{stars ? (
												<>
													<span className="text-gold">{"★".repeat(stars)}</span> {RARITY_NAME[stars]}
												</>
											) : (
												(!coin.custom && !coin.ordinary && coin.year >= UPCOMING_YEAR && !UPCOMING_PHOTOS.has(coin.id) ? (
													<>
														Annunciata, non ancora emessa
														<a data-upcoming-img="1" href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`2 euro ${coin.year} ${coin.country} ${coin.title}`)}`} target="_blank" rel="noreferrer" className="mt-1 block min-h-9 font-medium text-gold underline underline-offset-4">
															Cerca il disegno online
														</a>
														<span className="block text-xs text-muted-2">La foto ufficiale entra nell'album quando la pubblica la Banca centrale europea. Se la moneta ce l'hai, fotografala in «La mia».</span>
													</>
												) : "Tiratura non pubblicata")
											)}
											{coin.mintage ? <span className="tabular-nums"> · {formatMintage(coin.mintage)} pezzi</span> : null}
										</>
									)}
									{coin.custom ? " · aggiunta da te" : ""}
								</p>
							</div>
							<DialogClose className="grid size-11 shrink-0 place-items-center rounded-full text-cream" aria-label="Chiudi scheda">
								<X className="size-5" />
							</DialogClose>
						</div>
						<div className="worth-slab mx-4 mt-3.5 rounded-[18px] p-3.5">
							<div className="flex items-center justify-between gap-3">
								<div className="min-w-0">
									<p className="text-[13px] text-muted">{qty > 0 ? `In album${dups > 0 ? ` · ${dups} doppion${dups > 1 ? "i" : "e"}` : ""}` : "Ti manca"}</p>
									<p className="font-display text-[26px] leading-tight tabular-nums text-gold">{coin.medal ? "Medaglia" : qty > 1 ? formatEUR(quote.price * qty) : formatEUR(quote.price)}</p>
									<p className="truncate text-xs text-muted-2">
										{provenance}
										{!coin.medal && qty > 1 ? ` · ${formatEUR(quote.price)} l'una` : ""}
									</p>
								</div>
								<div className="flex shrink-0 items-center gap-3">
									<button type="button" className="grid size-11 place-items-center rounded-full bg-ink text-cream ring-1 ring-line disabled:opacity-40" aria-label="Diminuisci quantità" disabled={qty < 1} onClick={() => onQty(coin.id, qty - 1)}>
										<Minus className="size-4" />
									</button>
									<span className="min-w-5 text-center font-display text-2xl tabular-nums" aria-label={`Quantità ${qty}`}>
										{qty}
									</span>
									<button type="button" className="grid size-11 place-items-center rounded-full bg-gold text-ink" aria-label="Aumenta quantità" onClick={() => onQty(coin.id, qty + 1)}>
										<Plus className="size-4" />
									</button>
								</div>
							</div>
							<fieldset className="mt-3">
								<legend className="sr-only">Stato di conservazione</legend>
								<div className={"grid gap-1.5 " + (grades.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
									{grades.map((g) => {
										const active = qty > 0 && (g.id === "fdc" ? states.fdc === qty && holding.grade !== "fs" : g.id === "circolata" ? states.circolate === qty : holding.grade === g.id);
										return (
											<button
												key={g.id}
												type="button"
												aria-pressed={active}
												className={"min-h-12 rounded-xl px-1 text-[13px] leading-tight font-medium ring-1 " + (active ? "bg-gold text-ink ring-gold" : "bg-ink text-cream ring-line")}
												onClick={() => {
													if (qty < 1) onQty(coin.id, 1);
													onGrade(coin.id, active && g.id !== "circolata" ? null : g.id);
												}}
											>
												<span className="block">{g.label}</span>
												{coin.medal ? null : <span className={"block text-xs font-normal tabular-nums " + (active ? "text-ink/75" : "text-muted")}>{formatEUR(qty > 0 && g.id !== "fs" ? quotedUnit(coin, { ...holding, split: undefined, grade: g.id }, g.id).price : gradeUnit(coin, g.id))}</span>}
											</button>
										);
									})}
								</div>
							</fieldset>
							{qty < 1 || coin.medal ? null : (
								<div className="mt-3 rounded-2xl bg-ink/45 p-3 ring-1 ring-line" data-split="1">
									<p className="text-[13px] font-medium text-cream">{qty === 1 ? "Il tuo pezzo" : `I tuoi ${qty} pezzi, uno per uno`}</p>
									<ul className="mt-2 space-y-2 text-sm">
										<li className="flex items-center justify-between gap-2">
											<span>
												Circolate <span className="text-xs text-muted tabular-nums">· {formatEUR(worn)} l'una</span>
											</span>
											<span className="flex shrink-0 items-center gap-1.5">
												<button type="button" aria-label="Una in meno: Circolate" disabled={states.circolate < 1} className="grid size-10 place-items-center rounded-full bg-ink text-lg ring-1 ring-line disabled:opacity-40" onClick={() => writeSplit({ fdc: states.fdc + 1 })}>
													−
												</button>
												<span className="min-w-8 text-center font-display text-lg tabular-nums" data-count="circolate">{states.circolate}</span>
												<button type="button" aria-label="Una in più: Circolate" disabled={states.fdc + states.errori < 1} className="grid size-10 place-items-center rounded-full bg-gold text-lg text-ink disabled:opacity-40" onClick={() => writeSplit(states.fdc > 0 ? { fdc: states.fdc - 1 } : { errori: states.errori - 1 })}>
													+
												</button>
											</span>
										</li>
										{[
											["fdc", "Fior di conio", states.fdc, formatEUR(quotedUnit(coin, { ...holding, split: undefined, grade: "fdc" }, "fdc").price) + " l'una"],
											["errori", "Con errore di conio", states.errori, holding.split?.erroriValue != null ? formatEUR(holding.split.erroriValue) + " l'una" : "valore da scrivere"],
										].map(([key, label, count, hint]) => (
											<li key={key} className="flex items-center justify-between gap-2">
												<span className="min-w-0">
													{label} <span className="text-xs text-muted tabular-nums">· {hint}</span>
												</span>
												<span className="flex shrink-0 items-center gap-1.5">
													<button type="button" aria-label={`Una in meno: ${label}`} disabled={count < 1} className="grid size-10 place-items-center rounded-full bg-ink text-lg ring-1 ring-line disabled:opacity-40" onClick={() => writeSplit({ [key]: count - 1 })}>
														−
													</button>
													<span className="min-w-8 text-center font-display text-lg tabular-nums" data-count={key}>{count}</span>
													<button type="button" aria-label={`Una in più: ${label}`} disabled={states.circolate < 1} className="grid size-10 place-items-center rounded-full bg-gold text-lg text-ink disabled:opacity-40" onClick={() => writeSplit({ [key]: count + 1 })}>
														+
													</button>
												</span>
											</li>
										))}
									</ul>
									{states.errori > 0 ? (
										<div className="mt-2 grid grid-cols-2 gap-2">
											<label className="block text-xs text-muted" htmlFor="err-valore">
												Valore di ogni pezzo con errore
												<input id="err-valore" inputMode="decimal" value={errDraft} placeholder="es. 25" onChange={(e) => setErrDraft(e.target.value)} onBlur={() => { const n = Number(errDraft.replace(",", ".")); writeSplit({ erroriValue: errDraft.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null }); }} className="mt-1 h-10 w-full rounded-xl bg-ink px-3 text-[15px] text-cream ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold" />
											</label>
											<label className="block text-xs text-muted" htmlFor="err-nota">
												Che errore è
												<input id="err-nota" value={errNote} placeholder="es. asse ruotato" onChange={(e) => setErrNote(e.target.value)} onBlur={() => writeSplit({ erroriNote: errNote })} className="mt-1 h-10 w-full rounded-xl bg-ink px-3 text-[15px] text-cream ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold" />
											</label>
										</div>
									) : null}
									<p className="mt-2 text-xs leading-relaxed text-muted">Ogni + prende un pezzo da un altro gruppo; i due pulsanti sopra mettono tutti i pezzi nello stesso stato. Un errore di conio non ha un prezzo di listino: finché non scrivi il valore conta come una circolata.</p>
								</div>
							)}
						</div>
						<div className="sheet-tabs sticky top-0 z-10 mt-3 flex border-b border-line px-4" role="tablist" aria-label="Sezioni della scheda">
							{tabs.map(([id, label]) => (
								<button
									key={id}
									type="button"
									role="tab"
									aria-selected={tab === id}
									className={"relative min-h-11 flex-1 text-[15px] " + (tab === id ? "font-semibold text-gold" : "text-muted")}
									onClick={() => setTab(id)}
								>
									{label}
									{tab === id ? <motion.span layoutId="sheet-tab" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gold" transition={{ type: "spring", stiffness: 480, damping: 38 }} aria-hidden="true" /> : null}
								</button>
							))}
						</div>
						<div className="px-5 pt-1 pb-6" role="tabpanel">
							{tab === "mia" ? (
								<>
									<SheetRow label="Disponibile per scambio" hint="Il doppione, o il pezzo unico se vuoi cederlo">
										<span className="relative h-7 w-12 shrink-0">
											<input
												type="checkbox"
												className="peer absolute -inset-2 z-10 m-0 cursor-pointer opacity-0"
												checked={holding.forTrade}
												aria-label="Disponibile per scambio"
												onChange={(e) => {
													if (qty < 1) onQty(coin.id, 1);
													onTrade(coin.id, e.target.checked);
												}}
											/>
											<span className="pointer-events-none absolute inset-0 rounded-full bg-[#24376b] peer-checked:bg-gold" />
											<span className="pointer-events-none absolute top-[3px] left-[3px] size-[22px] rounded-full bg-cream peer-checked:left-[23px] peer-checked:bg-ink" />
										</span>
									</SheetRow>
									<SheetRow label="Pagata" hint="La spesa: non cambia il valore">
										<input id="pagato" aria-label="Quanto hai speso" inputMode="decimal" value={paidDraft} placeholder="— €" onChange={(e) => setPaidDraft(e.target.value)} onBlur={() => commitPaid(paidDraft)} className={inputClass} />
									</SheetRow>
									{coin.ordinary && coin.code === "DE" ? (
										<div className="border-b border-line/60 py-3">
											<p className="text-[15px]">Cinque zecche</p>
											<p className="text-[13px] text-muted">Tiratura per lettera non nota.</p>
											<div className="mt-2 flex flex-wrap gap-2">
												{["A", "D", "F", "G", "J"].map((letter) => {
													const on = holding.mints.includes(letter);
													return (
														<button key={letter} type="button" aria-pressed={on} className={"min-h-11 min-w-11 rounded-full px-3 text-sm " + (on ? "bg-gold text-ink" : "text-cream ring-1 ring-line")} onClick={() => onMint(coin.id, letter)}>
															{letter} {MINT_CITY[letter]}
														</button>
													);
												})}
											</div>
										</div>
									) : null}
									{!coin.medal ? <MintRows part="rows" coin={coin} holding={holding} onQty={setVariantQty} onValue={setVariantValue} /> : null}
									<label className="mt-4 block text-[15px]" htmlFor="nota">
										Nota personale
										<textarea id="nota" value={holding.note} onChange={(e) => onNote(coin.id, e.target.value)} rows={3} placeholder="Zecca, folder, difetto…" className="mt-2 w-full rounded-xl bg-ink p-3 text-[15px] text-cream ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold" />
									</label>
									<div className="mt-4">
										<PhotoMatch
											slot={`coin:${coin.id}`}
											mode="scheda"
											expectId={coin.id}
											onCoin={(id) => {
												if (id !== coin.id) onOpen(id);
											}}
										/>
									</div>
									{coin.custom ? <CustomEditor coin={coin} note={customNote} onUpdate={onUpdate} onDelete={onDelete} /> : null}
								</>
							) : tab === "valore" ? (
								coin.medal ? (
									<>
										<p className="mt-3 text-sm leading-relaxed text-muted">Niente catalogo e niente stima: una medaglia non entra nel valore dell'album. Resta solo quanto l'hai pagata, nella linguetta «La mia».</p>
									</>
								) : (
									<>
										<SheetRow label={provenance} hint={boxes.length > 0 ? `Ce l'hai anche nel cofanetto ${boxes.map((item) => item.title).join(", ")}` : "Da circolata a fior di conio"}>
											<span className="shrink-0 font-semibold tabular-nums text-gold">
												da {formatEUR(rangeLow)} a {formatEUR(rangeHigh)}
											</span>
										</SheetRow>
										<SheetRow label="Vale secondo me" hint="Sostituisce la stima nel totale">
											<input id="prezzo" aria-label="Valore secondo me" inputMode="decimal" value={priceDraft} placeholder={String(gradeUnit(coin, holding.grade)).replace(".", ",") + " €"} onChange={(e) => setPriceDraft(e.target.value)} onBlur={() => commitPrice(priceDraft)} className={inputClass} />
										</SheetRow>
										{holding.valueOverride != null ? (
											<button
												type="button"
												className="min-h-11 text-sm text-gold"
												onClick={() => {
													setPriceDraft("");
													onValue(coin.id, null);
												}}
											>
												Togli il mio prezzo e torna alla stima
											</button>
										) : null}
										{onCompare && !coin.custom ? (
											<button type="button" className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gold text-[15px] font-semibold text-ink" onClick={() => onCompare(coin.id)}>
												Confronta i prezzi online
											</button>
										) : null}
										{holding.sightings.length >= 2 ? (
											<div className="mt-4">
												<p className="text-[13px] text-muted">Andamento dei prezzi che hai segnato.</p>
												<Spark values={holding.sightings.map((item) => item.price)} dates={holding.sightings.map((item) => item.date)} />
											</div>
										) : null}
										<div className="mt-4 rounded-2xl bg-raised p-3 ring-1 ring-line">
											<QuotePanel coinId={coin.id} holding={holding} onSighting={onSighting} onDropSighting={onDropSighting} lookup={canSearch && !coin.custom && !coin.medal ? { title: coin.title, country: coin.country, year: coin.year } : null} />
										</div>
										<MintRows part="series" coin={coin} holding={holding} onQty={setVariantQty} onValue={setVariantValue} />
										<details className="mt-3 text-sm">
											<summary className="min-h-11 cursor-pointer py-2.5 text-gold">Come leggere queste cifre</summary>
											<p className="pb-2 text-[13px] leading-relaxed text-muted">
												Nominale {formatFace(coin.face)}. Fior di conio è il valore di catalogo: una media di negozi, portali e aste per monete non circolate, non un pezzo venduto. Una moneta circolata vale il facciale finché non viene venduta: se ne hai visto o ottenuto un prezzo più alto, scrivilo e conta quello. Il tuo prezzo sostituisce queste cifre nel totale dell'album.
											</p>
										</details>
									</>
								)
							) : (
								<>
									<p className="mt-3 text-[15px] leading-relaxed">{coin.description}</p>
									<DialogDescription className="sr-only">{coin.description}</DialogDescription>
									<div className="mt-3">
										<SheetRow label="Tiratura">
											<span className="shrink-0 tabular-nums">{coin.mintage ? `${formatMintage(coin.mintage)} pezzi` : "non pubblicata"}</span>
										</SheetRow>
										<SheetRow label="Rarità" hint={stars ? rarityDetail(stars) : "Senza tiratura non assegno le stelle"}>
											<span className="shrink-0">{stars ? <><Stars n={stars} /> <span className="text-[13px]">{RARITY_NAME[stars]}</span></> : "n.d."}</span>
										</SheetRow>
										<SheetRow label="Facciale">
											<span className="shrink-0 tabular-nums">{coin.medal ? "nessuno" : formatFace(coin.face)}</span>
										</SheetRow>
										{coin.custom ? null : (
											<SheetRow label="Lato comune">
												<button type="button" className="min-h-11 shrink-0 px-1 text-sm text-gold" aria-label="Ingrandisci il lato comune" onClick={() => onZoom({ src: commonSrc(coin.year, coin.id), alt: "Lato comune da 2 euro", caption: `${oldMap(coin.year, coin.id) ? "Lato comune 2002" : "Lato comune 2007"}`, code: "EU" })}>
													Guarda
												</button>
											</SheetRow>
										)}
									</div>
									<CoinFactsBlock coin={coin} mintsOwned={holding.mints} onMint={onMint} />
								</>
							)}
						</div>
						<PriceTimeline coin={coin} holding={holding} onSighting={onSighting} />
					</div>
					<p className="flex shrink-0 items-center justify-center gap-1.5 border-t border-line/60 py-2.5 text-[13px] text-muted">
						<Check className="size-4 text-gold" strokeWidth={2.4} aria-hidden="true" />
						Ogni modifica si salva da sola
					</p>
				</motion.div>
				</DialogContent>
			</DialogPortal>
		</Dialog>
	);
}
function QuotePanel({ coinId, holding, onSighting, onDropSighting, lookup }) {
	const market = marketQuote(coinId);
	const ownedLetters = mintPlan(coinId) ? [...ownedMintLetters(holding)] : [];
	const mint = ownedLetters.length === 1 ? ownedLetters[0] : null;
	const [price, setPrice] = useState("");
	const [source, setSource] = useState("");
	const [date, setDate] = useState(() => (new Date()).toISOString().slice(0, 10));
	const [lookupNote, setLookupNote] = useState("");
	const [lookupBusy, setLookupBusy] = useState(false);
	useEffect(() => {
		setPrice("");
		setSource("");
		setDate((new Date()).toISOString().slice(0, 10));
		setLookupNote("");
		setLookupBusy(false);
	}, [coinId]);
	async function searchOnline() {
		if (!lookup || lookupBusy) return;
		setLookupBusy(true);
		setLookupNote("");
		try {
			const result = await lookupAskingPrice({
				data: mint ? { ...lookup, title: `${lookup.title} zecca ${mint}` } : lookup
			});
			if (!result.ok) {
				setLookupNote(result.error);
				return;
			}
			setPrice(String(result.price).replace(".", ","));
			setSource(result.source);
			setDate(result.asOf);
			setLookupNote(result.note);
		} catch {
			setLookupNote("La ricerca non ha risposto. La stima resta quella.");
		} finally {
			setLookupBusy(false);
		}
	}
	return jsxs("div", {
		className: "",
		children: [
			jsx("p", {
				className: "text-xs tracking-[0.16em] text-gold uppercase",
				children: "Quotazione"
			}),
			market ? jsxs("div", {
				className: "mt-2",
				children: [
					jsx("p", {
						className: "font-display text-2xl tabular-nums",
						children: formatEUR(market.price)
					}),
					jsxs("p", {
						className: "mt-1 text-sm",
						children: [
							market.quality,
							". Media di ",
							market.source,
							" al ",
							formatIssued(market.asOf),
							"."
						]
					}),
					jsx("p", {
						className: "mt-1 text-xs leading-relaxed text-muted",
						children: market.note
					})
				]
			}) : jsx("p", {
				className: "mt-2 text-sm text-muted",
				children: "Nessuna media di mercato con data e fonte. La cifra sopra resta una stima."
			}),
			holding.sightings.length > 0 ? jsx("ul", {
				className: "mt-3",
				children: holding.sightings.map((sighting, index) => jsxs("li", {
					className: "flex items-center justify-between gap-3 border-b border-line py-2 text-sm",
					children: [jsxs("span", { children: [jsx("span", {
						className: "tabular-nums",
						children: formatEUR(sighting.price)
					}), jsxs("span", {
						className: "text-muted",
						children: [
							" · ",
							sighting.source,
							" · ",
							formatIssued(sighting.date)
						]
					})] }), jsx("button", {
						type: "button",
						className: "min-h-11 shrink-0 text-xs text-muted",
						onClick: () => onDropSighting(coinId, index),
						children: "Togli"
					})]
				}, `${sighting.date}-${index}`))
			}) : null,
			jsxs("form", {
				className: "mt-3 grid grid-cols-2 gap-2",
				onSubmit: (event) => {
					event.preventDefault();
					const n = Number(price.trim().replace(",", "."));
					if (!Number.isFinite(n) || n < 0) return;
					onSighting(coinId, {
						price: n,
						date,
						source,
						mint
					});
					setPrice("");
					setSource("");
				},
				children: [
					jsx("p", {
						className: "col-span-2 text-sm font-medium",
						children: mint ? `Prezzo che hai visto, lettera ${mint}` : "Prezzo che hai visto"
					}),
					lookup && !market ? jsxs(Fragment, { children: [jsx("button", {
						type: "button",
						className: "col-span-2 min-h-11 rounded-full bg-ink text-sm text-gold ring-1 ring-gold/50 disabled:opacity-50",
						onClick: () => void searchOnline(),
						disabled: lookupBusy,
						children: lookupBusy ? "Cerco su euro-muenzen.tv…" : "Cerca online"
					}), jsx("p", {
						className: "col-span-2 text-xs leading-relaxed text-muted",
						children: "Compila i campi solo se il numero è scritto su euro-muenzen.tv. Non entra in album finché non premi Segna."
					})] }) : null,
					lookupNote ? jsx("p", {
						className: "col-span-2 text-xs leading-relaxed text-muted",
						children: lookupNote
					}) : null,
					jsx("input", {
						inputMode: "decimal",
						value: price,
						placeholder: "euro",
						onChange: (e) => setPrice(e.target.value),
						className: "min-h-11 min-w-0 rounded-full bg-ink px-4 text-sm ring-1 ring-line outline-none focus:ring-gold",
						"aria-label": "Prezzo visto"
					}),
					jsx("input", {
						type: "date",
						value: date,
						onChange: (e) => setDate(e.target.value),
						className: "min-h-11 min-w-0 rounded-full bg-ink px-3 text-sm ring-1 ring-line outline-none focus:ring-gold",
						"aria-label": "Data del prezzo"
					}),
					jsx("input", {
						value: source,
						placeholder: "dove, per esempio un negozio o un'asta",
						onChange: (e) => setSource(e.target.value),
						className: "col-span-2 row-start-auto min-h-11 rounded-full bg-ink px-4 text-sm ring-1 ring-line outline-none focus:ring-gold",
						"aria-label": "Fonte del prezzo"
					}),
					jsx("button", {
						type: "submit",
						className: "col-span-2 min-h-11 rounded-full bg-gold text-sm font-medium text-ink",
						children: "Segna il prezzo visto"
					})
				]
			})
		]
	});
}
function CoinFactsBlock({ coin, mintsOwned, onMint }) {
	const facts = FACTS[coin.id];
	if (!facts || coin.custom) return null;
	return jsxs("div", {
		className: "mt-4 rounded-2xl bg-raised p-3 ring-1 ring-line",
		children: [
			facts.issued ? jsxs("p", {
				className: "text-sm",
				children: ["Emessa il ", jsx("span", {
					className: "tabular-nums",
					children: formatIssued(facts.issued)
				})]
			}) : null,
			facts.designer ? jsxs("p", {
				className: "mt-1 text-sm text-muted",
				children: ["Disegno di ", facts.designer]
			}) : null,
			facts.mints ? jsxs("div", {
				className: "mt-3",
				children: [
					jsx("p", {
						className: "text-sm font-medium",
						children: "Cinque zecche, non una moneta"
					}),
					jsx("p", {
						className: "mt-1 text-xs leading-relaxed text-muted",
						children: "La Germania conia la stessa commemorativa a Berlino, Monaco di Baviera, Stoccarda, Karlsruhe e Amburgo. Segna la lettera che hai in mano."
					}),
					jsx("div", {
						className: "mt-3 grid grid-cols-1 gap-2",
						children: facts.mints.map((mint) => {
							const on = mintsOwned.includes(mint.letter);
							return jsxs("button", {
								type: "button",
								"aria-pressed": on,
								onClick: () => onMint(coin.id, mint.letter),
								className: "flex min-h-11 items-center justify-between gap-3 rounded-2xl px-3 text-left text-sm " + (on ? "bg-gold text-ink" : "bg-ink text-cream ring-1 ring-line"),
								children: [jsxs("span", { children: [jsx("span", {
									className: "font-display text-lg",
									children: mint.letter
								}), jsx("span", {
									className: "ml-2",
									children: MINT_CITY[mint.letter] ?? ""
								})] }), jsx("span", {
									className: "tabular-nums",
									children: formatMintage(mint.mintage)
								})]
							}, mint.letter);
						})
					}),
					jsxs("p", {
						className: "mt-2 text-xs text-muted tabular-nums",
						children: [mintsOwned.length, " di 5 in album"]
					})
				]
			}) : null
		]
	});
}
function Ranking({ entries, holdings, onOpen, onBack }) {
	const [scope, setScope] = useState("mie");
	const [sort, setSort] = useState("valore");
	const ranked = useMemo(() => {
		const score = (coin) => {
			const holding = holdingOf(holdings, coin.id);
			return {
				coin,
				holding,
				unit: quotedUnit(coin, holding, holding.grade).price,
				mintage: coin.mintage && coin.mintage > 0 ? coin.mintage : null
			};
		};
		const byValue = (a, b) => b.unit - a.unit || (a.mintage ?? Number.POSITIVE_INFINITY) - (b.mintage ?? Number.POSITIVE_INFINITY);
		const byMintage = (a, b) => {
			if (a.mintage == null && b.mintage == null) return b.unit - a.unit;
			if (a.mintage == null) return 1;
			if (b.mintage == null) return -1;
			return a.mintage - b.mintage || b.unit - a.unit;
		};
		const order = sort === "valore" ? byValue : byMintage;
		const mine = entries.filter((coin) => !coin.medal && holdingOf(holdings, coin.id).qty > 0).map(score).sort(order);
		const missing = entries.filter((coin) => !coin.custom && holdingOf(holdings, coin.id).qty < 1).map(score).sort(order);
		const all = entries.filter((coin) => !coin.medal).map(score).sort(order);
		return {
			rows: scope === "mie" ? mine : scope === "mancano" ? missing : all,
			mine,
			missing
		};
	}, [
		entries,
		holdings,
		scope,
		sort
	]);
	const lead = ranked.rows[0];
	const dearestMine = [...ranked.mine].sort((a, b) => b.unit - a.unit)[0];
	const dearestMissing = [...ranked.missing].sort((a, b) => b.unit - a.unit)[0];
	return jsxs("div", { children: [
		jsx("button", {
			type: "button",
			className: "min-h-11 text-sm text-gold",
			onClick: onBack,
			children: "Torna al valore"
		}),
		jsx("h2", {
			className: "font-display text-2xl",
			children: "Classifica"
		}),
		jsx("p", {
			className: "mt-2 text-sm leading-relaxed text-muted",
			children: "Per valore, dalla più cara. Per tiratura, dalla più scarsa: le stelle contano i pezzi coniati, non il prezzo."
		}),
		jsxs("div", {
			className: "mt-4 grid grid-cols-2 gap-3",
			children: [jsxs("div", {
				className: "rounded-2xl bg-raised p-3 ring-1 ring-line",
				children: [
					jsx("p", {
						className: "text-xs text-muted",
						children: "La più cara che hai"
					}),
					jsx("p", {
						className: "mt-1 line-clamp-2 font-display text-lg leading-tight",
						children: dearestMine ? dearestMine.coin.title : "Album vuoto"
					}),
					jsx("p", {
						className: "mt-1 text-sm tabular-nums text-gold",
						children: dearestMine ? formatEUR(dearestMine.unit) : "—"
					})
				]
			}), jsxs("div", {
				className: "rounded-2xl bg-raised p-3 ring-1 ring-line",
				children: [
					jsx("p", {
						className: "text-xs text-muted",
						children: "La più cara che ti manca"
					}),
					jsx("p", {
						className: "mt-1 line-clamp-2 font-display text-lg leading-tight",
						children: dearestMissing ? dearestMissing.coin.title : "Catalogo completo"
					}),
					jsx("p", {
						className: "mt-1 text-sm tabular-nums text-gold",
						children: dearestMissing ? formatEUR(dearestMissing.unit) : "—"
					})
				]
			})]
		}),
		jsx("div", {
			className: "mt-4 flex gap-2 overflow-x-auto pb-1",
			children: [
				["mie", "Quelle che ho"],
				["tutte", "Generale"],
				["mancano", "Mi mancano"]
			].map(([id, label]) => jsx(YearChip, {
				active: scope === id,
				onClick: () => setScope(id),
				children: label
			}, id))
		}),
		jsxs("div", {
			className: "mt-2 flex gap-2",
			children: [jsx(YearChip, {
				active: sort === "valore",
				onClick: () => setSort("valore"),
				children: "Valore"
			}), jsx(YearChip, {
				active: sort === "tiratura",
				onClick: () => setSort("tiratura"),
				children: "Tiratura"
			})]
		}),
		jsxs("p", {
			className: "mt-4 text-sm text-muted tabular-nums",
			children: [
				ranked.rows.length,
				" monete",
				lead ? ` · prima: ${formatEUR(lead.unit)}` : "",
				sort === "tiratura" && lead?.mintage ? ` · ${formatMintage(lead.mintage)} pezzi` : ""
			]
		}),
		ranked.rows.length === 0 ? jsx("p", {
			className: "mt-8 font-display text-xl",
			children: "Niente da mettere in ordine."
		}) : jsx("ol", {
			className: "mt-2",
			children: ranked.rows.map((row, index) => {
				const stars = rarityOf(row.mintage);
				return jsx("li", {
					className: "border-b border-line",
					children: jsxs("button", {
						type: "button",
						className: "flex min-h-11 w-full items-center gap-3 py-2 text-left",
						onClick: () => onOpen(row.coin.id),
						children: [
							jsx("span", {
								className: "w-8 shrink-0 font-display text-lg tabular-nums text-muted",
								children: index + 1
							}),
							jsx(CoinFace, {
								id: row.coin.id,
								alt: "",
								owned: row.holding.qty > 0,
								className: "size-11",
								mark: row.coin.custom ? formatFace(row.coin.face).replace(/\s*€/, "") : void 0
							}),
							jsxs("span", {
								className: "min-w-0 flex-1",
								children: [jsx("span", {
									className: "block truncate font-medium",
									children: row.coin.title
								}), jsxs("span", {
									className: "mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted",
									children: [
										row.coin.code ? jsx(Flag, {
											code: row.coin.code,
											className: "h-3 w-4"
										}) : null,
										jsx("span", { children: row.coin.country }),
										jsx("span", {
											className: "tabular-nums",
											children: row.coin.year
										}),
										stars ? jsxs("span", {
											className: "text-gold",
											"aria-label": `${stars} stelle, ${RARITY_NAME[stars]}`,
											children: ["★".repeat(stars), jsx("span", {
												className: "text-muted-2",
												children: "★".repeat(5 - stars)
											})]
										}) : jsx("span", { children: "tiratura n.d." }),
										row.mintage ? jsx("span", {
											className: "tabular-nums",
											children: formatMintage(row.mintage)
										}) : null
									]
								})]
							}),
							jsxs("span", {
								className: "shrink-0 text-right",
								children: [jsx("span", {
									className: "block font-display text-lg tabular-nums text-gold",
									children: formatEUR(row.unit)
								}), jsx("span", {
									className: "block text-[11px] text-muted",
									children: row.holding.qty > 1 ? `×${row.holding.qty}` : row.holding.qty === 1 ? "in album" : "manca"
								})]
							})
						]
					})
				}, row.coin.id);
			})
		})
	] });
}
function TradePickRow({ id, on, title, sub, price, thumb, onToggle }) {
	return (
		<li>
			<button type="button" role="checkbox" aria-checked={on} className="flex min-h-16 w-full items-center gap-3 border-b border-line/60 py-2 text-left" onClick={() => onToggle(id)}>
				<span className={"grid size-[26px] shrink-0 place-items-center rounded-lg " + (on ? "bg-gold text-ink" : "ring-[1.5px] ring-[#4a5f95]")}>{on ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : null}</span>
				{thumb}
				<span className="min-w-0 flex-1">
					<span className="block truncate text-[15px]">{title}</span>
					<span className="block truncate text-[13px] text-muted">{sub}</span>
				</span>
				<span className="shrink-0 text-sm tabular-nums text-gold">{price}</span>
			</button>
		</li>
	);
}
function Trades({ entries }) {
	const holdings = useCollection((s) => s.holdings);
	const trades = useCollection((s) => s.trades);
	const sets = useCollection((s) => s.sets ?? []);
	const addTrade = useCollection((s) => s.addTrade);
	const setTradeStatus = useCollection((s) => s.setTradeStatus);
	const concludeTrade = useCollection((s) => s.concludeTrade);
	const removeTrade = useCollection((s) => s.removeTrade);
	const [step, setStep] = useState(0);
	const [partner, setPartner] = useState("");
	const [note, setNote] = useState("");
	const [offerIds, setOfferIds] = useState([]);
	const [wantIds, setWantIds] = useState([]);
	const [offerQ, setOfferQ] = useState("");
	const [wantQ, setWantQ] = useState("");
	const [tradeError, setTradeError] = useState("");
	const offerQuery = offerQ.trim().toLocaleLowerCase("it");
	const wantQuery = wantQ.trim().toLocaleLowerCase("it");
	const allOffers = entries.filter((c) => holdingOf(holdings, c.id).qty > 1);
	const offers = allOffers.filter((c) => matchesQuery(c, offerQuery));
	const wants = entries.filter((c) => !c.ordinary && holdingOf(holdings, c.id).qty < 1).filter((c) => matchesQuery(c, wantQuery));
	const setOffers = sets.filter((item) => item.qty >= 1 && setMatches(item, offerQuery));
	const setWants = sets.filter((item) => item.qty < 1 && setMatches(item, wantQuery));
	const byId = Object.fromEntries(entries.map((coin) => [coin.id, coin]));
	const setById = Object.fromEntries(sets.map((item) => [item.id, item]));
	const priceOf = (id) => {
		const boxed = setById[id];
		if (boxed) return boxed.value ?? 0;
		const coin = byId[id];
		if (!coin) return 0;
		const h = holdingOf(holdings, id);
		return quotedUnit(coin, h, h.grade).price;
	};
	const money = (ids) => ids.reduce((sum, id) => sum + priceOf(id), 0);
	const give = money(offerIds);
	const ask = money(wantIds);
	const nameOf = (id) => byId[id]?.title ?? setById[id]?.title ?? id;
	function toggle(list, id, set) {
		set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
	}
	function start() {
		setPartner("");
		setNote("");
		setOfferIds([]);
		setWantIds([]);
		setOfferQ("");
		setWantQ("");
		setStep(1);
	}
	function save() {
		if (offerIds.length === 0 && wantIds.length === 0) return;
		addTrade({ partner, note, offerIds, wantIds });
		setStep(0);
	}
	const steps = [
		[1, "Con chi"],
		[2, "Offro"],
		[3, "Cerco"],
	];
	const picking = step === 2 ? { ids: offerIds, set: setOfferIds, q: offerQ, setQ: setOfferQ, coins: offers, boxes: setOffers, hint: `Cerca tra i tuoi ${allOffers.length} doppioni`, boxDetail: (item) => `Cofanetto · ×${item.qty}` } : { ids: wantIds, set: setWantIds, q: wantQ, setQ: setWantQ, coins: wants, boxes: setWants, hint: "Cerca tra le monete che ti mancano", boxDetail: () => "Cofanetto che ti manca" };
	const openTrades = trades.filter((trade) => trade.status !== "concluso" && trade.status !== "annullato").length;
	return (
		<div>
			<div className="flex items-center justify-between gap-3">
				<h2 className="font-display text-[26px] leading-tight">Scambi</h2>
				<button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-gold px-4 text-[15px] font-semibold text-ink" onClick={start}>
					<Plus className="size-4" strokeWidth={2.4} aria-hidden="true" />
					Nuovo scambio
				</button>
			</div>
			<p className="mt-2 text-sm text-muted">
				{allOffers.length === 0 ? "Non hai ancora doppioni da offrire: servono almeno due esemplari della stessa moneta." : `${allOffers.length} monet${allOffers.length === 1 ? "a" : "e"} con doppioni da offrire`}
				{trades.length > 0 ? ` · ${openTrades} scamb${openTrades === 1 ? "io aperto" : "i aperti"}` : ""}
			</p>
			{tradeError ? <p className="mt-3 text-sm text-gold">{tradeError}</p> : null}
			<ul className="mt-3">
				{trades.length === 0 ? (
					<li className="mt-6 rounded-3xl bg-surface p-5 text-center ring-1 ring-line">
						<p className="font-display text-xl">Nessuno scambio ancora</p>
						<p className="mt-2 text-sm leading-relaxed text-muted">Segna cosa offri e cosa cerchi con una persona. Quando lo concludi, l'album si aggiorna da solo.</p>
					</li>
				) : (
					trades.map((trade) => (
						<li key={trade.id} className="border-b border-line py-4">
							<div className="flex items-baseline justify-between gap-3">
								<h3 className="font-display text-lg">{trade.partner}</h3>
								<span className="text-[13px] text-gold">{TRADE_STATUSES.find((s) => s.id === trade.status)?.label}</span>
							</div>
							<p className="mt-0.5 text-xs text-muted tabular-nums">{formatIssued(trade.createdAt.slice(0, 10))}</p>
							<p className="mt-2 text-sm">
								<span className="text-muted">Offro </span>
								{labels(trade.offerIds, byId, setById)}
							</p>
							<p className="mt-1 text-sm">
								<span className="text-muted">Cerco </span>
								{labels(trade.wantIds, byId, setById)}
							</p>
							{trade.note ? <p className="mt-2 text-sm text-muted">{trade.note}</p> : null}
							{trade.status !== "concluso" && trade.status !== "annullato" ? (
								<div className="mt-3 flex flex-wrap gap-2">
									<button
										type="button"
										className="min-h-11 rounded-full bg-gold px-4 text-sm font-medium text-ink"
										onClick={() => {
											const needed = new Map();
											for (const coinId of trade.offerIds) needed.set(coinId, (needed.get(coinId) ?? 0) + 1);
											if (
												[...needed].some(([coinId, count]) => {
													const boxed = setById[coinId];
													if (boxed) return boxed.qty < count;
													return holdingOf(holdings, coinId).qty < count + 1;
												})
											) {
												setTradeError("Non hai più il doppione offerto. Lo scambio resta aperto e l’album non si tocca.");
												return;
											}
											setTradeError("");
											concludeTrade(trade.id);
										}}
									>
										Concludi e aggiorna l’album
									</button>
									{trade.status === "proposto" ? (
										<button type="button" className="min-h-11 rounded-full px-3 text-sm ring-1 ring-line" onClick={() => setTradeStatus(trade.id, "concordato")}>
											Segna concordato
										</button>
									) : null}
									<button type="button" className="min-h-11 rounded-full px-3 text-sm text-muted" onClick={() => setTradeStatus(trade.id, "annullato")}>
										Annulla
									</button>
								</div>
							) : (
								<button type="button" className="mt-2 min-h-11 text-sm text-muted" onClick={() => removeTrade(trade.id)}>
									Elimina dalla lista
								</button>
							)}
						</li>
					))
				)}
			</ul>
			{step > 0 ? (
				<BottomSheet
					title="Nuovo scambio"
					onClose={() => setStep(0)}
					tall
					footer={
						<div className="flex items-center gap-3">
							<p className="min-w-0 flex-1 text-[13px] leading-snug text-muted tabular-nums">
								Offri {offerIds.length} · {formatEUR(give)}
								<br />
								Cerchi {wantIds.length} · {formatEUR(ask)}
							</p>
							{step > 1 ? (
								<button type="button" className="grid size-[50px] shrink-0 place-items-center rounded-full text-cream ring-1 ring-line" aria-label="Passo precedente" onClick={() => setStep(step - 1)}>
									<ChevronLeft className="size-5" aria-hidden="true" />
								</button>
							) : null}
							{step < 3 ? (
								<button type="button" className="min-h-[50px] shrink-0 rounded-full bg-gold px-6 text-base font-semibold text-ink" onClick={() => setStep(step + 1)}>
									Avanti
								</button>
							) : (
								<button type="button" className="min-h-[50px] shrink-0 rounded-full bg-gold px-6 text-base font-semibold text-ink disabled:opacity-40" disabled={offerIds.length + wantIds.length === 0} onClick={save}>
									Registra
								</button>
							)}
						</div>
					}
				>
					<ol className="flex justify-between gap-2">
						{steps.map(([n, label]) => (
							<li key={n}>
								<button type="button" className={"flex min-h-11 items-center gap-1.5 text-sm " + (n === step ? "text-gold" : n < step ? "text-cream" : "text-muted")} aria-current={n === step ? "step" : undefined} onClick={() => setStep(n)}>
									<span className={"grid size-6 place-items-center rounded-full text-[13px] font-semibold " + (n < step ? "bg-gold text-ink" : n === step ? "text-gold ring-2 ring-gold" : "text-muted ring-1 ring-[#3a4d80]")}>{n < step ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : n}</span>
									{label}
								</button>
							</li>
						))}
					</ol>
					{step === 1 ? (
						<div className="mt-3">
							<label className="block text-[15px]" htmlFor="controparte">
								Con chi scambi
								<input id="controparte" autoFocus value={partner} onChange={(e) => setPartner(e.target.value)} placeholder="Nome o contatto" className="mt-2 min-h-12 w-full rounded-full bg-ink px-4 text-base ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold" />
							</label>
							<label className="mt-4 block text-[15px]" htmlFor="nota-scambio">
								Nota
								<textarea id="nota-scambio" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Dove vi vedete, spedizione, accordi…" className="mt-2 w-full rounded-xl bg-ink p-3 text-[15px] ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold" />
							</label>
							<p className="mt-4 text-[13px] leading-relaxed text-muted">Per una moneta sciolta ne deve restare una in album: servono almeno due esemplari. Un cofanetto si può offrire anche se è l’unico.</p>
						</div>
					) : (
						<div className="mt-2">
							<label className="relative block">
								<span className="sr-only">{picking.hint}</span>
								<input value={picking.q} onChange={(e) => picking.setQ(e.target.value)} placeholder={picking.hint} className="min-h-11 w-full rounded-full bg-ink px-4 text-[15px] ring-1 ring-line outline-none placeholder:text-muted-2 focus:ring-gold" />
							</label>
							{picking.ids.length > 0 ? (
								<div className="mt-2.5 flex flex-wrap gap-1.5">
									{picking.ids.map((id) => (
										<button key={id} type="button" className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-gold pr-2.5 pl-3 text-[13px] font-medium text-ink" aria-label={`Togli ${nameOf(id)}`} onClick={() => toggle(picking.ids, id, picking.set)}>
											<span className="truncate">{nameOf(id)}</span>
											<X className="size-3.5 shrink-0" aria-hidden="true" />
										</button>
									))}
								</div>
							) : null}
							<ul className="mt-1">
								{picking.boxes.slice(0, 20).map((item) => (
									<TradePickRow key={item.id} id={item.id} on={picking.ids.includes(item.id)} title={item.title} sub={`${item.country} · ${item.year} · ${picking.boxDetail(item)}`} price={item.value != null ? formatEUR(item.value) : "—"} thumb={<span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink text-[11px] text-gold ring-1 ring-line">SET</span>} onToggle={(id) => toggle(picking.ids, id, picking.set)} />
								))}
								{picking.coins.slice(0, 60).map((coin) => {
									const h = holdingOf(holdings, coin.id);
									return <TradePickRow key={coin.id} id={coin.id} on={picking.ids.includes(coin.id)} title={coin.title} sub={`${coin.country} · ${coin.year}${step === 2 ? ` · ne hai ${h.qty}` : ""}`} price={formatEUR(quotedUnit(coin, h, h.grade).price)} thumb={<CoinFace id={coin.id} alt="" owned={step === 2} className={"size-11" + (step === 2 ? "" : " coin-ghost")} sizes="44px" mark={coin.custom || coin.ordinary ? coin.code || "2€" : void 0} />} onToggle={(id) => toggle(picking.ids, id, picking.set)} />;
								})}
							</ul>
							{picking.coins.length + picking.boxes.length === 0 ? <p className="mt-6 text-center text-sm text-muted">{step === 2 && allOffers.length === 0 && !picking.q ? "Nessun doppione. Puoi andare avanti e registrare solo quello che cerchi." : "Niente con queste parole."}</p> : null}
							{picking.coins.length > 60 ? <p className="mt-3 text-center text-[13px] text-muted">Altre {picking.coins.length - 60}: scrivi qualcosa per restringere.</p> : null}
						</div>
					)}
				</BottomSheet>
			) : null}
		</div>
	);
}
function setMatches(item, query) {
	if (!query) return true;
	return `${item.country} ${item.year} ${item.title}`.toLocaleLowerCase("it").includes(query);
}
function labels(ids, byId, setById = {}) {
	if (ids.length === 0) return "—";
	return ids.map((id) => {
		const coin = byId[id];
		if (coin) return `${coin.year} ${coin.code} ${coin.title}`;
		const boxed = setById[id];
		return boxed ? `Cofanetto ${boxed.year} ${boxed.title}` : id;
	}).join(" · ");
}
function ExportSheet({ coins, all, onClose }) {
	const holdings = useCollection((s) => s.holdings);
	const trades = useCollection((s) => s.trades);
	const sets = useCollection((s) => s.sets ?? []);
	const customCoins = useCollection((s) => s.customCoins ?? []);
	const valueHistory = useCollection((s) => s.valueHistory ?? []);
	const loadBackup = useCollection((s) => s.loadBackup);
	const importPrices = useCollection((s) => s.importPrices);
	const [scope, setScope] = useState("filtro");
	const [preview, setPreview] = useState("");
	const [incoming, setIncoming] = useState(null);
	const [backupError, setBackupError] = useState("");
	const [confirmReplace, setConfirmReplace] = useState(false);
	const [cacheDone, setCacheDone] = useState(0);
	const [cacheTotal, setCacheTotal] = useState(0);
	const [caching, setCaching] = useState(false);
	const [freed, setFreed] = useState(null);
	const [priceFile, setPriceFile] = useState(null);
	const cancelCache = useRef(false);
	const fileRef = useRef(null);
	const priceRef = useRef(null);
	function selection() {
		if (scope === "tutto") return all;
		if (scope === "album") return all.filter((c) => holdingOf(holdings, c.id).qty > 0);
		if (scope === "doppioni") return all.filter((c) => holdingOf(holdings, c.id).qty > 1);
		if (scope === "scambi") return [];
		return coins;
	}
	function build(kind) {
		if (scope === "scambi") return tradesToText(trades, Object.fromEntries(all.map((coin) => [coin.id, coin])));
		const list = selection();
		const heading = scope === "album" ? "Solo album" : scope === "doppioni" ? "Doppioni" : scope === "tutto" ? "Catalogo completo" : "Elenco filtrato";
		const boxed = scope === "doppioni" ? sets.filter((item) => item.qty > 1) : scope === "tutto" ? sets : sets.filter((item) => item.qty > 0);
		return (kind === "csv" ? coinsToCsv(list, holdings) : coinsToText(list, holdings, heading)) + (kind === "csv" ? variantsToCsv(list, holdings) : variantsToText(list, holdings)) + (kind === "csv" ? setsToCsv(boxed) : setsToText(boxed));
	}
	function save(kind) {
		const body = build(kind);
		const stamp = (new Date()).toISOString().slice(0, 10);
		if (kind === "csv" && scope !== "scambi") downloadText(`album-euro2-${stamp}.csv`, body, "text/csv;charset=utf-8");
		else downloadText(`album-euro2-${stamp}.txt`, body, "text/plain;charset=utf-8");
		setPreview(body);
	}
	async function readBackup(file) {
		const parsed = parseBackup(await file.text());
		setConfirmReplace(false);
		if (!parsed.ok) {
			setIncoming(null);
			setBackupError(parsed.error);
			return;
		}
		setBackupError("");
		setIncoming(parsed.data);
	}
	async function readPrices(file) {
		const known = new Set(all.map((coin) => coin.id));
		const parsed = parseHistoricalImport(await file.text(), known);
		if (!parsed.ok) {
			setPriceFile({
				rows: [],
				rejected: [],
				error: parsed.error
			});
			return;
		}
		setPriceFile({
			rows: parsed.rows,
			rejected: parsed.rejected,
			error: ""
		});
	}
	async function cacheImages() {
		const list = selection().filter((coin) => !coin.custom);
		cancelCache.current = false;
		setFreed(null);
		setCaching(true);
		setCacheDone(0);
		setCacheTotal(list.length);
		const cache = await caches.open("album-coins-offline-v1");
		for (let index = 0; index < list.length; index += 1) {
			if (cancelCache.current) break;
			const url = `/coins/sm/${list[index].id}.webp`;
			try {
				const response = await fetch(url);
				if (response.ok) await cache.put(url, response);
			} catch {
				/* una immagine mancante non ferma le altre */
			}
			setCacheDone(index + 1);
		}
		setCaching(false);
	}
	async function clearOfflineImages() {
		if (!("caches" in window)) return;
		const removed = (await (await caches.open("album-coins-offline-v1")).keys()).length;
		await caches.delete("album-coins-offline-v1");
		setFreed(removed);
	}
	const summary = incoming ? backupSummary(incoming) : null;
	return jsx(Dialog, {
		open: true,
		onOpenChange: (open) => {
			if (!open) onClose();
		},
		children: jsxs(DialogPortal, { children: [jsx(DialogOverlay, { className: "fixed inset-0 z-40 bg-ink/80" }), jsxs(DialogContent, {
			className: "fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-5 outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
			children: [
				jsxs("div", {
					className: "flex items-center justify-between",
					children: [jsx(DialogTitle, {
						className: "font-display text-2xl",
						children: "Esporta"
					}), jsx(DialogClose, {
						className: "grid size-11 place-items-center",
						"aria-label": "Chiudi",
						children: jsx(X, { className: "size-5" })
					})]
				}),
				jsxs(DialogDescription, {
					className: "mt-2 text-sm text-muted",
					children: [
						"Testo da leggere o CSV per un foglio di calcolo. Il file si scarica sul telefono. La copia JSON si può rimettere.",
						" ",
						APP_RELEASE_LABEL,
						". Lo stesso numero è dentro il file di backup."
					]
				}),
				jsx("div", {
					className: "mt-4 flex flex-wrap gap-2",
					children: [
						["filtro", "Elenco a schermo"],
						["album", "Solo album"],
						["doppioni", "Doppioni"],
						["tutto", "Tutto il catalogo"],
						["scambi", "Scambi"]
					].map(([id, label]) => jsx("button", {
						type: "button",
						"aria-pressed": scope === id,
						onClick: () => setScope(id),
						className: "min-h-11 rounded-full px-3 text-sm ring-1 " + (scope === id ? "bg-gold text-ink ring-gold" : "ring-line"),
						children: label
					}, id))
				}),
				jsxs("div", {
					className: "mt-4 grid grid-cols-2 gap-2",
					children: [jsx("button", {
						type: "button",
						className: "min-h-11 rounded-full bg-cream text-sm font-medium text-ink",
						onClick: () => save("txt"),
						children: "Scarica testo"
					}), jsx("button", {
						type: "button",
						className: "min-h-11 rounded-full bg-gold text-sm font-medium text-ink disabled:opacity-40",
						disabled: scope === "scambi",
						onClick: () => save("csv"),
						children: "Scarica CSV"
					})]
				}),
				jsxs("div", {
					className: "mt-4 grid gap-2",
					children: [
						jsx("button", {
							type: "button",
							className: "min-h-11 rounded-full bg-cream text-sm font-medium text-ink",
							onClick: () => {
								const live = useCollection.getState();
								const file = exportBackup({
									holdings,
									trades,
									customCoins,
									sets: live.sets ?? [],
									valueHistory,
									metal: live.metal
								});
								downloadText(file.filename, file.body, "application/json");
							},
							children: "Salva una copia (JSON)"
						}),
						jsx("button", {
							type: "button",
							className: "min-h-11 rounded-full text-sm ring-1 ring-line",
							onClick: () => fileRef.current?.click(),
							children: "Ripristina da file"
						}),
						jsx("input", {
							ref: fileRef,
							type: "file",
							accept: "application/json",
							className: "sr-only",
							onChange: (event) => {
								const file = event.target.files?.[0];
								event.target.value = "";
								if (file) readBackup(file);
							}
						}),
						backupError ? jsx("p", {
							className: "text-sm text-gold",
							children: backupError
						}) : null,
						jsx("button", {
							type: "button",
							className: "min-h-11 rounded-full text-sm ring-1 ring-line",
							onClick: () => priceRef.current?.click(),
							children: "Importa prezzi storici"
						}),
						jsx("input", {
							ref: priceRef,
							type: "file",
							accept: "application/json",
							className: "sr-only",
							onChange: (event) => {
								const file = event.target.files?.[0];
								event.target.value = "";
								if (file) readPrices(file);
							}
						}),
						priceFile ? jsxs("div", {
							className: "rounded-2xl bg-ink p-3 text-sm",
							children: [priceFile.error ? jsx("p", { children: priceFile.error }) : null, !priceFile.error ? jsxs(Fragment, { children: [
								jsxs("p", { children: [
									importSummary(priceFile.rows, priceFile.rejected).lines,
									" righe buone,",
									" ",
									importSummary(priceFile.rows, priceFile.rejected).coins,
									" monete,",
									" ",
									priceFile.rejected.length,
									" scartate."
								] }),
								priceFile.rejected.slice(0, 6).map((row) => jsxs("p", {
									className: "text-xs text-muted",
									children: [
										"Riga ",
										row.index + 1,
										": ",
										row.reason
									]
								}, row.index)),
								jsx("button", {
									type: "button",
									className: "mt-3 min-h-11 w-full rounded-full bg-gold text-sm font-medium text-ink",
									onClick: () => {
										importPrices(priceFile.rows);
										setPriceFile(null);
									},
									children: "Conferma importazione"
								})
							] }) : null]
						}) : null,
						summary && incoming ? jsxs("div", {
							className: "rounded-2xl bg-ink p-3 text-sm",
							children: [jsxs("p", { children: [
								"Nel file: ",
								jsx("span", {
									className: "tabular-nums",
									children: summary.coins
								}),
								" monete in album,",
								" ",
								jsx("span", {
									className: "tabular-nums",
									children: summary.sets
								}),
								" cofanetti,",
								" ",
								jsx("span", {
									className: "tabular-nums",
									children: summary.trades
								}),
								" scambi, copia del ",
								summary.exportedAt.slice(0, 10),
								"."
							] }), confirmReplace ? jsx("button", {
								type: "button",
								className: "mt-3 min-h-11 w-full rounded-full bg-gold text-sm font-medium text-ink",
								onClick: () => {
									loadBackup(incoming, "sostituisci");
									setIncoming(null);
									setConfirmReplace(false);
								},
								children: "Conferma sostituzione"
							}) : jsxs("div", {
								className: "mt-3 grid grid-cols-2 gap-2",
								children: [jsx("button", {
									type: "button",
									className: "min-h-11 rounded-full text-sm ring-1 ring-line",
									onClick: () => setConfirmReplace(true),
									children: "Sostituisci"
								}), jsx("button", {
									type: "button",
									className: "min-h-11 rounded-full bg-cream text-sm font-medium text-ink",
									onClick: () => {
										loadBackup(incoming, "unisci");
										setIncoming(null);
									},
									children: "Unisci"
								})]
							})]
						}) : null,
						jsxs("div", { children: [jsx("button", {
							type: "button",
							className: "min-h-11 w-full rounded-full text-sm ring-1 ring-line",
							onClick: () => void cacheImages(),
							disabled: caching,
							children: "Scarica le immagini per l'offline"
						}), jsx("p", {
							className: "mt-1 text-xs text-muted",
							children: "circa 5 MB per tutte le 626"
						})] }),
						jsx("button", {
							type: "button",
							className: "min-h-11 rounded-full text-sm ring-1 ring-line",
							onClick: () => void clearOfflineImages(),
							children: "Libera lo spazio"
						}),
						freed != null ? jsxs("p", {
							className: "text-xs text-muted tabular-nums",
							children: [
								"Tolte ",
								freed,
								" ",
								freed === 1 ? "immagine" : "immagini",
								"."
							]
						}) : null,
						caching || cacheTotal > 0 ? jsxs("div", { children: [jsx("div", {
							className: "h-1 overflow-hidden rounded-full bg-ink",
							"aria-hidden": "true",
							children: jsx("div", {
								className: "h-full bg-gold",
								style: { width: `${cacheTotal ? Math.round(cacheDone / cacheTotal * 100) : 0}%` }
							})
						}), jsxs("div", {
							className: "mt-1 flex items-center justify-between text-xs text-muted tabular-nums",
							children: [jsxs("span", { children: [
								cacheDone,
								" di ",
								cacheTotal
							] }), caching ? jsx("button", {
								type: "button",
								className: "min-h-11 text-cream",
								onClick: () => {
									cancelCache.current = true;
								},
								children: "Annulla"
							}) : null]
						})] }) : null
					]
				}),
				preview ? jsx("pre", {
					className: "mt-4 max-h-48 overflow-auto rounded-2xl bg-ink p-3 text-xs leading-relaxed whitespace-pre-wrap text-cream",
					children: preview.slice(0, 4e3)
				}) : null
			]
		})] })
	});
}
function parseFaceInput(raw) {
	const text = raw.trim().replace(/\s/g, "").replace(",", ".");
	const frac = text.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
	const value = frac ? Number(frac[1]) / Number(frac[2]) : Number(text);
	if (!Number.isFinite(value) || value <= 0 || value >= 1e5) return null;
	return Math.round(value * 100) / 100;
}
function parseMintageInput(raw) {
	const text = raw.trim().replace(/[.\s]/g, "").replace(",", "");
	if (!text) return null;
	const value = Number(text);
	if (!Number.isInteger(value) || value <= 0 || value > 5e8) return null;
	return value;
}
function CustomEditor({ coin, note, onUpdate, onDelete }) {
	const [title, setTitle] = useState(coin.title);
	const [country, setCountry] = useState(coin.country);
	const [year, setYear] = useState(String(coin.year));
	const [face, setFace] = useState(coin.medal ? "" : formatFace(coin.face).replace(/\s*€/, ""));
	const [mintage, setMintage] = useState(coin.mintage ? formatMintage(coin.mintage) : "");
	const [text, setText] = useState(note);
	const [kind, setKind] = useState(coin.medal ? "medaglia" : "moneta");
	const [error, setError] = useState("");
	useEffect(() => {
		setTitle(coin.title);
		setCountry(coin.country);
		setYear(String(coin.year));
		setFace(coin.medal ? "" : formatFace(coin.face).replace(/\s*€/, ""));
		setMintage(coin.mintage ? formatMintage(coin.mintage) : "");
		setText(note);
		setKind(coin.medal ? "medaglia" : "moneta");
	}, [
		coin.id,
		coin.title,
		coin.country,
		coin.year,
		coin.face,
		coin.mintage,
		coin.medal,
		note
	]);
	return jsxs("form", {
		className: "mt-5 rounded-2xl bg-raised p-3 ring-1 ring-line",
		onSubmit: (e) => {
			e.preventDefault();
			const parsedFace = kind === "medaglia" ? 0 : parseFaceInput(face);
			const parsedYear = Number(year);
			if (!title.trim() || !country.trim() || !Number.isInteger(parsedYear) || parsedYear < 1800 || parsedYear > 2100 || parsedFace == null) {
				setError(kind === "medaglia" ? "Servono titolo, paese e anno." : "Servono titolo, paese, anno e valore facciale. Il facciale può essere 2, 5 o 1/4.");
				return;
			}
			onUpdate(coin.id, {
				title,
				country,
				year: parsedYear,
				face: parsedFace,
				mintage: parseMintageInput(mintage),
				note: text,
				kind
			});
			setError("");
		},
		children: [
			jsx("p", {
				className: "text-sm font-medium",
				children: "Questa non è nel catalogo dei 2 euro"
			}),
			jsxs("div", {
				className: "mt-3 flex gap-2",
				role: "group",
				"aria-label": "Tipo",
				children: [jsx("button", {
					type: "button",
					"aria-pressed": kind === "moneta",
					className: "min-h-11 flex-1 rounded-full text-sm " + (kind === "moneta" ? "bg-gold text-ink" : "ring-1 ring-line"),
					onClick: () => setKind("moneta"),
					children: "Moneta"
				}), jsx("button", {
					type: "button",
					"aria-pressed": kind === "medaglia",
					className: "min-h-11 flex-1 rounded-full text-sm " + (kind === "medaglia" ? "bg-gold text-ink" : "ring-1 ring-line"),
					onClick: () => setKind("medaglia"),
					children: "Medaglia"
				})]
			}),
			jsxs("div", {
				className: "mt-3 grid gap-2",
				children: [
					jsx("input", {
						value: title,
						onChange: (e) => setTitle(e.target.value),
						className: "min-h-11 rounded-full bg-ink px-4 text-sm ring-1 ring-line outline-none focus:ring-gold",
						"aria-label": "Titolo"
					}),
					jsx("input", {
						value: country,
						onChange: (e) => setCountry(e.target.value),
						className: "min-h-11 rounded-full bg-ink px-4 text-sm ring-1 ring-line outline-none focus:ring-gold",
						"aria-label": "Paese"
					}),
					jsxs("div", {
						className: "grid grid-cols-3 gap-2",
						children: [
							jsx("input", {
								value: year,
								onChange: (e) => setYear(e.target.value),
								inputMode: "numeric",
								className: "min-h-11 rounded-full bg-ink px-3 text-sm ring-1 ring-line outline-none focus:ring-gold",
								"aria-label": "Anno"
							}),
							kind === "medaglia" ? null : jsx("input", {
								value: face,
								onChange: (e) => setFace(e.target.value),
								className: "min-h-11 rounded-full bg-ink px-3 text-sm ring-1 ring-line outline-none focus:ring-gold",
								"aria-label": "Valore facciale"
							}),
							jsx("input", {
								value: mintage,
								onChange: (e) => setMintage(e.target.value),
								inputMode: "numeric",
								placeholder: "Tiratura",
								className: "min-h-11 rounded-full bg-ink px-3 text-sm ring-1 ring-line outline-none focus:ring-gold",
								"aria-label": "Tiratura"
							})
						]
					}),
					jsx("textarea", {
						value: text,
						onChange: (e) => setText(e.target.value),
						rows: 2,
						className: "rounded-2xl bg-ink p-3 text-sm ring-1 ring-line outline-none focus:ring-gold",
						"aria-label": "Nota"
					})
				]
			}),
			error ? jsx("p", {
				className: "mt-2 text-xs text-gold",
				children: error
			}) : null,
			jsxs("div", {
				className: "mt-3 flex gap-2",
				children: [jsx("button", {
					type: "submit",
					className: "min-h-11 flex-1 rounded-full bg-gold text-sm font-medium text-ink",
					children: "Salva modifiche"
				}), jsx("button", {
					type: "button",
					className: "min-h-11 rounded-full px-4 text-sm text-muted ring-1 ring-line",
					onClick: () => onDelete(coin.id),
					children: "Elimina"
				})]
			})
		]
	});
}
function AddCoinSheet({ onClose, onSave, initialYear }) {
	const [title, setTitle] = useState("");
	const [country, setCountry] = useState("");
	const [year, setYear] = useState(initialYear ?? String((new Date()).getFullYear()));
	const [face, setFace] = useState("");
	const [mintage, setMintage] = useState("");
	const [note, setNote] = useState("");
	const [kind, setKind] = useState("moneta");
	const [error, setError] = useState("");
	return jsx(Dialog, {
		open: true,
		onOpenChange: (open) => {
			if (!open) onClose();
		},
		children: jsxs(DialogPortal, { children: [jsx(DialogOverlay, { className: "fixed inset-0 z-40 bg-ink/80" }), jsx(DialogContent, {
			className: "fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-5 outline-none sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
			children: jsxs("form", {
				onSubmit: (e) => {
					e.preventDefault();
					const parsedFace = kind === "medaglia" ? 0 : parseFaceInput(face);
					const parsedYear = Number(year);
					if (!title.trim() || !country.trim() || !Number.isInteger(parsedYear) || parsedYear < 1800 || parsedYear > 2100 || parsedFace == null) {
						setError(kind === "medaglia" ? "Servono titolo, paese e anno." : "Servono titolo, paese, anno e valore facciale. Per il quarto di euro scrivi 1/4.");
						return;
					}
					onSave({
						title,
						country,
						year: parsedYear,
						face: parsedFace,
						mintage: parseMintageInput(mintage),
						note,
						kind
					});
				},
				children: [
					jsxs("div", {
						className: "flex items-start justify-between gap-3",
						children: [jsxs("div", { children: [jsx(DialogTitle, {
							className: "font-display text-2xl",
							children: "Aggiungi"
						}), jsx(DialogDescription, {
							className: "mt-1 text-sm text-muted",
							children: "Una moneta ha un facciale: 1/4, 5, 20. Una medaglia no, e non entra nel valore. Un cofanetto non è un pezzo solo. I 2 euro ordinari e i 10 centesimi non stanno in questo catalogo."
						})] }), jsx(DialogClose, {
							type: "button",
							className: "grid size-11 place-items-center",
							"aria-label": "Chiudi",
							children: jsx(X, { className: "size-5" })
						})]
					}),
					jsxs("div", {
						className: "mt-4 flex gap-2",
						role: "group",
						"aria-label": "Tipo",
						children: [jsx("button", {
							type: "button",
							"aria-pressed": kind === "moneta",
							className: "min-h-11 flex-1 rounded-full text-sm " + (kind === "moneta" ? "bg-gold text-ink" : "ring-1 ring-line"),
							onClick: () => setKind("moneta"),
							children: "Moneta"
						}), jsx("button", {
							type: "button",
							"aria-pressed": kind === "medaglia",
							className: "min-h-11 flex-1 rounded-full text-sm " + (kind === "medaglia" ? "bg-gold text-ink" : "ring-1 ring-line"),
							onClick: () => setKind("medaglia"),
							children: "Medaglia"
						})]
					}),
					jsxs("label", {
						className: "mt-4 block text-sm font-medium",
						children: ["Titolo", jsx("input", {
							value: title,
							onChange: (e) => setTitle(e.target.value),
							placeholder: "Olimpiadi invernali",
							className: "mt-2 min-h-11 w-full rounded-full bg-raised px-4 text-sm font-normal ring-1 ring-line outline-none focus:ring-gold"
						})]
					}),
					jsxs("label", {
						className: "mt-3 block text-sm font-medium",
						children: ["Paese", jsx("input", {
							value: country,
							onChange: (e) => setCountry(e.target.value),
							placeholder: "Austria",
							list: "paesi-noti",
							className: "mt-2 min-h-11 w-full rounded-full bg-raised px-4 text-sm font-normal ring-1 ring-line outline-none focus:ring-gold"
						})]
					}),
					jsx("datalist", {
						id: "paesi-noti",
						children: COUNTRY_CHIPS.map((item) => jsx("option", { value: item.country }, item.country))
					}),
					jsxs("div", {
						className: "mt-3 grid grid-cols-3 gap-2",
						children: [
							jsxs("label", {
								className: "text-sm font-medium",
								children: ["Anno", jsx("input", {
									value: year,
									onChange: (e) => setYear(e.target.value),
									inputMode: "numeric",
									className: "mt-2 min-h-11 w-full rounded-full bg-raised px-3 text-sm font-normal ring-1 ring-line outline-none focus:ring-gold"
								})]
							}),
							kind === "medaglia" ? null : jsxs("label", {
								className: "text-sm font-medium",
								children: ["Facciale", jsx("input", {
									value: face,
									onChange: (e) => setFace(e.target.value),
									placeholder: "1/4",
									className: "mt-2 min-h-11 w-full rounded-full bg-raised px-3 text-sm font-normal ring-1 ring-line outline-none focus:ring-gold"
								})]
							}),
							jsxs("label", {
								className: "text-sm font-medium",
								children: ["Tiratura", jsx("input", {
									value: mintage,
									onChange: (e) => setMintage(e.target.value),
									inputMode: "numeric",
									placeholder: "se la sai",
									className: "mt-2 min-h-11 w-full rounded-full bg-raised px-3 text-sm font-normal ring-1 ring-line outline-none focus:ring-gold"
								})]
							})
						]
					}),
					jsxs("label", {
						className: "mt-3 block text-sm font-medium",
						children: ["Nota", jsx("textarea", {
							value: note,
							onChange: (e) => setNote(e.target.value),
							rows: 2,
							className: "mt-2 w-full rounded-2xl bg-raised p-3 text-sm font-normal ring-1 ring-line outline-none focus:ring-gold"
						})]
					}),
					error ? jsx("p", {
						className: "mt-2 text-sm text-gold",
						children: error
					}) : null,
					jsx("button", {
						type: "submit",
						className: "mt-4 min-h-11 w-full rounded-full bg-gold text-sm font-medium text-ink",
						children: kind === "medaglia" ? "Mettila in album, fuori dal valore" : "Mettila in album"
					})
				]
			})
		})] })
	});
}
