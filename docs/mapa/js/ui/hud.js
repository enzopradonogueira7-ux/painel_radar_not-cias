// @ts-check
/** HUD: legenda só das camadas ligadas + coordenadas do cursor (ou do centro, no toque). */
import { $, esc, nf } from "./format.js";
import { LAYER_BY_ID } from "../config/layers.js";
import { formatCoords } from "../map/geodesic.js";
import { ICONS } from "../map/icons.js";

/**
 * @param {string[]} active ids das camadas ligadas
 * @param {(id: string) => number | null} countOf
 */
export function renderLegend(active, countOf) {
  const el = $("#legendList");
  if (!active.length) { el.innerHTML = '<li class="muted">Nenhuma camada ligada.</li>'; return; }
  el.innerHTML = active.map((id) => {
    const d = LAYER_BY_ID[id];
    const n = countOf(id);
    const icon = d.style.icon && ICONS[d.style.icon];
    const sw = icon ? `<i class="sw sw-${icon.shape}" style="--c:${icon.fill}"></i>` : `<i class="sw sw-line" style="--c:${d.style.color}"></i>`;
    return `<li>${sw}<span>${esc(d.label)}</span>${n != null ? `<em>${nf.format(n)}</em>` : ""}</li>`;
  }).join("");
}

/** Liga o mostrador de coordenadas. @param {any} map */
export function bindCoords(map) {
  const el = $("#coords");
  const show = (lng, lat, tag) => { el.textContent = `${formatCoords(lng, lat)}${tag ? ` · ${tag}` : ""}`; };
  map.on("mousemove", (e) => show(e.lngLat.lng, e.lngLat.lat, ""));
  const center = () => { const c = map.getCenter(); show(c.lng, c.lat, "centro"); };
  map.on("moveend", () => { if (matchMedia("(hover: none)").matches) center(); });
  center();
}
