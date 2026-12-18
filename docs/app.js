"use strict";
/* Radar de Notícias: app web sem build. Lê data/feed.json (gerado pelo robô a cada 15 min),
   data/markets.json (cotações) e events.json (agenda). Preferências ficam no aparelho (localStorage). */

// ------------------------------------------------------------------ constantes
const TOPICS = { financas: "Finanças", economia: "Economia", politica: "Política", geopolitica: "Geopolítica",
                 tecnologia: "Tecnologia", ciencia: "Ciência" };
const REGIONS = { BR: "Brasil", US: "EUA", EU: "União Europeia", EUROPE: "Europa", CN: "China", RU: "Rússia", JP: "Japão" };
const FLAGS = { BR: "🇧🇷", US: "🇺🇸", EU: "🇪🇺", EUROPE: "🌍", CN: "🇨🇳", RU: "🇷🇺", JP: "🇯🇵" };
const MODES = {
  custom: { label: "Meu feed", icon: "★" },
  market: { label: "Mercado de manhã", icon: "☀", topics: ["financas", "economia"], weights: { BR: 1, US: 0.95, EU: 0.7 } },
  geo: { label: "Geopolítica", icon: "🌐", topics: ["geopolitica", "politica"], weights: { CN: 0.8, RU: 0.8, EUROPE: 0.7, JP: 0.6 } },
  tech: { label: "Tecnologia e ciência", icon: "⚛", topics: ["tecnologia", "ciencia"] },
  weekend: { label: "Fim de semana", icon: "☕", decay: 36 },
};
const DEFAULTS = {
  regionWeights: { BR: 1.0, US: 0.85, EU: 0.7, EUROPE: 0.45, CN: 0.45, RU: 0.45, JP: 0.45 },
  otherRegionWeight: 0.2,
  topics: Object.keys(TOPICS),
  boost: "", mute: "",
  mutedSources: {},      // nome -> 0 (sempre) ou data em ms até quando fica silenciado
  hiddenClusters: {},    // id da história -> data em ms
  follows: [],
  learn: { sources: {}, topics: {} },
  sourceWeights: {},     // site -> -0.5 (menos) .. +0.5 (mais)
  mode: "custom", theme: "auto", fontScale: 1, density: "comfy",
  onboarded: false,
};
const PAGE = 40;
const DAY = 864e5;
const STOP = new Set(("a o e de da do das dos em no na nos nas um uma para por com que se ao à é sobre após diz the of and to in on for at by with from as is are was be after over its it this that how why what new says say said will has have more than into amid about who his her their our your not but can could may would out up us mais como seu sua seus suas pelo pela entre sem ser são foi está pode novo nova").split(" "));

// ------------------------------------------------------------------ estado
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
    // mudança feita por você (não na abertura do app nem vinda da sincronização): marca a hora e agenda o envio
    if (SYNC_KEYS.includes(k) && appReady && !syncing) {
      if (k === "prefs") localStorage.setItem("prefsMod", Date.now());
      scheduleSync();
    }
  },
};
const SYNC_KEYS = ["saved", "folders", "prefs"];
let appReady = false, syncing = false;
let prefs = loadPrefs();
let saved = store.get("saved", []);          // [{item, group:[...], folder, note, savedAt}]
let folders = store.get("folders", []);
let readIds = new Set(store.get("read", []));
const prevVisit = store.get("lastVisit", 0);
let data = { items: [] }, markets = null, events = [];
let view = "home", follow = null, filterTopic = null, filterRegion = null, filterCountry = null;
let shown = PAGE, savedFolder = null, renderedIds = new Set();
const $ = (s) => document.querySelector(s);

function loadPrefs() {
  const p = { ...structuredClone(DEFAULTS), ...store.get("prefs", {}) };
  if (Array.isArray(p.hiddenSources)) { // versão anterior
    p.hiddenSources.forEach((s) => (p.mutedSources[s] = 0));
    delete p.hiddenSources;
  }
  p.learn = { sources: {}, topics: {}, ...(p.learn || {}) };
  p.sourceWeights = p.sourceWeights || {};
  return p;
}
const savePrefs = () => store.set("prefs", prefs);

// ------------------------------------------------------------------ utilidades
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (/^https:\/\//i.test(u || "") ? u : null);
const fold = (s) => (s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const words = (s) => s.split(",").map((w) => fold(w.trim())).filter(Boolean);
const textOf = (it) => it._t ?? (it._t = fold([it.title, it.titleEn, it.summary].join(" ")));
const sourceKey = (it) => it._src ?? (it._src = it.via === "gdelt" ? "Outros sites (GDELT)" : it.source.split(" - ")[0]);
// veículo (Folha - Mercado e Folha - Poder contam como um só); no GDELT, o domínio
const outletOf = (it) => it._out ?? (it._out = it.via === "gdelt" ? (hostOf(it.url) || it.source) : it.source.split(" - ")[0]);
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } }
// veículo brasileiro: fonte marcada como BR, em português, ou domínio .br
const isBrazilian = (it) => it._br ?? (it._br = it.srcRegion === "BR" || it.lang === "pt" || /\.br$/.test(hostOf(it.url)));
const msOf = (it) => it._ms ?? (it._ms = Date.parse(it.date));
const ageH = (it) => (Date.now() - msOf(it)) / 36e5;
function timeAgo(d) {
  const h = (Date.now() - Date.parse(d)) / 36e5;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} d`;
}
const hhmm = (d) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const titleOf = (it) => (it.titleEn && it.titleEn !== it.title ? it.titleEn : it.title);
const RX = new Map();
function hasTerm(t, term) {
  let r = RX.get(term);
  if (!r) RX.set(term, (r = new RegExp(`(^|[^a-z0-9])${fold(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`)));
  return r.test(t);
}

function toast(msg, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Desfazer</button>' : ""}`;
  t.hidden = false;
  if (undo) t.querySelector("button").onclick = () => { undo(); t.hidden = true; };
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 5000);
}

// ------------------------------------------------------------------ ranking
function activeTopics() { return MODES[prefs.mode]?.topics || prefs.topics; }
function regionWeight(r) {
  const m = MODES[prefs.mode]?.weights || {};
  return Math.max(prefs.regionWeights[r] ?? prefs.otherRegionWeight, m[r] ?? 0);
}
function score(it, size) {
  const rw = it.regions.length ? Math.max(...it.regions.map(regionWeight)) : prefs.otherRegionWeight;
  const tw = it.topics.some((t) => activeTopics().includes(t)) ? 1 : 0.3;
  const t = textOf(it);
  const boosts = words(prefs.boost).filter((w) => hasTerm(t, w)).length + prefs.follows.filter((f) => hasTerm(t, f)).length;
  const learned = 1 + (prefs.sourceWeights[sourceKey(it)] || 0) + (prefs.learn.sources[sourceKey(it)] || 0) + it.topics.reduce((a, k) => a + (prefs.learn.topics[k] || 0), 0) / 2;
  const reach = 1 + Math.log2(size);
  const fresh = Math.exp(-ageH(it) / (MODES[prefs.mode]?.decay || 14));
  return rw * tw * (1 + 0.6 * boosts) * Math.max(0.2, learned) * reach * fresh;
}

function isMuted(it) {
  const m = prefs.mutedSources[sourceKey(it)];
  return m === 0 || (m && m > Date.now());
}

// filtros da busca avançada: "frase exata" e palavras soltas (todas precisam aparecer)
function parseQuery(q) {
  const phrases = [...q.matchAll(/"([^"]+)"/g)].map((m) => fold(m[1]));
  const rest = q.replace(/"[^"]*"/g, " ").split(/\s+/).map(fold).filter(Boolean);
  return { phrases, rest, all: [...phrases, ...rest] };
}
function searchActive() { return !$("#searchPanel").hidden && ($("#q").value.trim() || $("#qPeriod").value || $("#qSource").value || $("#qLang").value); }
function matchesSearch(it) {
  const q = parseQuery($("#q").value.trim()), t = textOf(it);
  if (!q.phrases.every((p) => t.includes(p)) || !q.rest.every((w) => t.includes(w))) return false;
  const p = +$("#qPeriod").value; if (p && ageH(it) > p) return false;
  const s = $("#qSource").value; if (s && sourceKey(it) !== s) return false;
  const l = $("#qLang").value; if (l && (l === "other" ? ["pt", "en"].includes(it.lang) : it.lang !== l)) return false;
  return true;
}

function visible(it) {
  if (isMuted(it)) return false;
  const h = prefs.hiddenClusters[it.cluster]; if (h && h > Date.now()) return false;
  const t = textOf(it);
  if (words(prefs.mute).some((w) => hasTerm(t, w))) return false;
  if (filterTopic && !it.topics.includes(filterTopic)) return false;
  if (filterRegion && !it.regions.includes(filterRegion)) return false;
  if (filterCountry && !(it.countries || []).includes(filterCountry.id)) return false;
  if (follow && !hasTerm(t, follow)) return false;
  if (searchActive() && !matchesSearch(it)) return false;
  return true;
}

// agrupa por história; a principal é de RSS, com foto se der, depois a mais recente
function groups(items = data.items.filter(visible)) {
  const map = new Map();
  for (const it of items) (map.get(it.cluster) || map.set(it.cluster, []).get(it.cluster)).push(it);
  return [...map.values()].map((g) => {
    g.sort((a, b) => (b.via === "rss") - (a.via === "rss") || !!b.image - !!a.image || msOf(b) - msOf(a));
    const srcs = new Set(g.map(outletOf));
    return { id: g[0].cluster, lead: g[0], items: g, size: srcs.size, score: Math.max(...g.map((i) => score(i, srcs.size))),
             newest: Math.max(...g.map(msOf)), regions: new Set(g.flatMap((i) => i.regions)),
             brSrc: new Set(g.filter(isBrazilian).map(outletOf)).size };
  });
}
const byScore = (a, b) => b.score - a.score;
const byTime = (a, b) => b.newest - a.newest;

// ------------------------------------------------------------------ cartões
function toneBar(v) {
  const pct = Math.round(((v || 0) + 1) * 50);
  const color = v > 0.2 ? "var(--green)" : v < -0.2 ? "var(--red)" : "var(--mut)";
  return `<span class="tone" title="Tom estimado: ${v > 0.2 ? "positivo" : v < -0.2 ? "negativo" : "neutro"}"><i style="left:calc(${pct}% - 5px);background:${color}"></i></span>`;
}
function highlight(s) {
  const terms = searchActive() ? parseQuery($("#q").value.trim()).all : [];
  let out = esc(s);
  for (const t of terms) {
    if (t.length < 2) continue;
    const src = fold(s); const idx = []; let i = src.indexOf(t);
    while (i !== -1 && idx.length < 5) { idx.push(i); i = src.indexOf(t, i + t.length); }
    if (!idx.length) continue;
    let r = "", last = 0;
    for (const j of idx) { r += esc(s.slice(last, j)) + "<mark>" + esc(s.slice(j, j + t.length)) + "</mark>"; last = j + t.length; }
    out = r + esc(s.slice(last));
    break; // destaca o primeiro termo encontrado
  }
  return out;
}
const cid = (id) => String(id).replace(/^(w|br):/, ""); // ids do Top 10 levam prefixo
const isSaved = (id) => saved.some((s) => s.group[0].cluster === cid(id));
const isNew = (g) => prevVisit && g.newest > prevVisit;

function card(g, opts = {}) {
  const it = g.lead, img = safeUrl(it.image), tr = it.titleEn && it.titleEn !== it.title;
  const regs = it.regions.filter((r) => REGIONS[r]).slice(0, 2).map((r) => `<span class="tag">${FLAGS[r]} ${REGIONS[r]}</span>`).join("");
  const tops = it.topics.filter((t) => TOPICS[t]).slice(0, 2).map((t) => `<span class="tag">${TOPICS[t]}</span>`).join("");
  return `<article class="card ${readIds.has(g.id) ? "read" : ""} ${img ? "has-thumb" : ""}" data-g="${esc(g.id)}">
    <h3><a href="${esc(safeUrl(it.url) || "#")}" target="_blank" rel="noopener">${highlight(titleOf(it))}</a></h3>
    ${tr ? `<div class="orig">Original (${esc(it.lang)}): ${esc(it.title)}</div>` : ""}
    ${it.summary ? `<p class="sum">${highlight(it.summary)}</p>` : ""}
    ${img ? `<img class="thumb" src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
    <div class="meta">${isNew(g) && !opts.noNew ? '<span class="badge">Nova</span>' : ""}<span class="src">${esc(it.source)}</span><span>${timeAgo(it.date)}</span>${regs}${tops}${toneBar(it.tone)}${g.size > 1 ? `<span class="more">+${g.size - 1} ${g.size > 2 ? "veículos" : "veículo"}</span>` : ""}</div>
    ${opts.note ? `<div class="note">${esc(opts.note)}</div>` : ""}
    <div class="acts"><button type="button" data-act="save" aria-pressed="${isSaved(g.id)}" aria-label="Salvar" title="Salvar">${isSaved(g.id) ? "★" : "☆"}</button><button type="button" data-act="menu" aria-label="Mais opções" title="Mais opções">⋯</button></div>
  </article>`;
}

// ------------------------------------------------------------------ telas
let current = []; // grupos desenhados, para o player e a prévia
const byId = new Map();
function register(list) { list.forEach((g) => byId.set(g.id, g)); return list; }

function statusLine(list) {
  const n = list.length, gen = data.generated ? hhmm(data.generated) : "—";
  const fresh = prevVisit ? list.filter((g) => g.newest > prevVisit).length : 0;
  const chips = [filterCountry && `País: ${filterCountry.name}`, follow && `Seguindo: ${follow}`, searchActive() && "Busca ativa"].filter(Boolean);
  return `<div class="status"><span><b>${n}</b> histórias</span><span>atualizado ${gen}</span>${fresh ? `<span><b>${fresh}</b> novas desde sua última visita</span>` : ""}${chips.map((c) => `<span class="tag">${esc(c)} <button type="button" data-clear="1" aria-label="Limpar filtro" style="border:0;background:none">✕</button></span>`).join("")}${data.errors?.length ? `<span>${data.errors.length} fontes fora do ar agora</span>` : ""}</div>`;
}

function listWithDivider(list) {
  let out = "", divided = false;
  for (const g of list) {
    if (view === "latest" && prevVisit && !divided && g.newest <= prevVisit && out) {
      out += '<div class="divider">Você parou aqui</div>'; divided = true;
    }
    out += card(g);
  }
  return out;
}

function hero(list) {
  const picks = list.slice(0, 15).sort((a, b) => !!safeUrl(b.lead.image) - !!safeUrl(a.lead.image) || b.score - a.score).slice(0, 5);
  if (!picks.length) return { html: "", ids: new Set() };
  const html = `<section class="hero" aria-label="Destaques do momento">
    <div class="rail" id="rail">${picks.map((g, i) => {
      const img = safeUrl(g.lead.image);
      return `<div class="slide" data-g="${esc(g.id)}" data-i="${i}">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : ""}
      <div class="shade"><div class="kicker">DESTAQUE ${i + 1} DE ${picks.length}${g.size > 1 ? ` · ${g.size} veículos` : ""}</div>
      <h3>${esc(titleOf(g.lead))}</h3><div class="meta"><span class="src">${esc(g.lead.source)}</span><span>${timeAgo(g.lead.date)}</span></div></div></div>`;
    }).join("")}</div>
    <div class="nav"><button type="button" id="hPrev" aria-label="Destaque anterior">‹</button><div class="dots">${picks.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div><button type="button" id="hNext" aria-label="Próximo destaque">›</button></div></section>`;
  return { html, ids: new Set(picks.map((g) => g.id)) };
}
function wireHero() {
  const rail = $("#rail"); if (!rail) return;
  const slides = [...rail.children], dots = [...document.querySelectorAll(".hero .dots i")];
  const at = () => Math.round(rail.scrollLeft / (slides[0].offsetWidth + 12));
  const go = (d) => slides[Math.max(0, Math.min(slides.length - 1, at() + d))].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  $("#hPrev").onclick = () => go(-1); $("#hNext").onclick = () => go(1);
  rail.addEventListener("scroll", () => dots.forEach((d, i) => d.classList.toggle("on", i === at())), { passive: true });
  rail.tabIndex = 0;
  rail.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); });
}

function render() {
  byId.clear();
  const main = $("#view");
  document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === view && !follow)));
  renderFollows();
  $("#ticker").hidden = view === "home" || !markets?.quotes?.length;
  if (view === "saved" && !follow && !searchActive()) return renderSaved(main);
  if (view === "panorama" && !follow && !searchActive()) return renderPanorama(main);
  const all = register(groups());
  if (view === "home" && !follow && !searchActive() && !filterCountry) return renderHome(main, all);
  if (view === "sections" && !follow && !searchActive()) return renderSections(main, all);
  if (view === "regions" && !follow && !searchActive()) return renderRegions(main, all);

  const list = all.sort(view === "latest" || follow || searchActive() ? byTime : byScore);
  let html = statusLine(list), rest = list;
  if (view === "foryou" && !follow && !searchActive() && !filterCountry) {
    const h = hero(list); html += h.html; rest = list.filter((g) => !h.ids.has(g.id));
  }
  current = list;
  html += `<div class="feed">${listWithDivider(rest.slice(0, shown))}</div>`;
  if (rest.length > shown) html += '<p style="text-align:center"><button type="button" class="btn" id="moreBtn">Mostrar mais</button></p>';
  if (!list.length) html += '<p class="empty">Nada por aqui com esses filtros.</p>';
  main.innerHTML = html;
  renderedIds = new Set(list.map((g) => g.id));
  wireHero();
  $("#moreBtn")?.addEventListener("click", () => { shown += PAGE; render(); });
}

function renderSections(main, all) {
  const used = new Set(); let html = statusLine(all);
  const order = Object.keys(TOPICS).sort((a, b) => activeTopics().includes(b) - activeTopics().includes(a));
  current = [];
  for (const t of order) {
    const list = all.filter((g) => g.lead.topics.includes(t) && !used.has(g.id)).sort(byScore).slice(0, 4);
    if (!list.length) continue;
    list.forEach((g) => used.add(g.id)); current.push(...list);
    const [lead, ...others] = list, img = safeUrl(lead.lead.image);
    html += `<h2 class="sec">${TOPICS[t]}</h2><div class="section">
      <div class="lead" data-g="${esc(lead.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
        <div class="in"><h3>${esc(titleOf(lead.lead))}</h3>${lead.lead.summary ? `<p class="hint">${esc(lead.lead.summary)}</p>` : ""}
        <div class="meta" style="padding:0"><span class="src">${esc(lead.lead.source)}</span><span>${timeAgo(lead.lead.date)}</span>${lead.size > 1 ? `<span class="more">+${lead.size - 1} veículos</span>` : ""}</div></div></div>
      ${others.map((g) => card(g)).join("")}</div>`;
  }
  main.innerHTML = html;
}

function renderRegions(main, all) {
  current = [];
  main.innerHTML = statusLine(all) + `<div class="cols">${Object.keys(REGIONS).map((r) => {
    const list = all.filter((g) => g.lead.regions.includes(r)).sort(byScore).slice(0, 8);
    current.push(...list);
    return `<section class="col"><h2>${FLAGS[r]} ${REGIONS[r]}</h2><div class="feed">${list.map((g) => card(g)).join("") || '<p class="empty">Sem histórias agora.</p>'}</div></section>`;
  }).join("")}</div>`;
}

function renderSaved(main) {
  const list = saved.filter((s) => !savedFolder || s.folder === savedFolder).sort((a, b) => b.savedAt - a.savedAt);
  const gs = list.map((s) => ({ id: s.group[0].cluster, lead: s.group[0], items: s.group, size: new Set(s.group.map((i) => i.source)).size, score: 0, newest: Date.parse(s.group[0].date), note: s.note }));
  register(gs); current = gs;
  main.innerHTML = `<h2 class="sec">Salvas <small>${saved.length} matérias, disponíveis sem internet</small></h2>
    <div class="folders"><button type="button" data-folder="" aria-pressed="${!savedFolder}">Todas</button>${folders.map((f) => `<button type="button" data-folder="${esc(f)}" aria-pressed="${savedFolder === f}">📁 ${esc(f)} (${saved.filter((s) => s.folder === f).length})</button>`).join("")}<button type="button" id="newFolder">+ Nova pasta</button></div>
    <div class="feed">${gs.map((g) => card(g, { note: g.note, noNew: true })).join("") || '<p class="empty">Toque na ☆ de uma matéria para guardá-la aqui.</p>'}</div>`;
  main.querySelectorAll("[data-folder]").forEach((b) => (b.onclick = () => { savedFolder = b.dataset.folder || null; render(); }));
  $("#newFolder").onclick = () => {
    const box = document.createElement("div");
    box.className = "row"; box.innerHTML = '<input id="nf" type="text" placeholder="Nome da pasta" style="padding:8px;border-radius:10px;border:1px solid var(--line);font-size:16px"><button type="button" class="btn" id="nfOk">Criar</button>';
    $("#newFolder").replaceWith(box); $("#nf").focus();
    $("#nfOk").onclick = () => { const n = $("#nf").value.trim(); if (n && !folders.includes(n)) { folders.push(n); store.set("folders", folders); } render(); };
  };
}

// ------------------------------------------------------------------ tela inicial
// "Mais vistas": não existe dado público de audiência, então usamos a repercussão — quantos veículos
// diferentes publicaram a mesma história nas últimas 24 h, com bônus quando ela aparece em várias regiões.
function reach(g) {
  const h = (Date.now() - g.newest) / 36e5;
  return g.size * (1 + 0.25 * Math.max(0, g.regions.size - 1)) * Math.exp(-h / 18);
}
function top10(list, tag = "") {
  return `<ol class="top10">${list.map((g, i) => {
    const img = safeUrl(g.lead.image);
    if (i === 0) // destaque: foto grande com o título por cima
      return `<li data-g="${esc(tag + g.id)}" class="feat ${img ? "" : "noimg"}">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : ""}<div><b>${esc(titleOf(g.lead))}</b><small>${g.size > 1 ? `${g.size} veículos · ` : ""}${esc(g.lead.source)} · ${timeAgo(g.lead.date)}</small></div></li>`;
    return `<li data-g="${esc(tag + g.id)}" class="${img ? "" : "noimg"}"><div><b>${esc(titleOf(g.lead))}</b><small>${g.size > 1 ? `${g.size} veículos · ` : ""}${esc(g.lead.source)} · ${timeAgo(g.lead.date)}</small></div>${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</li>`;
  }).join("") || '<p class="hint">Ainda sem histórias nas últimas 24 horas.</p>'}</ol>`;
}
function mini(g) {
  const img = safeUrl(g.lead.image);
  return `<div class="mini ${img ? "" : "noimg"}" data-g="${esc(g.id)}"><div><b>${esc(titleOf(g.lead))}</b><small>${esc(g.lead.source)} · ${timeAgo(g.lead.date)}${g.size > 1 ? ` · ${g.size} veículos` : ""}</small></div>${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</div>`;
}
function leadCard(g) {
  const img = safeUrl(g.lead.image);
  return `<div class="lead" data-g="${esc(g.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
    <div class="in"><h3>${esc(titleOf(g.lead))}</h3>${g.lead.summary ? `<p class="hint">${esc(g.lead.summary)}</p>` : ""}
    <div class="meta" style="padding:0"><span class="src">${esc(g.lead.source)}</span><span>${timeAgo(g.lead.date)}</span>${g.size > 1 ? `<span class="more">+${g.size - 1} veículos</span>` : ""}</div></div></div>`;
}

function renderHome(main, all) {
  // Mundo: só veículos estrangeiros. Brasil: só veículos brasileiros. Cada lista conta apenas os veículos do seu lado.
  const recent = data.items.filter((it) => visible(it) && Date.now() - msOf(it) < DAY);
  const side = (items, tag) => groups(items).map((g) => { byId.set(tag + g.id, g); return g; });
  const world = side(recent.filter((it) => !isBrazilian(it)), "w:").sort((a, b) => reach(b) - reach(a)).slice(0, 10);
  const brReach = (g) => (g.size + (g.regions.has("BR") ? 0.5 : 0)) * Math.exp(-(Date.now() - g.newest) / 36e5 / 18);
  const br = side(recent.filter(isBrazilian), "br:").sort((a, b) => brReach(b) - brReach(a)).slice(0, 10);
  current = [...world, ...br];
  let html = `<div class="home">
    <section class="panel"><h2>🌍 Mais repercutidas no mundo</h2><p class="hint">Histórias publicadas pelo maior número de veículos estrangeiros nas últimas 24 h (sem veículos brasileiros).</p>${top10(world, "w:")}</section>
    <section class="panel"><h2>🇧🇷 Mais repercutidas no Brasil</h2><p class="hint">O que mais veículos brasileiros publicaram nas últimas 24 h (só veículos brasileiros).</p>${top10(br, "br:")}</section>
    <div class="side">
      <section class="panel" id="indPanel"><h2>📈 Indicadores</h2>${indicatorsHtml()}</section>
      <section class="panel" id="wxPanel"><h2>🌤 Clima da semana</h2><div id="wx"><p class="hint">Carregando a previsão…</p></div></section>
    </div></div>`;
  const used = new Set();
  const order = Object.keys(TOPICS).sort((a, b) => activeTopics().includes(b) - activeTopics().includes(a));
  for (const t of order) {
    const list = all.filter((g) => g.lead.topics.includes(t) && !used.has(g.id)).sort(byScore).slice(0, 5);
    if (!list.length) continue;
    list.forEach((g) => used.add(g.id));
    const withImg = list.findIndex((g) => safeUrl(g.lead.image));
    if (withImg > 0) list.unshift(list.splice(withImg, 1)[0]);
    html += `<section class="theme-sec"><h2 class="sec">${TOPICS[t]} <small>as 5 principais</small></h2><div class="theme-grid">${leadCard(list[0])}${list.slice(1).map(mini).join("")}</div></section>`;
  }
  html += `<p class="hint" style="margin-top:24px">Atualizado ${data.generated ? hhmm(data.generated) : "—"} · ${all.length} histórias de ${new Set(data.items.map(sourceKey)).size} veículos.</p>`;
  main.innerHTML = html;
  drawWeather();
}

// indicadores: cotações (Yahoo, ~15 min de atraso) e números oficiais do Banco Central
function indicatorsHtml() {
  const q = markets?.quotes || [], ind = markets?.indicators || [];
  if (!q.length && !ind.length) return '<p class="hint">Indicadores indisponíveis agora.</p>';
  const num = (v, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const order = ["Ibovespa", "Dólar", "Euro", "S&P 500", "Petróleo Brent", "Juro EUA 10a", "Ouro", "Minério de ferro", "Bitcoin", "Euro Stoxx 50", "Nikkei"];
  const qs = [...q].sort((a, b) => (order.indexOf(a.name) + 99) % 99 - (order.indexOf(b.name) + 99) % 99);
  const tiles = qs.map((x) => `<div><span>${esc(x.name)}</span><b>${x.unit === "R$" || x.unit === "US$" ? esc(x.unit) + " " : ""}${num(x.price, x.price > 1000 ? 0 : 2)}${x.unit === "%" ? "%" : ""}</b><i class="${x.change >= 0 ? "up" : "down"}">${x.change >= 0 ? "▲" : "▼"} ${num(Math.abs(x.change))}%</i></div>`)
    .concat(ind.map((x) => `<div><span>${esc(x.name)}</span><b>${num(x.value)}${esc(x.unit.startsWith("%") ? x.unit : " " + x.unit)}</b><i class="hint">${x.name.startsWith("Selic") ? "vigente" : esc(x.date)}</i></div>`));
  return `<p class="hint">Cotações com atraso de ~15 min${markets.generated ? ` · ${hhmm(markets.generated)}` : ""}</p><div class="ind">${tiles.join("")}</div>`;
}

// clima: Open-Meteo (grátis, sem chave). Usa a localização do aparelho se você permitir; senão, São Paulo.
const WX = { 0: ["☀️", "Céu limpo"], 1: ["🌤", "Poucas nuvens"], 2: ["⛅", "Parcialmente nublado"], 3: ["☁️", "Nublado"], 45: ["🌫", "Neblina"], 48: ["🌫", "Neblina"],
  51: ["🌦", "Garoa"], 53: ["🌦", "Garoa"], 55: ["🌦", "Garoa forte"], 61: ["🌧", "Chuva fraca"], 63: ["🌧", "Chuva"], 65: ["🌧", "Chuva forte"],
  71: ["🌨", "Neve"], 73: ["🌨", "Neve"], 75: ["🌨", "Neve forte"], 80: ["🌦", "Pancadas"], 81: ["🌧", "Pancadas"], 82: ["⛈", "Pancadas fortes"],
  95: ["⛈", "Trovoadas"], 96: ["⛈", "Trovoadas com granizo"], 99: ["⛈", "Trovoadas com granizo"] };
let wxCache = null;
async function drawWeather(ask = false) {
  const box = $("#wx"); if (!box) return;
  let loc = store.get("wxLoc", null);
  if (ask) {
    try {
      const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 3600e3 }));
      loc = { lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3), name: null, device: true };
      try {
        const g = await (await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${loc.lat}&longitude=${loc.lon}&localityLanguage=pt`)).json();
        loc.name = g.city || g.locality || g.principalSubdivision || null;
      } catch {}
      store.set("wxLoc", loc); wxCache = null;
    } catch { toast("Não consegui pegar a localização. Mostrando São Paulo."); }
  } else if (!loc && navigator.permissions) {
    try { if ((await navigator.permissions.query({ name: "geolocation" })).state === "granted") return drawWeather(true); } catch {}
  }
  loc = loc || { lat: -23.55, lon: -46.63, name: "São Paulo", device: false };
  try {
    if (!wxCache || wxCache.key !== `${loc.lat},${loc.lon}` || Date.now() - wxCache.at > 30 * 60e3) {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
      wxCache = { key: `${loc.lat},${loc.lon}`, at: Date.now(), d: await (await fetch(u)).json() };
    }
    const d = wxCache.d, now = WX[d.current.weather_code] || ["🌡", ""];
    if (!$("#wx")) return;
    $("#wx").innerHTML = `<div class="wx-now"><span class="ic">${now[0]}</span><span class="big">${Math.round(d.current.temperature_2m)}°</span><div><b>${esc(loc.name || "Sua localização")}</b><br><span class="hint">${now[1]}</span></div></div>
      <div class="wx">${d.daily.time.map((t, i) => { const w = WX[d.daily.weather_code[i]] || ["🌡", ""]; return `<div title="${w[1]}">${i ? new Date(t + "T12:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "") : "hoje"}<span class="ic">${w[0]}</span><span class="mx">${Math.round(d.daily.temperature_2m_max[i])}°</span> <span class="mn">${Math.round(d.daily.temperature_2m_min[i])}°</span><br><span class="rain">💧${d.daily.precipitation_probability_max[i] ?? 0}%</span></div>`; }).join("")}</div>
      ${loc.device ? "" : '<button type="button" class="linkbtn" id="wxLoc">📍 Usar a localização deste aparelho</button>'}`;
    $("#wxLoc")?.addEventListener("click", () => drawWeather(true));
  } catch {
    if ($("#wx")) $("#wx").innerHTML = '<p class="hint">Previsão indisponível agora.</p>';
  }
}

// ------------------------------------------------------------------ panorama: mapa, em alta, agenda
function trending() {
  const now = Date.now(), recent = new Map(), base = new Map();
  for (const it of data.items.filter((i) => !isMuted(i))) {
    const h = (now - Date.parse(it.date)) / 36e5;
    const toks = new Set(fold(titleOf(it)).match(/[a-z][a-z0-9-]{3,}/g) || []);
    for (const w of toks) { if (STOP.has(w)) continue; (h <= 6 ? recent : base).set(w, ((h <= 6 ? recent : base).get(w) || 0) + 1); }
  }
  return [...recent].filter(([, c]) => c >= 3).map(([w, c]) => ({ w, c, r: (c / 6 + 0.1) / ((base.get(w) || 0) / 42 + 0.1) }))
    .sort((a, b) => b.r * Math.log(b.c + 1) - a.r * Math.log(a.c + 1)).slice(0, 10);
}

function renderPanorama(main) {
  const tr = trending(), max = Math.max(1, ...tr.map((t) => t.r));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const upcoming = events.filter((e) => new Date(e.date + "T12:00:00") >= today).slice(0, 8);
  const week = [...Array(7)].map((_, i) => new Date(today.getTime() + i * DAY));
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  main.innerHTML = `<div class="pano">
    <section class="box"><h2>Onde estão as notícias</h2><p class="hint">Países citados nas matérias das últimas 48 horas. Toque num país para ver as histórias dele.</p>
      <svg id="map" role="img" aria-label="Mapa-múndi com o volume de notícias por país"></svg>
      <div class="scale"><span>poucas</span><i></i><span>muitas</span></div><p class="hint" id="mapMsg"></p></section>
    <div style="display:grid;gap:16px">
      <section class="box"><h2>Assuntos em alta</h2><p class="hint">Palavras que mais cresceram nas últimas 6 horas. Toque para buscar.</p>
        <div class="trend">${tr.map((t) => `<button type="button" data-term="${esc(t.w)}"><span>${esc(t.w)}</span><span class="b" style="width:${Math.max(6, (t.r / max) * 100)}%"></span><span class="x">${t.c}×</span></button>`).join("") || '<p class="hint">Ainda sem dados suficientes.</p>'}</div></section>
      <section class="box"><h2>Agenda</h2><p class="hint">Decisões de juros e eventos que movem seus temas.</p>
        <div class="week">${week.map((d) => `<div class="${d.getTime() === today.getTime() ? "today" : ""}">${d.toLocaleDateString("pt-BR", { weekday: "short" })}<br><b>${d.getDate()}</b>${events.filter((e) => e.date === key(d)).map((e) => `<i class="dot-${esc(e.region)}" title="${esc(e.title)}"></i>`).join("")}</div>`).join("")}</div>
        ${upcoming.map((e) => `<div class="ev"><b>${new Date(e.date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</b><div>${FLAGS[e.region] || ""} ${safeUrl(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title)}</div></div>`).join("") || '<p class="hint">Sem eventos próximos na agenda.</p>'}
      </section>
    </div></div>`;
  main.querySelectorAll("[data-term]").forEach((b) => (b.onclick = () => openSearch(b.dataset.term)));
  drawMap();
}

let mapLibs = null;
function loadScript(src) { return new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.append(s); }); }
async function drawMap() {
  if (!$("#map")) return;
  const msg = (t) => { const m = $("#mapMsg"); if (m) m.textContent = t; };
  try {
    if (!mapLibs) {
      msg("Carregando o mapa…");
      await loadScript("https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js");
      await loadScript("https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js");
      const topo = await (await fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json")).json();
      mapLibs = topojson.feature(topo, topo.objects.countries).features.filter((f) => f.id !== "010");
    }
    const svg = $("#map"); if (!svg) return;
    msg("");
    const counts = {};
    for (const it of data.items) if (!isMuted(it)) for (const c of it.countries || []) counts[c] = (counts[c] || 0) + 1;
    const max = Math.max(1, ...Object.values(counts));
    const color = d3.scaleSequentialLog([1, max], d3.interpolateRgbBasis(["#dfe7ff", "#3b4fd8", "#e8452c"]));
    const w = svg.clientWidth || 600, h = w / 2;
    const proj = d3.geoEqualEarth().fitSize([w, h], { type: "FeatureCollection", features: mapLibs });
    const path = d3.geoPath(proj);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.innerHTML = mapLibs.map((f) => {
      const id = String(f.id).padStart(3, "0"), n = counts[id] || 0;
      return `<path d="${path(f)}" data-id="${id}" data-name="${esc(f.properties.name)}" fill="${n ? color(n) : "var(--chip)"}"><title>${esc(f.properties.name)}: ${n} matérias</title></path>`;
    }).join("");
    svg.querySelectorAll("path").forEach((p) => (p.onclick = () => {
      if (!counts[p.dataset.id]) return;
      filterCountry = { id: p.dataset.id, name: p.dataset.name }; view = "foryou"; shown = PAGE; render(); scrollTo(0, 0);
    }));
  } catch {
    msg("Não consegui carregar o mapa agora (precisa de internet).");
  }
}

// ------------------------------------------------------------------ seguir assuntos
function renderFollows() {
  const el = $("#follows");
  const counts = prefs.follows.map((f) => data.items.filter((it) => !isMuted(it) && msOf(it) > prevVisit && hasTerm(textOf(it), f)).length);
  el.innerHTML = prefs.follows.map((f, i) => `<button type="button" data-follow="${esc(f)}" aria-pressed="${follow === f}">${esc(f)}${counts[i] ? `<span class="n">${counts[i]}</span>` : ""}</button>`).join("")
    + `<button type="button" id="addFollow">+ Seguir assunto</button>`;
  el.querySelectorAll("[data-follow]").forEach((b) => (b.onclick = () => { follow = follow === b.dataset.follow ? null : b.dataset.follow; shown = PAGE; render(); }));
  el.querySelector("#addFollow").onclick = () => {
    el.querySelector("#addFollow").outerHTML = '<input id="fIn" type="text" placeholder="ex.: Petrobras" style="border-radius:999px;border:0;padding:6px 12px;font-size:16px;width:12rem">';
    const i = $("#fIn"); i.focus();
    const done = () => { const v = i.value.trim(); if (v && !prefs.follows.includes(v)) { prefs.follows.push(v); savePrefs(); follow = v; } render(); };
    i.addEventListener("keydown", (e) => { if (e.key === "Enter") done(); if (e.key === "Escape") render(); });
    i.addEventListener("blur", done);
  };
}

// ------------------------------------------------------------------ por que está aqui
function whyHtml(g) {
  const it = g.lead, t = textOf(it), out = [];
  const outlets = [...new Set(g.items.map(outletOf))];
  out.push(outlets.length > 1 ? `Publicada por <b>${outlets.length} veículos</b>: ${esc(outlets.slice(0, 8).join(", "))}${outlets.length > 8 ? " e outros" : ""}.` : `Só <b>${esc(outlets[0])}</b> publicou até agora.`);
  const regs = [...g.regions];
  if (regs.length) out.push(`Fala de ${regs.map((r) => `${FLAGS[r] || "🌐"} ${REGIONS[r] || r} (peso ${Math.round(regionWeight(r) * 100)}%)`).join(", ")}.`);
  else out.push(`Não cita nenhuma das suas regiões, por isso pesa menos (${Math.round(prefs.otherRegionWeight * 100)}%).`);
  const tps = [...new Set(g.items.flatMap((i) => i.topics))];
  const mine = tps.filter((k) => activeTopics().includes(k));
  if (mine.length) out.push(`Tema que você acompanha: ${mine.map((k) => esc(TOPICS[k] || k)).join(", ")}.`);
  else out.push(tps.length ? `Tema fora dos seus (${tps.map((k) => esc(TOPICS[k] || k)).join(", ")}), por isso pesa menos.` : "Sem tema identificado, por isso pesa menos.");
  const hits = [...words(prefs.boost).filter((w) => hasTerm(t, w)), ...prefs.follows.filter((f) => hasTerm(t, f))];
  if (hits.length) out.push(`Tem palavras que você pediu para subir: ${esc(hits.join(", "))}.`);
  const sw = (prefs.sourceWeights[sourceKey(it)] || 0) + (prefs.learn.sources[sourceKey(it)] || 0);
  if (sw > 0.05) out.push(`Você pediu mais de ${esc(sourceKey(it))}.`);
  if (sw < -0.05) out.push(`Você pediu menos de ${esc(sourceKey(it))}, mas ela ainda pontuou o suficiente.`);
  if (g.brSrc && g.brSrc < g.size) out.push(`Saiu em ${g.brSrc} veículo(s) brasileiro(s) e ${g.size - g.brSrc} estrangeiro(s).`);
  out.push(`Publicada há ${timeAgo(it.date)}${Date.now() - g.newest < 3 * 36e5 ? ", ainda fresca" : ""}.`);
  return out.map((x) => `<li>${x}</li>`).join("");
}

// ------------------------------------------------------------------ prévia
function openPreview(id) {
  const g = byId.get(id); if (!g) return;
  markRead(g.id);
  const it = g.lead, img = safeUrl(it.image);
  const regions = {};
  for (const i of g.items) for (const r of (i.regions.length ? i.regions : ["OUTRA"])) (regions[r] = regions[r] || []).push(i);
  const timeline = [...g.items].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  $("#sheetBody").innerHTML = `<button type="button" class="close" id="sheetClose" aria-label="Fechar">✕</button>
    ${img ? `<img class="big" src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : ""}
    <div class="in"><div class="meta" style="padding:0"><span class="src">${esc(it.source)}</span><span>${hhmm(it.date)}</span>${toneBar(it.tone)}</div>
    <h2>${esc(titleOf(it))}</h2>${it.titleEn && it.titleEn !== it.title ? `<p class="hint">Original: ${esc(it.title)}</p>` : ""}
    ${it.summary ? `<p>${esc(it.summary)}</p>` : '<p class="hint">Este veículo não mandou resumo.</p>'}
    <div class="btns">${safeUrl(it.url) ? `<a class="btn primary" href="${esc(it.url)}" target="_blank" rel="noopener">Ler no site ↗</a>` : ""}
      <button type="button" class="btn" data-sheet="save">${isSaved(id) ? "★ Salva" : "☆ Salvar"}</button>
      <button type="button" class="btn" data-sheet="folder">📁 Pasta e nota</button>
      <button type="button" class="btn" data-sheet="listen">🔊 Ouvir</button></div>
    <details class="why"><summary>Por que está aqui</summary><ul>${whyHtml(g)}</ul></details>
    ${g.items.length > 1 ? `<h3>Como cada região contou</h3><div class="cmp">${Object.entries(regions).map(([r, list]) => `<div class="rg"><b>${FLAGS[r] || "🌐"} ${REGIONS[r] || "Outras"}</b><div>${list.map((i) => `<a href="${esc(safeUrl(i.url) || "#")}" target="_blank" rel="noopener">${esc(titleOf(i))} <small>${esc(i.source)} ${toneBar(i.tone)}</small></a>`).join("")}</div></div>`).join("")}</div>
    <h3>Linha do tempo</h3><ol class="tl">${timeline.map((i) => `<li><time>${hhmm(i.date)} · ${esc(i.source)}</time><a href="${esc(safeUrl(i.url) || "#")}" target="_blank" rel="noopener">${esc(titleOf(i))}</a></li>`).join("")}</ol>` : '<p class="hint">Só este veículo publicou esta história até agora.</p>'}
    </div>`;
  const dlg = $("#sheet"); if (!dlg.open) dlg.showModal();
  $("#sheetClose").onclick = () => dlg.close();
  dlg.querySelectorAll("[data-sheet]").forEach((b) => (b.onclick = () => {
    const a = b.dataset.sheet;
    if (a === "save") { toggleSave(id); openPreview(id); }
    if (a === "folder") openFolder(id);
    if (a === "listen") speakList([g], 0);
  }));
}
$("#sheet").addEventListener("click", (e) => { if (e.target === $("#sheet")) $("#sheet").close(); });

function markRead(id) {
  readIds.add(id);
  store.set("read", [...readIds].slice(-3000));
}

// ------------------------------------------------------------------ salvar e pastas
function toggleSave(id) {
  const c = cid(id), i = saved.findIndex((s) => s.group[0].cluster === c);
  if (i >= 0) {
    const [old] = saved.splice(i, 1); markDeleted(c); store.set("saved", saved);
    toast("Removida das salvas", () => { old.mod = Date.now(); saved.push(old); store.set("saved", saved); render(); });
  } else {
    const g = byId.get(id); if (!g) return;
    saved.push({ group: g.items.slice(0, 12), folder: null, note: "", savedAt: Date.now(), mod: Date.now() }); store.set("saved", saved); toast("Salva para ler depois");
  }
  render();
}
function openFolder(id) {
  if (!isSaved(id)) toggleSave(id);
  const s = saved.find((x) => x.group[0].cluster === cid(id));
  $("#folderSel").innerHTML = '<option value="">Sem pasta</option>' + folders.map((f) => `<option ${s.folder === f ? "selected" : ""}>${esc(f)}</option>`).join("");
  $("#folderNew").value = ""; $("#folderNote").value = s.note || "";
  const dlg = $("#folderDlg");
  dlg.onclose = () => {
    if (dlg.returnValue !== "ok") return;
    const nf = $("#folderNew").value.trim();
    if (nf && !folders.includes(nf)) { folders.push(nf); store.set("folders", folders); }
    s.folder = nf || $("#folderSel").value || null; s.note = $("#folderNote").value.trim(); s.mod = Date.now();
    store.set("saved", saved); toast(s.folder ? `Guardada em ${s.folder}` : "Anotação salva"); render();
  };
  dlg.showModal();
}

// ------------------------------------------------------------------ menu ⋯ (mais/menos, esconder, silenciar)
function learn(g, delta) {
  const L = prefs.learn, src = sourceKey(g.lead);
  const clamp = (v) => Math.max(-0.6, Math.min(0.6, v));
  L.sources[src] = clamp((L.sources[src] || 0) + delta);
  for (const t of g.lead.topics) L.topics[t] = clamp((L.topics[t] || 0) + delta / 2);
  savePrefs();
}
function hideStory(g) {
  prefs.hiddenClusters[g.id] = Date.now() + 3 * DAY; savePrefs(); render();
  toast("História escondida", () => { delete prefs.hiddenClusters[g.id]; savePrefs(); render(); });
}
function muteSource(g, ms) {
  const s = sourceKey(g.lead), before = prefs.mutedSources[s];
  prefs.mutedSources[s] = ms ? Date.now() + ms : 0; savePrefs(); render();
  toast(`${s} silenciado${ms ? ` por ${ms === DAY ? "24 horas" : "7 dias"}` : ""}`, () => { if (before === undefined) delete prefs.mutedSources[s]; else prefs.mutedSources[s] = before; savePrefs(); render(); });
}
function openMenu(btn, g) {
  const m = $("#menu"), src = sourceKey(g.lead);
  m.innerHTML = `<button type="button" data-m="more">👍 Mais como esta</button><button type="button" data-m="less">👎 Menos como esta</button><hr>
    <button type="button" data-m="hide">Esconder esta história</button>
    <button type="button" data-m="m1">Silenciar ${esc(src)} por 24 h</button><button type="button" data-m="m7">Silenciar ${esc(src)} por 7 dias</button><button type="button" data-m="m0">Silenciar ${esc(src)} sempre</button><hr>
    <button type="button" data-m="folder">📁 Salvar em pasta…</button><button type="button" data-m="listen">🔊 Ouvir</button>`;
  m.hidden = false;
  const r = btn.getBoundingClientRect();
  m.style.top = Math.min(innerHeight - m.offsetHeight - 10, r.bottom + 4) + "px";
  m.style.left = Math.max(10, Math.min(innerWidth - m.offsetWidth - 10, r.right - m.offsetWidth)) + "px";
  m.querySelector("button").focus();
  m.onclick = (e) => {
    const a = e.target.closest("[data-m]")?.dataset.m; if (!a) return;
    m.hidden = true;
    if (a === "more") { learn(g, 0.15); toast("Vou mostrar mais histórias assim"); render(); }
    if (a === "less") { learn(g, -0.15); toast("Vou mostrar menos histórias assim", () => { learn(g, 0.15); render(); }); render(); }
    if (a === "hide") hideStory(g);
    if (a === "m1") muteSource(g, DAY); if (a === "m7") muteSource(g, 7 * DAY); if (a === "m0") muteSource(g, 0);
    if (a === "folder") openFolder(g.id);
    if (a === "listen") speakList([g], 0);
  };
}
document.addEventListener("click", (e) => { if (!$("#menu").hidden && !e.target.closest("#menu") && !e.target.closest('[data-act="menu"]')) $("#menu").hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#menu").hidden = true; });

// cliques nos cartões
$("#view").addEventListener("click", (e) => {
  if (e.target.closest("[data-clear]")) { filterCountry = null; follow = null; closeSearch(); render(); return; }
  const host = e.target.closest("[data-g]"); if (!host) return;
  const id = host.dataset.g, g = byId.get(id);
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "save") return toggleSave(id);
  if (act === "menu") return openMenu(e.target.closest("button"), g);
  if (e.target.closest("a") && (e.ctrlKey || e.metaKey || e.button === 1)) { markRead(id); return; }
  e.preventDefault();
  openPreview(id);
});
// deslizar o cartão para a esquerda esconde a história
let sw = null;
$("#view").addEventListener("touchstart", (e) => { const c = e.target.closest(".card"); if (c) sw = { c, x: e.touches[0].clientX, y: e.touches[0].clientY }; }, { passive: true });
$("#view").addEventListener("touchmove", (e) => {
  if (!sw) return; const dx = e.touches[0].clientX - sw.x, dy = Math.abs(e.touches[0].clientY - sw.y);
  if (dy > 30) { sw.c.style.transform = ""; sw = null; return; }
  if (dx < -10) sw.c.style.transform = `translateX(${dx}px)`;
}, { passive: true });
$("#view").addEventListener("touchend", (e) => {
  if (!sw) return; const dx = e.changedTouches[0].clientX - sw.x, c = sw.c; sw = null;
  if (dx < -110 && byId.get(c.dataset.g)) hideStory(byId.get(c.dataset.g)); else c.style.transform = "";
});

// ------------------------------------------------------------------ ouvir
const synth = window.speechSynthesis;
let queue = [], qi = 0, rate = 1, playing = false;
function speakList(list, i) {
  if (!synth) return toast("Este navegador não lê em voz alta.");
  queue = list; qi = i; playing = true; $("#player").hidden = false; speak();
}
function speak() {
  synth.cancel();
  const g = queue[qi]; if (!g) return stopPlayer();
  const it = g.lead, u = new SpeechSynthesisUtterance(`${titleOf(it)}. ${it.summary || ""}. Fonte: ${it.source}.`);
  u.lang = it.lang === "pt" ? "pt-BR" : "en-US"; u.rate = rate;
  u.onend = () => { if (playing) { qi++; speak(); } };
  $("#pTitle").textContent = `${qi + 1}/${queue.length} · ${titleOf(it)}`;
  $("#pPlay").textContent = "⏸";
  synth.speak(u);
}
function stopPlayer() { playing = false; synth?.cancel(); $("#player").hidden = true; }
$("#pPlay").onclick = () => {
  if (synth.speaking && !synth.paused) { synth.pause(); $("#pPlay").textContent = "▶"; }
  else if (synth.paused) { synth.resume(); $("#pPlay").textContent = "⏸"; } else speak();
};
$("#pNext").onclick = () => { qi = Math.min(queue.length - 1, qi + 1); speak(); };
$("#pPrev").onclick = () => { qi = Math.max(0, qi - 1); speak(); };
$("#pSpeed").onclick = () => { rate = rate >= 2 ? 1 : rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : 2; $("#pSpeed").textContent = `${String(rate).replace(".", ",")}x`; speak(); };
$("#pClose").onclick = stopPlayer;
$("#listenBtn").onclick = () => (playing ? stopPlayer() : speakList((current.length ? current : groups().sort(byScore)).slice(0, 20), 0));

// ------------------------------------------------------------------ busca
function openSearch(term) {
  $("#searchPanel").hidden = false; $("#searchBtn").setAttribute("aria-pressed", "true");
  if (term !== undefined) $("#q").value = term;
  $("#q").focus(); shown = PAGE; render();
}
function closeSearch() {
  $("#searchPanel").hidden = true; $("#searchBtn").setAttribute("aria-pressed", "false");
  $("#q").value = ""; $("#qPeriod").value = ""; $("#qSource").value = ""; $("#qLang").value = "";
}
$("#searchBtn").onclick = () => { if ($("#searchPanel").hidden) openSearch(); else { closeSearch(); render(); } };
let qt;
["#q", "#qPeriod", "#qSource", "#qLang"].forEach((s) => $(s).addEventListener("input", () => { clearTimeout(qt); qt = setTimeout(() => { shown = PAGE; render(); }, 200); }));
function fillSources() {
  const cur = $("#qSource").value;
  const list = [...new Set(data.items.map(sourceKey))].sort();
  $("#qSource").innerHTML = '<option value="">Todos os veículos</option>' + list.map((s) => `<option ${s === cur ? "selected" : ""}>${esc(s)}</option>`).join("");
}

// ------------------------------------------------------------------ filtros, abas, modos, aparência
function chips() {
  const mk = (box, entries, get, set) => {
    box.innerHTML = Object.entries(entries).map(([k, label]) => `<button type="button" data-k="${k}" aria-pressed="${get() === k}">${label}</button>`).join("");
    box.querySelectorAll("button").forEach((b) => (b.onclick = () => { set(get() === b.dataset.k ? null : b.dataset.k); shown = PAGE; chips(); render(); }));
  };
  mk($("#topicChips"), TOPICS, () => filterTopic, (v) => (filterTopic = v));
  mk($("#regionChips"), Object.fromEntries(Object.entries(REGIONS).map(([k, v]) => [k, `${FLAGS[k]} ${v}`])), () => filterRegion, (v) => (filterRegion = v));
}
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => { view = b.dataset.view; follow = null; shown = PAGE; render(); scrollTo(0, 0); }));
$("#modeBtn").onclick = (e) => {
  const m = $("#menu");
  m.innerHTML = Object.entries(MODES).map(([k, v]) => `<button type="button" data-mode="${k}">${v.icon} ${v.label}${prefs.mode === k ? " ✓" : ""}</button>`).join("");
  m.hidden = false; const r = e.target.getBoundingClientRect();
  m.style.top = r.bottom + 6 + "px"; m.style.left = Math.max(10, r.left) + "px";
  m.onclick = (ev) => { const k = ev.target.closest("[data-mode]")?.dataset.mode; if (!k) return; prefs.mode = k; savePrefs(); m.hidden = true; applyLook(); render(); };
};
function applyLook() {
  const root = document.documentElement;
  if (prefs.theme === "auto") delete root.dataset.theme; else root.dataset.theme = prefs.theme;
  root.style.setProperty("--fs", prefs.fontScale);
  document.body.classList.toggle("compact", prefs.density === "compact");
  $("#densityBtn").setAttribute("aria-pressed", String(prefs.density === "compact"));
  $("#modeBtn").textContent = `${MODES[prefs.mode].icon} ${MODES[prefs.mode].label} ▾`;
  const dark = prefs.theme === "dark" || (prefs.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0b1433" : "#ffffff";
  $("#themeBtn").textContent = dark ? "☀" : "☾";
}
$("#themeBtn").onclick = () => {
  const dark = prefs.theme === "dark" || (prefs.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  prefs.theme = dark ? "light" : "dark"; savePrefs(); applyLook(); toast(dark ? "Modo claro" : "Modo escuro");
};
$("#densityBtn").onclick = () => { prefs.density = prefs.density === "compact" ? "comfy" : "compact"; savePrefs(); applyLook(); };

// ------------------------------------------------------------------ configurações
function openSettings() {
  const seg = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === String(val))));
  seg("themeSeg", prefs.theme); seg("fontSeg", prefs.fontScale);
  document.querySelectorAll("#themeSeg button").forEach((b) => (b.onclick = () => { prefs.theme = b.dataset.v; applyLook(); seg("themeSeg", prefs.theme); }));
  document.querySelectorAll("#fontSeg button").forEach((b) => (b.onclick = () => { prefs.fontScale = +b.dataset.v; applyLook(); seg("fontSeg", prefs.fontScale); }));
  $("#regionWeights").innerHTML = Object.entries(REGIONS).map(([k, label]) => `<label for="w-${k}">${FLAGS[k]} ${label}</label><input id="w-${k}" type="range" min="0" max="1" step="0.05" value="${prefs.regionWeights[k]}" data-region="${k}"><output>${prefs.regionWeights[k]}</output>`).join("");
  $("#regionWeights").oninput = (e) => { if (e.target.dataset.region) e.target.nextElementSibling.textContent = e.target.value; };
  $("#topicToggles").innerHTML = Object.entries(TOPICS).map(([k, l]) => `<label><input type="checkbox" data-topic="${k}" ${prefs.topics.includes(k) ? "checked" : ""}> ${l}</label>`).join("");
  const sources = [...new Set(data.items.map(sourceKey).concat(Object.keys(prefs.mutedSources), Object.keys(prefs.sourceWeights)))].sort();
  const state = (s) => { const m = prefs.mutedSources[s]; if (m === 0 || m > Date.now()) return "off"; const w = prefs.sourceWeights[s] || 0; return w > 0 ? "more" : w < 0 ? "less" : "normal"; };
  $("#sourceFreq").innerHTML = sources.map((s) => {
    const m = prefs.mutedSources[s], st = state(s);
    return `<div class="fr" data-src="${esc(s)}"><span>${esc(s)}${m > Date.now() ? ` <small class="hint">(volta ${new Date(m).toLocaleDateString("pt-BR")})</small>` : ""}</span><div class="seg">${[["less", "Menos"], ["normal", "Normal"], ["more", "Mais"], ["off", "Ocultar"]].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${st === k}">${l}</button>`).join("")}</div></div>`;
  }).join("");
  $("#sourceFreq").onclick = (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  };
  $("#boost").value = prefs.boost; $("#mute").value = prefs.mute;
  const L = prefs.learn, fav = Object.entries(L.sources).filter(([, v]) => v > 0).map(([k]) => k), less = Object.entries(L.sources).filter(([, v]) => v < 0).map(([k]) => k);
  $("#learnInfo").textContent = fav.length || less.length ? `Prefere: ${fav.join(", ") || "nada ainda"}. Menos: ${less.join(", ") || "nada ainda"}.` : "Use 👍 e 👎 no menu ⋯ das matérias para ensinar o ranking.";
  $("#learnReset").onclick = () => { prefs.learn = { sources: {}, topics: {} }; savePrefs(); $("#learnInfo").textContent = "Esqueci tudo o que tinha aprendido."; };
  setupSync();
  $("#settings").showModal();
}
$("#settings").addEventListener("close", () => {
  const rv = $("#settings").returnValue;
  if (rv === "reset") { const keep = { follows: prefs.follows, onboarded: true, sourceWeights: prefs.sourceWeights }; prefs = { ...structuredClone(DEFAULTS), ...keep }; }
  else if (rv === "ok") {
    document.querySelectorAll("[data-region]").forEach((i) => (prefs.regionWeights[i.dataset.region] = +i.value));
    prefs.topics = [...document.querySelectorAll("[data-topic]:checked")].map((i) => i.dataset.topic);
    document.querySelectorAll("#sourceFreq .fr").forEach((row) => {
      const src = row.dataset.src, f = row.querySelector('[aria-pressed="true"]')?.dataset.f || "normal", m = prefs.mutedSources[src];
      if (f === "off") { if (!(m > Date.now())) prefs.mutedSources[src] = 0; } else delete prefs.mutedSources[src];
      if (f === "more") prefs.sourceWeights[src] = 0.5; else if (f === "less") prefs.sourceWeights[src] = -0.5; else delete prefs.sourceWeights[src];
    });
    prefs.boost = $("#boost").value; prefs.mute = $("#mute").value;
  }
  savePrefs(); applyLook(); render();
});
$("#settingsBtn").onclick = openSettings;

// ------------------------------------------------------------------ primeira configuração
function onboarding() {
  const f = $("#obForm"); let step = 0;
  const follows = new Set(prefs.follows);
  const suggestions = ["Selic", "Petrobras", "Federal Reserve", "BCE", "Taiwan", "Ucrânia", "Inteligência artificial", "Eleições"];
  const draw = () => {
    const steps = `<div class="ob-steps">${[0, 1, 2].map((i) => `<i class="${i <= step ? "on" : ""}"></i>`).join("")}</div>`;
    if (step === 0) f.innerHTML = `${steps}<h2>Bem-vindo ao Radar</h2><p class="hint">Quais temas você quer acompanhar?</p><div class="big-chips">${Object.entries(TOPICS).map(([k, l]) => `<label><input type="checkbox" data-ob-topic="${k}" ${prefs.topics.includes(k) ? "checked" : ""}> ${l}</label>`).join("")}</div>`;
    if (step === 1) f.innerHTML = `${steps}<h2>Quanto pesa cada região?</h2><p class="hint">Mais à direita, mais espaço no seu feed.</p><div class="weights">${Object.entries(REGIONS).map(([k, l]) => `<label for="ob-${k}">${FLAGS[k]} ${l}</label><input id="ob-${k}" type="range" min="0" max="1" step="0.05" value="${prefs.regionWeights[k]}" data-ob-region="${k}"><output>${prefs.regionWeights[k]}</output>`).join("")}</div>`;
    if (step === 2) f.innerHTML = `${steps}<h2>Quer seguir algum assunto?</h2><p class="hint">Cada um vira uma aba com o número de novidades. Dá para mudar depois.</p><div class="big-chips">${suggestions.map((s) => `<label><input type="checkbox" data-ob-follow="${esc(s)}" ${follows.has(s) ? "checked" : ""}> ${esc(s)}</label>`).join("")}</div>`;
    f.innerHTML += `<div class="actions"><button type="button" id="obBack" ${step ? "" : "hidden"}>Voltar</button><button type="button" class="primary" id="obNext">${step === 2 ? "Começar" : "Continuar"}</button></div>`;
    f.oninput = (e) => { if (e.target.dataset.obRegion) e.target.nextElementSibling.textContent = e.target.value; };
    $("#obBack").onclick = () => { collect(); step--; draw(); };
    $("#obNext").onclick = () => { collect(); if (step < 2) { step++; draw(); } else finish(); };
  };
  const collect = () => {
    if (step === 0) { const t = [...f.querySelectorAll("[data-ob-topic]:checked")].map((i) => i.dataset.obTopic); prefs.topics = t.length ? t : Object.keys(TOPICS); }
    if (step === 1) f.querySelectorAll("[data-ob-region]").forEach((i) => (prefs.regionWeights[i.dataset.obRegion] = +i.value));
    if (step === 2) { follows.clear(); f.querySelectorAll("[data-ob-follow]:checked").forEach((i) => follows.add(i.dataset.obFollow)); }
  };
  const finish = () => { prefs.follows = [...follows]; prefs.onboarded = true; savePrefs(); $("#onboard").close(); render(); };
  $("#onboard").addEventListener("cancel", () => { prefs.onboarded = true; savePrefs(); });
  draw(); $("#onboard").showModal();
}

// ------------------------------------------------------------------ faixa de mercado
function renderTicker() {
  const q = markets?.quotes; const el = $("#ticker");
  if (!q?.length) { el.hidden = true; return; }
  const fmt = (x) => x.price.toLocaleString("pt-BR", { maximumFractionDigits: x.price > 1000 ? 0 : 2 });
  const one = q.map((x) => `<span><b>${esc(x.name)}</b> ${x.unit === "R$" || x.unit === "US$" ? esc(x.unit) + " " : ""}${fmt(x)}${x.unit === "%" ? "%" : ""} <span class="${x.change >= 0 ? "up" : "down"}">${x.change >= 0 ? "▲" : "▼"} ${Math.abs(x.change).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</span></span>`).join("");
  el.querySelector(".track").innerHTML = one + one;
  el.title = `Cotações com atraso de cerca de 15 min · ${markets.generated ? hhmm(markets.generated) : ""}`;
  el.hidden = view === "home";
}

// ------------------------------------------------------------------ carregar e atualizar
async function getJSON(url) { const r = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.json(); }
async function load(manual = false) {
  try {
    const fresh = await getJSON("data/feed.json");
    const before = renderedIds;
    data = fresh; fillSources();
    if (!manual && before.size && document.querySelector(".card")) {
      const n = groups().filter((g) => !before.has(g.id)).length;
      if (n) { const p = $("#newPill"); p.textContent = `↑ ${n} ${n > 1 ? "novas" : "nova"}`; p.hidden = false; return; }
    }
    render();
  } catch { if (!data.items.length) $("#view").innerHTML = '<p class="empty">Sem conexão e sem cópia salva do feed.</p>'; }
}
$("#newPill").onclick = () => { $("#newPill").hidden = true; render(); scrollTo({ top: 0, behavior: "smooth" }); };
async function loadExtras() {
  try { markets = await getJSON("data/markets.json"); renderTicker(); const p = $("#indPanel"); if (p) p.innerHTML = "<h2>📈 Indicadores</h2>" + indicatorsHtml(); } catch {}
  try { events = (await getJSON("events.json")).events.sort((a, b) => a.date.localeCompare(b.date)); } catch {}
}

// ------------------------------------------------------------------ sincronização entre aparelhos (Gist secreto no seu GitHub)
const SYNC_FILE = "radar-sync.json";
let syncTimer = null;
function markDeleted(c) { const d = store.get("savedDel", {}); d[c] = Date.now(); store.set("savedDel", d); }
function scheduleSync() { if (!store.get("syncToken", "")) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 3000); }
async function gh(path, opt = {}) {
  const r = await fetch("https://api.github.com" + path, { ...opt, cache: "no-store", headers: {
    Authorization: `Bearer ${store.get("syncToken", "")}`, Accept: "application/vnd.github+json",
    ...(opt.body ? { "Content-Type": "application/json" } : {}) } });
  if (r.status === 401) throw new Error("a chave do GitHub é inválida ou venceu");
  if (r.status === 403 || r.status === 404) throw new Error("a chave não tem permissão de Gist");
  if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
  return r.json();
}
const clock = (ms) => new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
function syncInfo(msg) { const e = $("#syncInfo"); if (e) e.textContent = msg; }
function mergeRemote(remote, first) {
  const del = { ...(remote.savedDel || {}) };
  for (const [k, v] of Object.entries(store.get("savedDel", {}))) del[k] = Math.max(del[k] || 0, v);
  const old = Date.now() - 90 * DAY;
  for (const k of Object.keys(del)) if (del[k] < old) delete del[k];
  const mod = (s) => s.mod || s.savedAt || 0, map = new Map();
  for (const s of [...(remote.saved || []), ...saved]) { const k = s.group[0].cluster, o = map.get(k); if (!o || mod(s) > mod(o)) map.set(k, s); }
  saved = [...map.values()].filter((s) => mod(s) > (del[s.group[0].cluster] || 0)).sort((a, b) => a.savedAt - b.savedAt);
  folders = [...new Set([...(remote.folders || []), ...folders])];
  // preferências: vale a mais recente; no primeiro aparelho conectado a um Gist que já existe, vale a do Gist
  const localMod = +localStorage.getItem("prefsMod") || 0;
  if (remote.prefs && (first || (remote.prefsMod || 0) > localMod)) {
    prefs = { ...structuredClone(DEFAULTS), ...remote.prefs, onboarded: true };
    localStorage.setItem("prefsMod", remote.prefsMod || Date.now());
  }
  syncing = true;
  store.set("saved", saved); store.set("folders", folders); store.set("prefs", prefs); store.set("savedDel", del);
  syncing = false;
}
async function syncNow(manual) {
  if (!store.get("syncToken", "") || syncNow.busy) return;
  syncNow.busy = true; clearTimeout(syncTimer);
  try {
    let id = store.get("syncGist", ""), first = !id, remote = null;
    if (!id) { // procura o Gist de outro aparelho antes de criar um novo
      for (let page = 1; page <= 3 && !id; page++) {
        const list = await gh(`/gists?per_page=100&page=${page}`);
        id = list.find((x) => x.files && x.files[SYNC_FILE])?.id || "";
        if (list.length < 100) break;
      }
    }
    if (id) {
      const gist = await gh(`/gists/${id}`);
      const f = gist.files[SYNC_FILE];
      const txt = f.truncated ? await (await fetch(f.raw_url, { cache: "no-store" })).text() : f.content;
      try { remote = JSON.parse(txt); } catch { remote = {}; }
      mergeRemote(remote, first);
    }
    const body = JSON.stringify({ v: 1, saved, folders, prefs, prefsMod: +localStorage.getItem("prefsMod") || 0, savedDel: store.get("savedDel", {}), device: navigator.userAgent.slice(0, 80), at: new Date().toISOString() });
    if (id) await gh(`/gists/${id}`, { method: "PATCH", body: JSON.stringify({ files: { [SYNC_FILE]: { content: body } } }) });
    else id = (await gh("/gists", { method: "POST", body: JSON.stringify({ description: "Radar: notícias salvas e preferências", public: false, files: { [SYNC_FILE]: { content: body } } }) })).id;
    store.set("syncGist", id); store.set("syncAt", Date.now());
    syncInfo(`Sincronizado às ${clock(Date.now())}. ${saved.length} salvas.`);
    if (remote) { applyLook(); chips(); render(); }
    if (manual) toast("Sincronizado");
  } catch (e) {
    syncInfo(`Não deu para sincronizar: ${e.message}.`);
    if (manual) toast("Falha ao sincronizar");
  } finally { syncNow.busy = false; }
}
function setupSync() {
  const tok = $("#syncToken"); if (!tok) return;
  tok.value = store.get("syncToken", "");
  const at = store.get("syncAt", 0);
  syncInfo(tok.value ? (at ? `Última sincronização: ${new Date(at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.` : "Chave salva, ainda não sincronizado.") : "Desligado.");
  $("#syncGo").onclick = () => { store.set("syncToken", tok.value.trim()); syncInfo("Sincronizando…"); syncNow(true); };
  $("#syncOff").onclick = () => { localStorage.removeItem("syncToken"); localStorage.removeItem("syncGist"); tok.value = ""; syncInfo("Desligado. Suas salvas continuam neste aparelho."); };
}

// puxar para atualizar
let pull = null;
addEventListener("touchstart", (e) => { if (scrollY <= 0 && !e.target.closest(".top,.rail,dialog")) pull = { y: e.touches[0].clientY, d: 0 }; }, { passive: true });
addEventListener("touchmove", (e) => { if (!pull) return; pull.d = e.touches[0].clientY - pull.y; $("#ptr").classList.toggle("show", pull.d > 70); }, { passive: true });
addEventListener("touchend", async () => {
  if (!pull) return; const go = pull.d > 70; pull = null;
  if (!go) return $("#ptr").classList.remove("show");
  $("#ptr").classList.add("spin"); $("#newPill").hidden = true;
  await Promise.all([load(true), loadExtras()]);
  $("#ptr").classList.remove("spin", "show"); toast("Feed atualizado");
});

// última visita: grava ao sair, para a próxima vez saber o que é novo
const stamp = () => store.set("lastVisit", Date.now());
addEventListener("pagehide", stamp);
document.addEventListener("visibilitychange", () => { if (document.hidden) stamp(); else { load(); loadExtras(); syncNow(); } });
setInterval(() => { load(); loadExtras(); }, 5 * 60 * 1000);
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.remove(); }, true);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
applyLook(); chips();
load().then(() => { if (!prefs.onboarded) onboarding(); });
loadExtras();
appReady = true;
syncNow();
