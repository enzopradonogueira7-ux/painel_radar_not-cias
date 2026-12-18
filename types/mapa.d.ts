/**
 * Tipagens do Mapa Estratégico (docs/mapa/).
 *
 * O site não tem etapa de build: o código é JavaScript puro (módulos ES) servido pelo GitHub Pages.
 * Estes tipos são usados pelo TypeScript só para CONFERIR o código (`tsc --noEmit` com `checkJs`),
 * via comentários JSDoc nos arquivos .js e um workflow de verificação. Nada daqui vai para o navegador.
 *
 * Convenções:
 * - Coordenadas sempre em graus decimais, WGS84, na ordem [longitude, latitude] (padrão GeoJSON/MapLibre).
 * - Datas em ISO 8601 (UTC). Distâncias em km. Altitudes em metros. Velocidades em nós.
 * - Códigos de país: ISO 3166-1 alfa-3 ("USA", "RUS", "BRA"), que leem melhor nos arquivos de dados.
 * - Textos exibidos ao usuário em português do Brasil.
 */

/* ============================================================================
 * 1. Primitivas
 * ========================================================================== */

/** [longitude, latitude] em graus. */
export type LngLat = [lng: number, lat: number];
/** [longitude, latitude, altitude em metros]. */
export type LngLatAlt = [lng: number, lat: number, alt: number];
/** [oeste, sul, leste, norte]. */
export type BBox = [west: number, south: number, east: number, north: number];

/** ISO 3166-1 alfa-3. Alguns códigos especiais: "NATO", "EU", "UN" para organizações; "XKX" Kosovo; "TWN" Taiwan. */
export type CountryCode = string;
/** Data/hora ISO 8601, ex.: "2026-12-18T03:00:00Z" ou só "2026-06". */
export type ISODate = string;
/** Cor CSS em hexadecimal, ex.: "#e8452c". */
export type HexColor = `#${string}`;

/** Quão confiável é a informação, para o usuário saber o peso que dar a ela. */
export type Confidence =
  | "confirmado"   // fonte oficial ou várias fontes independentes
  | "provável"     // fontes abertas consistentes, sem confirmação oficial
  | "estimado"     // estimativa de institutos (FAS, IISS, CSIS) ou inferência
  | "incerto";     // relatos isolados ou situação mudando

export type OperationalStatus =
  | "ativa"
  | "em construção"
  | "em expansão"
  | "reduzida"
  | "temporária"
  | "rotacional"
  | "inativa"
  | "incerta"
  | "destruída/danificada";

/** De onde veio um dado. Toda entidade carrega ao menos uma fonte. */
export interface SourceRef {
  /** Nome curto exibido: "FAS", "IISS Military Balance 2026", "USNI Fleet Tracker", "Wikipedia". */
  name: string;
  url?: string;
  /** Quando a informação foi conferida pela última vez. */
  checked?: ISODate;
  /** Licença dos dados, quando houver (ex.: "CC BY 4.0", "ODbL"). */
  license?: string;
}

/** Campos comuns a qualquer coisa clicável no mapa. */
export interface EntityBase {
  /** Identificador estável e único dentro da camada, em kebab-case: "us-ramstein-ab". */
  id: string;
  /** Nome em português (ou o nome oficial quando não há tradução usual). */
  name: string;
  /** Nome oficial/original, se diferente de `name`. */
  officialName?: string;
  /** Outros nomes e grafias, usados pela busca. */
  aliases?: string[];
  /** Resumo de 1 a 3 frases mostrado na ficha. */
  description?: string;
  /** Por que importa estrategicamente (texto curto mostrado em destaque no inspector). */
  relevance?: string;
  /** Países relacionados (operador, anfitrião, parte de disputa...), usados no filtro por país. */
  countries: CountryCode[];
  /** Teatros a que pertence, usados no filtro por região. */
  theaters?: TheaterId[];
  confidence: Confidence;
  sources: SourceRef[];
  /** Última atualização do registro. */
  updated?: ISODate;
  /** Palavras-chave extras para busca e para cruzar com as notícias do Radar. */
  keywords?: string[];
  /** Links úteis: imagem de satélite, página oficial, rastreador ao vivo. */
  links?: { label: string; url: string }[];
}

/** Entidade representada por um ponto. */
export interface PointEntity extends EntityBase {
  position: LngLat;
  /** Precisão da posição: exata (instalação conhecida) ou aproximada (centro de uma área). */
  positionAccuracy?: "exata" | "aproximada";
}

/** Entidade representada por uma linha (rota, cabo, duto, front). */
export interface LineEntity extends EntityBase {
  /** Uma ou mais linhas; cada linha é uma lista de pontos. */
  paths: LngLat[][];
  /** Desenhar como arco de círculo máximo entre os pontos (rotas longas). */
  geodesic?: boolean;
}

/** Entidade representada por uma área. */
export interface AreaEntity extends EntityBase {
  /** Polígonos no formato GeoJSON: lista de anéis; o primeiro anel é o contorno externo. */
  polygons: LngLat[][][];
}

/** Área circular (raio geodésico real, calculado na hora de desenhar). */
export interface CircleArea {
  center: LngLat;
  radiusKm: number;
}

/** Período de validade (exercícios, NAVWARNs, NOTAMs, zonas temporárias). */
export interface TimeWindow {
  start: ISODate;
  /** Sem fim definido = em vigor até segunda ordem. */
  end?: ISODate;
}

/* ============================================================================
 * 2. Teatros, regiões e câmera
 * ========================================================================== */

export type TheaterId =
  | "global"
  | "eua"
  | "europa-otan"
  | "ucrania-russia-turquia"
  | "oriente-medio"
  | "india-paquistao"
  | "indo-pacifico"
  | "america-latina"
  | "africa"
  | "artico";

export interface Theater {
  id: TheaterId;
  label: string;
  /** Câmera do botão de salto rápido (flyTo). */
  camera: CameraView;
  /** Área usada para o filtro "só esta região". */
  bbox: BBox;
  /** Países que contam como parte do teatro no filtro por país. */
  countries: CountryCode[];
}

export interface CameraView {
  center: LngLat;
  zoom: number;
  bearing?: number;
  pitch?: number;
}

/* ============================================================================
 * 3. Bases militares (os 4 tipos obrigatórios)
 * ========================================================================== */

export type BaseType = "naval" | "aerea" | "exercito" | "nuclear";

/** Subtipo para ícone e filtro fino dentro de cada tipo. */
export type BaseSubtype =
  // naval
  | "porto-militar" | "base-submarinos" | "comando-frota" | "estaleiro-naval" | "base-anfibia"
  // aérea
  | "base-cacas" | "base-bombardeiros" | "transporte-estrategico" | "reabastecimento" | "base-drones" | "base-isr"
  // exército
  | "quartel-general" | "comando-divisao" | "guarnicao-blindada" | "artilharia-misseis" | "logistica" | "forcas-especiais"
  // nuclear
  | "silos-icbm" | "base-ssbn" | "bombardeiros-nucleares" | "deposito-ogivas" | "pesquisa-enriquecimento"
  | "producao-material-fissil" | "teste-nuclear" | "comando-nuclear";

/** Categoria dos ativos presentes, para agrupar a lista na ficha. */
export type AssetCategory =
  | "esquadrao-aereo"
  | "aeronaves"
  | "navios"
  | "submarinos"
  | "unidade-terrestre"
  | "misseis"
  | "defesa-aerea"
  | "radar-sensores"
  | "ogivas"
  | "comando-controle"
  | "outro";

/** Um item da lista "Ativos presentes na base". */
export interface BaseAsset {
  category: AssetCategory;
  /** Unidade/esquadrão/navio, ex.: "52ª Ala de Caça", "USS Gerald R. Ford (CVN-78)". */
  unit?: string;
  /** Modelo/classe/sistema, ex.: "F-16C/D Block 50", "classe Borei-A", "S-400 Triumf". */
  model?: string;
  /** Quantidade, quando conhecida. */
  quantity?: number;
  /** Quantidade aproximada em texto quando não há número exato: "cerca de 50", "1 brigada". */
  quantityText?: string;
  /** Presença permanente ou rotacional/temporária. */
  presence?: "permanente" | "rotacional" | "temporária" | "relatada";
  notes?: string;
  confidence?: Confidence;
}

export interface MilitaryBase extends PointEntity {
  type: BaseType;
  /** Uma base pode ter vários papéis (ex.: aérea + nuclear); o primeiro define o ícone. */
  subtypes: BaseSubtype[];
  /** Tem papel nuclear, mesmo quando o tipo principal é outro (ex.: base aérea com bombas B61). */
  nuclearRole?: boolean;
  /** País que opera a base. */
  operator: CountryCode;
  /** Outros operadores em bases conjuntas (ex.: Diego Garcia: USA + GBR). */
  coOperators?: CountryCode[];
  /** País onde a base fica. */
  host: CountryCode;
  /** Calculado: operator ≠ host. Mostrado como "base avançada no exterior". */
  forward?: boolean;
  status: OperationalStatus;
  /** Força armada: "Força Aérea dos EUA", "Marinha Russa", "Exército de Libertação Popular". */
  branch?: string;
  /** Comando responsável: "USEUCOM / USAFE", "Frota do Norte", "Comando do Teatro Leste". */
  command?: string;
  /** Ano de abertura, quando relevante. */
  established?: number;
  /** Efetivo aproximado. */
  personnel?: number;
  /** Lista estruturada de ativos presentes. */
  assets: BaseAsset[];
}

/* ============================================================================
 * 4. Ativos e operações militares
 * ========================================================================== */

/** Grupo de ataque de porta-aviões, grupo anfíbio ou frota/esquadra. */
export interface NavalGroup extends PointEntity {
  kind: "grupo-porta-avioes" | "grupo-anfibio" | "frota" | "esquadra" | "flotilha";
  operator: CountryCode;
  /** Navio principal, ex.: "USS Abraham Lincoln (CVN-72)". */
  flagship?: string;
  composition: NavalGroupMember[];
  /** Área de atuação, ex.: "Mar da Arábia", "Mediterrâneo Oriental". */
  operatingArea: string;
  /** Data da última posição conhecida (fontes abertas são semanais, não ao vivo). */
  positionDate: ISODate;
  /** Missão ou operação, se divulgada. */
  mission?: string;
  /** Porto-base. */
  homeport?: string;
}

export interface NavalGroupMember {
  role: "porta-avioes" | "cruzador" | "destroier" | "fragata" | "corveta" | "submarino" | "anfibio" | "apoio-logistico" | "ala-aerea";
  name: string;
  /** Classe/tipo, ex.: "classe Arleigh Burke", "Carrier Air Wing 9". */
  class?: string;
  hull?: string;
}

/** Sistemas de defesa antiaérea e antimíssil (bolhas A2/AD). */
export type AirDefenseSystemId =
  | "patriot-pac3" | "thaad" | "aegis-ashore" | "aegis-bmd-navio" | "nasams" | "samp-t" | "iris-t-slm"
  | "s-300" | "s-400" | "s-500" | "pantsir" | "buk"
  | "iron-dome" | "davids-sling" | "arrow-2" | "arrow-3"
  | "hq-9" | "hq-19" | "kn-06" | "bavar-373" | "akash" | "barak-8" | "kh-l-sam" | "outro";

/** Ficha técnica de um sistema, usada para desenhar os raios e mostrar a legenda. */
export interface AirDefenseSystemSpec {
  id: AirDefenseSystemId;
  name: string;
  origin: CountryCode;
  /** Alcance máximo de engajamento contra aeronaves (km). */
  rangeKmAircraft?: number;
  /** Alcance contra mísseis balísticos (km), se tiver essa capacidade. */
  rangeKmBallistic?: number;
  /** Alcance do radar (km), desenhado como círculo tracejado opcional. */
  radarRangeKm?: number;
  /** Teto de interceptação (km). */
  ceilingKm?: number;
  role: "ponto" | "area" | "antimissil-terminal" | "antimissil-exoatmosferico";
  color: HexColor;
  sources: SourceRef[];
}

export interface AirDefenseSite extends PointEntity {
  system: AirDefenseSystemId;
  operator: CountryCode;
  /** Quantidade de baterias/lançadores, se conhecida. */
  batteries?: number;
  status: OperationalStatus;
  /** Sobrepõe o alcance da ficha técnica quando a variante no local é outra. */
  rangeKmOverride?: number;
  /** Defende o quê (cidade, base, região). */
  protects?: string;
}

/** Exercícios e manobras militares. */
export interface MilitaryExercise extends EntityBase {
  /** Área do exercício: ponto + raio, polígono, ou ambos. */
  area?: CircleArea;
  polygons?: LngLat[][][];
  participants: CountryCode[];
  /** Quem organiza. */
  lead?: CountryCode;
  window: TimeWindow;
  /** Recorrente (anual, bienal...). */
  recurrence?: string;
  domain: ("terra" | "mar" | "ar" | "espaco" | "ciber" | "nuclear")[];
  scale?: string;
}

/** Avisos de navegação (NAVWARN) e áreas de exclusão para testes de mísseis e lançamentos. */
export interface NavWarning extends EntityBase {
  /** Ex.: "NAVAREA XII 512/26", "HYDROPAC 1234/26". */
  reference: string;
  issuer: string;
  reason: "teste-missil" | "lancamento-espacial" | "exercicio-tiro" | "queda-detritos" | "operacao-militar" | "outro";
  area?: CircleArea;
  polygons?: LngLat[][][];
  window: TimeWindow;
  /** Texto original do aviso (resumido, sem copiar documentos longos). */
  rawText?: string;
}

/** Zonas de exclusão aérea (no-fly zones) e espaço aéreo fechado. */
export interface NoFlyZone extends AreaEntity {
  kind: "zona-de-exclusao" | "espaco-aereo-fechado" | "restricao-conflito" | "temporaria";
  /** Quem impõe. */
  authority: string;
  window?: TimeWindow;
  /** Altitudes afetadas (m), se for parcial. */
  floorM?: number;
  ceilingM?: number;
}

/** Indústria bélica e logística de armamentos. */
export interface DefenseIndustrySite extends PointEntity {
  company: string;
  country: CountryCode;
  products: string[];
  kind: "fabrica" | "estaleiro" | "municoes" | "misseis" | "aeroespacial" | "eletronica" | "deposito" | "hub-logistico";
}

/** Aeronave militar rastreada (ADS-B). */
export type AircraftRole = "reabastecimento" | "awacs" | "isr" | "patrulha-maritima" | "drone" | "bombardeiro" | "transporte" | "caca" | "helicoptero" | "outros";

export interface TrackedAircraft {
  hex: string;
  callsign?: string;
  registration?: string;
  typeCode?: string;
  description?: string;
  role: AircraftRole;
  country?: string;
  position: LngLat;
  altitudeM?: number | null;
  speedKt?: number | null;
  headingDeg?: number | null;
  seen: ISODate;
  /** Rastro das últimas posições (até 24 h). */
  track?: { position: LngLat; time: ISODate }[];
  live?: boolean;
}

/* ============================================================================
 * 5. Geopolítica e conflitos
 * ========================================================================== */

export interface ConflictZone extends AreaEntity {
  intensity: "guerra" | "conflito-ativo" | "insurgencia" | "tensao";
  parties: string[];
  started?: ISODate;
  /** Linhas de frente (desenhadas por cima da área). */
  frontLines?: LngLat[][];
  /** Data da linha de frente, que muda rápido. */
  frontLineDate?: ISODate;
  /** Estimativas de mortos/deslocados, com fonte. */
  casualties?: string;
  displaced?: string;
}

export interface TerritorialDispute extends EntityBase {
  kind: "dmz" | "linha-de-controle" | "territorio-disputado" | "ilhas-disputadas" | "fronteira-sensivel" | "ocupacao";
  claimants: CountryCode[];
  /** Quem controla de fato hoje. */
  controlledBy?: CountryCode;
  polygons?: LngLat[][][];
  lines?: LngLat[][];
  points?: LngLat[];
}

export interface Alliance {
  id: string;
  name: string;
  shortName: string;
  kind: "militar" | "politico-economico" | "economico" | "inteligencia" | "energia";
  color: HexColor;
  description: string;
  founded?: number;
  members: CountryCode[];
  /** Parceiros, observadores, candidatos ou membros suspensos (tom mais claro). */
  partners?: { country: CountryCode; status: "parceiro" | "observador" | "candidato" | "suspenso" | "participacao-congelada" }[];
  headquarters?: LngLat;
  sources: SourceRef[];
}

export interface NonStateGroup extends AreaEntity {
  /** Ex.: "Hezbollah", "Houthis (Ansar Allah)", "JNIM", "Estado Islâmico". */
  group: string;
  kind: "insurgente" | "terrorista" | "milicia" | "crime-organizado" | "pmc";
  /** Apoio externo relatado. */
  backers?: CountryCode[];
  influence: "controle" | "forte" | "presenca";
}

/* ============================================================================
 * 6. Tráfego marítimo e rotas comerciais
 * ========================================================================== */

export type ShipKind = "porta-conteineres" | "petroleiro" | "graneleiro" | "gnl-glp" | "carga-geral" | "passageiros" | "militar" | "policia-guarda" | "pesca" | "rebocador" | "outros";

export interface TrackedShip {
  mmsi: number;
  name?: string;
  kind: ShipKind;
  /** Código ITU de tipo de navio (AIS). */
  aisType?: number;
  flag?: CountryCode;
  position: LngLat;
  speedKt?: number | null;
  courseDeg?: number | null;
  seen: ISODate;
  /** Área estratégica onde foi coletado. */
  regionId?: string;
}

export interface Chokepoint extends PointEntity {
  kind: "estreito" | "canal" | "passagem" | "rota";
  /** Área onde o robô conta navios (AIS). */
  aisBBox?: BBox;
  /** Fluxo de petróleo (milhões de barris/dia), se conhecido. */
  oilFlowMbd?: number;
  /** Parcela do comércio mundial, texto curto. */
  tradeShare?: string;
  /** Largura no ponto mais estreito (km). */
  widthKm?: number;
  /** Países que controlam as margens. */
  controlledBy: CountryCode[];
  threats?: string[];
}

export interface DarkVesselEvent extends PointEntity {
  /** Intervalo sem sinal AIS. */
  gapStart: ISODate;
  gapEnd?: ISODate;
  mmsi?: number;
  vesselName?: string;
  suspected?: "frota-fantasma" | "pesca-ilegal" | "contrabando" | "militar" | "desconhecido";
}

export interface ShipToShipArea extends AreaEntity {
  /** Cargas típicas transferidas. */
  cargo: string[];
  /** Ligado a sanções (petróleo russo, iraniano, venezuelano). */
  sanctionsRelated: boolean;
}

export interface PiracyZone extends AreaEntity {
  kind: "pirataria" | "ataques-a-navios" | "assalto-armado";
  /** Ataques nos últimos 12 meses, se conhecido. */
  incidents12m?: number;
  actors?: string[];
}

export interface Port extends PointEntity {
  country: CountryCode;
  kind: ("conteineres" | "granel" | "petroleo" | "gnl" | "militar-dual" | "transbordo")[];
  /** Movimento anual em TEU (contêineres). */
  teu?: number;
  /** Toneladas/ano. */
  tonnage?: number;
  /** Ranking mundial por TEU. */
  rank?: number;
  /** Congestionamento: calculado a partir dos navios parados no AIS, quando houver dados. */
  congestion?: { level: "baixo" | "moderado" | "alto" | "sem-dados"; waitingShips?: number; measured?: ISODate };
  /** Controle/participação estrangeira relevante (ex.: COSCO no Pireu). */
  foreignStake?: string;
}

export interface MaritimeZone extends AreaEntity {
  kind: "zee" | "mar-territorial" | "rota-artica" | "zona-contigua";
  /** Para rotas árticas, use `paths` em vez de polígonos. */
  paths?: LngLat[][];
  claimant?: CountryCode;
}

/* ============================================================================
 * 7. Tráfego aéreo e espacial
 * ========================================================================== */

export interface AirCorridor extends LineEntity {
  kind: "corredor-comercial" | "desvio-de-rota" | "rota-polar" | "corredor-militar";
  /** Motivo do desvio, ex.: "espaço aéreo russo fechado a companhias ocidentais". */
  reason?: string;
}

export interface AirHub extends PointEntity {
  iata: string;
  icao?: string;
  country: CountryCode;
  /** Passageiros/ano e carga (toneladas/ano). */
  passengers?: number;
  cargoTonnes?: number;
  rank?: number;
}

export interface Notam extends EntityBase {
  /** Ex.: "A1234/26". */
  reference: string;
  fir?: string;
  area?: CircleArea;
  polygons?: LngLat[][][];
  window: TimeWindow;
  floorM?: number;
  ceilingM?: number;
  category: "restricao" | "zona-perigosa" | "lancamento" | "exercicio" | "fechamento" | "outro";
  rawText?: string;
}

export interface Spaceport extends PointEntity {
  country: CountryCode;
  operator: string;
  kind: "orbital" | "suborbital" | "militar" | "teste-misseis";
  /** Inclinações orbitais típicas alcançáveis. */
  inclinations?: string;
  firstLaunch?: number;
}

export interface SatelliteTrack {
  /** Número NORAD. */
  noradId: number;
  name: string;
  operator?: CountryCode;
  purpose: "reconhecimento" | "comunicacoes-militares" | "alerta-antecipado" | "navegacao" | "sigint" | "meteorologia" | "estacao-espacial" | "outro";
  orbit: "LEO" | "MEO" | "GEO" | "HEO" | "SSO";
  /** Elementos orbitais (TLE) para calcular a trajetória no navegador. */
  tle?: [line1: string, line2: string];
  tleEpoch?: ISODate;
  sources: SourceRef[];
}

export interface GroundStation extends PointEntity {
  operator: string;
  country: CountryCode;
  kind: "rastreamento-espacial" | "controle-satelites" | "radar-alerta" | "deep-space" | "sigint";
}

/* ============================================================================
 * 8. Infraestrutura crítica e energia
 * ========================================================================== */

export interface SubmarineCable extends LineEntity {
  owners?: string[];
  rfsYear?: number;
  lengthKm?: number;
  capacityTbps?: number;
  landingStationIds: string[];
  /** Incidentes de corte/sabotagem conhecidos. */
  incidents?: { date: ISODate; description: string }[];
}

export interface LandingStation extends PointEntity {
  country: CountryCode;
  cableIds: string[];
}

export interface Pipeline extends LineEntity {
  fuel: "petroleo" | "gas" | "derivados" | "hidrogenio";
  status: "operando" | "em construção" | "proposto" | "parado" | "danificado";
  capacity?: string;
  operator?: string;
  /** Países por onde passa, em ordem. */
  route: CountryCode[];
}

export interface PowerPlant extends PointEntity {
  fuel: "nuclear" | "hidreletrica" | "carvao" | "gas" | "solar" | "eolica" | "outro";
  capacityMw: number;
  country: CountryCode;
  operator?: string;
  status: OperationalStatus;
  /** Para nucleares: número de reatores e tipo. */
  reactors?: { count: number; type?: string };
}

export interface FuelFacility extends PointEntity {
  kind: "refinaria" | "terminal-gnl-exportacao" | "terminal-gnl-importacao" | "terminal-petroleo" | "armazenagem";
  country: CountryCode;
  operator?: string;
  /** Mil barris/dia (refinaria) ou milhões de toneladas/ano (GNL). */
  capacity?: string;
}

export interface DataCenterOrIxp extends PointEntity {
  kind: "data-center" | "campus-hiperescala" | "ixp";
  operator?: string;
  country: CountryCode;
  /** Para data centers: potência em MW. */
  powerMw?: number;
  /** Para IXPs: número de redes conectadas e tráfego de pico. */
  networks?: number;
  peakTrafficTbps?: number;
}

export interface GridInterconnector extends LineEntity {
  voltageKv?: number;
  capacityMw?: number;
  kind: "hvdc" | "hvac" | "sincronizacao";
  route: CountryCode[];
}

export interface TransportCorridor extends LineEntity {
  mode: "ferroviario" | "rodoviario" | "multimodal";
  /** Ex.: "Nova Rota da Seda", "INSTC", "Corredor do Meio", "IMEC". */
  program?: string;
  route: CountryCode[];
}

export interface RiverBasinOrDam extends EntityBase {
  kind: "bacia-compartilhada" | "barragem";
  /** Bacia: área; barragem: ponto. */
  polygons?: LngLat[][][];
  position?: LngLat;
  riparians: CountryCode[];
  /** Disputa associada, ex.: "GERD: Etiópia x Egito e Sudão". */
  dispute?: string;
  capacityMw?: number;
}

/* ============================================================================
 * 9. Indústria estratégica e economia
 * ========================================================================== */

export type CriticalMineral = "terras-raras" | "litio" | "cobalto" | "niquel" | "grafite" | "cobre" | "galio" | "germanio" | "tungstenio" | "uranio" | "niobio" | "manganes" | "platina" | "antimonio" | "estanho" | "outro";

export interface MineralSite extends PointEntity {
  minerals: CriticalMineral[];
  kind: "mina" | "processamento" | "refino" | "reserva";
  country: CountryCode;
  operator?: string;
  /** Participação na produção mundial, texto curto. */
  worldShare?: string;
  /** Controle chinês ou estrangeiro relevante. */
  ownership?: string;
}

export interface SemiconductorSite extends PointEntity {
  company: string;
  country: CountryCode;
  kind: "fab-logica" | "fab-memoria" | "fab-madura" | "encapsulamento-teste" | "litografia-equipamentos" | "materiais" | "design";
  /** Nó de processo mais avançado, ex.: "2 nm", "3 nm". */
  node?: string;
  status: OperationalStatus;
}

export interface FinancialCenter extends PointEntity {
  kind: "bolsa" | "centro-financeiro" | "banco-central" | "camara-compensacao";
  country: CountryCode;
  /** Ex.: "NYSE", "B3". */
  exchangeCode?: string;
  /** Valor de mercado listado (US$ trilhões). */
  marketCapUsdT?: number;
}

/* ============================================================================
 * 10. Registro de camadas (os 6 grupos do painel)
 * ========================================================================== */

export type LayerGroupId =
  | "geopolitica"
  | "militar"
  | "maritimo"
  | "aereo-espacial"
  | "infraestrutura"
  | "economia";

/** As 39 camadas do painel. O id também é o nome do arquivo de dados. */
export type LayerId =
  // Grupo 1 — Geopolítica e conflitos
  | "conflitos" | "disputas" | "aliancas" | "grupos-nao-estatais"
  // Grupo 2 — Bases e ativos militares
  | "bases-navais" | "bases-aereas" | "bases-exercito" | "bases-nucleares"
  | "grupos-navais" | "exercicios" | "defesa-aerea" | "aeronaves-militares"
  | "navwarns" | "no-fly-zones" | "industria-belica"
  // Grupo 3 — Tráfego marítimo e rotas comerciais
  | "trafego-maritimo" | "chokepoints" | "navios-fantasma" | "areas-sts"
  | "pirataria" | "portos" | "zee-rotas-articas"
  // Grupo 4 — Tráfego aéreo e espacial
  | "corredores-aereos" | "hubs-aeroportuarios" | "notams" | "espacoportos"
  | "satelites" | "estacoes-terrestres"
  // Grupo 5 — Infraestrutura crítica e energia
  | "cabos-submarinos" | "dutos" | "usinas" | "refinarias-gnl"
  | "data-centers-ixp" | "transmissao" | "corredores-terrestres" | "bacias-barragens"
  // Grupo 6 — Indústria estratégica e economia
  | "minerais-criticos" | "semicondutores" | "centros-financeiros";

export type Geometry = "ponto" | "linha" | "area" | "circulo" | "misto";

/** Como a camada é desenhada. */
export interface LayerStyle {
  color: HexColor;
  /** Nome do ícone no sprite (pontos). */
  icon?: string;
  /** Cor por valor de um campo (ex.: por operador, por combustível). */
  colorBy?: { field: string; colors: Record<string, HexColor>; fallback: HexColor };
  /** Agrupar pontos em clusters até este zoom. */
  clusterMaxZoom?: number;
  /** Só mostrar a partir deste zoom (controle de densidade). */
  minZoom?: number;
  lineWidth?: number;
  dash?: number[];
  fillOpacity?: number;
  /** Rótulo a partir deste zoom. */
  labelMinZoom?: number;
}

/** Atualização da camada. */
export type RefreshMode =
  | { kind: "estatico" }                                   // arquivo editado à mão, muda raramente
  | { kind: "coletado"; everyMinutes: number }             // robô do GitHub Actions grava um JSON
  | { kind: "ao-vivo"; everySeconds: number };             // o navegador consulta a fonte direto

export interface LayerDefinition {
  id: LayerId;
  group: LayerGroupId;
  label: string;
  /** Uma linha explicando o que é, mostrada sob o nome. */
  hint: string;
  geometry: Geometry;
  style: LayerStyle;
  /** Ligada ao abrir a página. Por padrão só bases, conflitos e chokepoints. */
  defaultOn: boolean;
  /** Onde estão os dados. */
  data: { url: string; provider?: DataProviderId };
  refresh: RefreshMode;
  /** Fonte grátis usada e, quando existir, a alternativa paga (para a nota grátis x pago). */
  freeSource: string;
  paidAlternative?: string;
}

export interface LayerGroup {
  id: LayerGroupId;
  label: string;
  layers: LayerId[];
}

/** Estado da interface salvo no aparelho (localStorage "mapaPrefs"). */
export interface MapPrefs {
  version: 2;
  activeLayers: LayerId[];
  expandedGroups: LayerGroupId[];
  /** Filtro rápido dos 4 tipos de base (vazio = todos). */
  baseTypes: BaseType[];
  /** Filtro por país (vazio = todos). */
  countries: CountryCode[];
  theater: TheaterId | null;
  alliance: string | null;
  camera?: CameraView;
  /** Mostrar raios de radar além do alcance de engajamento. */
  showRadarRanges: boolean;
}

/** O que o inspector (painel direito) mostra ao clicar. */
export interface InspectorPayload {
  layer: LayerId;
  entityId: string;
  title: string;
  subtitle?: string;
  /** Selos coloridos: tipo, operador, status. */
  badges: { text: string; color: HexColor }[];
  /** Pares rótulo/valor. */
  facts: { label: string; value: string }[];
  /** Seções extras (ex.: "Ativos presentes", "Composição do grupo"). */
  sections: { title: string; items: { primary: string; secondary?: string }[] }[];
  /** Resumo do item (o `description` da entidade). */
  description?: string;
  relevance?: string;
  sources: SourceRef[];
  links?: { label: string; url: string }[];
  /** Notícias do Radar ligadas ao item. */
  newsKeywords?: string[];
}

/** Resultado da busca instantânea. */
export interface SearchHit {
  layer: LayerId;
  entityId: string;
  label: string;
  context: string;
  position?: LngLat;
  score: number;
}

/* ============================================================================
 * 11. Arquivos de dados (formato no disco)
 * ========================================================================== */

/** Todo arquivo de dados tem este envelope. */
export interface DatasetFile<T> {
  /** Versão do formato. */
  schema: 1;
  layer: LayerId;
  /** Quando o conjunto foi revisado. */
  updated: ISODate;
  /** Nota exibida na ficha da camada (limitações, data de corte). */
  note?: string;
  sources: SourceRef[];
  items: T[];
}

/** Mapa camada → tipo dos itens, para o carregador ser tipado. */
export interface LayerItemTypes {
  "conflitos": ConflictZone;
  "disputas": TerritorialDispute;
  "aliancas": Alliance;
  "grupos-nao-estatais": NonStateGroup;
  "bases-navais": MilitaryBase;
  "bases-aereas": MilitaryBase;
  "bases-exercito": MilitaryBase;
  "bases-nucleares": MilitaryBase;
  "grupos-navais": NavalGroup;
  "exercicios": MilitaryExercise;
  "defesa-aerea": AirDefenseSite;
  "aeronaves-militares": TrackedAircraft;
  "navwarns": NavWarning;
  "no-fly-zones": NoFlyZone;
  "industria-belica": DefenseIndustrySite;
  "trafego-maritimo": TrackedShip;
  "chokepoints": Chokepoint;
  "navios-fantasma": DarkVesselEvent;
  "areas-sts": ShipToShipArea;
  "pirataria": PiracyZone;
  "portos": Port;
  "zee-rotas-articas": MaritimeZone;
  "corredores-aereos": AirCorridor;
  "hubs-aeroportuarios": AirHub;
  "notams": Notam;
  "espacoportos": Spaceport;
  "satelites": SatelliteTrack;
  "estacoes-terrestres": GroundStation;
  "cabos-submarinos": SubmarineCable | LandingStation;
  "dutos": Pipeline;
  "usinas": PowerPlant;
  "refinarias-gnl": FuelFacility;
  "data-centers-ixp": DataCenterOrIxp;
  "transmissao": GridInterconnector;
  "corredores-terrestres": TransportCorridor;
  "bacias-barragens": RiverBasinOrDam;
  "minerais-criticos": MineralSite;
  "semicondutores": SemiconductorSite;
  "centros-financeiros": FinancialCenter;
}

export type LayerItem<L extends LayerId> = LayerItemTypes[L];

/* ============================================================================
 * 12. Provedores de dados (dataProviders): ligar feeds reais depois
 * ========================================================================== */

export type DataProviderId =
  | "arquivo-estatico"   // JSON do repositório
  | "adsb"               // aviões militares: adsb.lol (coletado de hora em hora + botão ao vivo)
  | "ais"                // navios: Open Waters AIS (coletado de hora em hora)
  | "celestrak"          // TLE de satélites (grátis, sem chave)
  | "nga-msi"            // NAVWARNs da NGA dos EUA (grátis, sem chave)
  | "faa-notam"          // NOTAMs da FAA (grátis, exige cadastro e chave)
  | "acled"              // conflitos (grátis para uso não comercial, exige cadastro)
  | "gfw"                // navios fantasma e STS: Global Fishing Watch (grátis não comercial, exige token)
  | "radar-noticias";    // notícias do próprio Radar (data/feed.json)

export interface ProviderStatus {
  id: DataProviderId;
  /** Pronto, precisa de chave, falhou na última coleta, ou ainda não implementado. */
  state: "ok" | "precisa-chave" | "erro" | "desativado" | "planejado";
  lastUpdate?: ISODate;
  message?: string;
  /** Grátis ou pago, e o que muda no pago (para a nota grátis x pago). */
  cost: { free: boolean; note: string };
}

export interface FetchOptions {
  signal?: AbortSignal;
  /** Limitar à área visível. */
  bbox?: BBox;
  /** Camada pedida e o arquivo curado dela (provedores coletados juntam os dois). */
  layer?: LayerId;
  url?: string;
}

/**
 * Interface que todo provedor implementa. Os que precisam de chave rodam no GitHub Actions
 * (chave guardada em Secrets) e gravam um JSON; o navegador só lê esse JSON.
 */
export interface DataProvider<T> {
  id: DataProviderId;
  label: string;
  /** Busca os dados (do JSON coletado ou da fonte ao vivo). */
  fetch(opts?: FetchOptions): Promise<DatasetFile<T>>;
  status(): Promise<ProviderStatus>;
}
