// @ts-check
/** Busca instantânea em todas as camadas (bases, ativos, países, portos, usinas…). */
import { LAYERS } from "../config/layers.js";
import { loadLayer, itemId } from "../data/loader.js";
import { itemName } from "../map/render.js";
import { countryName, esc } from "./format.js";

/** @typedef {import("../../../../types/mapa").SearchHit} SearchHit */

/** @type {{ layer: any, id: string, label: string, hay: string, context: string, pos?: any }[] | null} */
let index = null;
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Monta o índice com todas as camadas estáticas (baixa o que faltar, uma vez). */
async function buildIndex() {
  if (index) return index;
  const entries = await Promise.all(LAYERS.map(async (d) => ({ d, e: await loadLayer(d.id) })));
  index = [];
  for (const { d, e } of entries) for (const it of e.file.items || []) {
    if (d.id === "aliancas") continue;
    const assets = (it.assets || []).map((a) => `${a.unit || ""} ${a.model || ""}`).join(" ");
    const countries = (it.countries || []).map((c) => `${c} ${countryName(c)}`).join(" ");
    index.push({ layer: d.id, id: itemId(it), label: itemName(it), context: d.label,
      hay: norm([itemName(it), it.officialName, ...(it.aliases || []), ...(it.keywords || []), countries, assets, it.typeCode, it.registration, it.company, it.operatingArea].join(" ")),
      pos: it.position });
  }
  return index;
}

/** @param {string} q @returns {Promise<SearchHit[]>} */
export async function search(q) {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const idx = await buildIndex();
  const hits = [];
  for (const e of idx) {
    if (!terms.every((t) => e.hay.includes(t))) continue;
    const name = norm(e.label);
    const score = (name.startsWith(terms[0]) ? 3 : 0) + (name.includes(terms.join(" ")) ? 2 : 0) + 1;
    hits.push({ layer: e.layer, entityId: e.id, label: e.label, context: e.context, position: e.pos, score });
  }
  return hits.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, 30);
}

/**
 * Liga a caixa de busca. Ao escolher um resultado chama onPick.
 * @param {HTMLInputElement} input @param {HTMLElement} list @param {(hit: SearchHit) => void} onPick
 */
export function bindSearch(input, list, onPick) {
  let t = 0, hits = /** @type {SearchHit[]} */ ([]);
  input.addEventListener("focus", () => { buildIndex(); }, { once: true });
  input.addEventListener("input", () => {
    clearTimeout(t);
    t = window.setTimeout(async () => {
      hits = await search(input.value);
      list.hidden = !input.value.trim();
      list.innerHTML = hits.length ? hits.map((h, i) => `<li><button data-i="${i}"><b>${esc(h.label)}</b><small>${esc(h.context)}</small></button></li>`).join("")
        : '<li class="muted">Nada encontrado nas camadas.</li>';
    }, 120);
  });
  list.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest("button[data-i]");
    if (!b) return;
    onPick(hits[Number(b.getAttribute("data-i"))]);
    list.hidden = true;
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && hits[0]) { onPick(hits[0]); list.hidden = true; } if (e.key === "Escape") list.hidden = true; });
}
