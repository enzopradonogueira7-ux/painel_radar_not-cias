// @ts-check
/** Navios nos pontos estratégicos (AIS). O robô grava ../data/map/ships.json de hora em hora (Open Waters AIS). */
import { getJSON } from "./staticFile.js";

/** @typedef {import("../../../../types/mapa").TrackedShip} TrackedShip */

const KIND = { militar: "militar", "polícia/guarda": "policia-guarda", petroleiro: "petroleiro", carga: "carga-geral", passageiros: "passageiros", pesca: "pesca", rebocador: "rebocador", outros: "outros" };
export const SHIP_COLORS = { militar: "#fa5252", "policia-guarda": "#ffa94d", petroleiro: "#a0785a", "gnl-glp": "#e599f7", "porta-conteineres": "#4dabf7", graneleiro: "#94d82d", "carga-geral": "#74c0fc", passageiros: "#ced4da", pesca: "#868e96", rebocador: "#868e96", outros: "#868e96" };
export const SHIP_LABELS = { militar: "Militar", "policia-guarda": "Polícia/guarda costeira", petroleiro: "Petroleiro", "gnl-glp": "Gás (GNL/GLP)", "porta-conteineres": "Porta-contêineres", graneleiro: "Graneleiro", "carga-geral": "Carga", passageiros: "Passageiros", pesca: "Pesca", rebocador: "Rebocador", outros: "Outros" };

/** Último arquivo lido, com contagem por ponto estratégico e histórico de 7 dias. */
export let aisRaw = null;

/** @type {import("../../../../types/mapa").DataProvider<TrackedShip>} */
export const ais = {
  id: "ais",
  label: "AIS (navios)",
  async fetch(opts) {
    aisRaw = await getJSON("../data/map/ships.json", { signal: opts?.signal });
    const items = (aisRaw.ships || []).map((s) => ({
      mmsi: s.mmsi, name: s.n || undefined, kind: KIND[s.k] || "outros", aisType: s.type, position: [s.lon, s.lat],
      speedKt: s.sog ?? null, courseDeg: s.cog ?? null, seen: s.seen || aisRaw.updated, regionId: s.r,
    }));
    return { schema: 1, layer: "trafego-maritimo", updated: aisRaw.updated, items,
      sources: [{ name: "Open Waters AIS", url: "https://openwaters.io/ais/" }, ...(aisRaw.feeds || []).slice(0, 4).map((f) => ({ name: f }))],
      note: "Só nas áreas dos pontos estratégicos, de hora em hora. Antenas em terra: cobertura fraca em alto-mar." };
  },
  async status() {
    const age = aisRaw ? Date.now() / 1000 - aisRaw.ts : Infinity;
    return { id: "ais", state: age < 3 * 3600 ? "ok" : "erro", lastUpdate: aisRaw?.updated, cost: { free: true, note: "AIS por satélite só em planos empresariais (Spire, MarineTraffic)." } };
  },
};

/** Contagem de navios de um ponto estratégico, com histórico. @param {string} id */
export async function chokepointStats(id) {
  if (!aisRaw) { try { aisRaw = await getJSON("../data/map/ships.json"); } catch { return null; } }
  const r = aisRaw.regions?.[id];
  return r ? { ...r, history: aisRaw.history?.[id] || [], ts: aisRaw.ts } : null;
}
