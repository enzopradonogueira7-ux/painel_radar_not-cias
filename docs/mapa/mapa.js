/* Mapa geopolítico do Radar. Sem build: Leaflet + topojson pela CDN.
   Lê data/*.json (bases, alianças, regiões; editáveis), ../data/map/air.json e ships.json
   (coletados de hora em hora pelo robô) e ../data/feed.json (notícias do Radar). */
"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = new Intl.NumberFormat("pt-BR");

/* ---------- preferências (tema compartilhado com o Radar) ---------- */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const mp = Object.assign({
  ally: "otan",
  layers: { bases: true, pontos: true, zonas: true, air: true, trails: false, ships: true, news: true },
  hiddenOps: [], hiddenRoles: [], hiddenShips: [],
  view: null,
}, store.get("mapPrefs", {}));
const saveMp = () => store.set("mapPrefs", mp);

function isDark() {
  const t = (store.get("prefs", {}) || {}).theme || "auto";
  return t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
}
function applyTheme() {
  const t = (store.get("prefs", {}) || {}).theme || "auto";
  if (t === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  $("#themeBtn").textContent = isDark() ? "☀" : "☾";
  document.querySelector('meta[name="theme-color"]').content = isDark() ? "#0b1433" : "#ffffff";
}
$("#themeBtn").onclick = () => {
  const p = store.get("prefs", {}) || {};
  p.theme = isDark() ? "light" : "dark";
  store.set("prefs", p);
  applyTheme(); setBase();
};

/* ---------- mapa ---------- */
const map = L.map("map", { worldCopyJump: true, minZoom: 1, maxZoom: 12, zoomControl: true, preferCanvas: true })
  .setView(mp.view?.c || [25, 15], mp.view?.z || (innerWidth < 760 ? 2 : 3));
map.on("moveend", () => { mp.view = { c: [map.getCenter().lat, map.getCenter().lng], z: map.getZoom() }; saveMp(); });
let baseLayer;
// Mapa de fundo: OpenStreetMap (grátis, sem chave). O CARTO passou a exigir chave e marca "API key required".
// No tema escuro as mesmas imagens são invertidas por CSS.
function setBase() {
  if (!baseLayer) baseLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  map.getContainer().classList.toggle("dark-tiles", isDark());
}
applyTheme(); setBase();
map.createPane("countries").style.zIndex = 350;
map.createPane("zones").style.zIndex = 380;

/* ---------- utilidades ---------- */
async function getJSON(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}
function ago(ts) {
  if (!ts) return "—";
  const m = Math.round((Date.now() / 1000 - ts) / 60);
  if (m < 1) return "agora";
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
}
function toast(msg, ms = 3500) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}
function openSheet(id) {
  const el = document.getElementById(id); el.hidden = false;
  if (id === "panel") $("#layersBtn").setAttribute("aria-expanded", "true");
  if (innerWidth < 760) document.getElementById(id === "panel" ? "info" : "panel").hidden = true;
}
function closeSheet(id) {
  document.getElementById(id).hidden = true;
  if (id === "panel") $("#layersBtn").setAttribute("aria-expanded", "false");
  if (id === "info") clearSelection();
}
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => closeSheet(b.dataset.close)));
$("#layersBtn").onclick = () => ($("#panel").hidden ? openSheet("panel") : closeSheet("panel"));
addEventListener("keydown", (e) => { if (e.key === "Escape") { closeSheet("info"); closeSheet("panel"); } });
function showInfo(title, html) {
  $("#infoTitle").textContent = title; $("#infoBody").innerHTML = html; openSheet("info");
  $("#info").scrollTop = 0;
}
function spark(points, color) {
  if (!points || points.length < 2) return '<p class="muted">O gráfico aparece depois de algumas coletas.</p>';
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys, 1);
  const pts = points.map((p) => `${((p[0] - x0) / (x1 - x0 || 1) * 300).toFixed(1)},${(52 - p[1] / y1 * 48).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 300 56" preserveAspectRatio="none" role="img" aria-label="Variação nos últimos dias"><polyline fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" points="${pts}"/></svg>`;
}

/* ---------- notícias do Radar ---------- */
let feed = [];
const MIL_RE = /\b(military|militar(es)?|army|exército|navy|marinha|air ?force|força aérea|troops?|tropas?|soldiers?|soldados?|missiles?|m[ií]sseis|m[ií]ssil|drones?|airstrikes?|strikes?|ataques?( aéreos?)?|bombardeio|bombing|shelling|warships?|navio de guerra|fighter jets?|caças?|bombers?|bombardeiros?|nuclear|invasion|invasão|offensive|ofensiva|artillery|artilharia|nato|otan|war|guerra|ceasefire|cessar-fogo|frigate|fragata|destroyer|submarines?|submarinos?|aircraft carrier|porta-aviões|defense ministry|ministério da defesa|pentagon|pentágono|exercises|exercícios|mobiliza\w*|deploy\w*)\b/i;
const itemText = (it) => `${it.title || ""} ${it.titleEn || ""} ${it.summary || ""}`;
function newsList(items, n = 6) {
  if (!items.length) return '<p class="muted">Nenhuma notícia sobre isso no Radar nas últimas 48 h.</p>';
  return `<ul class="news">${items.slice(0, n).map((it) => `<li><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.titleEn && it.lang !== "pt" && it.lang !== "en" ? it.titleEn : it.title)}</a><small>${esc(it.source)} · ${ago(Date.parse(it.date) / 1000)}</small></li>`).join("")}</ul>`;
}
function newsByKeys(keys) {
  if (!keys?.length) return [];
  const re = new RegExp(`\\b(${keys.map((k) => k.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");
  return feed.filter((it) => re.test(itemText(it)));
}

/* ---------- países e alianças ---------- */
let countriesLayer, countryFeatures = [], allies = [], centroids = {}, names = {};
const CENTER_FIX = { "840": [39, -98], "643": [61, 95], "250": [46.6, 2.4], "578": [61, 9], "124": [57, -100], "528": [52.2, 5.5], "554": [-41.5, 172.5], "208": [56, 10], "360": [-2, 118], "152": [-33, -71], "036": [-25, 134], "156": [35, 103] };
const NAMES_PT = { "840": "Estados Unidos", "643": "Rússia", "156": "China", "076": "Brasil", "826": "Reino Unido", "250": "França", "276": "Alemanha", "380": "Itália", "724": "Espanha", "392": "Japão", "356": "Índia", "804": "Ucrânia", "376": "Israel", "364": "Irã", "792": "Turquia", "032": "Argentina", "124": "Canadá", "484": "México", "682": "Arábia Saudita", "784": "Emirados Árabes", "410": "Coreia do Sul", "408": "Coreia do Norte", "158": "Taiwan", "036": "Austrália", "710": "África do Sul", "818": "Egito", "616": "Polônia", "112": "Belarus", "586": "Paquistão", "360": "Indonésia", "608": "Filipinas", "704": "Vietnã", "862": "Venezuela", "170": "Colômbia", "152": "Chile", "604": "Peru", "068": "Bolívia", "600": "Paraguai", "858": "Uruguai", "887": "Iêmen", "760": "Síria", "422": "Líbano", "368": "Iraque", "729": "Sudão", "180": "Rep. Dem. do Congo", "566": "Nigéria", "231": "Etiópia", "528": "Países Baixos", "056": "Bélgica", "752": "Suécia", "246": "Finlândia", "578": "Noruega", "208": "Dinamarca", "300": "Grécia", "620": "Portugal", "642": "Romênia", "348": "Hungria", "040": "Áustria", "756": "Suíça", "372": "Irlanda", "304": "Groenlândia", "398": "Cazaquistão", "860": "Uzbequistão", "051": "Armênia", "031": "Azerbaijão", "268": "Geórgia", "634": "Catar", "414": "Kuwait", "512": "Omã", "048": "Bahrein", "400": "Jordânia", "434": "Líbia", "012": "Argélia", "504": "Marrocos", "788": "Tunísia", "466": "Mali", "854": "Burkina Faso", "562": "Níger", "148": "Chade", "706": "Somália", "262": "Djibuti", "232": "Eritreia", "764": "Tailândia", "458": "Malásia", "702": "Singapura", "104": "Mianmar", "116": "Camboja", "418": "Laos", "050": "Bangladesh", "144": "Sri Lanka", "524": "Nepal", "004": "Afeganistão", "192": "Cuba", "554": "Nova Zelândia", "203": "Rep. Tcheca", "703": "Eslováquia", "705": "Eslovênia", "191": "Croácia", "688": "Sérvia", "100": "Bulgária", "233": "Estônia", "428": "Letônia", "440": "Lituânia", "498": "Moldávia", "352": "Islândia" };
function centroidOf(f) {
  if (CENTER_FIX[f.id]) return CENTER_FIX[f.id];
  const g = f.geometry; if (!g) return null;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let best = null, area = -1;
  for (const p of polys) {
    const ring = p[0]; let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
    a = Math.abs(a); if (a > area) { area = a; best = ring; }
  }
  let minX = 180, maxX = -180, minY = 90, maxY = -90;
  for (const [x, y] of best) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return [(minY + maxY) / 2, (minX + maxX) / 2];
}
// Polígonos que cruzam a linha de data (Rússia, Fiji) viram faixas no Leaflet: passa o lado oeste para +360.
function fixAntimeridian(f) {
  const g = f.geometry; if (!g) return;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  for (const p of polys) for (const ring of p) {
    let lo = 180, hi = -180; for (const c of ring) { lo = Math.min(lo, c[0]); hi = Math.max(hi, c[0]); }
    if (hi - lo > 180) for (const c of ring) if (c[0] < 0) c[0] += 360;
  }
  if (f.id === "643" || f.id === "242") for (const p of polys) for (const ring of p) {
    if (ring.every((c) => c[0] < -160)) for (const c of ring) c[0] += 360;
  }
}
function allyStyle(f) {
  const a = allies.find((x) => x.id === mp.ally);
  const base = { pane: "countries", weight: 0.6, color: isDark() ? "#2a377a" : "#c9cede", fillOpacity: 0, opacity: 0.7 };
  if (!a) return base;
  if (a.membros.includes(f.id)) return { ...base, fillColor: a.cor, fillOpacity: 0.55, color: a.cor, weight: 1 };
  if ((a.parceiros || []).includes(f.id)) return { ...base, fillColor: a.cor, fillOpacity: 0.22, color: a.cor, weight: 0.8, dashArray: "3 3" };
  return base;
}
function renderAllyBar() {
  const bar = $("#allyBar");
  bar.innerHTML = `<button data-a="" aria-pressed="${!mp.ally}">Sem aliança</button>` +
    allies.map((a) => `<button data-a="${a.id}" style="--ac:${a.cor}" aria-pressed="${mp.ally === a.id}" title="${esc(a.d)}">${esc(a.n)}</button>`).join("");
  bar.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    mp.ally = b.dataset.a; saveMp(); renderAllyBar(); countriesLayer?.setStyle(allyStyle);
    const a = allies.find((x) => x.id === mp.ally);
    if (a) toast(`${a.n}: ${a.membros.length} membros${a.parceiros ? ` e ${a.parceiros.length} parceiros/associados` : ""}. Toque num país para ver as alianças dele.`);
  };
}
function countryInfo(f) {
  const id = f.id, nm = names[id];
  const mine = allies.filter((a) => a.membros.includes(id)).map((a) => `<span class="tag" style="background:${a.cor}">${esc(a.n)}</span>`).join("");
  const part = allies.filter((a) => (a.parceiros || []).includes(id)).map((a) => `<span class="tag" style="background:${a.cor};opacity:.6">${esc(a.n)} (parceiro)</span>`).join("");
  const hosted = bases.filter((b) => b.pais.startsWith(nm) || b.pais.includes(`(${nm})`));
  const foreign = hosted.filter((b) => (OPS[b.op]?.pais || "") !== nm);
  const news = feed.filter((it) => (it.countries || []).includes(id));
  const mil = news.filter((it) => MIL_RE.test(itemText(it)));
  showInfo(nm, `
    <h3>Alianças e blocos</h3><p>${mine || part ? mine + part : '<span class="muted">Nenhuma das alianças deste mapa.</span>'}</p>
    ${hosted.length ? `<h3>Bases no mapa (${hosted.length})</h3><p>${hosted.map((b) => `${esc(b.n)} <small class="muted">(${esc(OPS[b.op]?.nome || b.op)})</small>`).join("<br>")}</p>${foreign.length ? `<p class="muted">${foreign.length} delas são de outro país.</p>` : ""}` : ""}
    <h3>Notícias militares no Radar (48 h)</h3>${newsList(mil)}
    ${news.length > mil.length ? `<p class="muted">${news.length} notícias citam o país no total.</p>` : ""}`);
}

/* ---------- bases ---------- */
let bases = [], basesLayer = L.layerGroup(), OPS = {};
const OP_COLORS = { US: "#2f6fd6", NATO: "#5aa9e6", RU: "#d63c2f", CN: "#e67e22", UK: "#8e44ad", FR: "#3949ab", TR: "#00897b", IN: "#f39c12", IL: "#00acc1", IR: "#2e7d32", KP: "#6d4c41", BR: "#43a047", JP: "#c2185b", TW: "#5c6bc0", AU: "#00796b" };
const OP_HOME = { US: "EUA", RU: "Rússia", CN: "China", UK: "Reino Unido", FR: "França", TR: "Turquia", IN: "Índia", IL: "Israel", IR: "Irã", KP: "Coreia do Norte", BR: "Brasil", JP: "Japão", TW: "Taiwan", AU: "Austrália" };
function drawBases() {
  basesLayer.clearLayers();
  for (const b of bases) {
    if (mp.hiddenOps.includes(b.op)) continue;
    L.circleMarker([b.lat, b.lon], { radius: 6, color: "#fff", weight: 1.5, fillColor: OP_COLORS[b.op] || "#777", fillOpacity: 0.95 })
      .bindTooltip(`${b.n} · ${OPS[b.op]?.nome || b.op}`)
      .on("click", () => showInfo(b.n, `
        <p><span class="tag" style="background:${OP_COLORS[b.op] || "#777"}">${esc(OPS[b.op]?.nome || b.op)}</span><span class="tag" style="background:#5d6478">${esc(b.tipo)}</span></p>
        <dl class="kv"><dt>Onde</dt><dd>${esc(b.pais)}</dd><dt>Posição</dt><dd>${b.lat.toFixed(2)}, ${b.lon.toFixed(2)} (aprox.)</dd></dl>
        <p>${esc(b.d)}</p>
        <div class="btnrow"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/@${b.lat},${b.lon},12z/data=!3m1!1e3">Ver satélite</a></div>
        <h3>Notícias no Radar</h3>${newsList(newsByKeys([b.n.split(" (")[0]]))}`))
      .addTo(basesLayer);
  }
}

/* ---------- pontos estratégicos e zonas ---------- */
let regioes = { pontos: [], zonas: [] }, ships = null, pontosLayer = L.layerGroup(), zonasLayer = L.layerGroup();
const ZONE_COLORS = { guerra: "#e8452c", tensão: "#f0a202" };
const chokeIcon = L.divIcon({ className: "choke", html: "<div></div>", iconSize: [22, 22], iconAnchor: [11, 11] });
function pontoInfo(p) {
  const r = ships?.regions?.[p.id], h = ships?.history?.[p.id] || [];
  const kinds = r ? Object.entries(r.kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<dt>${esc(k)}</dt><dd>${fmt.format(n)}</dd>`).join("") : "";
  showInfo(p.n, `
    <p>${esc(p.d)}</p>
    ${p.bbox ? (r ? `<h3>Navios na área agora (${ago(ships.ts)})</h3><dl class="kv"><dt>Total</dt><dd>${fmt.format(r.total)}${r.truncated ? "+" : ""}</dd>${kinds}</dl>
      <h3>Total de navios, últimos 7 dias</h3>${spark(h.map((x) => [x[0], x[1]]), "#3b4fd8")}
      <h3>Petroleiros, últimos 7 dias</h3>${spark(h.map((x) => [x[0], x[2]]), "#7f5a2a")}` : '<p class="muted">A contagem de navios aparece depois da primeira coleta do robô.</p>')
      : '<p class="muted">Sem contagem de navios aqui: a cobertura de AIS por antenas em terra é fraca nesta área.</p>'}
    <div class="btnrow"><a class="btn" target="_blank" rel="noopener" href="https://www.marinetraffic.com/en/ais/home/centerx:${p.lon}/centery:${p.lat}/zoom:8">Ao vivo no MarineTraffic</a></div>
    <h3>Notícias no Radar</h3>${newsList(newsByKeys(p.chaves))}`);
}
function drawRegions() {
  pontosLayer.clearLayers(); zonasLayer.clearLayers();
  for (const p of regioes.pontos) {
    L.marker([p.lat, p.lon], { icon: chokeIcon, keyboard: true, title: p.n, zIndexOffset: 500 }).bindTooltip(p.n).on("click", () => pontoInfo(p)).addTo(pontosLayer);
  }
  for (const z of regioes.zonas) {
    const c = ZONE_COLORS[z.nivel] || "#f0a202";
    const n = newsByKeys(z.chaves);
    L.circle([z.lat, z.lon], { pane: "zones", radius: z.raio * 1000, color: c, weight: 1.5, dashArray: z.nivel === "guerra" ? null : "5 5", fillColor: c, fillOpacity: 0.12 + Math.min(n.length, 30) / 150 })
      .bindTooltip(`${z.n}${n.length ? ` · ${n.length} notícias em 48 h` : ""}`)
      .on("click", () => showInfo(z.n, `<p><span class="tag" style="background:${c}">${z.nivel === "guerra" ? "conflito armado" : "tensão"}</span></p><p>${esc(z.d)}</p><h3>Notícias no Radar (48 h): ${n.length}</h3>${newsList(n, 8)}`))
      .addTo(zonasLayer);
  }
}

/* ---------- aviões militares ---------- */
let air = null, airLayer = L.layerGroup(), trailsLayer = L.layerGroup(), selTrail = null;
const ROLE_COLORS = { reabastecimento: "#16a085", vigilância: "#8e44ad", bombardeiro: "#c0392b", transporte: "#2f6fd6", caça: "#e67e22", helicóptero: "#7f8c8d", outros: "#0b1433" };
const PLANE = '<path d="M12 2c.8 0 1.3.9 1.3 2v5.2l7.7 4.6v2l-7.7-2.4v4.4l2.2 1.7v1.6L12 20.2l-3.5.9v-1.6l2.2-1.7v-4.4L3 15.8v-2l7.7-4.6V4c0-1.1.5-2 1.3-2z"/>';
function planeIcon(a) {
  const c = ROLE_COLORS[a.papel] || ROLE_COLORS.outros;
  const s = a.papel === "bombardeiro" || a.papel === "reabastecimento" || a.papel === "vigilância" ? 24 : 19;
  return L.divIcon({ className: "plane", iconSize: [s, s], iconAnchor: [s / 2, s / 2],
    html: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" style="transform:rotate(${a.trk || 0}deg)" fill="${c}" stroke="${isDark() ? "#0b1433" : "#fff"}" stroke-width="1">${PLANE}</svg>` });
}
function clearSelection() { if (selTrail) { map.removeLayer(selTrail); selTrail = null; } }
function trailOf(hex) {
  const pts = air?.tracks?.[hex]; if (!pts || pts.length < 2) return null;
  return L.polyline(pts.map((p) => [p[0], p[1]]), { color: "#e8452c", weight: 2.5, dashArray: "4 4" });
}
function planeInfo(a) {
  clearSelection();
  const t = trailOf(a.hex); if (t) selTrail = t.addTo(map);
  const pts = air?.tracks?.[a.hex] || [];
  showInfo(a.cs || a.reg || a.hex.toUpperCase(), `
    <p><span class="tag" style="background:${ROLE_COLORS[a.papel]}">${esc(a.papel)}</span>${a.pais ? `<span class="tag" style="background:#5d6478">${esc(a.pais)}</span>` : ""}</p>
    <dl class="kv">
      <dt>Modelo</dt><dd>${esc(a.desc || a.t || "—")}</dd>
      <dt>Matrícula</dt><dd>${esc(a.reg || "—")}</dd>
      <dt>Altitude</dt><dd>${a.alt == null ? "—" : a.alt === 0 ? "no solo" : fmt.format(Math.round(a.alt * 0.3048)) + " m"}</dd>
      <dt>Velocidade</dt><dd>${a.gs == null ? "—" : fmt.format(Math.round(a.gs * 1.852)) + " km/h"}</dd>
      <dt>Código ICAO</dt><dd>${esc(a.hex.toUpperCase())}</dd>
    </dl>
    <p class="muted">${pts.length > 1 ? `Linha tracejada: posições das últimas ${pts.length} coletas (até 24 h).` : "Primeira vez visto nas últimas 24 h."} Posição ${a.live ? "ao vivo" : "da coleta " + ago(air?.ts)}.</p>
    <div class="btnrow"><a class="btn" target="_blank" rel="noopener" href="https://globe.adsb.lol/?icao=${esc(a.hex)}">Ver ao vivo (adsb.lol)</a></div>`);
}
function drawAir() {
  airLayer.clearLayers(); trailsLayer.clearLayers();
  if (!air) return;
  for (const a of air.ac) {
    if (mp.hiddenRoles.includes(a.papel)) continue;
    L.marker([a.lat, a.lon], { icon: planeIcon(a), title: a.cs || a.t })
      .bindTooltip(`${a.cs || a.reg || a.hex} · ${a.t || "?"}${a.pais ? " · " + a.pais : ""}`)
      .on("click", () => planeInfo(a)).addTo(airLayer);
    if (mp.layers.trails) { const t = trailOf(a.hex); if (t) t.setStyle({ weight: 1.5, opacity: 0.55, color: ROLE_COLORS[a.papel] }).addTo(trailsLayer); }
  }
}
async function liveAir() {
  try {
    const d = await getJSON("https://api.adsb.lol/v2/mil");
    const ROLE = air?.roles || {}, ICAO = air?.icao || [];
    const paisOf = (h) => (ICAO.find(([lo, hi]) => lo <= h && h <= hi) || [])[2] || "";
    air = Object.assign({}, air || { tracks: {} }, {
      ts: Math.round(Date.now() / 1000), live: true,
      ac: d.ac.filter((a) => a.lat != null).map((a) => {
        const old = (air?.ac || []).find((x) => x.hex === a.hex);
        return { hex: a.hex, cs: (a.flight || "").trim(), reg: a.r || "", t: (a.t || "").toUpperCase(), desc: a.desc || "", lat: a.lat, lon: a.lon,
          alt: a.alt_baro === "ground" ? 0 : a.alt_baro, gs: a.gs, trk: a.track, pais: old?.pais || paisOf(String(a.hex).toLowerCase()), papel: old?.papel || ROLE[(a.t || "").toUpperCase()] || "outros", live: true };
      }),
    });
    drawAir(); updateFresh(); toast(`Ao vivo: ${air.ac.length} aviões militares agora.`);
  } catch {
    toast("A fonte ao vivo não respondeu neste navegador. Fica a coleta de hora em hora.");
  }
}

/* ---------- navios ---------- */
let shipsLayer = L.layerGroup();
const SHIP_COLORS = { militar: "#e8452c", "polícia/guarda": "#f0a202", petroleiro: "#3e2723", carga: "#2f6fd6" };
function drawShips() {
  shipsLayer.clearLayers();
  if (!ships) return;
  for (const s of ships.ships) {
    if (mp.hiddenShips.includes(s.k)) continue;
    const c = SHIP_COLORS[s.k] || "#777";
    L.circleMarker([s.lat, s.lon], { radius: s.k === "militar" ? 6 : 4, color: isDark() ? "#0b1433" : "#fff", weight: 1, fillColor: c, fillOpacity: 0.9 })
      .bindTooltip(`${s.n || "Sem nome"} · ${s.k}`)
      .on("click", () => showInfo(s.n || `MMSI ${s.mmsi}`, `
        <p><span class="tag" style="background:${c}">${esc(s.k)}</span></p>
        <dl class="kv"><dt>MMSI</dt><dd>${esc(s.mmsi)}</dd><dt>Velocidade</dt><dd>${s.sog == null ? "—" : s.sog + " nós"}</dd><dt>Rumo</dt><dd>${s.cog == null ? "—" : Math.round(s.cog) + "°"}</dd>
        <dt>Área</dt><dd>${esc(regioes.pontos.find((p) => p.id === s.r)?.n || s.r)}</dd><dt>Visto</dt><dd>${s.seen ? esc(String(s.seen).replace("T", " ").slice(0, 16)) + " UTC" : ago(ships.ts)}</dd></dl>
        <div class="btnrow"><a class="btn" target="_blank" rel="noopener" href="https://www.marinetraffic.com/en/ais/details/ships/mmsi:${esc(s.mmsi)}">Ficha no MarineTraffic</a></div>
        <p class="muted">Dados AIS: ${esc(ships.source)}${ships.feeds?.length ? " (" + esc(ships.feeds.slice(0, 4).join(", ")) + ")" : ""}.</p>`))
      .addTo(shipsLayer);
  }
}

/* ---------- notícias militares por país ---------- */
let newsLayer = L.layerGroup();
function drawNews() {
  newsLayer.clearLayers();
  const by = {};
  for (const it of feed) if (MIL_RE.test(itemText(it))) for (const c of it.countries || []) (by[c] ||= []).push(it);
  for (const [id, items] of Object.entries(by)) {
    const c = centroids[id]; if (!c) continue;
    L.circleMarker(c, { radius: 5 + Math.sqrt(items.length) * 3, color: "#e8452c", weight: 1.5, fillColor: "#e8452c", fillOpacity: 0.25 })
      .bindTooltip(`${names[id] || id}: ${items.length} notícias militares (48 h)`)
      .on("click", () => showInfo(`${names[id] || id}: notícias militares`, `<p class="muted">${items.length} matérias do Radar nas últimas 48 h.</p>${newsList(items, 12)}`))
      .addTo(newsLayer);
  }
}

/* ---------- painel de camadas ---------- */
const LAYERS = [
  ["bases", "Bases militares", () => basesLayer, "#2f6fd6", () => `${bases.length} instalações`],
  ["pontos", "Pontos estratégicos", () => pontosLayer, "#0b1433", () => "estreitos, canais e portos"],
  ["zonas", "Zonas de conflito e tensão", () => zonasLayer, "#e8452c", () => "cor mais forte = mais notícias"],
  ["air", "Aviões militares", () => airLayer, "#16a085", () => air ? `${air.ac.length} no ar · ${ago(air.ts)}` : "aguardando a 1ª coleta"],
  ["trails", "Rastros de 24 h dos aviões", () => trailsLayer, "#e8452c", () => "linhas com as posições anteriores"],
  ["ships", "Navios nos pontos estratégicos", () => shipsLayer, "#3e2723", () => ships ? `${ships.ships.length} militares, petroleiros e cargueiros · ${ago(ships.ts)}` : "aguardando a 1ª coleta"],
  ["news", "Notícias militares (Radar)", () => newsLayer, "#e8452c", () => "círculo maior = mais matérias em 48 h"],
];
function syncLayers() {
  for (const [k, , get] of LAYERS) {
    const on = mp.layers[k] && !(k === "trails" && !mp.layers.air);
    if (on && !map.hasLayer(get())) get().addTo(map);
    if (!on && map.hasLayer(get())) map.removeLayer(get());
  }
}
function chipGroup(title, items, hidden, colors, labels, after) {
  return `<h3>${title}</h3><div class="fchips" data-g="${after}">${items.map((k) => `<button data-k="${esc(k)}" aria-pressed="${!hidden.includes(k)}"><i style="background:${colors[k] || "#777"}"></i>${esc(labels?.[k] || k)}</button>`).join("")}</div>`;
}
function renderPanel() {
  $("#layerList").innerHTML = LAYERS.map(([k, n, , c, sub]) => `<label><input type="checkbox" data-l="${k}" ${mp.layers[k] ? "checked" : ""}><span class="sw" style="background:${c}"></span><span>${n}<small>${sub()}</small></span></label>`).join("") +
    `<div class="btnrow"><button class="btn" id="liveBtn">Atualizar aviões ao vivo</button></div>`;
  const ops = [...new Set(bases.map((b) => b.op))];
  $("#filters").innerHTML =
    chipGroup("Bases: de qual país", ops, mp.hiddenOps, OP_COLORS, Object.fromEntries(ops.map((o) => [o, OPS[o]?.nome || o])), "hiddenOps") +
    chipGroup("Aviões: função", Object.keys(ROLE_COLORS), mp.hiddenRoles, ROLE_COLORS, null, "hiddenRoles") +
    chipGroup("Navios: tipo", Object.keys(SHIP_COLORS), mp.hiddenShips, SHIP_COLORS, null, "hiddenShips") +
    `<p class="legend-note">Zonas: linha cheia = conflito armado; tracejada = tensão. Losango = ponto estratégico.</p>`;
  $("#liveBtn").onclick = liveAir;
}
$("#layerList").addEventListener("change", (e) => {
  const k = e.target.dataset.l; if (!k) return;
  mp.layers[k] = e.target.checked; saveMp(); syncLayers();
});
$("#filters").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-k]"); if (!b) return;
  const g = b.parentElement.dataset.g, k = b.dataset.k, list = mp[g];
  const i = list.indexOf(k); if (i >= 0) list.splice(i, 1); else list.push(k);
  b.setAttribute("aria-pressed", String(i >= 0)); saveMp();
  ({ hiddenOps: drawBases, hiddenRoles: drawAir, hiddenShips: drawShips })[g]();
});

function updateFresh() {
  const el = $("#fresh");
  const parts = [];
  if (air) parts.push(`aviões ${air.live ? "ao vivo" : ago(air.ts)}`);
  if (ships) parts.push(`navios ${ago(ships.ts)}`);
  el.textContent = parts.length ? parts.join(" · ") : "aguardando a 1ª coleta";
  const newest = Math.max(air?.ts || 0, ships?.ts || 0);
  el.classList.toggle("old", !!newest && Date.now() / 1000 - newest > 3 * 3600);
}

/* ---------- carga ---------- */
async function load() {
  const [b, al, rg] = await Promise.all([getJSON("data/bases.json"), getJSON("data/aliancas.json"), getJSON("data/regioes.json")]);
  OPS = Object.fromEntries(Object.entries(b.operadores).map(([k, nome]) => [k, { nome, pais: OP_HOME[k] }]));
  bases = b.bases; allies = al.aliancas; regioes = rg;
  renderAllyBar(); drawBases(); drawRegions(); renderPanel(); syncLayers();

  const opt = await Promise.allSettled([
    getJSON("../data/map/air.json"), getJSON("../data/map/ships.json"), getJSON("../data/feed.json"),
    fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json").then((r) => r.json()),
  ]);
  if (opt[0].status === "fulfilled") air = opt[0].value;
  if (opt[1].status === "fulfilled") ships = opt[1].value;
  if (opt[2].status === "fulfilled") {
    const cut = Date.now() - 48 * 3600e3;
    feed = (opt[2].value.items || []).filter((it) => Date.parse(it.date) >= cut).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }
  if (opt[3].status === "fulfilled") {
    const topo = opt[3].value;
    countryFeatures = topojson.feature(topo, topo.objects.countries).features.filter((f) => f.id && f.id !== "010");
    for (const f of countryFeatures) fixAntimeridian(f);
    for (const f of countryFeatures) { names[f.id] = NAMES_PT[f.id] || f.properties?.name || f.id; centroids[f.id] = centroidOf(f); }
    countriesLayer = L.geoJSON(countryFeatures, { style: allyStyle, onEachFeature: (f, l) => l.on("click", () => countryInfo(f)) }).addTo(map);
  }
  drawAir(); drawShips(); drawNews(); drawRegions(); renderPanel(); updateFresh();
  if (!air && !ships) toast("Aviões e navios aparecem depois da primeira coleta do robô (até 1 hora).", 6000);
}
load().catch((e) => { console.error(e); toast("Não consegui carregar os dados do mapa. Tente de novo em instantes."); });
setInterval(updateFresh, 60000);
// recarrega aviões e navios a cada 15 min se a página ficar aberta
setInterval(async () => {
  try { air = await getJSON("../data/map/air.json"); ships = await getJSON("../data/map/ships.json"); drawAir(); drawShips(); updateFresh(); renderPanel(); } catch {}
}, 15 * 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js", { scope: "../" }).then((r) => r.update()).catch(() => {});
