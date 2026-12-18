// @ts-check
/**
 * Registro dos provedores de dados. Para ligar um feed novo (NOTAMs, TLE, ACLED, GFW…), crie um módulo
 * que implemente DataProvider (types/mapa.d.ts) e registre aqui. Os que precisam de chave rodam no
 * GitHub Actions e gravam um JSON; o navegador só lê esse JSON (a chave nunca vai para o site).
 */
import { staticFile } from "./staticFile.js";
import { adsb } from "./adsb.js";
import { ais } from "./ais.js";
import { radarNews } from "./radarNews.js";

/** @type {Record<string, any>} */
export const PROVIDERS = { "arquivo-estatico": staticFile, adsb, ais, "radar-noticias": radarNews };

/** Provedores planejados para a Fase 4, mostrados como "em breve" no painel de fontes. */
export const PLANNED = [
  { id: "celestrak", label: "CelesTrak (órbitas de satélites)", cost: "grátis, sem chave" },
  { id: "nga-msi", label: "NGA MSI (NAVWARNs)", cost: "grátis, sem chave" },
  { id: "faa-notam", label: "FAA NOTAM API", cost: "grátis, exige cadastro e chave" },
  { id: "acled", label: "ACLED (conflitos)", cost: "grátis não comercial, exige cadastro" },
  { id: "gfw", label: "Global Fishing Watch (navios fantasma)", cost: "grátis não comercial, exige token" },
];
