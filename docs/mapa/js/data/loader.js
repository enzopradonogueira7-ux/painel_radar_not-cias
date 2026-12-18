// @ts-check
/** Carrega e guarda os dados de cada camada (uma vez só, sob demanda). */
import { LAYER_BY_ID } from "../config/layers.js";
import { PROVIDERS } from "../dataProviders/index.js";

/** @typedef {import("../../../../types/mapa").LayerId} LayerId */

/** @type {Map<string, { file: any, byId: Map<string, any>, error?: string }>} */
const cache = new Map();
/** @type {Map<string, Promise<any>>} */
const pending = new Map();

/** Id estável de um item de qualquer camada. @param {any} it */
export const itemId = (it) => String(it.id ?? it.hex ?? it.mmsi ?? it.noradId ?? it.reference ?? it.name);

/** @param {LayerId} id @param {any} file */
function put(id, file) {
  const byId = new Map((file.items || []).map((it) => [itemId(it), it]));
  const entry = { file, byId };
  cache.set(id, entry);
  return entry;
}

/**
 * Dados de uma camada. Em caso de erro devolve um conjunto vazio com a mensagem.
 * @param {LayerId} id
 * @param {{ force?: boolean }} [opts]
 */
export async function loadLayer(id, opts = {}) {
  if (!opts.force && cache.has(id)) return cache.get(id);
  if (!opts.force && pending.has(id)) return pending.get(id);
  const def = LAYER_BY_ID[id];
  const prov = PROVIDERS[def.data.provider || "arquivo-estatico"];
  const p = (async () => {
    try {
      const file = def.data.provider && def.data.provider !== "arquivo-estatico" ? await prov.fetch({ layer: id, url: def.data.url }) : await prov.fetchUrl(def.data.url);
      return put(id, file);
    } catch (e) {
      const entry = { file: { schema: 1, layer: id, updated: "", sources: [], items: [] }, byId: new Map(), error: String(/** @type {any} */ (e)?.message || e) };
      cache.set(id, entry);
      return entry;
    } finally { pending.delete(id); }
  })();
  pending.set(id, p);
  return p;
}

/** Troca os dados de uma camada (ex.: aviões ao vivo). @param {LayerId} id @param {any} file */
export function replaceLayer(id, file) { return put(id, file); }

/** Dados já carregados (sem baixar). @param {LayerId} id */
export function cached(id) { return cache.get(id); }
