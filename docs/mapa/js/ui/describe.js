// @ts-check
/**
 * Monta a ficha (InspectorPayload) de qualquer item, conforme a camada.
 * Bases têm ficha completa com ativos agrupados; as demais usam os campos que tiverem.
 */
import { LAYER_BY_ID, BASE_COLORS } from "../config/layers.js";
import { AIR_DEFENSE_SPECS, engagementRangeKm } from "../config/airDefenseSpecs.js";
import { ROLE_COLORS, ROLE_LABELS } from "../dataProviders/adsb.js";
import { SHIP_COLORS, SHIP_LABELS } from "../dataProviders/ais.js";
import { countryName, nf, shortDate, ago } from "./format.js";
import { itemName } from "../map/render.js";
import { itemId } from "../data/loader.js";
import { formatCoords } from "../map/geodesic.js";

/** @typedef {import("../../../../types/mapa").InspectorPayload} InspectorPayload */

export const BASE_TYPE_LABEL = { naval: "Marítima/Naval", aerea: "Aérea", exercito: "Exército/Terrestre", nuclear: "Nuclear" };
const SUBTYPE_LABEL = {
  "porto-militar": "porto militar", "base-submarinos": "base de submarinos", "comando-frota": "comando de frota", "estaleiro-naval": "estaleiro naval", "base-anfibia": "base anfíbia",
  "base-cacas": "caças", "base-bombardeiros": "bombardeiros", "transporte-estrategico": "transporte estratégico", reabastecimento: "reabastecimento aéreo", "base-drones": "drones", "base-isr": "reconhecimento (ISR)",
  "quartel-general": "quartel-general", "comando-divisao": "comando de divisão", "guarnicao-blindada": "guarnição blindada", "artilharia-misseis": "artilharia e mísseis", logistica: "logística", "forcas-especiais": "forças especiais",
  "silos-icbm": "silos de ICBM", "base-ssbn": "submarinos lança-mísseis (SSBN)", "bombardeiros-nucleares": "bombardeiros nucleares", "deposito-ogivas": "depósito de ogivas", "pesquisa-enriquecimento": "pesquisa/enriquecimento",
  "producao-material-fissil": "produção de material físsil", "teste-nuclear": "testes nucleares", "comando-nuclear": "comando nuclear",
};
const ASSET_CAT = { "esquadrao-aereo": "Esquadrões aéreos", aeronaves: "Aeronaves", navios: "Navios", submarinos: "Submarinos", "unidade-terrestre": "Unidades terrestres", misseis: "Mísseis",
  "defesa-aerea": "Defesa aérea", "radar-sensores": "Radares e sensores", ogivas: "Ogivas nucleares", "comando-controle": "Comando e controle", outro: "Outros" };
/** @type {Record<string, any>} */
const STATUS_COLOR = { ativa: "#1f9d6b", "em construção": "#f0a202", "em expansão": "#4fc1c6", reduzida: "#868e96", "temporária": "#ae3ec9", rotacional: "#ae3ec9", inativa: "#495057", incerta: "#f0a202", "destruída/danificada": "#e8452c" };
/** @type {Record<string, any>} */
const CONF_COLOR = { confirmado: "#1f9d6b", "provável": "#4fc1c6", estimado: "#f0a202", incerto: "#e8452c" };

/** @param {any} it */
function satelliteLinks(it) {
  const p = it.position;
  return Array.isArray(p) ? [{ label: "Imagem de satélite", url: `https://www.google.com/maps/@${p[1]},${p[0]},14z/data=!3m1!1e3` }] : [];
}

const GROUP_KIND = { "grupo-porta-avioes": "Grupo de porta-aviões", "grupo-anfibio": "Grupo anfíbio", frota: "Frota", esquadra: "Esquadra", flotilha: "Flotilha" };
const MEMBER_ROLE = { "porta-avioes": "porta-aviões", cruzador: "cruzador", destroier: "destróier", fragata: "fragata", corveta: "corveta", submarino: "submarino",
  anfibio: "anfíbio", "apoio-logistico": "apoio logístico", "ala-aerea": "ala aérea / tropa embarcada" };
const DOMAIN_LABEL = { terra: "terrestre", mar: "naval", ar: "aéreo", espaco: "espacial", ciber: "cibernético", nuclear: "nuclear" };

/** Situação de um período: previsto, em andamento ou encerrado. @param {{start: string, end?: string}} w @returns {{text: string, color: `#${string}`}} */
function windowBadge(w) {
  const now = Date.now();
  const start = Date.parse(w.start.length === 7 ? `${w.start}-01` : w.start);
  // fim só com mês = fim daquele mês
  const end = !w.end ? Infinity : w.end.length === 7 ? Date.parse(`${w.end}-01`) + 31 * 864e5 : Date.parse(w.end) + 864e5;
  if (now < start) return { text: "previsto", color: "#4ea8ff" };
  if (now <= end) return { text: w.end ? "em andamento" : "em vigor", color: "#e8452c" };
  return { text: "encerrado", color: "#868e96" };
}

/** Campos genéricos conhecidos → rótulo. */
const GENERIC = [
  ["kind", "Tipo"], ["operator", "Operador"], ["company", "Empresa"], ["country", "País"], ["fuel", "Combustível"], ["capacityMw", "Capacidade (MW)"],
  ["capacity", "Capacidade"], ["status", "Situação"], ["node", "Nó de processo"], ["teu", "Contêineres/ano (TEU)"], ["rank", "Posição no ranking"],
  ["authority", "Autoridade"], ["issuer", "Emitido por"], ["reference", "Referência"], ["reason", "Motivo"], ["intensity", "Intensidade"],
  ["group", "Grupo"], ["influence", "Influência"], ["exchangeCode", "Código"], ["marketCapUsdT", "Valor de mercado (US$ tri)"], ["iata", "IATA"],
  ["lengthKm", "Extensão (km)"], ["capacityTbps", "Capacidade (Tbps)"], ["rfsYear", "Em operação desde"], ["voltageKv", "Tensão (kV)"], ["program", "Programa"],
  ["dispute", "Disputa"], ["worldShare", "Fatia mundial"], ["ownership", "Controle"], ["scale", "Escala"], ["recurrence", "Recorrência"],
  ["controlledBy", "Controle de fato"], ["backers", "Apoio externo"], ["actors", "Atores"], ["cargo", "Cargas"], ["sanctionsRelated", "Ligado a sanções"],
  ["foreignStake", "Participação estrangeira"], ["tonnage", "Toneladas/ano"], ["icao", "ICAO"], ["passengers", "Passageiros/ano"], ["cargoTonnes", "Carga aérea (t/ano)"],
  ["inclinations", "Inclinações orbitais"], ["firstLaunch", "Primeiro lançamento"], ["purpose", "Finalidade"], ["orbit", "Órbita"], ["altitudeKm", "Altitude (km)"],
  ["noradId", "Número NORAD"], ["tleEpoch", "Elementos orbitais de"], ["vesselName", "Navio"], ["mmsi", "MMSI"], ["suspected", "Suspeita"], ["gapStart", "Sinal sumiu em"],
  ["gapEnd", "Sinal voltou em"], ["category", "Categoria"], ["fir", "Região de informação de voo"], ["started", "Início"], ["casualties", "Vítimas"], ["displaced", "Deslocados"],
];
/** Campos que guardam códigos de país. */
const COUNTRY_KEYS = new Set(["country", "operator", "controlledBy", "backers"]);
/** Campos numéricos que não levam separador de milhar (anos, identificadores). */
const PLAIN_NUMBER_KEYS = new Set(["rfsYear", "firstLaunch", "noradId", "mmsi", "rank"]);
/** Campos de data/hora. */
const DATE_KEYS = new Set(["tleEpoch", "gapStart", "gapEnd", "started"]);
/** Tipos com grafia melhor que a do identificador. */
const KIND_LABEL = {
  "territorio-disputado": "território disputado", "ilhas-disputadas": "ilhas disputadas", "linha-de-controle": "linha de controle", "fronteira-sensivel": "fronteira sensível",
  ocupacao: "ocupação", dmz: "zona desmilitarizada", milicia: "milícia", "crime-organizado": "crime organizado", pmc: "empresa militar privada", "ataques-a-navios": "ataques a navios",
  "assalto-armado": "assalto armado", conteineres: "contêineres", petroleo: "petróleo", gnl: "GNL", "militar-dual": "uso militar e civil", transbordo: "transbordo",
  "rota-artica": "rota ártica", zee: "zona econômica exclusiva", "desvio-de-rota": "desvio de rota", "rota-polar": "rota polar", "corredor-comercial": "corredor comercial",
  "corredor-militar": "corredor militar", "teste-misseis": "testes de mísseis", suborbital: "suborbital", "rastreamento-espacial": "rastreamento espacial",
  "controle-satelites": "controle de satélites", "radar-alerta": "radar de alerta antecipado", "deep-space": "espaço profundo", sigint: "inteligência de sinais",
  mina: "mina", processamento: "processamento", refino: "refino", reserva: "reserva", "fab-logica": "fábrica de lógica", "fab-memoria": "fábrica de memória",
  "fab-madura": "fábrica de chips maduros", "encapsulamento-teste": "encapsulamento e teste", "litografia-equipamentos": "equipamentos e litografia", design: "projeto de chips",
  bolsa: "bolsa de valores", "centro-financeiro": "centro financeiro", "banco-central": "banco central", "camara-compensacao": "câmara de compensação ou liquidação",
  "estacao-espacial": "estação espacial", reconhecimento: "reconhecimento", "comunicacoes-militares": "comunicações militares", "alerta-antecipado": "alerta antecipado",
  navegacao: "navegação", "frota-fantasma": "frota fantasma", "pesca-ilegal": "pesca ilegal", "zona-perigosa": "zona perigosa", lancamento: "lançamento", restricao: "restrição",
  "terras-raras": "terras raras", litio: "lítio", niquel: "níquel", cobalto: "cobalto", grafite: "grafite", galio: "gálio", germanio: "germânio", tungstenio: "tungstênio",
  uranio: "urânio", niobio: "nióbio", manganes: "manganês", antimonio: "antimônio", outro: "outro",
};
/** @param {string} v */
const kindLabel = (v) => KIND_LABEL[v] || v.replace(/-/g, " ");
/** Formata o valor de um campo genérico. @param {string} k @param {any} v */
function genericValue(k, v) {
  const one = (/** @type {any} */ x) => COUNTRY_KEYS.has(k) ? countryName(String(x)) : typeof x === "string" ? kindLabel(x) : String(x);
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (Array.isArray(v)) return v.map(one).join(", ");
  if (typeof v === "number") return PLAIN_NUMBER_KEYS.has(k) ? String(v) : nf.format(v);
  if (DATE_KEYS.has(k)) return shortDate(String(v));
  if (["kind", "status", "purpose", "suspected", "category", "influence", "intensity"].includes(k) || COUNTRY_KEYS.has(k)) return one(v);
  return String(v);
}

/**
 * @param {import("../../../../types/mapa").LayerId} layer
 * @param {any} it
 * @param {{ ais?: any }} [ctx]
 * @returns {InspectorPayload}
 */
export function describe(layer, it, ctx = {}) {
  const def = LAYER_BY_ID[layer];
  /** @type {InspectorPayload} */
  const out = { layer, entityId: itemId(it), title: itemName(it), badges: [], facts: [], sections: [], sources: it.sources || [], links: [...(it.links || [])], relevance: it.relevance, description: it.description,
    newsKeywords: [itemName(it).split(" (")[0], ...(it.aliases || []), ...(it.keywords || [])] };
  if (it.officialName && it.officialName !== it.name) out.subtitle = it.officialName;
  const pos = Array.isArray(it.position) ? formatCoords(it.position[0], it.position[1]) : null;

  if (it.type && BASE_TYPE_LABEL[it.type]) {
    // ----- base militar -----
    out.badges.push({ text: `Base ${BASE_TYPE_LABEL[it.type]}`, color: BASE_COLORS[it.type] });
    if (it.nuclearRole && it.type !== "nuclear") out.badges.push({ text: "Papel nuclear", color: BASE_COLORS.nuclear });
    if (it.forward) out.badges.push({ text: "Base avançada no exterior", color: "#ffffff" });
    out.badges.push({ text: it.status, color: STATUS_COLOR[it.status] || "#868e96" });
    out.facts.push({ label: "País operador", value: countryName(it.operator) + (it.coOperators?.length ? ` + ${it.coOperators.map(countryName).join(", ")}` : "") });
    out.facts.push({ label: "País anfitrião", value: countryName(it.host) });
    out.facts.push({ label: "Funções", value: (it.subtypes || []).map((s) => SUBTYPE_LABEL[s] || s).join(", ") || "—" });
    if (it.branch) out.facts.push({ label: "Força", value: it.branch });
    out.facts.push({ label: "Comando responsável", value: it.command || "não informado" });
    if (it.established) out.facts.push({ label: "Criada em", value: String(it.established) });
    if (it.personnel) out.facts.push({ label: "Efetivo aproximado", value: nf.format(it.personnel) });
    if (pos) out.facts.push({ label: "Coordenadas", value: pos + (it.positionAccuracy === "aproximada" ? " (aprox.)" : "") });
    const groups = {};
    for (const a of it.assets || []) (groups[a.category] ||= []).push(a);
    out.sections.push({ title: `Ativos presentes${it.assets?.length ? ` (${it.assets.length})` : ""}`, items: [] });
    if (!it.assets?.length) out.sections[0].items.push({ primary: "Fontes abertas não detalham os ativos desta instalação." });
    for (const [cat, list] of Object.entries(groups)) {
      out.sections.push({ title: ASSET_CAT[cat] || cat, items: list.map((a) => ({
        primary: [a.unit, a.model].filter(Boolean).join(" · ") || "—",
        secondary: [a.quantity != null ? `${nf.format(a.quantity)} un.` : a.quantityText, a.presence, a.notes, a.confidence && a.confidence !== "confirmado" ? a.confidence : ""].filter(Boolean).join(" · ") })) });
    }
    out.links.push(...satelliteLinks(it));
  } else if (layer === "defesa-aerea") {
    const s = AIR_DEFENSE_SPECS[it.system] || AIR_DEFENSE_SPECS.outro;
    out.badges.push({ text: s.name, color: s.color }, { text: it.status || "ativa", color: STATUS_COLOR[it.status] || "#868e96" });
    out.facts.push({ label: "Operador", value: countryName(it.operator) });
    out.facts.push({ label: "Raio desenhado", value: `${nf.format(engagementRangeKm(it))} km (alcance máximo divulgado)` });
    if (s.rangeKmAircraft) out.facts.push({ label: "Contra aeronaves", value: `${nf.format(s.rangeKmAircraft)} km` });
    if (s.rangeKmBallistic) out.facts.push({ label: "Contra mísseis balísticos", value: `${nf.format(s.rangeKmBallistic)} km` });
    if (s.radarRangeKm) out.facts.push({ label: "Radar", value: `${nf.format(s.radarRangeKm)} km` });
    if (it.batteries) out.facts.push({ label: "Baterias", value: String(it.batteries) });
    if (it.protects) out.facts.push({ label: "Protege", value: it.protects });
    if (pos) out.facts.push({ label: "Coordenadas", value: pos });
    out.sources = [...out.sources, ...s.sources];
  } else if (layer === "grupos-navais") {
    out.badges.push({ text: GROUP_KIND[it.kind] || it.kind, color: "#1c7ed6" }, { text: `Posição de ${shortDate(it.positionDate)}`, color: "#f0a202" });
    out.facts.push({ label: "Operador", value: countryName(it.operator) }, { label: "Área de atuação", value: it.operatingArea });
    if (it.flagship) out.facts.push({ label: "Navio principal", value: it.flagship });
    if (it.homeport) out.facts.push({ label: "Porto-base", value: it.homeport });
    if (it.mission) out.facts.push({ label: "Missão", value: it.mission });
    out.sections.push({ title: "Composição do grupo", items: (it.composition || []).map((m) => ({ primary: m.name, secondary: [MEMBER_ROLE[m.role] || m.role, m.class, m.hull].filter(Boolean).join(" · ") })) });
  } else if (layer === "aeronaves-militares") {
    out.badges.push({ text: ROLE_LABELS[it.role] || it.role, color: ROLE_COLORS[it.role] || "#dee2e6" });
    if (it.country) out.badges.push({ text: it.country, color: "#868e96" });
    delete out.description; // em aviões, description é o modelo
    out.facts.push({ label: "Modelo", value: it.description || it.typeCode || "—" }, { label: "Matrícula", value: it.registration || "—" },
      { label: "Altitude", value: it.altitudeM == null ? "—" : it.altitudeM === 0 ? "no solo" : `${nf.format(it.altitudeM)} m` },
      { label: "Velocidade", value: it.speedKt == null ? "—" : `${nf.format(Math.round(it.speedKt * 1.852))} km/h` },
      { label: "Código ICAO", value: String(it.hex).toUpperCase() }, { label: "Visto", value: it.live ? "ao vivo" : ago(it.seen) });
    if (it.track?.length > 1) out.facts.push({ label: "Rastro", value: `${it.track.length} posições nas últimas 24 h (linha amarela)` });
    out.links.push({ label: "Ao vivo no adsb.lol", url: `https://globe.adsb.lol/?icao=${it.hex}` });
    out.newsKeywords = [];
  } else if (layer === "trafego-maritimo") {
    out.badges.push({ text: SHIP_LABELS[it.kind] || it.kind, color: SHIP_COLORS[it.kind] || "#868e96" });
    out.facts.push({ label: "MMSI", value: String(it.mmsi) }, { label: "Velocidade", value: it.speedKt == null ? "—" : `${it.speedKt} nós` },
      { label: "Rumo", value: it.courseDeg == null ? "—" : `${Math.round(it.courseDeg)}°` }, { label: "Visto", value: ago(it.seen) });
    out.links.push({ label: "Ficha no MarineTraffic", url: `https://www.marinetraffic.com/en/ais/details/ships/mmsi:${it.mmsi}` });
    out.newsKeywords = [];
  } else if (layer === "chokepoints") {
    out.badges.push({ text: it.kind, color: "#f7e463" });
    out.facts.push({ label: "Controlado por", value: (it.controlledBy || []).map(countryName).join(", ") });
    if (it.oilFlowMbd) out.facts.push({ label: "Petróleo", value: `${String(it.oilFlowMbd).replace(".", ",")} milhões de barris/dia` });
    if (it.tradeShare) out.facts.push({ label: "Comércio mundial", value: it.tradeShare });
    if (it.widthKm) out.facts.push({ label: "Largura mínima", value: `${it.widthKm} km` });
    const a = ctx.ais;
    if (a) {
      out.sections.push({ title: `Navios na área agora (${ago(a.ts)})`, items: [{ primary: `Total: ${nf.format(a.total)}${a.truncated ? "+" : ""}` },
        ...Object.entries(a.kinds).sort((x, y) => Number(y[1]) - Number(x[1])).map(([k, n]) => ({ primary: k, secondary: nf.format(Number(n)) }))] });
    } else if (it.aisBBox) out.sections.push({ title: "Navios na área", items: [{ primary: "Contagem aparece depois da coleta do robô." }] });
    if (it.threats?.length) out.sections.push({ title: "Ameaças", items: it.threats.map((t) => ({ primary: t })) });
    if (Array.isArray(it.position)) out.links.push({ label: "Ao vivo no MarineTraffic", url: `https://www.marinetraffic.com/en/ais/home/centerx:${it.position[0]}/centery:${it.position[1]}/zoom:8` });
  } else {
    // ----- genérico -----
    if (it.intensity) out.badges.push({ text: it.intensity, color: "#e8452c" });
    for (const [k, label] of GENERIC) {
      const v = it[k];
      if (v == null || v === "" || (Array.isArray(v) && !v.length)) continue;
      out.facts.push({ label, value: genericValue(k, v) });
    }
    if (it.parties?.length) out.facts.push({ label: "Partes", value: it.parties.map(countryName).join(", ") });
    if (it.claimants?.length) out.facts.push({ label: "Reivindicam", value: it.claimants.map(countryName).join(", ") });
    if (it.participants?.length) out.facts.push({ label: "Participantes", value: it.participants.map(countryName).join(", ") });
    if (it.route?.length) out.facts.push({ label: "Rota", value: it.route.map(countryName).join(" → ") });
    if (it.window) out.badges.push(windowBadge(it.window));
    if (it.lead) out.facts.push({ label: "Organizador", value: countryName(it.lead) });
    if (it.domain?.length) out.facts.push({ label: "Domínios", value: it.domain.map((d) => DOMAIN_LABEL[d] || d).join(", ") });
    if (it.floorM != null) out.facts.push({ label: "Altitudes afetadas", value: `abaixo de ${nf.format(it.floorM)} m para operadores ocidentais` });
    if (it.window) out.facts.push({ label: "Período", value: `${shortDate(it.window.start)} a ${it.window.end ? shortDate(it.window.end) : "sem data de fim"}` });
    if (it.products?.length) out.sections.push({ title: "Produtos", items: it.products.map((p) => ({ primary: p })) });
    if (it.minerals?.length) out.facts.push({ label: "Minerais", value: it.minerals.map(kindLabel).join(", ") });
    if (pos) out.facts.push({ label: "Coordenadas", value: pos });
    out.links.push(...satelliteLinks(it));
  }
  if (it.confidence) out.badges.push({ text: `Confiança: ${it.confidence}`, color: CONF_COLOR[it.confidence] || "#868e96" });
  if (it.updated) out.facts.push({ label: "Conferido em", value: shortDate(it.updated) });
  if (def.paidAlternative) out.facts.push({ label: "Fonte", value: `${def.freeSource} (grátis). Pago: ${def.paidAlternative}` });
  return out;
}
