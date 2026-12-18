// @ts-check
/** Cria o mapa MapLibre com fundo escuro (OpenFreeMap, grátis e sem chave), ícones e controles. */
import maplibregl from "./lib.js";
import { registerIcons } from "./icons.js";
import { ensureSelection } from "./render.js";

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
/** Fundo de reserva (só a cor), se o servidor de mapas não responder. */
const FALLBACK_STYLE = {
  version: 8, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#0a1024" } }],
};

/** Baixa o estilo e escurece um pouco mais o fundo para o visual tático. */
async function loadStyle() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(STYLE_URL, { signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(String(r.status));
    const style = await r.json();
    for (const l of style.layers || []) {
      if (l.type === "background") l.paint = { ...(l.paint || {}), "background-color": "#0a1024" };
      if (l.id === "water" && l.type === "fill") l.paint = { ...(l.paint || {}), "fill-color": "#0d1733" };
    }
    return { style, ok: true };
  } catch {
    return { style: FALLBACK_STYLE, ok: false };
  }
}

/**
 * @param {HTMLElement} container
 * @param {import("../../../../types/mapa").CameraView} camera
 */
export async function createMap(container, camera) {
  const { style, ok } = await loadStyle();
  const map = new maplibregl.Map({
    container, style: /** @type {any} */ (style), center: camera.center, zoom: camera.zoom, bearing: camera.bearing || 0, pitch: camera.pitch || 0,
    attributionControl: { compact: true, customAttribution: ok ? "OpenFreeMap © OpenMapTiles © OpenStreetMap" : "" },
    maxPitch: 60, minZoom: 0.6, renderWorldCopies: true, dragRotate: true,
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");
  await new Promise((res) => (map.loaded() ? res(null) : map.once("load", res)));
  registerIcons(map);
  ensureSelection(map);
  return { map, basemapOk: ok };
}

/** Primeira camada de rótulos do fundo: as camadas do painel ficam abaixo dela (rótulos de cidades por cima). @param {any} map */
export function firstLabelLayer(map) {
  return (map.getStyle().layers || []).find((l) => l.type === "symbol")?.id;
}

/** Liga ou desliga o modo globo 3D. @param {any} map @param {boolean} on */
export function setGlobe(map, on) {
  try { map.setProjection({ type: on ? "globe" : "mercator" }); } catch {}
}
