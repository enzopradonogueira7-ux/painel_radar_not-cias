// @ts-check
/** Notícias do próprio Radar (data/feed.json) para mostrar junto de cada item do mapa. */
import { getJSON } from "./staticFile.js";

/** @type {any[] | null} */
let feed = null;

/** Notícias das últimas 48 h, da mais nova para a mais velha. */
export async function loadNews() {
  if (feed) return feed;
  try {
    const d = await getJSON("../data/feed.json");
    const cut = Date.now() - 48 * 3600e3;
    feed = (d.items || []).filter((it) => Date.parse(it.date) >= cut).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  } catch { feed = []; }
  return feed;
}

/**
 * Notícias que citam alguma das palavras (como palavra inteira, sem diferenciar maiúsculas).
 * @param {string[]} words
 */
export async function newsFor(words) {
  const list = await loadNews();
  const clean = words.filter((w) => w && w.trim().length > 2).map((w) => w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!clean.length) return [];
  const re = new RegExp(`(^|[^\\p{L}])(${clean.join("|")})(?=$|[^\\p{L}])`, "iu");
  return list.filter((it) => re.test(`${it.title || ""} ${it.titleEn || ""} ${it.summary || ""}`));
}

/** @type {import("../../../../types/mapa").DataProvider<any>} */
export const radarNews = {
  id: "radar-noticias",
  label: "Notícias do Radar",
  async fetch() { return { schema: 1, layer: "conflitos", updated: new Date().toISOString(), sources: [{ name: "Radar" }], items: await loadNews() }; },
  async status() { return { id: "radar-noticias", state: "ok", cost: { free: true, note: "Feed próprio." } }; },
};
