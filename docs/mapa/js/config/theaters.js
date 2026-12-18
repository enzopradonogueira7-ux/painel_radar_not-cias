// @ts-check
/** Teatros estratégicos: botões de câmera (flyTo) e filtro por região. */

/** @type {import("../../../../types/mapa").Theater[]} */
export const THEATERS = [
  { id: "global", label: "Global", camera: { center: [20, 25], zoom: 1.4 }, bbox: [-180, -85, 180, 85], countries: [] },
  { id: "eua", label: "EUA", camera: { center: [-98, 38], zoom: 3.2 }, bbox: [-170, 15, -60, 72],
    countries: ["USA", "CAN", "MEX", "CUB", "GUM", "PRI"] },
  { id: "europa-otan", label: "Europa/OTAN", camera: { center: [12, 52], zoom: 3.4 }, bbox: [-25, 34, 45, 72],
    countries: ["GBR", "FRA", "DEU", "ITA", "ESP", "PRT", "NLD", "BEL", "LUX", "DNK", "NOR", "SWE", "FIN", "ISL", "IRL", "POL", "CZE", "SVK", "HUN", "AUT", "CHE", "ROU", "BGR", "GRC", "HRV", "SVN", "SRB", "BIH", "MNE", "ALB", "MKD", "XKX", "EST", "LVA", "LTU", "MDA", "CYP", "MLT", "GRL", "GIB"] },
  { id: "ucrania-russia-turquia", label: "Ucrânia/Rússia/Turquia", camera: { center: [36, 49], zoom: 3.6 }, bbox: [20, 35, 60, 70],
    countries: ["UKR", "RUS", "BLR", "TUR", "GEO", "ARM", "AZE", "MDA", "ROU", "BGR", "POL", "LTU", "LVA", "EST", "FIN"] },
  { id: "oriente-medio", label: "Oriente Médio", camera: { center: [46, 27], zoom: 3.8 }, bbox: [25, 10, 65, 42],
    countries: ["ISR", "PSE", "LBN", "SYR", "JOR", "IRQ", "IRN", "SAU", "ARE", "QAT", "BHR", "KWT", "OMN", "YEM", "EGY", "TUR", "DJI", "ERI", "CYP"] },
  { id: "india-paquistao", label: "Índia/Paquistão", camera: { center: [74, 25], zoom: 3.8 }, bbox: [55, 0, 100, 40],
    countries: ["IND", "PAK", "AFG", "BGD", "LKA", "NPL", "MDV", "CHN", "IOT", "MUS"] },
  { id: "indo-pacifico", label: "Indo-Pacífico/Taiwan", camera: { center: [125, 22], zoom: 3 }, bbox: [90, -45, 180, 55],
    countries: ["CHN", "TWN", "JPN", "KOR", "PRK", "PHL", "VNM", "MYS", "SGP", "IDN", "THA", "KHM", "MMR", "AUS", "NZL", "GUM", "PNG", "BRN", "LAO", "TLS"] },
];

/** Países com atalho no filtro rápido, na ordem de prioridade do projeto. */
export const PRIORITY_COUNTRIES = [
  ["USA", "EUA"], ["RUS", "Rússia"], ["CHN", "China"], ["UKR", "Ucrânia"], ["TUR", "Turquia"], ["GBR", "Reino Unido"],
  ["FRA", "França"], ["DEU", "Alemanha"], ["POL", "Polônia"], ["ISR", "Israel"], ["IRN", "Irã"], ["SAU", "Arábia Saudita"],
  ["IND", "Índia"], ["PAK", "Paquistão"], ["JPN", "Japão"], ["KOR", "Coreia do Sul"], ["PRK", "Coreia do Norte"],
  ["TWN", "Taiwan"], ["AUS", "Austrália"], ["BRA", "Brasil"], ["NATO", "OTAN"],
];

/** Nomes em português dos países mais citados (o resto usa o nome do mapa-múndi). */
export const COUNTRY_NAMES = Object.fromEntries([
  ...PRIORITY_COUNTRIES,
  ["CAN", "Canadá"], ["MEX", "México"], ["CUB", "Cuba"], ["GUM", "Guam (EUA)"], ["ITA", "Itália"], ["ESP", "Espanha"], ["PRT", "Portugal"],
  ["NLD", "Países Baixos"], ["BEL", "Bélgica"], ["DNK", "Dinamarca"], ["NOR", "Noruega"], ["SWE", "Suécia"], ["FIN", "Finlândia"],
  ["ISL", "Islândia"], ["ROU", "Romênia"], ["BGR", "Bulgária"], ["GRC", "Grécia"], ["XKX", "Kosovo"], ["EST", "Estônia"], ["LVA", "Letônia"],
  ["LTU", "Lituânia"], ["MDA", "Moldávia"], ["CYP", "Chipre"], ["GRL", "Groenlândia"], ["GIB", "Gibraltar"], ["BLR", "Belarus"],
  ["GEO", "Geórgia"], ["ARM", "Armênia"], ["AZE", "Azerbaijão"], ["PSE", "Palestina"], ["LBN", "Líbano"], ["SYR", "Síria"],
  ["JOR", "Jordânia"], ["IRQ", "Iraque"], ["ARE", "Emirados Árabes"], ["QAT", "Catar"], ["BHR", "Bahrein"], ["KWT", "Kuwait"],
  ["OMN", "Omã"], ["YEM", "Iêmen"], ["EGY", "Egito"], ["DJI", "Djibuti"], ["ERI", "Eritreia"], ["AFG", "Afeganistão"],
  ["BGD", "Bangladesh"], ["LKA", "Sri Lanka"], ["IOT", "Diego Garcia (território britânico)"], ["MUS", "Maurício"], ["PHL", "Filipinas"],
  ["VNM", "Vietnã"], ["MYS", "Malásia"], ["SGP", "Singapura"], ["IDN", "Indonésia"], ["THA", "Tailândia"], ["KHM", "Camboja"],
  ["MMR", "Mianmar"], ["NZL", "Nova Zelândia"], ["KAZ", "Cazaquistão"], ["KGZ", "Quirguistão"], ["TJK", "Tadjiquistão"], ["LBY", "Líbia"],
  ["SOM", "Somália"], ["SDN", "Sudão"], ["COD", "RD Congo"], ["RWA", "Ruanda"], ["MLI", "Mali"], ["BFA", "Burkina Faso"], ["NER", "Níger"],
  ["VEN", "Venezuela"], ["ARG", "Argentina"], ["FLK", "Malvinas/Falklands"], ["HND", "Honduras"], ["SHN", "Ascensão (britânica)"],
  ["GUF", "Guiana Francesa"], ["NCL", "Nova Caledônia"], ["ZAF", "África do Sul"], ["MAR", "Marrocos"], ["PAN", "Panamá"], ["ESP", "Espanha"],
]);
