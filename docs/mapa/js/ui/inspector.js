// @ts-check
/** Painel direito (no celular, gaveta de baixo): ficha detalhada do item clicado. */
import { $, esc, ago, sparkline } from "./format.js";
import { newsFor } from "../dataProviders/radarNews.js";

/** @typedef {import("../../../../types/mapa").InspectorPayload} InspectorPayload */

let onClose = () => {};
/** @param {() => void} fn */
export function onInspectorClose(fn) { onClose = fn; }

/** @param {InspectorPayload} p @param {{ history?: any[] }} [extra] */
export function showInspector(p, extra = {}) {
  const el = $("#inspector");
  const badges = p.badges.map((b) => `<span class="badge" style="--bc:${b.color}">${esc(b.text)}</span>`).join("");
  const facts = p.facts.map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd>`).join("");
  const sections = p.sections.map((s) => `<h3>${esc(s.title)}</h3><ul class="assets">${s.items.map((i) => `<li><b>${esc(i.primary)}</b>${i.secondary ? `<small>${esc(i.secondary)}</small>` : ""}</li>`).join("")}</ul>`).join("");
  const hist = extra.history?.length ? `<h3>Navios, últimos 7 dias</h3>${sparkline(extra.history.map((x) => [x[0], x[1]]), "#4ea8ff")}<h3>Petroleiros, últimos 7 dias</h3>${sparkline(extra.history.map((x) => [x[0], x[2]]), "#a0785a")}` : "";
  const sources = p.sources.length ? `<h3>Fontes</h3><ul class="src">${p.sources.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}${s.checked ? ` <small>(${esc(s.checked)})</small>` : ""}</li>`).join("")}</ul>` : "";
  const links = p.links?.length ? `<div class="btnrow">${p.links.map((l) => `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}</div>` : "";
  el.innerHTML = `
    <div class="sheet-head"><div><h2>${esc(p.title)}</h2>${p.subtitle ? `<p class="sub">${esc(p.subtitle)}</p>` : ""}</div>
      <button class="icon-btn" id="inspClose" aria-label="Fechar ficha">✕</button></div>
    <div class="sheet-body">
      <div class="badges">${badges}</div>
      ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ""}
      ${p.relevance ? `<p class="relevance">${esc(p.relevance)}</p>` : ""}
      ${facts ? `<dl class="facts">${facts}</dl>` : ""}
      ${sections}${hist}${links}
      <div id="inspNews"></div>
      ${sources}
    </div>`;
  el.hidden = false;
  el.scrollTop = 0;
  document.body.classList.add("insp-open");
  $("#inspClose").onclick = closeInspector;
  if (p.newsKeywords?.length) {
    newsFor(p.newsKeywords).then((list) => {
      const box = document.getElementById("inspNews");
      if (!box || !list.length) return;
      box.innerHTML = `<h3>No Radar (48 h)</h3><ul class="news">${list.slice(0, 6).map((it) => `<li><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a><small>${esc(it.source)} · ${ago(it.date)}</small></li>`).join("")}</ul>`;
    });
  }
}

export function closeInspector() {
  const el = $("#inspector");
  if (el.hidden) return;
  el.hidden = true;
  document.body.classList.remove("insp-open");
  onClose();
}
