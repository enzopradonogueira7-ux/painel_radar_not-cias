// @ts-check
/** Utilidades de texto e formatação para a interface. */
import { COUNTRY_NAMES } from "../config/theaters.js";

export const $ = (/** @type {string} */ s, root = document) => /** @type {HTMLElement} */ (root.querySelector(s));
export const esc = (/** @type {any} */ s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
export const nf = new Intl.NumberFormat("pt-BR");

/** Nomes dos países que o mapa-múndi devolve (inglês), preenchidos quando as alianças carregam. */
export const WORLD_NAMES = {};
/** @param {string} code */
export const countryName = (code) => COUNTRY_NAMES[code] || WORLD_NAMES[code] || code;

/** "há 12 min", "há 3 h"… @param {string | number | undefined} t */
export function ago(t) {
  if (!t) return "—";
  const ms = typeof t === "number" ? t * 1000 : Date.parse(t);
  if (!ms) return "—";
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
}

/** Data curta em pt-BR. @param {string | undefined} iso */
export function shortDate(iso) {
  if (!iso) return "—";
  if (/^\d{4}(-\d{2})?$/.test(iso)) return iso.length === 4 ? iso : `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = ymd ? new Date(+ymd[1], +ymd[2] - 1, +ymd[3]) : new Date(iso);
  return isNaN(+d) ? iso : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

/** Linha do tempo pequena (SVG) a partir de pares [tempo, valor]. @param {[number, number][]} pts @param {string} color */
export function sparkline(pts, color) {
  if (!pts || pts.length < 2) return '<p class="muted">O gráfico aparece depois de algumas coletas.</p>';
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys, 1);
  const d = pts.map((p) => `${(((p[0] - x0) / (x1 - x0 || 1)) * 300).toFixed(1)},${(52 - (p[1] / y1) * 48).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 300 56" preserveAspectRatio="none" role="img" aria-label="Variação nos últimos dias"><polyline fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" points="${d}"/></svg>`;
}
