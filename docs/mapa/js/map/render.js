// @ts-check
/**
 * Transforma os itens de cada camada em fontes e estilos do MapLibre.
 * Cada camada tem duas fontes: `<id>` (pontos, com cluster quando faz sentido) e `<id>-geo` (linhas e áreas).
 */
import { LAYER_BY_ID } from "../config/layers.js";
import { AIR_DEFENSE_SPECS, engagementRangeKm } from "../config/airDefenseSpecs.js";
import { geodesicCircle, greatCirclePath, unwrap } from "./geodesic.js";
import { itemId } from "../data/loader.js";
import { ROLE_COLORS } from "../dataProviders/adsb.js";
import { SHIP_COLORS } from "../dataProviders/ais.js";

/** @typedef {import("../../../../types/mapa").LayerId} LayerId */
/** @typedef {{ type: "Feature", geometry: any, properties: Record<string, any> }} Feature */

const FONT = ["Noto Sans Regular"];
const EMPTY = { type: "FeatureCollection", features: [] };
const CONFLICT_COLORS = { guerra: "#e8452c", "conflito-ativo": "#fa5252", insurgencia: "#ff922b", tensao: "#f0a202" };

/** Nome mostrado de qualquer item. @param {any} it */
export function itemName(it) {
  return it.name || it.callsign || it.registration || (it.hex ? String(it.hex).toUpperCase() : "") || (it.mmsi ? `MMSI ${it.mmsi}` : "") || it.reference || "—";
}

/**
 * Converte os itens de uma camada em feições GeoJSON.
 * @param {LayerId} layer
 * @param {any[]} items
 * @param {{ showRadarRanges?: boolean }} [opts]
 */
export function toFeatures(layer, items, opts = {}) {
  const def = LAYER_BY_ID[layer];
  /** @type {Feature[]} */ const pts = [];
  /** @type {Feature[]} */ const geo = [];
  for (const it of items) {
    const id = itemId(it);
    let color = def.style.color;
    let icon = def.style.icon;
    /** @type {Record<string, any>} */
    const extra = {};
    if (layer === "aeronaves-militares") { color = ROLE_COLORS[it.role] || color; icon = `plane:${color}`; extra.rot = it.headingDeg || 0; extra.role = it.role; }
    else if (layer === "trafego-maritimo") { color = SHIP_COLORS[it.kind] || color; icon = `ship:${color}`; extra.rot = it.courseDeg || 0; extra.kind = it.kind; }
    else if (layer === "defesa-aerea") { const s = AIR_DEFENSE_SPECS[it.system] || AIR_DEFENSE_SPECS.outro; color = s.color; icon = `radar:${color}`; }
    else if (layer === "conflitos") color = CONFLICT_COLORS[it.intensity] || color;
    if (it.forward) extra.forward = true;
    if (it.status === "incerta" || it.status === "inativa") extra.faded = true;
    if (!icon) icon = `dot:${color}`;
    const props = { id, layer, name: itemName(it), color, icon, ...extra };

    // pontos
    const p = it.position;
    if (Array.isArray(p) && p.length >= 2) pts.push({ type: "Feature", geometry: { type: "Point", coordinates: [p[0], p[1]] }, properties: props });
    if (Array.isArray(it.points)) for (const q of it.points) pts.push({ type: "Feature", geometry: { type: "Point", coordinates: q }, properties: props });

    // áreas
    if (Array.isArray(it.polygons)) for (const poly of it.polygons) geo.push({ type: "Feature", geometry: { type: "Polygon", coordinates: poly.map((r) => unwrap(r)) }, properties: props });
    for (const ar of it.extraAreas || []) if (ar?.center && ar?.radiusKm) geo.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [geodesicCircle(ar.center, ar.radiusKm)] }, properties: props });
    if (it.area?.center && it.area?.radiusKm) geo.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [geodesicCircle(it.area.center, it.area.radiusKm)] }, properties: props });
    if (layer === "defesa-aerea" && Array.isArray(p)) {
      const r = engagementRangeKm(it);
      if (r > 0) geo.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [geodesicCircle([p[0], p[1]], r)] }, properties: { ...props, rangeKm: r } });
      const spec = AIR_DEFENSE_SPECS[it.system];
      if (opts.showRadarRanges && spec?.radarRangeKm && spec.radarRangeKm > r)
        geo.push({ type: "Feature", geometry: { type: "LineString", coordinates: geodesicCircle([p[0], p[1]], spec.radarRangeKm) }, properties: { ...props, dashed: true } });
    }

    // linhas
    const lines = [...(it.paths || []), ...(it.lines || [])];
    for (const line of lines) {
      const coords = it.geodesic ? greatCirclePath(line) : unwrap(line);
      geo.push({ type: "Feature", geometry: { type: "LineString", coordinates: coords }, properties: props });
    }
    if (Array.isArray(it.frontLines)) for (const fl of it.frontLines)
      geo.push({ type: "Feature", geometry: { type: "LineString", coordinates: unwrap(fl) }, properties: { ...props, color: "#ff2d2d", w: 3 } });
  }
  return { points: { type: "FeatureCollection", features: pts }, geo: { type: "FeatureCollection", features: geo } };
}

/** Ids das camadas de estilo de uma camada do painel (para cliques e visibilidade). @param {LayerId} id */
export function styleIds(id) {
  return [`${id}-fill`, `${id}-line`, `${id}-line-dash`, `${id}-cluster`, `${id}-cluster-n`, `${id}-ring`, `${id}-icon`, `${id}-label`];
}
/** Camadas que recebem clique (sem os rótulos). @param {LayerId} id */
export const clickableIds = (id) => [`${id}-icon`, `${id}-cluster`, `${id}-line`, `${id}-line-dash`, `${id}-fill`];

/**
 * Cria as fontes e camadas de estilo de uma camada do painel (uma vez só).
 * @param {any} map @param {LayerId} id @param {string} [beforeId]
 */
export function ensureLayer(map, id, beforeId) {
  if (map.getSource(id)) return;
  const def = LAYER_BY_ID[id];
  const st = def.style;
  const cluster = !!st.clusterMaxZoom;
  map.addSource(id, { type: "geojson", data: EMPTY, cluster, clusterMaxZoom: st.clusterMaxZoom, clusterRadius: 42 });
  map.addSource(`${id}-geo`, { type: "geojson", data: EMPTY });
  const add = (l) => map.addLayer({ layout: { visibility: "none", ...(l.layout || {}) }, ...l }, beforeId);
  add({ id: `${id}-fill`, type: "fill", source: `${id}-geo`, filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": ["get", "color"], "fill-opacity": st.fillOpacity ?? 0.12 } });
  add({ id: `${id}-line`, type: "line", source: `${id}-geo`, filter: ["!=", ["get", "dashed"], true],
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": ["get", "color"], "line-width": ["coalesce", ["get", "w"], st.lineWidth ?? 1.5], "line-opacity": 0.9, ...(st.dash ? { "line-dasharray": st.dash } : {}) } });
  add({ id: `${id}-line-dash`, type: "line", source: `${id}-geo`, filter: ["==", ["get", "dashed"], true],
    paint: { "line-color": ["get", "color"], "line-width": 1, "line-opacity": 0.6, "line-dasharray": [2, 3] } });
  if (cluster) {
    add({ id: `${id}-cluster`, type: "circle", source: id, filter: ["has", "point_count"],
      paint: { "circle-color": st.color, "circle-opacity": 0.85, "circle-stroke-color": "#0b1433", "circle-stroke-width": 2,
        "circle-radius": ["step", ["get", "point_count"], 13, 10, 17, 30, 22] } });
    add({ id: `${id}-cluster-n`, type: "symbol", source: id, filter: ["has", "point_count"],
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": FONT, "text-size": 12, "text-allow-overlap": true },
      paint: { "text-color": "#0b1433" } });
  }
  const notCluster = ["!", ["has", "point_count"]];
  add({ id: `${id}-ring`, type: "circle", source: id, filter: ["all", notCluster, ["==", ["get", "forward"], true]],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 8, 6, 14], "circle-color": "transparent", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.4, "circle-stroke-opacity": 0.8 } });
  add({ id: `${id}-icon`, type: "symbol", source: id, filter: notCluster,
    layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true, "icon-ignore-placement": true,
      "icon-rotate": ["coalesce", ["get", "rot"], 0], "icon-rotation-alignment": "map",
      "icon-size": ["interpolate", ["linear"], ["zoom"], 1, 0.62, 4, 0.85, 8, 1.1] },
    paint: { "icon-opacity": ["case", ["==", ["get", "faded"], true], 0.55, 1] } });
  add({ id: `${id}-label`, type: "symbol", source: id, filter: notCluster, minzoom: st.labelMinZoom ?? 6,
    layout: { "text-field": ["get", "name"], "text-font": FONT, "text-size": 11, "text-offset": [0, 1.3], "text-anchor": "top", "text-optional": true, "text-max-width": 10 },
    paint: { "text-color": "#e9ecff", "text-halo-color": "#0b1433", "text-halo-width": 1.4 } });
}

/** @param {any} map @param {LayerId} id @param {{points: any, geo: any}} fc */
export function setLayerData(map, id, fc) {
  map.getSource(id)?.setData(fc.points);
  map.getSource(`${id}-geo`)?.setData(fc.geo);
}

/** @param {any} map @param {LayerId} id @param {boolean} on */
export function setVisible(map, id, on) {
  for (const s of styleIds(id)) if (map.getLayer(s)) map.setLayoutProperty(s, "visibility", on ? "visible" : "none");
}

/* ---------- alianças: países coloridos ---------- */

let countriesReady = null;
/** Países do mapa-múndi com código ISO alfa-3, carregados uma vez. @param {any} map */
export function ensureCountries(map, beforeId) {
  if (countriesReady) return countriesReady;
  countriesReady = (async () => {
    const [topo, table] = await Promise.all([
      fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json").then((r) => r.json()),
      fetch("data/iso-numerico-alfa3.json").then((r) => r.json()),
    ]);
    const fc = /** @type {any} */ (globalThis).topojson.feature(topo, topo.objects.countries);
    for (const f of fc.features) { f.properties = { a3: table[f.id] || "", name: f.properties?.name || "" }; fixAntimeridian(f); }
    fc.features = fc.features.filter((f) => f.id !== "010");
    map.addSource("countries", { type: "geojson", data: fc });
    map.addLayer({ id: "countries-fill", type: "fill", source: "countries", layout: { visibility: "none" }, paint: { "fill-color": "#2f6fd6", "fill-opacity": 0 } }, beforeId);
    map.addLayer({ id: "countries-line", type: "line", source: "countries", layout: { visibility: "none" }, paint: { "line-color": "#2f6fd6", "line-width": 0.8, "line-opacity": 0 } }, beforeId);
    return fc;
  })();
  return countriesReady;
}

/** Polígonos que cruzam a linha de data viram faixas: passa o lado oeste para +360. @param {any} f */
function fixAntimeridian(f) {
  const g = f.geometry; if (!g) return;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  for (const p of polys) for (const ring of p) {
    let lo = 180, hi = -180; for (const c of ring) { lo = Math.min(lo, c[0]); hi = Math.max(hi, c[0]); }
    if (hi - lo > 180) for (const c of ring) if (c[0] < 0) c[0] += 360;
  }
}

/**
 * Colore os países de uma aliança (membros forte, parceiros fraco). `null` apaga.
 * @param {any} map @param {import("../../../../types/mapa").Alliance | null} a
 */
export function paintAlliance(map, a) {
  if (!map.getLayer("countries-fill")) return;
  const vis = a ? "visible" : "none";
  map.setLayoutProperty("countries-fill", "visibility", vis);
  map.setLayoutProperty("countries-line", "visibility", vis);
  if (!a) return;
  const members = a.members, partners = (a.partners || []).map((p) => p.country);
  const op = ["case", ["in", ["get", "a3"], ["literal", members]], 0.45, ["in", ["get", "a3"], ["literal", partners]], 0.18, 0];
  map.setPaintProperty("countries-fill", "fill-color", a.color);
  map.setPaintProperty("countries-fill", "fill-opacity", op);
  map.setPaintProperty("countries-line", "line-color", a.color);
  map.setPaintProperty("countries-line", "line-opacity", ["case", ["in", ["get", "a3"], ["literal", [...members, ...partners]]], 0.9, 0]);
}

/* ---------- seleção (destaque do item clicado + rastro) ---------- */

/** @param {any} map */
export function ensureSelection(map) {
  if (map.getSource("selection")) return;
  map.addSource("selection", { type: "geojson", data: EMPTY });
  map.addLayer({ id: "selection-line", type: "line", source: "selection", filter: ["!=", ["geometry-type"], "Point"],
    paint: { "line-color": "#f7e463", "line-width": 3, "line-dasharray": [2, 1] } });
  map.addLayer({ id: "selection-pt", type: "circle", source: "selection", filter: ["==", ["geometry-type"], "Point"],
    paint: { "circle-radius": 16, "circle-color": "transparent", "circle-stroke-color": "#f7e463", "circle-stroke-width": 2.5 } });
}

/** @param {any} map @param {any[]} features */
export function setSelection(map, features) {
  map.getSource("selection")?.setData({ type: "FeatureCollection", features });
}
