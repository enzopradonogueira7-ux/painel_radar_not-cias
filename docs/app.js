"use strict";

const TOPICS = { financas: "Finanças", economia: "Economia", politica: "Política", geopolitica: "Geopolítica",
                 tecnologia: "Tecnologia", ciencia: "Ciência" };
const REGIONS = { BR: "🇧🇷 Brasil", US: "🇺🇸 EUA", EU: "🇪🇺 UE", EUROPE: "Europa", CN: "🇨🇳 China",
                  RU: "🇷🇺 Rússia", JP: "🇯🇵 Japão" };
const DEFAULTS = {
  regionWeights: { BR: 1.0, US: 0.85, EU: 0.7, EUROPE: 0.45, CN: 0.45, RU: 0.45, JP: 0.45 },
  otherRegionWeight: 0.2,
  topics: Object.keys(TOPICS),
  boost: "",
  mute: "",
  hiddenSources: [],
};
const PAGE = 40;
const $ = (s) => document.querySelector(s);

let prefs = loadPrefs();
let data = { items: [] };
let view = "foryou";
let filterTopic = null, filterRegion = null, query = "", shown = PAGE;

function loadPrefs() {
  try { return { ...structuredClone(DEFAULTS), ...JSON.parse(localStorage.getItem("prefs") || "{}") }; }
  catch { return structuredClone(DEFAULTS); }
}
function savePrefs() { localStorage.setItem("prefs", JSON.stringify(prefs)); }

const fold = (s) => (s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const words = (s) => s.split(",").map((w) => fold(w.trim())).filter(Boolean);
const sourceKey = (it) => (it.via === "gdelt" ? "GDELT (outros sites)" : it.source);
const text = (it) => fold([it.title, it.titleEn, it.summary].join(" "));

function ageHours(it) { return (Date.now() - Date.parse(it.date)) / 36e5; }
function timeAgo(it) {
  const h = ageHours(it);
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} d`;
}

// Nota de relevância: região × tema × palavras-chave × repercussão × recência.
function score(it, clusterSize) {
  const rw = it.regions.length
    ? Math.max(...it.regions.map((r) => prefs.regionWeights[r] ?? prefs.otherRegionWeight))
    : prefs.otherRegionWeight;
  const tw = it.topics.some((t) => prefs.topics.includes(t)) ? 1 : 0.3;
  const boosts = words(prefs.boost).filter((w) => text(it).includes(w)).length;
  const reach = 1 + Math.log2(clusterSize);
  const fresh = Math.exp(-ageHours(it) / 14);
  return rw * tw * (1 + 0.6 * boosts) * reach * fresh;
}

function visible(it) {
  if (prefs.hiddenSources.includes(sourceKey(it))) return false;
  const t = text(it);
  if (words(prefs.mute).some((w) => t.includes(w))) return false;
  if (filterTopic && !it.topics.includes(filterTopic)) return false;
  if (filterRegion && !it.regions.includes(filterRegion)) return false;
  if (query && !t.includes(fold(query))) return false;
  return true;
}

// Agrupa por história; a matéria principal é a de veículo com maior peso de região, depois a mais recente.
function buildGroups() {
  const items = data.items.filter(visible);
  const groups = new Map();
  for (const it of items) {
    const g = groups.get(it.cluster) || [];
    g.push(it);
    groups.set(it.cluster, g);
  }
  const list = [...groups.values()].map((g) => {
    g.sort((a, b) => (b.via === "rss") - (a.via === "rss") || Date.parse(b.date) - Date.parse(a.date));
    const lead = g[0];
    const best = Math.max(...g.map((it) => score(it, g.length)));
    const newest = Math.max(...g.map((it) => Date.parse(it.date)));
    return { lead, rest: g.slice(1), score: best, newest };
  });
  list.sort(view === "foryou" ? (a, b) => b.score - a.score : (a, b) => b.newest - a.newest);
  return list;
}

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k);
  return n;
}

function card({ lead, rest }) {
  const translated = lead.titleEn && lead.titleEn !== lead.title;
  const link = (it, label) => el("a", { href: it.url, target: "_blank", rel: "noopener" }, label);
  return el("li", { class: "card" },
    el("a", { class: "title", href: lead.url, target: "_blank", rel: "noopener" }, translated ? lead.titleEn : lead.title),
    translated ? el("div", { class: "orig" }, `Original (${lead.lang}): ${lead.title}`) : null,
    lead.summary ? el("p", { class: "summary" }, lead.summary) : null,
    el("div", { class: "meta" },
      el("span", { class: "src" }, lead.source),
      el("span", {}, timeAgo(lead)),
      ...lead.regions.filter((r) => REGIONS[r]).slice(0, 3).map((r) => el("span", { class: "tag" }, REGIONS[r])),
      ...lead.topics.filter((t) => TOPICS[t]).slice(0, 3).map((t) => el("span", { class: "tag" }, TOPICS[t]))),
    rest.length ? el("details", { class: "also" },
      el("summary", {}, `+${rest.length} ${rest.length > 1 ? "veículos" : "veículo"} sobre esta história`),
      el("ul", {}, rest.map((it) => el("li", {}, link(it, it.titleEn || it.title), ` · ${it.source}, ${timeAgo(it)}`))))
      : null);
}

function render() {
  const groups = buildGroups();
  const feed = $("#feed");
  feed.replaceChildren(...groups.slice(0, shown).map(card));
  $("#more").hidden = groups.length <= shown;
  const gen = data.generated ? new Date(data.generated).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
  $("#status").textContent = `${groups.length} histórias · atualizado em ${gen}` +
    (data.errors?.length ? ` · ${data.errors.length} fontes fora do ar` : "");
}

function chips(container, entries, get, set) {
  container.replaceChildren(...Object.entries(entries).map(([k, label]) =>
    el("button", { "aria-pressed": String(get() === k), onclick: () => { set(get() === k ? null : k); shown = PAGE; renderChips(); render(); } }, label)));
}
function renderChips() {
  chips($("#topicChips"), TOPICS, () => filterTopic, (v) => (filterTopic = v));
  chips($("#regionChips"), REGIONS, () => filterRegion, (v) => (filterRegion = v));
}

function openSettings() {
  $("#regionWeights").replaceChildren(...Object.entries(REGIONS).flatMap(([k, label]) => {
    const out = el("output", {}, String(prefs.regionWeights[k]));
    const input = el("input", { type: "range", min: "0", max: "1", step: "0.05", value: String(prefs.regionWeights[k]),
      "data-region": k, oninput: (e) => (out.textContent = e.target.value) });
    return [el("label", {}, label), input, out];
  }));
  $("#topicToggles").replaceChildren(...Object.entries(TOPICS).map(([k, label]) =>
    el("label", {}, Object.assign(el("input", { type: "checkbox", "data-topic": k }), { checked: prefs.topics.includes(k) }), " ", label)));
  const sources = [...new Set(data.items.map(sourceKey))].sort();
  $("#sourceToggles").replaceChildren(...sources.map((s) =>
    el("label", {}, Object.assign(el("input", { type: "checkbox", "data-source": s }), { checked: !prefs.hiddenSources.includes(s) }), " ", s)));
  $("#boost").value = prefs.boost;
  $("#mute").value = prefs.mute;
  $("#settings").showModal();
}

$("#settings").addEventListener("close", () => {
  const rv = $("#settings").returnValue;
  if (rv === "reset") prefs = structuredClone(DEFAULTS);
  else if (rv === "ok") {
    document.querySelectorAll("[data-region]").forEach((i) => (prefs.regionWeights[i.dataset.region] = +i.value));
    prefs.topics = [...document.querySelectorAll("[data-topic]:checked")].map((i) => i.dataset.topic);
    prefs.hiddenSources = [...document.querySelectorAll("[data-source]")].filter((i) => !i.checked).map((i) => i.dataset.source);
    prefs.boost = $("#boost").value;
    prefs.mute = $("#mute").value;
  } else return;
  savePrefs();
  render();
});

async function load() {
  try {
    const r = await fetch(`data/feed.json?t=${Date.now()}`, { cache: "no-store" });
    data = await r.json();
  } catch (e) {
    if (!data.items.length) $("#status").textContent = "Sem conexão e sem cópia salva do feed.";
    return;
  }
  render();
}

document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
  view = b.dataset.view; shown = PAGE;
  document.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
  render();
}));
$("#openSettings").addEventListener("click", openSettings);
$("#more").addEventListener("click", () => { shown += PAGE; render(); });
let t;
$("#search").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { query = e.target.value.trim(); shown = PAGE; render(); }, 200); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
setInterval(load, 10 * 60 * 1000);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
renderChips();
load();
