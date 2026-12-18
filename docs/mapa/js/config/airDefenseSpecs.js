// @ts-check
/**
 * Fichas técnicas dos sistemas de defesa aérea e antimíssil (alcances máximos divulgados publicamente).
 * Os raios no mapa usam rangeKmAircraft (ou rangeKmBallistic quando o sistema é só antimíssil).
 * Fontes: CSIS Missile Threat (missilethreat.csis.org), fabricantes e ministérios da defesa.
 */
const CSIS = { name: "CSIS Missile Defense Project", url: "https://missilethreat.csis.org/defsys/", checked: "2026-06" };

/** @type {Record<string, import("../../../../types/mapa").AirDefenseSystemSpec>} */
export const AIR_DEFENSE_SPECS = {
  "patriot-pac3": { id: "patriot-pac3", name: "Patriot PAC-3 MSE", origin: "USA", rangeKmAircraft: 160, rangeKmBallistic: 35, radarRangeKm: 150, role: "area", color: "#4ea8ff", sources: [CSIS] },
  "thaad": { id: "thaad", name: "THAAD", origin: "USA", rangeKmBallistic: 200, radarRangeKm: 1000, ceilingKm: 150, role: "antimissil-terminal", color: "#2f6fd6", sources: [CSIS] },
  "aegis-ashore": { id: "aegis-ashore", name: "Aegis Ashore (SM-3 Block IIA)", origin: "USA", rangeKmBallistic: 2500, radarRangeKm: 800, role: "antimissil-exoatmosferico", color: "#1c4fa8", sources: [CSIS] },
  "aegis-bmd-navio": { id: "aegis-bmd-navio", name: "Aegis BMD embarcado (SM-3/SM-6)", origin: "USA", rangeKmAircraft: 370, rangeKmBallistic: 1200, role: "antimissil-exoatmosferico", color: "#1c4fa8", sources: [CSIS] },
  "nasams": { id: "nasams", name: "NASAMS", origin: "NOR", rangeKmAircraft: 40, role: "ponto", color: "#7fb3ff", sources: [CSIS] },
  "samp-t": { id: "samp-t", name: "SAMP/T (Aster 30)", origin: "FRA", rangeKmAircraft: 120, rangeKmBallistic: 25, role: "area", color: "#5c7cfa", sources: [CSIS] },
  "iris-t-slm": { id: "iris-t-slm", name: "IRIS-T SLM", origin: "DEU", rangeKmAircraft: 40, role: "ponto", color: "#748ffc", sources: [CSIS] },
  "s-300": { id: "s-300", name: "S-300PMU-2", origin: "RUS", rangeKmAircraft: 195, role: "area", color: "#ff8787", sources: [CSIS] },
  "s-400": { id: "s-400", name: "S-400 Triumf", origin: "RUS", rangeKmAircraft: 400, rangeKmBallistic: 60, radarRangeKm: 600, role: "area", color: "#e8452c", sources: [CSIS] },
  "s-500": { id: "s-500", name: "S-500 Prometey", origin: "RUS", rangeKmAircraft: 500, rangeKmBallistic: 600, role: "antimissil-exoatmosferico", color: "#b02a1a", sources: [CSIS] },
  "pantsir": { id: "pantsir", name: "Pantsir-S1", origin: "RUS", rangeKmAircraft: 20, role: "ponto", color: "#ffa8a8", sources: [CSIS] },
  "buk": { id: "buk", name: "Buk-M3", origin: "RUS", rangeKmAircraft: 70, role: "area", color: "#ff6b6b", sources: [CSIS] },
  "iron-dome": { id: "iron-dome", name: "Iron Dome (Cúpula de Ferro)", origin: "ISR", rangeKmAircraft: 70, role: "ponto", color: "#22b8cf", sources: [CSIS] },
  "davids-sling": { id: "davids-sling", name: "David's Sling", origin: "ISR", rangeKmAircraft: 300, role: "area", color: "#15aabf", sources: [CSIS] },
  "arrow-2": { id: "arrow-2", name: "Arrow 2", origin: "ISR", rangeKmBallistic: 90, role: "antimissil-terminal", color: "#0c8599", sources: [CSIS] },
  "arrow-3": { id: "arrow-3", name: "Arrow 3", origin: "ISR", rangeKmBallistic: 2400, role: "antimissil-exoatmosferico", color: "#0b7285", sources: [CSIS] },
  "hq-9": { id: "hq-9", name: "HQ-9/B", origin: "CHN", rangeKmAircraft: 250, role: "area", color: "#f08c00", sources: [CSIS] },
  "hq-19": { id: "hq-19", name: "HQ-19", origin: "CHN", rangeKmBallistic: 1000, role: "antimissil-exoatmosferico", color: "#e67700", sources: [CSIS] },
  "kn-06": { id: "kn-06", name: "KN-06 (Pon'gae-5)", origin: "PRK", rangeKmAircraft: 150, role: "area", color: "#a07850", sources: [CSIS] },
  "bavar-373": { id: "bavar-373", name: "Bavar-373", origin: "IRN", rangeKmAircraft: 300, role: "area", color: "#2b8a3e", sources: [CSIS] },
  "akash": { id: "akash", name: "Akash-NG", origin: "IND", rangeKmAircraft: 70, role: "area", color: "#fab005", sources: [CSIS] },
  "barak-8": { id: "barak-8", name: "Barak 8 / MRSAM", origin: "ISR", rangeKmAircraft: 100, role: "area", color: "#3bc9db", sources: [CSIS] },
  "kh-l-sam": { id: "kh-l-sam", name: "Cheongung II (KM-SAM)", origin: "KOR", rangeKmAircraft: 50, role: "area", color: "#cc5de8", sources: [CSIS] },
  "outro": { id: "outro", name: "Outro sistema", origin: "", rangeKmAircraft: 50, role: "area", color: "#adb5bd", sources: [] },
};

/** Raio desenhado para um sítio: o maior alcance de engajamento do sistema, ou o valor do próprio sítio. */
export function engagementRangeKm(site) {
  const s = AIR_DEFENSE_SPECS[site.system] || AIR_DEFENSE_SPECS.outro;
  return site.rangeKmOverride || Math.max(s.rangeKmAircraft || 0, s.rangeKmBallistic || 0);
}
