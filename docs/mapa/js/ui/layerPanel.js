// @ts-check
/** Painel esquerdo: busca, filtros rápidos e a árvore dos 6 grupos com as 39 camadas. */
import { GROUPS, LAYER_BY_ID, BASE_COLORS, BASE_LAYERS, BASE_TYPE_OF_LAYER } from "../config/layers.js";
import { PRIORITY_COUNTRIES } from "../config/theaters.js";
import { ICONS } from "../map/icons.js";
import { BASE_TYPE_LABEL } from "./describe.js";
import { $, esc, nf } from "./format.js";

/**
 * @typedef {{
 *   prefs: import("../../../../types/mapa").MapPrefs,
 *   counts: Record<string, number | null>,
 *   status: Record<string, "carregando" | "erro" | "vazio" | "ok" | undefined>,
 *   notes: Record<string, string | undefined>,
 *   alliances: import("../../../../types/mapa").Alliance[],
 *   lastTheater: string,
 * }} PanelState
 * @typedef {{
 *   toggleLayer(id: string, on: boolean): void,
 *   toggleGroup(id: string, on: boolean): void,
 *   setCountry(code: string): void,
 *   setRegionFilter(on: boolean): void,
 *   setAlliance(id: string | null): void,
 *   liveAircraft(): void,
 *   setRadarRanges(on: boolean): void,
 *   toggleExpanded(id: string): void,
 * }} PanelActions
 */

/** @param {string} id */
function swatch(id) {
  const d = LAYER_BY_ID[id];
  const icon = d.style.icon && ICONS[d.style.icon];
  return icon ? `<i class="sw sw-${icon.shape}" style="--c:${icon.fill}"></i>` : `<i class="sw sw-${d.geometry === "linha" ? "line" : "area"}" style="--c:${d.style.color}"></i>`;
}

/** @param {PanelState} s @param {string} id */
function layerRow(s, id) {
  const d = LAYER_BY_ID[id];
  const on = s.prefs.activeLayers.includes(/** @type {any} */ (id));
  const st = s.status[id], n = s.counts[id];
  const badge = st === "carregando" ? '<em class="cnt">…</em>' : st === "erro" ? '<em class="cnt err" title="Falha ao carregar">!</em>'
    : st === "vazio" ? `<em class="cnt soon" title="${esc(s.notes[id] || "")}">${esc((s.notes[id] || "").match(/Fase \d/)?.[0] || "0")}</em>` : n != null ? `<em class="cnt">${nf.format(n)}</em>` : "";
  let extra = "";
  if (on && id === "aliancas") {
    extra = `<div class="sub-ctl chips" role="group" aria-label="Aliança">${s.alliances.map((a) => `<button data-ally="${a.id}" style="--ac:${a.color}" aria-pressed="${s.prefs.alliance === a.id}" title="${esc(a.description)}">${esc(a.shortName)}</button>`).join("")}</div>`;
  }
  if (on && id === "aeronaves-militares") extra = '<div class="sub-ctl"><button class="btn sm" data-act="live">Atualizar ao vivo</button></div>';
  if (on && id === "defesa-aerea") extra = `<label class="sub-ctl chk"><input type="checkbox" data-act="radar" ${s.prefs.showRadarRanges ? "checked" : ""}> Mostrar alcance dos radares</label>`;
  return `<li class="layer${on ? " on" : ""}"><label><input type="checkbox" data-layer="${id}" ${on ? "checked" : ""}>${swatch(id)}<span class="lt">${esc(d.label)}<small>${esc(d.hint)}</small></span>${badge}</label>${extra}</li>`;
}

/** @param {PanelState} s @param {PanelActions} a */
export function renderPanel(s, a) {
  const el = $("#panelBody");
  const p = s.prefs;
  const baseChips = BASE_LAYERS.map((lid) => {
    const t = BASE_TYPE_OF_LAYER[lid];
    const on = p.activeLayers.includes(/** @type {any} */ (lid));
    return `<button data-btype="${lid}" aria-pressed="${on}" style="--ac:${BASE_COLORS[t]}">${swatch(lid)}${esc(BASE_TYPE_LABEL[t])}</button>`;
  }).join("");
  const countryOpts = `<option value="">Todos os países</option>` + PRIORITY_COUNTRIES.map(([c, n]) => `<option value="${c}" ${p.countries[0] === c ? "selected" : ""}>${esc(n)}</option>`).join("");
  const groups = GROUPS.map((g) => {
    const act = g.layers.filter((l) => p.activeLayers.includes(/** @type {any} */ (l))).length;
    const open = p.expandedGroups.includes(g.id);
    return `<section class="grp${open ? " open" : ""}">
      <header><button class="grp-t" data-grp="${g.id}" aria-expanded="${open}"><span class="chev">▸</span>${esc(g.label)}</button>
        <span class="grp-n">${act}/${g.layers.length}</span>
        <input type="checkbox" data-grpall="${g.id}" aria-label="Ligar ou desligar o grupo inteiro" ${act === g.layers.length ? "checked" : ""}></header>
      ${open ? `<ul>${g.layers.map((l) => layerRow(s, l)).join("")}</ul>` : ""}
    </section>`;
  }).join("");
  el.innerHTML = `
    <div class="quick">
      <div class="qlabel">Tipos de base</div>
      <div class="chips btypes">${baseChips}</div>
      <div class="qrow">
        <select id="countrySel" aria-label="Filtrar por país">${countryOpts}</select>
        <label class="chk" title="Escolha um teatro nos botões do mapa"><input type="checkbox" id="regionChk" ${s.lastTheater === "global" && !p.theater ? "disabled" : ""} ${p.theater ? "checked" : ""}> Só o teatro atual</label>
      </div>
    </div>
    <div class="groups">${groups}</div>`;
  const ga = /** @type {HTMLInputElement[]} */ ([...el.querySelectorAll("input[data-grpall]")]);
  for (const g of ga) {
    const gid = g.dataset.grpall || "";
    const grp = GROUPS.find((x) => x.id === gid);
    const act = grp ? grp.layers.filter((l) => p.activeLayers.includes(/** @type {any} */ (l))).length : 0;
    g.indeterminate = act > 0 && grp != null && act < grp.layers.length;
  }
  el.onclick = (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    const grp = t.closest("[data-grp]"); if (grp) return a.toggleExpanded(grp.getAttribute("data-grp") || "");
    const bt = t.closest("[data-btype]");
    if (bt) return a.toggleLayer(bt.getAttribute("data-btype") || "", bt.getAttribute("aria-pressed") !== "true");
    const al = t.closest("[data-ally]"); if (al) return a.setAlliance(al.getAttribute("aria-pressed") === "true" ? null : al.getAttribute("data-ally"));
    if (t.closest('[data-act="live"]')) return a.liveAircraft();
  };
  el.onchange = (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (t.dataset.layer) return a.toggleLayer(t.dataset.layer, t.checked);
    if (t.dataset.grpall) return a.toggleGroup(t.dataset.grpall, t.checked);
    if (t.dataset.act === "radar") return a.setRadarRanges(t.checked);
    if (t.id === "countrySel") return a.setCountry(t.value);
    if (t.id === "regionChk") return a.setRegionFilter(t.checked);
  };
}
