// @ts-check
/**
 * Aviões militares (ADS-B). O robô do GitHub Actions grava ../data/map/air.json de hora em hora
 * (adsb.lol, reservas airplanes.live e adsb.fi). O botão "ao vivo" tenta a API direto do navegador.
 */
import { getJSON } from "./staticFile.js";

/** @typedef {import("../../../../types/mapa").TrackedAircraft} TrackedAircraft */

/** Papel antigo (gravado pelo robô) → papel novo. */
const ROLE_MAP = { reabastecimento: "reabastecimento", "vigilância": "isr", bombardeiro: "bombardeiro", transporte: "transporte", "caça": "caca", "helicóptero": "helicoptero", outros: "outros" };
/** Tipos com papel mais específico que o do robô. */
const SPECIFIC = { E3TF: "awacs", E3CF: "awacs", E7: "awacs", A50: "awacs", E2: "awacs", P8: "patrulha-maritima", P8A: "patrulha-maritima", P1: "patrulha-maritima", P3: "patrulha-maritima", Q4: "drone", RQ4: "drone", MQ9: "drone", Q9: "drone" };

export const ROLE_COLORS = { reabastecimento: "#20c997", awacs: "#cc5de8", isr: "#9775fa", "patrulha-maritima": "#3bc9db", drone: "#ff922b", bombardeiro: "#fa5252", transporte: "#4dabf7", caca: "#ffd43b", helicoptero: "#adb5bd", outros: "#dee2e6" };
export const ROLE_LABELS = { reabastecimento: "Reabastecimento", awacs: "AWACS", isr: "Reconhecimento (ISR)", "patrulha-maritima": "Patrulha marítima", drone: "Drone", bombardeiro: "Bombardeiro", transporte: "Transporte", caca: "Caça", helicoptero: "Helicóptero", outros: "Outros" };

let raw = null;

/** @param {any} a @param {any} tracks @param {number} ts @returns {TrackedAircraft} */
function convert(a, tracks, ts) {
  const type = String(a.t || "").toUpperCase();
  return {
    hex: a.hex, callsign: a.cs || undefined, registration: a.reg || undefined, typeCode: type || undefined, description: a.desc || undefined,
    role: /** @type {any} */ (SPECIFIC[type] || ROLE_MAP[a.papel] || "outros"), country: a.pais || undefined,
    position: [a.lon, a.lat],
    altitudeM: a.alt == null ? null : Math.round(a.alt * 0.3048), speedKt: a.gs ?? null, headingDeg: a.trk ?? null,
    seen: new Date(ts * 1000).toISOString(),
    track: (tracks?.[a.hex] || []).map((p) => ({ position: [p[1], p[0]], time: new Date(p[2] * 1000).toISOString() })),
    live: !!a.live,
  };
}

/** @type {import("../../../../types/mapa").DataProvider<TrackedAircraft> & { live(): Promise<any> }} */
export const adsb = {
  id: "adsb",
  label: "ADS-B (aviões militares)",
  async fetch(opts) {
    raw = await getJSON("../data/map/air.json", { signal: opts?.signal });
    return { schema: 1, layer: "aeronaves-militares", updated: raw.updated, sources: [{ name: raw.source || "adsb.lol", url: "https://adsb.lol", license: "ODbL" }],
      note: "Só aparecem aviões com transponder ligado. Atualizado de hora em hora.", items: (raw.ac || []).map((a) => convert(a, raw.tracks, raw.ts)) };
  },
  /** Consulta direta no navegador (se a fonte permitir). */
  async live() {
    const d = await getJSON("https://api.adsb.lol/v2/mil");
    const roles = raw?.roles || {}, icao = raw?.icao || [];
    const paisOf = (h) => (icao.find(([lo, hi]) => lo <= h && h <= hi) || [])[2] || "";
    const ts = Math.round(Date.now() / 1000);
    const items = (d.ac || []).filter((a) => a.lat != null).map((a) => convert({
      hex: a.hex, cs: (a.flight || "").trim(), reg: a.r, t: a.t, desc: a.desc, lat: a.lat, lon: a.lon,
      alt: a.alt_baro === "ground" ? 0 : a.alt_baro, gs: a.gs, trk: a.track, pais: paisOf(String(a.hex).toLowerCase()),
      papel: roles[String(a.t || "").toUpperCase()] || "outros", live: true }, raw?.tracks, ts));
    return { schema: 1, layer: "aeronaves-militares", updated: new Date().toISOString(), sources: [{ name: "adsb.lol (ao vivo)", url: "https://adsb.lol" }], items };
  },
  async status() {
    const age = raw ? Date.now() / 1000 - raw.ts : Infinity;
    return { id: "adsb", state: age < 3 * 3600 ? "ok" : "erro", lastUpdate: raw?.updated, cost: { free: true, note: "ADS-B Exchange pago (~US$ 10/mês) cobre um pouco mais." } };
  },
};
