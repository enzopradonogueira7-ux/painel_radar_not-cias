// @ts-check
/** Provedor dos arquivos JSON do próprio repositório (camadas curadas). */

/**
 * @param {string} url
 * @param {RequestInit} [init]
 */
export async function getJSON(url, init) {
  const r = await fetch(url, { cache: "no-cache", ...init });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

/** @type {import("../../../../types/mapa").DataProvider<any> & { fetchUrl(url: string, opts?: any): Promise<any> }} */
export const staticFile = {
  id: "arquivo-estatico",
  label: "Arquivo do repositório",
  async fetch() { throw new Error("use fetchUrl"); },
  async fetchUrl(url, opts) { return getJSON(url, { signal: opts?.signal }); },
  async status() { return { id: "arquivo-estatico", state: "ok", cost: { free: true, note: "Dados curados no próprio site." } }; },
};
