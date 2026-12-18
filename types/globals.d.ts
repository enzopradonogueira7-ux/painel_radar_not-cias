/** Módulos e globais vindos da CDN, para o TypeScript conferir o código do mapa. */
declare module "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22.0/dist/maplibre-gl.mjs" {
  export * from "maplibre-gl";
}
/** topojson-client carregado por <script> (UMD). */
declare var topojson: { feature(topology: any, object: any): any };
