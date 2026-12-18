// @ts-check
/**
 * Provedores "coletados": um robô do GitHub Actions (collector/mapa_fontes.py) grava
 * ../data/map/<camada>.json, e o site junta esses itens aos dados curados da camada.
 * Se a coleta ainda não rodou (ou a fonte precisa de chave e ela não foi cadastrada),
 * a camada mostra só os dados curados.
 */
import { getJSON } from "./staticFile.js";

/** @typedef {import("../../../../types/mapa").DataProviderId} DataProviderId */

/**
 * @param {DataProviderId} id @param {string} label @param {{ free: boolean, note: string }} cost
 * @returns {import("../../../../types/mapa").DataProvider<any>}
 */
export function collected(id, label, cost) {
  /** @type {string | undefined} */
  let last;
  /** @type {string | undefined} */
  let lastNote;
  return {
    id, label,
    async fetch(opts = {}) {
      const layer = opts.layer || "";
      const [cur, live] = await Promise.all([
        opts.url ? getJSON(opts.url, { signal: opts.signal }).catch(() => null) : Promise.resolve(null),
        getJSON(`../data/map/${layer}.json`, { signal: opts.signal }).catch(() => null),
      ]);
      if (!cur && !live) throw new Error("sem dados");
      last = live?.updated; lastNote = live?.note;
      return {
        schema: 1, layer: /** @type {any} */ (layer), updated: live?.updated || cur?.updated || "",
        note: [cur?.note, live?.note].filter(Boolean).join(" "),
        sources: [...(cur?.sources || []), ...(live?.sources || [])],
        items: [...(live?.items || []), ...(cur?.items || [])],
      };
    },
    async status() {
      const needsKey = /desligad/.test(lastNote || "");
      return { id, state: needsKey ? "precisa-chave" : last ? "ok" : "planejado", lastUpdate: last, message: lastNote, cost };
    },
  };
}
