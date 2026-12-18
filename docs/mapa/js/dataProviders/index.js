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
import { collected } from "./collected.js";

/** @type {Record<string, any>} */
export const PROVIDERS = {
  "arquivo-estatico": staticFile, adsb, ais, "radar-noticias": radarNews,
  celestrak: collected("celestrak", "CelesTrak (órbitas de satélites)", { free: true, note: "Grátis, sem chave. Pago: Space-Track/LeoLabs têm catálogo mais completo e alertas." }),
  "nga-msi": collected("nga-msi", "NGA MSI (NAVWARNs e ataques a navios)", { free: true, note: "Grátis, sem chave." }),
  "faa-notam": collected("faa-notam", "FAA NOTAM API", { free: true, note: "Grátis, exige cadastro em api.faa.gov." }),
  acled: collected("acled", "ACLED (eventos de conflito)", { free: true, note: "Grátis para uso não comercial, exige cadastro; licença corporativa é paga." }),
  gfw: collected("gfw", "Global Fishing Watch (AIS desligado)", { free: true, note: "Grátis para uso não comercial, exige token. Pago: Windward, Kpler, Spire." }),
};

/** Provedores ainda não implementados (nenhum depois da Fase 4). */
export const PLANNED = [];
