// @ts-check
/** Mapa Estratégico do Radar: liga o motor do mapa, os dados de cada camada e os painéis. */
import { LAYERS, LAYER_BY_ID, GROUPS } from "./config/layers.js";
import { THEATERS, COUNTRY_NAMES } from "./config/theaters.js";
import { createMap, setGlobe } from "./map/engine.js";
import { ensureLayer, setLayerData, setVisible, toFeatures, clickableIds, ensureCountries, paintAlliance, setSelection } from "./map/render.js";
import { loadLayer, cached, replaceLayer } from "./data/loader.js";
import { adsb } from "./dataProviders/adsb.js";
import { chokepointStats } from "./dataProviders/ais.js";
import { describe } from "./ui/describe.js";
import { showInspector, closeInspector, onInspectorClose } from "./ui/inspector.js";
import { renderPanel } from "./ui/layerPanel.js";
import { renderLegend, bindCoords } from "./ui/hud.js";
import { bindSearch } from "./ui/search.js";
import { $, esc, ago, countryName, WORLD_NAMES } from "./ui/format.js";

/** @typedef {import("../../../types/mapa").MapPrefs} MapPrefs */
/** @typedef {import("../../../types/mapa").LayerId} LayerId */

/* ---------- preferências ---------- */
/** @type {MapPrefs} */
const DEFAULT_PREFS = {
  version: 2,
  activeLayers: ["bases-navais", "bases-aereas", "bases-exercito", "bases-nucleares", "conflitos", "chokepoints"],
  expandedGroups: ["militar"], baseTypes: [], countries: [], theater: null, alliance: "otan", showRadarRanges: false,
};
/** @returns {MapPrefs} */
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem("mapaPrefs") || "null");
    if (p?.version === 2) return { ...DEFAULT_PREFS, ...p, activeLayers: p.activeLayers.filter((l) => LAYER_BY_ID[l]) };
  } catch {}
  return structuredClone(DEFAULT_PREFS);
}
const prefs = loadPrefs();
const savePrefs = () => { try { localStorage.setItem("mapaPrefs", JSON.stringify(prefs)); } catch {} };

/* ---------- estado ---------- */
/** @type {Record<string, number | null>} */ const counts = {};
/** @type {Record<string, any>} */ const status = {};
/** @type {Record<string, string | undefined>} */ const notes = {};
let alliances = /** @type {import("../../../types/mapa").Alliance[]} */ ([]);
let lastTheater = "global";
const isPhone = () => matchMedia("(max-width: 759px)").matches;

/* ---------- mapa ---------- */
const startCam = prefs.camera || (isPhone() ? { center: /** @type {[number, number]} */ ([20, 30]), zoom: 1.2 } : THEATERS[0].camera);
const { map, basemapOk } = await createMap($("#map"), startCam);
if (!basemapOk) toast("O servidor do mapa de fundo não respondeu; as camadas funcionam assim mesmo.");
map.on("moveend", () => { const c = map.getCenter(); prefs.camera = { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }; savePrefs(); });
bindCoords(map);

/* ---------- filtros ---------- */
/** Primeiro ponto de qualquer geometria do item. @param {any} it @returns {number[] | null} */
function anyPoint(it) {
  if (Array.isArray(it.position)) return it.position;
  if (it.area?.center) return it.area.center;
  return it.polygons?.[0]?.[0]?.[0] || it.paths?.[0]?.[0] || it.lines?.[0]?.[0] || it.points?.[0] || null;
}
/** @param {any} it */
function passes(it) {
  const c = prefs.countries[0];
  if (c) {
    const list = it.countries || [it.operator, it.host, it.country].filter(Boolean);
    const byName = it.country && it.country === COUNTRY_NAMES[c];
    if (list.length || it.country) { if (!list.includes(c) && !byName) return false; }
  }
  if (prefs.theater) {
    const th = THEATERS.find((t) => t.id === prefs.theater);
    if (th && th.id !== "global") {
      const p = anyPoint(it);
      const [w, s, e, n] = th.bbox;
      const lng = p ? ((((p[0] + 180) % 360) + 360) % 360) - 180 : NaN;
      const inBox = p != null && lng >= w && lng <= e && p[1] >= s && p[1] <= n;
      const inCountries = (it.countries || []).some((x) => th.countries.includes(x));
      if (!inBox && !inCountries) return false;
    }
  }
  return true;
}

/* ---------- camadas ---------- */
/** @param {LayerId} id */
async function refresh(id) {
  if (id === "aliancas") return refreshAlliances();
  ensureLayer(map, id);
  const entry = cached(id);
  if (!entry) return;
  const items = (entry.file.items || []).filter(passes);
  setLayerData(map, id, toFeatures(id, items, { showRadarRanges: prefs.showRadarRanges }));
  counts[id] = items.length;
  status[id] = entry.error ? "erro" : (entry.file.items || []).length ? "ok" : "vazio";
  notes[id] = entry.error || entry.file.note;
  for (const s of ["selection-line", "selection-pt"]) if (map.getLayer(s)) map.moveLayer(s);
}

async function refreshAlliances() {
  if (!alliances.length) alliances = (await loadLayer("aliancas")).file.items || [];
  const on = prefs.activeLayers.includes("aliancas");
  if (on) {
    try {
      const fc = await ensureCountries(map, map.getLayer("conflitos-fill") ? "conflitos-fill" : undefined);
      for (const f of fc.features) if (f.properties.a3) WORLD_NAMES[f.properties.a3] = f.properties.name;
    } catch { toast("Não consegui baixar o contorno dos países."); }
  }
  const a = on ? alliances.find((x) => x.id === prefs.alliance) || null : null;
  paintAlliance(map, a);
  counts.aliancas = a ? a.members.length : alliances.length;
  status.aliancas = "ok";
}

/** @param {LayerId} id @param {boolean} on */
async function setLayer(id, on) {
  const act = new Set(prefs.activeLayers);
  if (on) act.add(id); else act.delete(id);
  prefs.activeLayers = LAYERS.map((l) => l.id).filter((l) => act.has(l));
  savePrefs();
  if (id !== "aliancas") { ensureLayer(map, id); setVisible(map, id, on); }
  if (on && !cached(id)) { status[id] = "carregando"; drawPanel(); await loadLayer(id); }
  await refresh(id);
  drawPanel(); drawLegend();
}

async function refreshAll() {
  await Promise.all(prefs.activeLayers.map((id) => refresh(id)));
  drawPanel(); drawLegend();
}

/* ---------- painel, legenda, teatros ---------- */
function drawPanel() {
  renderPanel({ prefs, counts, status, notes, alliances, lastTheater }, {
    toggleLayer: (id, on) => setLayer(/** @type {LayerId} */ (id), on),
    toggleGroup: async (gid, on) => { const g = GROUPS.find((x) => x.id === gid); if (g) for (const l of g.layers) await setLayer(l, on); },
    setCountry: (c) => { prefs.countries = c ? [c] : []; savePrefs(); refreshAll(); },
    setRegionFilter: (on) => { prefs.theater = on && lastTheater !== "global" ? /** @type {any} */ (lastTheater) : null; savePrefs(); refreshAll(); },
    setAlliance: async (aid) => { prefs.alliance = aid; savePrefs(); await refreshAlliances(); drawPanel(); },
    liveAircraft,
    setRadarRanges: (on) => { prefs.showRadarRanges = on; savePrefs(); refresh("defesa-aerea"); },
    toggleExpanded: (gid) => { const s = new Set(prefs.expandedGroups); s.has(/** @type {any} */ (gid)) ? s.delete(/** @type {any} */ (gid)) : s.add(/** @type {any} */ (gid)); prefs.expandedGroups = /** @type {any} */ ([...s]); savePrefs(); drawPanel(); },
  });
  $("#activeCount").textContent = String(prefs.activeLayers.length);
}
function drawLegend() { renderLegend(prefs.activeLayers, (id) => counts[id] ?? null); }

function drawTheaters() {
  const el = $("#theaters");
  el.innerHTML = THEATERS.map((t) => `<button data-th="${t.id}" aria-pressed="${t.id === lastTheater}">${esc(t.label)}</button>`).join("");
  el.onclick = (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest("[data-th]"); if (!b) return;
    const th = THEATERS.find((t) => t.id === b.getAttribute("data-th")); if (!th) return;
    lastTheater = th.id;
    const cam = isPhone() ? { ...th.camera, zoom: Math.max(0.8, th.camera.zoom - 0.9) } : th.camera;
    map.flyTo({ center: cam.center, zoom: cam.zoom, bearing: 0, pitch: 0, duration: 1600, essential: true });
    if (prefs.theater) { prefs.theater = th.id === "global" ? null : th.id; savePrefs(); refreshAll(); }
    drawTheaters(); drawPanel();
  };
}

/* ---------- cliques e ficha ---------- */
function activeClickable() {
  return prefs.activeLayers.filter((l) => l !== "aliancas").flatMap((l) => clickableIds(l)).filter((s) => map.getLayer(s));
}
map.on("click", async (e) => {
  const pad = isPhone() ? 12 : 6;
  /** @type {[[number, number], [number, number]]} */
  const box = [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]];
  const feats = map.queryRenderedFeatures(box, { layers: activeClickable() });
  // pontos têm prioridade sobre linhas e áreas
  const f = feats.find((x) => x.geometry.type === "Point") || feats[0];
  if (f) {
    const layer = /** @type {LayerId} */ (String(f.layer.id).replace(/-(icon|cluster|line-dash|line|fill)$/, ""));
    if (f.properties.cluster) {
      const src = /** @type {any} */ (map.getSource(layer));
      const z = await src.getClusterExpansionZoom(f.properties.cluster_id);
      map.easeTo({ center: /** @type {any} */ (f.geometry).coordinates, zoom: z + 0.3 });
      return;
    }
    const it = cached(layer)?.byId.get(String(f.properties.id));
    if (it) return openItem(layer, it);
  }
  if (prefs.activeLayers.includes("aliancas") && map.getLayer("countries-fill")) {
    const c = map.queryRenderedFeatures(e.point, { layers: ["countries-fill"] })[0];
    if (c?.properties?.a3) return openCountry(c.properties.a3, c.properties.name);
  }
  closeInspector();
});
map.on("mousemove", (e) => {
  const n = map.queryRenderedFeatures(e.point, { layers: activeClickable() }).length;
  map.getCanvas().style.cursor = n ? "pointer" : "";
});

/** @param {LayerId} layer @param {any} it */
async function openItem(layer, it) {
  const ctx = layer === "chokepoints" ? { ais: await chokepointStats(it.id) } : {};
  showInspector(describe(layer, it, ctx), { history: ctx.ais?.history });
  /** @type {any[]} */ const sel = [];
  const p = it.position || it.area?.center;
  if (Array.isArray(p)) sel.push({ type: "Feature", geometry: { type: "Point", coordinates: p }, properties: {} });
  if (it.track?.length > 1) sel.push({ type: "Feature", geometry: { type: "LineString", coordinates: it.track.map((t) => t.position) }, properties: {} });
  setSelection(map, sel);
  if (isPhone()) closePanel();
}
onInspectorClose(() => setSelection(map, []));

/** Ficha de um país quando as alianças estão ligadas. @param {string} a3 @param {string} name */
function openCountry(a3, name) {
  const mine = alliances.filter((a) => a.members.includes(a3));
  const part = alliances.flatMap((a) => (a.partners || []).filter((p) => p.country === a3).map((p) => ({ a, p })));
  showInspector({ layer: "aliancas", entityId: a3, title: COUNTRY_NAMES[a3] || name, badges: mine.map((a) => ({ text: a.shortName, color: a.color })),
    facts: [{ label: "Membro de", value: mine.map((a) => a.name).join(", ") || "nenhuma das alianças do mapa" }],
    sections: part.length ? [{ title: "Parceiro, observador ou candidato", items: part.map(({ a, p }) => ({ primary: a.name, secondary: p.status.replace(/-/g, " ") })) }] : [],
    sources: [], newsKeywords: [name, COUNTRY_NAMES[a3] || ""] });
}

/* ---------- busca ---------- */
bindSearch(/** @type {HTMLInputElement} */ ($("#search")), $("#searchResults"), async (hit) => {
  if (!prefs.activeLayers.includes(/** @type {any} */ (hit.layer))) await setLayer(/** @type {any} */ (hit.layer), true);
  const it = cached(/** @type {any} */ (hit.layer))?.byId.get(hit.entityId);
  if (hit.position) map.flyTo({ center: hit.position, zoom: Math.max(map.getZoom(), 6), duration: 1400 });
  else if (it) { const p = anyPoint(it); if (p) map.flyTo({ center: /** @type {[number, number]} */ ([p[0], p[1]]), zoom: Math.max(map.getZoom(), 4) }); }
  if (it) openItem(/** @type {any} */ (hit.layer), it);
});

/* ---------- aviões ao vivo ---------- */
async function liveAircraft() {
  try {
    replaceLayer("aeronaves-militares", await adsb.live());
    await refresh("aeronaves-militares"); drawPanel(); drawLegend();
    toast(`Ao vivo: ${counts["aeronaves-militares"]} aviões militares agora.`);
  } catch { toast("A fonte ao vivo não respondeu neste navegador. Fica a coleta de hora em hora."); }
}

/* ---------- topo: atualização, painéis, globo ---------- */
async function drawFreshness() {
  const el = $("#fresh");
  try {
    const [a, s] = await Promise.all([fetch("../data/map/air.json", { method: "HEAD", cache: "no-cache" }), fetch("../data/map/ships.json", { method: "HEAD", cache: "no-cache" })]);
    const lm = [a, s].map((r) => r.headers.get("last-modified")).filter(Boolean).map((x) => Date.parse(String(x)));
    el.textContent = lm.length ? `aviões e navios ${ago(new Date(Math.max(...lm)).toISOString())}` : "";
  } catch { el.textContent = ""; }
}
function openPanel() { $("#panel").hidden = false; $("#panelBtn").setAttribute("aria-expanded", "true"); if (isPhone()) closeInspector(); }
function closePanel() { $("#panel").hidden = true; $("#panelBtn").setAttribute("aria-expanded", "false"); }
$("#panelBtn").onclick = () => ($("#panel").hidden ? openPanel() : closePanel());
$("#panelClose").onclick = closePanel;
let globe = false;
$("#globeBtn").onclick = () => { globe = !globe; setGlobe(map, globe); $("#globeBtn").setAttribute("aria-pressed", String(globe)); };
$("#legendBtn").onclick = () => $("#hud").classList.toggle("collapsed");
addEventListener("keydown", (e) => { if (e.key === "Escape") closeInspector(); if (e.key === "/" && document.activeElement !== $("#search")) { e.preventDefault(); openPanel(); $("#search").focus(); } });

/** @param {string} msg */
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(/** @type {any} */ (toast).t); /** @type {any} */ (toast).t = setTimeout(() => (t.hidden = true), 4500);
}

/* ---------- início ---------- */
if (isPhone()) { closePanel(); $("#hud").classList.add("collapsed"); } else openPanel();
drawTheaters();
drawPanel();
for (const id of prefs.activeLayers) { if (id !== "aliancas") { ensureLayer(map, id); setVisible(map, id, true); } status[id] = "carregando"; }
drawPanel();
await Promise.all(prefs.activeLayers.map((id) => loadLayer(id)));
await refreshAll();
drawFreshness();
setInterval(drawFreshness, 60000);
// aviões e navios: relê a cada 15 min se a página ficar aberta
setInterval(async () => {
  for (const id of /** @type {LayerId[]} */ (["aeronaves-militares", "trafego-maritimo"])) if (prefs.activeLayers.includes(id)) { await loadLayer(id, { force: true }); await refresh(id); }
  drawPanel(); drawLegend();
}, 15 * 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js", { scope: "../" }).then((r) => r.update()).catch(() => {});
/** Exposto para depuração no console. */
Object.assign(globalThis, { mapa: { map, prefs, counts, countryName } });
