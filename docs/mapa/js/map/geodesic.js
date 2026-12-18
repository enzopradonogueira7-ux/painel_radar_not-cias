// @ts-check
/**
 * Geometria na esfera: círculos com raio geodésico real (para bolhas A2/AD, áreas de exercício e NAVWARNs)
 * e arcos de círculo máximo (rotas longas). As longitudes saem contínuas (podem passar de 180) para o
 * MapLibre desenhar certo quem cruza a linha de data.
 */
const R_EARTH_KM = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/**
 * Ponto de destino a partir de origem, rumo (graus) e distância (km).
 * @param {[number, number]} origin [lng, lat]
 * @param {number} bearingDeg
 * @param {number} distKm
 * @returns {[number, number]}
 */
export function destination(origin, bearingDeg, distKm) {
  const d = distKm / R_EARTH_KM, b = rad(bearingDeg);
  const la1 = rad(origin[1]), lo1 = rad(origin[0]);
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b));
  const lo2 = lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
  return [deg(lo2), deg(la2)];
}

/**
 * Anel de polígono para um círculo geodésico. Perto dos polos o raio é limitado para não virar o polígono.
 * @param {[number, number]} center
 * @param {number} radiusKm
 * @param {number} [steps]
 * @returns {[number, number][]}
 */
export function geodesicCircle(center, radiusKm, steps = 96) {
  const ring = [];
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    let p = destination(center, (360 * i) / steps, radiusKm);
    // mantém a longitude contínua em relação ao ponto anterior
    if (prev) while (p[0] - prev[0] > 180) p = [p[0] - 360, p[1]];
    if (prev) while (prev[0] - p[0] > 180) p = [p[0] + 360, p[1]];
    ring.push(p); prev = p;
  }
  ring[ring.length - 1] = ring[0];
  return ring;
}

/**
 * Distância entre dois pontos (km), fórmula de haversine.
 * @param {[number, number]} a @param {[number, number]} b
 */
export function distanceKm(a, b) {
  const dLa = rad(b[1] - a[1]), dLo = rad(b[0] - a[0]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLo / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.sqrt(h));
}

/**
 * Densifica uma linha seguindo o círculo máximo entre cada par de pontos.
 * @param {[number, number][]} path
 * @param {number} [stepKm]
 * @returns {[number, number][]}
 */
export function greatCirclePath(path, stepKm = 150) {
  /** @type {[number, number][]} */
  const out = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    const la1 = rad(a[1]), lo1 = rad(a[0]), la2 = rad(b[1]), lo2 = rad(b[0]);
    const d = distanceKm(a, b) / R_EARTH_KM;
    const n = Math.max(1, Math.ceil((d * R_EARTH_KM) / stepKm));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      if (d === 0) { out.push(a); continue; }
      const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
      const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
      const z = A * Math.sin(la1) + B * Math.sin(la2);
      out.push([deg(Math.atan2(y, x)), deg(Math.atan2(z, Math.sqrt(x * x + y * y)))]);
    }
  }
  out.push(path[path.length - 1]);
  return unwrap(out);
}

/** Deixa as longitudes contínuas ao longo da linha. @param {[number, number][]} pts */
export function unwrap(pts) {
  /** @type {[number, number][]} */
  const out = [];
  for (const p of pts) {
    let q = p;
    const prev = out[out.length - 1];
    if (prev) { while (q[0] - prev[0] > 180) q = [q[0] - 360, q[1]]; while (prev[0] - q[0] > 180) q = [q[0] + 360, q[1]]; }
    out.push(q);
  }
  return out;
}

/**
 * Formata coordenadas para o HUD: 23,550° S · 46,633° O
 * @param {number} lng @param {number} lat
 */
export function formatCoords(lng, lat) {
  const L = ((((lng + 180) % 360) + 360) % 360) - 180;
  const f = (v) => Math.abs(v).toFixed(3).replace(".", ",");
  return `${f(lat)}° ${lat >= 0 ? "N" : "S"} · ${f(L)}° ${L >= 0 ? "L" : "O"}`;
}
