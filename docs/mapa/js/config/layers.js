// @ts-check
/**
 * Registro das 39 camadas nos 6 grupos do painel. Cada camada tem um arquivo de dados próprio,
 * carregado só quando a camada é ligada. As cores seguem o design do Radar (navy/azul/teal/sol/vermelho).
 */

/** @typedef {import("../../../../types/mapa").LayerDefinition} LayerDefinition */
/** @typedef {import("../../../../types/mapa").LayerGroup} LayerGroup */

/** @type {LayerGroup[]} */
export const GROUPS = [
  { id: "geopolitica", label: "Geopolítica e conflitos", layers: ["conflitos", "disputas", "aliancas", "grupos-nao-estatais"] },
  { id: "militar", label: "Bases e ativos militares", layers: ["bases-navais", "bases-aereas", "bases-exercito", "bases-nucleares", "grupos-navais", "exercicios", "defesa-aerea", "aeronaves-militares", "navwarns", "no-fly-zones", "industria-belica"] },
  { id: "maritimo", label: "Tráfego marítimo e rotas", layers: ["trafego-maritimo", "chokepoints", "navios-fantasma", "areas-sts", "pirataria", "portos", "zee-rotas-articas"] },
  { id: "aereo-espacial", label: "Tráfego aéreo e espacial", layers: ["corredores-aereos", "hubs-aeroportuarios", "notams", "espacoportos", "satelites", "estacoes-terrestres"] },
  { id: "infraestrutura", label: "Infraestrutura crítica e energia", layers: ["cabos-submarinos", "dutos", "usinas", "refinarias-gnl", "data-centers-ixp", "transmissao", "corredores-terrestres", "bacias-barragens"] },
  { id: "economia", label: "Indústria estratégica e economia", layers: ["minerais-criticos", "semicondutores", "centros-financeiros"] },
];

const D = "data/";
/** @type {import("../../../../types/mapa").RefreshMode} */
const STATIC = { kind: "estatico" };
/** @param {string} folder @param {string} id */
const file = (folder, id) => ({ url: `${D}${folder}/${id}.json`, provider: /** @type {const} */ ("arquivo-estatico") });
/** Arquivo curado + coleta automática do robô (collector/mapa_fontes.py). @param {string} folder @param {string} id @param {import("../../../../types/mapa").DataProviderId} provider */
const both = (folder, id, provider) => ({ url: `${D}${folder}/${id}.json`, provider });

/** Cores dos 4 tipos de base (usadas também nos botões de filtro rápido). */
/** @type {Record<string, `#${string}`>} */
export const BASE_COLORS = { naval: "#4ea8ff", aerea: "#4fc1c6", exercito: "#94d82d", nuclear: "#f7e463" };

/** @type {LayerDefinition[]} */
export const LAYERS = [
  // ---------- Grupo 1: Geopolítica e conflitos ----------
  { id: "conflitos", group: "geopolitica", label: "Conflitos armados ativos", hint: "Guerras, linhas de frente e áreas contestadas", geometry: "area",
    style: { color: "#e8452c", fillOpacity: 0.18, lineWidth: 1.5 }, defaultOn: true, data: both("geopolitics", "conflitos", "acled"), refresh: { kind: "coletado", everyMinutes: 1440 },
    freeSource: "Curadoria de fontes abertas + notícias do Radar", paidAlternative: "ACLED tem cadastro grátis para uso não comercial; licença comercial é paga" },
  { id: "disputas", group: "geopolitica", label: "Disputas territoriais e DMZs", hint: "Fronteiras sensíveis, linhas de controle, ilhas disputadas", geometry: "misto",
    style: { color: "#f0a202", fillOpacity: 0.12, lineWidth: 2, dash: [2, 2] }, defaultOn: false, data: file("geopolitics", "disputas"), refresh: STATIC,
    freeSource: "Curadoria de fontes abertas" },
  { id: "aliancas", group: "geopolitica", label: "Alianças e blocos", hint: "Escolha a aliança para colorir os países membros", geometry: "area",
    style: { color: "#2f6fd6", fillOpacity: 0.35 }, defaultOn: false, data: file("geopolitics", "aliancas"), refresh: STATIC,
    freeSource: "Tratados e sites oficiais das organizações" },
  { id: "grupos-nao-estatais", group: "geopolitica", label: "Grupos armados não estatais", hint: "Áreas de influência de milícias, insurgentes e PMCs", geometry: "area",
    style: { color: "#c2255c", fillOpacity: 0.15, lineWidth: 1, dash: [3, 2] }, defaultOn: false, data: file("geopolitics", "grupos-nao-estatais"), refresh: STATIC,
    freeSource: "Curadoria de fontes abertas", paidAlternative: "ACLED (mapas de atores)" },

  // ---------- Grupo 2: Bases e ativos militares ----------
  { id: "bases-navais", group: "militar", label: "Bases navais", hint: "Portos militares, submarinos, comandos de frota, estaleiros", geometry: "ponto",
    style: { color: BASE_COLORS.naval, icon: "base-naval", clusterMaxZoom: 4, labelMinZoom: 5 }, defaultOn: true, data: file("bases", "bases-navais"), refresh: STATIC,
    freeSource: "Fontes abertas (documentos oficiais, IISS, CSIS, FAS)", paidAlternative: "Janes Military Bases (assinatura empresarial)" },
  { id: "bases-aereas", group: "militar", label: "Bases aéreas", hint: "Caças, bombardeiros, transporte, reabastecimento, drones", geometry: "ponto",
    style: { color: BASE_COLORS.aerea, icon: "base-aerea", clusterMaxZoom: 4, labelMinZoom: 5 }, defaultOn: true, data: file("bases", "bases-aereas"), refresh: STATIC,
    freeSource: "Fontes abertas (documentos oficiais, IISS, CSIS)", paidAlternative: "Janes" },
  { id: "bases-exercito", group: "militar", label: "Bases do exército", hint: "QGs, divisões, blindados, artilharia, logística", geometry: "ponto",
    style: { color: BASE_COLORS.exercito, icon: "base-exercito", clusterMaxZoom: 4, labelMinZoom: 5 }, defaultOn: true, data: file("bases", "bases-exercito"), refresh: STATIC,
    freeSource: "Fontes abertas", paidAlternative: "Janes" },
  { id: "bases-nucleares", group: "militar", label: "Bases e arsenais nucleares", hint: "Silos de ICBM, SSBN, bombardeiros nucleares, ogivas", geometry: "ponto",
    style: { color: BASE_COLORS.nuclear, icon: "base-nuclear", clusterMaxZoom: 3, labelMinZoom: 4 }, defaultOn: true, data: file("bases", "bases-nucleares"), refresh: STATIC,
    freeSource: "FAS Nuclear Notebook, Bulletin of the Atomic Scientists" },
  { id: "grupos-navais", group: "militar", label: "Porta-aviões e frotas", hint: "Última posição conhecida e composição do grupo", geometry: "ponto",
    style: { color: "#4ea8ff", icon: "carrier", labelMinZoom: 2 }, defaultOn: false, data: file("militaryAssets", "grupos-navais"), refresh: STATIC,
    freeSource: "USNI News Fleet Tracker (semanal)", paidAlternative: "Imagens de satélite comerciais (Maxar, Planet)" },
  { id: "exercicios", group: "militar", label: "Exercícios e manobras", hint: "Exercícios conjuntos em andamento ou programados", geometry: "misto",
    style: { color: "#ae3ec9", fillOpacity: 0.12, lineWidth: 1.5, dash: [4, 2] }, defaultOn: false, data: file("militaryAssets", "exercicios"), refresh: STATIC,
    freeSource: "Anúncios oficiais dos ministérios da defesa" },
  { id: "defesa-aerea", group: "militar", label: "Defesa antiaérea e antimíssil", hint: "Bolhas A2/AD com raio geodésico real por sistema", geometry: "circulo",
    style: { color: "#e8452c", icon: "radar", fillOpacity: 0.08, lineWidth: 1.2 }, defaultOn: false, data: file("militaryAssets", "defesa-aerea"), refresh: STATIC,
    freeSource: "CSIS Missile Defense Project + fontes abertas", paidAlternative: "Janes" },
  { id: "aeronaves-militares", group: "militar", label: "Aeronaves militares e ISR", hint: "ADS-B: AWACS, tanques, drones, patrulha, bombardeiros", geometry: "ponto",
    style: { color: "#16a085", icon: "plane", labelMinZoom: 6 }, defaultOn: false, data: { url: "../data/map/air.json", provider: "adsb" }, refresh: { kind: "coletado", everyMinutes: 60 },
    freeSource: "adsb.lol (reserva: airplanes.live, adsb.fi)", paidAlternative: "ADS-B Exchange (~US$ 10/mês), pouco mais de cobertura" },
  { id: "navwarns", group: "militar", label: "Testes de mísseis (NAVWARNs)", hint: "Áreas de exclusão temporária por avisos de navegação", geometry: "misto",
    style: { color: "#ff922b", fillOpacity: 0.15, lineWidth: 1.5, dash: [1, 1] }, defaultOn: false, data: both("militaryAssets", "navwarns", "nga-msi"), refresh: { kind: "coletado", everyMinutes: 180 },
    freeSource: "NGA Maritime Safety Information (grátis, sem chave)" },
  { id: "no-fly-zones", group: "militar", label: "Zonas de exclusão aérea", hint: "Espaço aéreo fechado ou restrito por conflito", geometry: "area",
    style: { color: "#fa5252", fillOpacity: 0.1, lineWidth: 1.5, dash: [5, 3] }, defaultOn: false, data: file("militaryAssets", "no-fly-zones"), refresh: STATIC,
    freeSource: "EASA Conflict Zone Information Bulletins, FAA, NOTAMs" },
  { id: "industria-belica", group: "militar", label: "Indústria bélica", hint: "Fábricas de armas, munições, mísseis e estaleiros", geometry: "ponto",
    style: { color: "#e599f7", icon: "factory", clusterMaxZoom: 4, labelMinZoom: 5 }, defaultOn: false, data: file("militaryAssets", "industria-belica"), refresh: STATIC,
    freeSource: "SIPRI Top 100, relatórios das empresas" },

  // ---------- Grupo 3: Tráfego marítimo e rotas comerciais ----------
  { id: "trafego-maritimo", group: "maritimo", label: "Tráfego marítimo (AIS)", hint: "Navios nos pontos estratégicos, de hora em hora", geometry: "ponto",
    style: { color: "#74c0fc", icon: "ship", labelMinZoom: 8 }, defaultOn: false, data: { url: "../data/map/ships.json", provider: "ais" }, refresh: { kind: "coletado", everyMinutes: 60 },
    freeSource: "Open Waters AIS (antenas em terra; fraco em alto-mar)", paidAlternative: "AIS por satélite (Spire, MarineTraffic): planos empresariais" },
  { id: "chokepoints", group: "maritimo", label: "Pontos de estrangulamento", hint: "Ormuz, Malaca, Suez, Panamá, Bab el-Mandeb, Taiwan, GIUK…", geometry: "ponto",
    style: { color: "#f7e463", icon: "diamond", labelMinZoom: 2 }, defaultOn: true, data: file("maritimeAirSpace", "chokepoints"), refresh: STATIC,
    freeSource: "EIA (fluxos de petróleo) + contagem AIS do robô" },
  { id: "navios-fantasma", group: "maritimo", label: "Navios fantasma (AIS desligado)", hint: "Lacunas de sinal suspeitas", geometry: "ponto",
    style: { color: "#868e96", icon: "ship-dark", labelMinZoom: 6 }, defaultOn: false, data: both("maritimeAirSpace", "navios-fantasma", "gfw"), refresh: { kind: "coletado", everyMinutes: 1440 },
    freeSource: "Global Fishing Watch (grátis não comercial, exige token)", paidAlternative: "Windward, Kpler (detecção por satélite)" },
  { id: "areas-sts", group: "maritimo", label: "Transferência navio-a-navio (STS)", hint: "Áreas de transbordo, muitas ligadas a sanções", geometry: "area",
    style: { color: "#a9e34b", fillOpacity: 0.15, lineWidth: 1 }, defaultOn: false, data: file("maritimeAirSpace", "areas-sts"), refresh: STATIC,
    freeSource: "Relatórios abertos (CREA, Kpler público, imprensa)" },
  { id: "pirataria", group: "maritimo", label: "Pirataria e ataques a navios", hint: "Golfo de Áden, Golfo da Guiné, Singapura, Mar Vermelho", geometry: "area",
    style: { color: "#ff6b6b", fillOpacity: 0.14, lineWidth: 1, dash: [2, 2] }, defaultOn: false, data: both("maritimeAirSpace", "pirataria", "nga-msi"), refresh: { kind: "coletado", everyMinutes: 720 },
    freeSource: "IMB Piracy Reporting Centre, UKMTO" },
  { id: "portos", group: "maritimo", label: "Portos estratégicos", hint: "Maiores portos e status de congestionamento", geometry: "ponto",
    style: { color: "#66d9e8", icon: "port", clusterMaxZoom: 3, labelMinZoom: 4 }, defaultOn: false, data: file("maritimeAirSpace", "portos"), refresh: STATIC,
    freeSource: "Lloyd's List One Hundred Ports + AIS do robô" },
  { id: "zee-rotas-articas", group: "maritimo", label: "ZEEs e rotas árticas", hint: "Zonas econômicas exclusivas e Rota do Mar do Norte", geometry: "misto",
    style: { color: "#3bc9db", fillOpacity: 0.05, lineWidth: 1, dash: [6, 3] }, defaultOn: false, data: file("maritimeAirSpace", "zee-rotas-articas"), refresh: STATIC,
    freeSource: "Marine Regions (CC BY)" },

  // ---------- Grupo 4: Tráfego aéreo e espacial ----------
  { id: "corredores-aereos", group: "aereo-espacial", label: "Corredores aéreos e desvios", hint: "Rotas comerciais e desvios por espaço aéreo fechado", geometry: "linha",
    style: { color: "#91a7ff", lineWidth: 1.5 }, defaultOn: false, data: file("maritimeAirSpace", "corredores-aereos"), refresh: STATIC,
    freeSource: "Curadoria (Eurocontrol, OpenSky)" },
  { id: "hubs-aeroportuarios", group: "aereo-espacial", label: "Hubs aeroportuários e carga", hint: "Maiores aeroportos de passageiros e carga", geometry: "ponto",
    style: { color: "#bac8ff", icon: "airport", clusterMaxZoom: 3, labelMinZoom: 4 }, defaultOn: false, data: file("maritimeAirSpace", "hubs-aeroportuarios"), refresh: STATIC,
    freeSource: "ACI World (rankings anuais)" },
  { id: "notams", group: "aereo-espacial", label: "NOTAMs críticos", hint: "Avisos aeronáuticos de restrição e perigo", geometry: "misto",
    style: { color: "#ffd43b", fillOpacity: 0.1, lineWidth: 1, dash: [2, 2] }, defaultOn: false, data: both("maritimeAirSpace", "notams", "faa-notam"), refresh: { kind: "coletado", everyMinutes: 180 },
    freeSource: "FAA NOTAM API (grátis, exige chave)", paidAlternative: "ICAO/serviços comerciais com cobertura mundial" },
  { id: "espacoportos", group: "aereo-espacial", label: "Espaçoportos", hint: "Bases de lançamento orbital e de testes", geometry: "ponto",
    style: { color: "#e599f7", icon: "rocket", labelMinZoom: 3 }, defaultOn: false, data: file("maritimeAirSpace", "espacoportos"), refresh: STATIC,
    freeSource: "Curadoria de fontes abertas" },
  { id: "satelites", group: "aereo-espacial", label: "Satélites estratégicos", hint: "Trajetórias de satélites militares e de reconhecimento", geometry: "linha",
    style: { color: "#d0bfff", icon: "sat", lineWidth: 1, dash: [1, 2], labelMinZoom: 3 }, defaultOn: false, data: both("maritimeAirSpace", "satelites", "celestrak"), refresh: { kind: "coletado", everyMinutes: 180 },
    freeSource: "CelesTrak (TLE grátis, sem chave)" },
  { id: "estacoes-terrestres", group: "aereo-espacial", label: "Estações terrestres espaciais", hint: "Rastreamento, controle de satélites e radares de alerta", geometry: "ponto",
    style: { color: "#b197fc", icon: "dish", labelMinZoom: 4 }, defaultOn: false, data: file("maritimeAirSpace", "estacoes-terrestres"), refresh: STATIC,
    freeSource: "Curadoria de fontes abertas" },

  // ---------- Grupo 5: Infraestrutura crítica e energia ----------
  { id: "cabos-submarinos", group: "infraestrutura", label: "Cabos submarinos", hint: "Rotas de fibra óptica e estações de chegada", geometry: "misto",
    style: { color: "#20c997", lineWidth: 1.2 }, defaultOn: false, data: file("infrastructure", "cabos-submarinos"), refresh: STATIC,
    freeSource: "TeleGeography Submarine Cable Map (CC BY-NC-SA)" },
  { id: "dutos", group: "infraestrutura", label: "Oleodutos e gasodutos", hint: "Dutos transfronteiriços", geometry: "linha",
    style: { color: "#ff922b", lineWidth: 2 }, defaultOn: false, data: file("infrastructure", "dutos"), refresh: STATIC,
    freeSource: "Global Energy Monitor (CC BY 4.0)" },
  { id: "usinas", group: "infraestrutura", label: "Usinas nucleares e hidrelétricas", hint: "Grandes usinas por capacidade", geometry: "ponto",
    style: { color: "#ffe066", icon: "power", clusterMaxZoom: 3, labelMinZoom: 5 }, defaultOn: false, data: file("infrastructure", "usinas"), refresh: STATIC,
    freeSource: "Global Power Plant Database (WRI, CC BY 4.0), IAEA PRIS" },
  { id: "refinarias-gnl", group: "infraestrutura", label: "Refinarias e terminais de GNL", hint: "Refino, exportação e importação de combustíveis", geometry: "ponto",
    style: { color: "#f76707", icon: "refinery", clusterMaxZoom: 3, labelMinZoom: 5 }, defaultOn: false, data: file("infrastructure", "refinarias-gnl"), refresh: STATIC,
    freeSource: "Global Energy Monitor, EIA" },
  { id: "data-centers-ixp", group: "infraestrutura", label: "Data centers e IXPs", hint: "Campi de hiperescala e pontos de troca de tráfego", geometry: "ponto",
    style: { color: "#38d9a9", icon: "server", clusterMaxZoom: 4, labelMinZoom: 5 }, defaultOn: false, data: file("infrastructure", "data-centers-ixp"), refresh: STATIC,
    freeSource: "PeeringDB (grátis), relatórios das empresas" },
  { id: "transmissao", group: "infraestrutura", label: "Interconexões elétricas", hint: "Linhas de transmissão entre países (HVDC/HVAC)", geometry: "linha",
    style: { color: "#fcc419", lineWidth: 1.5, dash: [4, 2] }, defaultOn: false, data: file("infrastructure", "transmissao"), refresh: STATIC,
    freeSource: "ENTSO-E, operadores nacionais" },
  { id: "corredores-terrestres", group: "infraestrutura", label: "Corredores ferroviários e rodoviários", hint: "Nova Rota da Seda, INSTC, IMEC, Corredor do Meio", geometry: "linha",
    style: { color: "#d6336c", lineWidth: 2, dash: [3, 1] }, defaultOn: false, data: file("infrastructure", "corredores-terrestres"), refresh: STATIC,
    freeSource: "Curadoria de fontes abertas" },
  { id: "bacias-barragens", group: "infraestrutura", label: "Bacias compartilhadas e barragens", hint: "Rios entre países e grandes barragens em disputa", geometry: "misto",
    style: { color: "#4dabf7", icon: "dam", fillOpacity: 0.1, lineWidth: 1 }, defaultOn: false, data: file("infrastructure", "bacias-barragens"), refresh: STATIC,
    freeSource: "TFDD (Oregon State University), GRanD" },

  // ---------- Grupo 6: Indústria estratégica e economia ----------
  { id: "minerais-criticos", group: "economia", label: "Minerais críticos e terras raras", hint: "Minas e refino de lítio, cobalto, terras raras…", geometry: "ponto",
    style: { color: "#c0eb75", icon: "mineral", clusterMaxZoom: 3, labelMinZoom: 5 }, defaultOn: false, data: file("economy", "minerais-criticos"), refresh: STATIC,
    freeSource: "USGS Mineral Commodity Summaries" },
  { id: "semicondutores", group: "economia", label: "Fábricas de semicondutores", hint: "Fabs de ponta, memória, encapsulamento e litografia", geometry: "ponto",
    style: { color: "#63e6be", icon: "chip", clusterMaxZoom: 3, labelMinZoom: 5 }, defaultOn: false, data: file("economy", "semicondutores"), refresh: STATIC,
    freeSource: "Relatórios das empresas, SIA, CSET" },
  { id: "centros-financeiros", group: "economia", label: "Centros financeiros e bolsas", hint: "Maiores bolsas e praças financeiras", geometry: "ponto",
    style: { color: "#ffd8a8", icon: "bank", labelMinZoom: 3 }, defaultOn: false, data: file("economy", "centros-financeiros"), refresh: STATIC,
    freeSource: "WFE (World Federation of Exchanges), GFCI" },
];

/** @type {Record<string, LayerDefinition>} */
export const LAYER_BY_ID = Object.fromEntries(LAYERS.map((l) => [l.id, l]));
export const BASE_LAYERS = ["bases-navais", "bases-aereas", "bases-exercito", "bases-nucleares"];
export const BASE_TYPE_OF_LAYER = { "bases-navais": "naval", "bases-aereas": "aerea", "bases-exercito": "exercito", "bases-nucleares": "nuclear" };
