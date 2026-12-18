// @ts-check
/**
 * Ícones desenhados em canvas e registrados no MapLibre (sem arquivos de imagem nem fontes de ícones).
 * Cada ícone tem um fundo (forma) colorido e um símbolo branco ou escuro por cima.
 */
const PX = 2; // densidade: desenha em 2x para ficar nítido em telas de alta resolução
const S = 24; // tamanho lógico

/** @param {CanvasRenderingContext2D} c @param {string} fill */
function disc(c, fill, stroke = "#0b1433") {
  c.beginPath(); c.arc(12, 12, 10.5, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
  c.lineWidth = 1.6; c.strokeStyle = stroke; c.stroke();
}
/** @param {CanvasRenderingContext2D} c @param {string} fill */
function square(c, fill) {
  c.beginPath(); c.roundRect(2, 2, 20, 20, 4); c.fillStyle = fill; c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#0b1433"; c.stroke();
}
/** @param {CanvasRenderingContext2D} c @param {string} fill */
function hexagon(c, fill) {
  c.beginPath();
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c.lineTo(12 + 11 * Math.cos(a), 12 + 11 * Math.sin(a)); }
  c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#0b1433"; c.stroke();
}
/** @param {CanvasRenderingContext2D} c @param {string} fill */
function triangle(c, fill) {
  c.beginPath(); c.moveTo(12, 1.5); c.lineTo(23, 21.5); c.lineTo(1, 21.5); c.closePath();
  c.fillStyle = fill; c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#0b1433"; c.stroke();
}
/** @param {CanvasRenderingContext2D} c @param {string} fill */
function diamond(c, fill) {
  c.beginPath(); c.moveTo(12, 1); c.lineTo(23, 12); c.lineTo(12, 23); c.lineTo(1, 12); c.closePath();
  c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = "#0b1433"; c.stroke();
}

/** Símbolos (desenhados em branco/escuro sobre a forma). */
const GLYPHS = {
  /** âncora */
  anchor(c, ink) {
    c.strokeStyle = ink; c.lineWidth = 1.8; c.lineCap = "round";
    c.beginPath(); c.arc(12, 7, 1.8, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(12, 9); c.lineTo(12, 18.5); c.stroke();
    c.beginPath(); c.moveTo(8.5, 11.5); c.lineTo(15.5, 11.5); c.stroke();
    c.beginPath(); c.arc(12, 13, 5.5, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
  },
  /** avião visto de cima */
  plane(c, ink) {
    c.fillStyle = ink;
    c.fill(new Path2D("M12 4.2c.6 0 1 .7 1 1.6v4.1l5.8 3.5v1.5l-5.8-1.8v3.3l1.7 1.3v1.2L12 18.3l-2.7.6v-1.2l1.7-1.3v-3.3l-5.8 1.8v-1.5l5.8-3.5V5.8c0-.9.4-1.6 1-1.6z"));
  },
  /** estrela (exército) */
  star(c, ink) {
    c.fillStyle = ink; c.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 3.2 : 7.2, a = -Math.PI / 2 + (i * Math.PI) / 5; c.lineTo(12 + r * Math.cos(a), 12.6 + r * Math.sin(a)); }
    c.closePath(); c.fill();
  },
  /** trifólio de radiação (nuclear) */
  trefoil(c, ink) {
    c.fillStyle = ink;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      c.beginPath(); c.moveTo(12, 12.8); c.arc(12, 12.8, 7.8, a - 0.52, a + 0.52); c.closePath(); c.fill();
    }
    c.beginPath(); c.arc(12, 12.8, 2.6, 0, Math.PI * 2); c.fillStyle = "#f7e463"; c.fill();
    c.beginPath(); c.arc(12, 12.8, 1.6, 0, Math.PI * 2); c.fillStyle = ink; c.fill();
  },
  dot(c, ink) { c.fillStyle = ink; c.beginPath(); c.arc(12, 12, 3, 0, Math.PI * 2); c.fill(); },
  /** porta-aviões (casco com convés) */
  carrier(c, ink) {
    c.fillStyle = ink; c.beginPath(); c.moveTo(4, 10); c.lineTo(20, 10); c.lineTo(18, 15.5); c.lineTo(6, 15.5); c.closePath(); c.fill();
    c.fillRect(14, 6.5, 2.6, 3.5);
  },
  ship(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M12 3.5l3.6 5.6v9.4L12 21l-3.6-2.5V9.1z")); },
  radar(c, ink) {
    c.strokeStyle = ink; c.lineWidth = 1.6;
    for (const r of [3, 6]) { c.beginPath(); c.arc(12, 13, r, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    c.beginPath(); c.moveTo(12, 13); c.lineTo(16.5, 7.5); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(12, 13, 1.6, 0, 7); c.fill();
  },
  factory(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M5 18V9l4 2.5V9l4 2.5V9l4 2.5V6h2v12z")); },
  port(c, ink) { c.fillStyle = ink; c.fillRect(6, 13, 12, 4); c.fillRect(8, 8, 3, 5); c.fillRect(12, 10, 3, 3); },
  airport(c, ink) { GLYPHS.plane(c, ink); },
  rocket(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M12 3.5c2.5 2 3.5 5 3.5 8.5l1.8 2.5v3l-3-1.3h-4.6l-3 1.3v-3l1.8-2.5c0-3.5 1-6.5 3.5-8.5z")); },
  dish(c, ink) {
    c.strokeStyle = ink; c.lineWidth = 1.8; c.beginPath(); c.arc(11, 10, 5.5, Math.PI * 0.25, Math.PI * 1.25); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(11, 14); c.lineTo(11, 19); c.moveTo(8, 19); c.lineTo(14, 19); c.stroke();
  },
  power(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M13.5 3.5L7 13.5h4.2L10 20.5l7-10.5h-4.4z")); },
  refinery(c, ink) { c.fillStyle = ink; c.fillRect(6, 7, 3, 11); c.fillRect(10.5, 10, 3, 8); c.fillRect(15, 5, 3, 13); },
  server(c, ink) { c.fillStyle = ink; for (const y of [6, 10.5, 15]) c.fillRect(6, y, 12, 3); },
  dam(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M5 7h14l-3 11H8z")); },
  mineral(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M12 4l6 5-6 11-6-11z")); },
  chip(c, ink) {
    c.fillStyle = ink; c.fillRect(8, 8, 8, 8);
    for (let i = 0; i < 3; i++) { c.fillRect(9 + i * 2.6, 5, 1.2, 2.5); c.fillRect(9 + i * 2.6, 17, 1.2, 2.5); c.fillRect(5, 9 + i * 2.6, 2.5, 1.2); c.fillRect(17, 9 + i * 2.6, 2.5, 1.2); }
  },
  bank(c, ink) { c.fillStyle = ink; c.fill(new Path2D("M12 4l7 4H5zM6 9.5h2v6H6zm5 0h2v6h-2zm5 0h2v6h-2zM5 17h14v2H5z")); },
};

/**
 * Definição de cada ícone: forma de fundo, cor e símbolo.
 * @type {Record<string, { shape: "disc"|"square"|"hexagon"|"triangle"|"diamond"|"none", fill: string, glyph: keyof typeof GLYPHS, ink?: string }>}
 */
export const ICONS = {
  "base-naval": { shape: "disc", fill: "#4ea8ff", glyph: "anchor", ink: "#0b1433" },
  "base-aerea": { shape: "square", fill: "#4fc1c6", glyph: "plane", ink: "#0b1433" },
  "base-exercito": { shape: "hexagon", fill: "#94d82d", glyph: "star", ink: "#0b1433" },
  "base-nuclear": { shape: "triangle", fill: "#f7e463", glyph: "trefoil", ink: "#0b1433" },
  "carrier": { shape: "disc", fill: "#1c7ed6", glyph: "carrier", ink: "#fff" },
  "radar": { shape: "disc", fill: "#e8452c", glyph: "radar", ink: "#fff" },
  "plane": { shape: "none", fill: "#16a085", glyph: "plane" },
  "ship": { shape: "none", fill: "#74c0fc", glyph: "ship" },
  "ship-dark": { shape: "none", fill: "#868e96", glyph: "ship" },
  "diamond": { shape: "diamond", fill: "#f7e463", glyph: "dot", ink: "#0b1433" },
  "factory": { shape: "square", fill: "#e599f7", glyph: "factory", ink: "#0b1433" },
  "port": { shape: "disc", fill: "#66d9e8", glyph: "port", ink: "#0b1433" },
  "airport": { shape: "disc", fill: "#bac8ff", glyph: "airport", ink: "#0b1433" },
  "rocket": { shape: "disc", fill: "#e599f7", glyph: "rocket", ink: "#0b1433" },
  "dish": { shape: "disc", fill: "#b197fc", glyph: "dish", ink: "#0b1433" },
  "power": { shape: "disc", fill: "#ffe066", glyph: "power", ink: "#0b1433" },
  "refinery": { shape: "square", fill: "#f76707", glyph: "refinery", ink: "#fff" },
  "server": { shape: "square", fill: "#38d9a9", glyph: "server", ink: "#0b1433" },
  "dam": { shape: "disc", fill: "#4dabf7", glyph: "dam", ink: "#0b1433" },
  "mineral": { shape: "disc", fill: "#c0eb75", glyph: "mineral", ink: "#0b1433" },
  "chip": { shape: "square", fill: "#63e6be", glyph: "chip", ink: "#0b1433" },
  "sat": { shape: "diamond", fill: "#d0bfff", glyph: "dot", ink: "#0b1433" },
  "dot": { shape: "disc", fill: "#e8452c", glyph: "dot", ink: "#fff" },
  "bank": { shape: "disc", fill: "#ffd8a8", glyph: "bank", ink: "#0b1433" },
};

/**
 * Desenha um ícone. `color` troca a cor de fundo (ou do símbolo, quando não há forma).
 * @param {string} name @param {string} [color]
 */
export function drawIcon(name, color) {
  const def = ICONS[name] || ICONS["base-naval"];
  const cv = document.createElement("canvas");
  cv.width = cv.height = S * PX;
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
  c.scale(PX, PX);
  const fill = color || def.fill;
  if (def.shape === "none") {
    // só o símbolo, com contorno escuro para destacar no fundo escuro
    c.save(); c.shadowColor = "rgba(0,0,0,.9)"; c.shadowBlur = 2; GLYPHS[def.glyph](c, fill); c.restore();
  } else {
    ({ disc, square, hexagon, triangle, diamond })[def.shape](c, fill);
    GLYPHS[def.glyph](c, def.ink || "#0b1433");
  }
  return c.getImageData(0, 0, S * PX, S * PX);
}

/**
 * Registra todos os ícones no mapa, mais variantes coloridas pedidas (ex.: "plane:#e8452c").
 * @param {any} map instância do MapLibre
 */
export function registerIcons(map) {
  for (const name of Object.keys(ICONS)) if (!map.hasImage(name)) map.addImage(name, drawIcon(name), { pixelRatio: PX });
  // ícones com cor variável são criados sob demanda
  map.on("styleimagemissing", (e) => {
    const [name, color] = String(e.id).split(":");
    if (ICONS[name] && !map.hasImage(e.id)) map.addImage(e.id, drawIcon(name, color), { pixelRatio: PX });
  });
}
