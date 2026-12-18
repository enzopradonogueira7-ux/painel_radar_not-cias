# Mapa Estratégico: Fase 1 (inspeção e arquitetura)

## O que o repositório tem hoje
- Site estático no GitHub Pages, publicado a partir de `docs/` por `.github/workflows/collect.yml` (a cada 15 min).
- **Sem `package.json` e sem etapa de build**: HTML, CSS e JavaScript puro. As bibliotecas vêm da CDN jsDelivr com a versão fixada.
- Navegação: o Radar (`docs/index.html` + `app.js`) tem abas internas (Início, Para você, Recentes, Regiões…) e um botão 🌍 no topo que abre `docs/mapa/`.
- Visual: `docs/style.css` com variáveis de cor (`--navy`, `--blue`, `--teal`, `--sun`, `--red`, `light-dark()`), fontes Red Hat Display/Text, tema claro/escuro salvo em `localStorage.prefs.theme`.
- O mapa atual (`docs/mapa/`, Leaflet) já tem os dados coletados de hora em hora: `docs/data/map/air.json` (aviões militares, adsb.lol) e `ships.json` (navios, Open Waters AIS), feitos por `collector/mapa.py`.
- Service worker `docs/sw.js` (cache `radar-v4`) cobre também `/mapa/`.

## Decisões propostas
1. **O novo mapa substitui o atual no mesmo endereço** (`docs/mapa/`), aberto pelo mesmo botão 🌍. Os dados de aviões e navios do robô são reaproveitados.
2. **Continua sem build.** Usa módulos ES no navegador. A checagem de tipos é feita pelo TypeScript só para conferir o código (JSDoc + `checkJs`), num workflow separado que não mexe na publicação. O `package.json` novo tem só `typescript` como dependência de desenvolvimento.
3. **MapLibre GL JS 6 (WebGL) sozinho, sem deck.gl.** O MapLibre já faz clusters, linhas, polígonos e ícones. Os raios A2/AD e as órbitas são calculados em JavaScript como polígonos e linhas geodésicas. Com uma biblioteca a menos, o mapa fica mais leve no celular Android.
4. **Mapa de fundo: OpenFreeMap, estilo "dark"** (vetorial, grátis, sem chave), com troca para "positron" no tema claro.
5. **Dados carregados sob demanda**: cada camada é um JSON próprio, baixado só quando é ligada.

## Dependências novas
| Biblioteca | Versão | Onde | Para quê |
|---|---|---|---|
| maplibre-gl | 6.22.0 | CDN (jsDelivr) | motor WebGL do mapa |
| satellite.js | 6.x | CDN, só na Fase 4 | calcular órbitas a partir dos TLE |
| typescript | 5.9 | só no workflow de verificação | checar os tipos (não vai para o site) |

## Árvore de arquivos
```
package.json                       NOVO  (só devDependency: typescript)
tsconfig.json                      NOVO  (checkJs em docs/mapa/js)
types/mapa.d.ts                    NOVO  (Fase 1: tipagens completas)
.github/workflows/typecheck.yml    NOVO  (Fase 2: tsc --noEmit em cada push)
docs/index.html                    ALTERA (Fase 2: botão 🌍 vira aba "Mapa" na navegação)
docs/sw.js                         ALTERA (Fase 2: cache v5, arquivos do mapa)
docs/mapa/index.html               REESCRITO (Fase 2)
docs/mapa/mapa.css                 REESCRITO (Fase 2)
docs/mapa/js/
  main.js                 entrada: carrega preferências, monta mapa e painéis
  config/theaters.js      7 botões de câmera (Global, EUA, Europa/OTAN, Ucrânia/Rússia/Turquia, Oriente Médio, Índia/Paquistão, Indo-Pacífico)
  config/layers.js        registro das 39 camadas nos 6 grupos (LayerDefinition)
  config/airDefenseSpecs.js  ficha técnica dos sistemas (alcances)
  map/engine.js           MapLibre, fundo, sprites de ícones, eventos de clique/cursor
  map/render.js           transforma cada camada em fontes/estilos do MapLibre (clusters, LOD)
  map/geodesic.js         círculos geodésicos reais e arcos de círculo máximo
  ui/layerPanel.js        painel esquerdo: árvore dos 6 grupos, contadores, filtros (4 tipos de base, país, região)
  ui/search.js            busca instantânea em todas as camadas carregadas
  ui/inspector.js         painel direito: ficha detalhada
  ui/hud.js               legenda dinâmica + coordenadas do cursor
  data/loader.js          baixa e guarda os JSON por camada
  dataProviders/index.js  registro dos provedores
  dataProviders/staticFile.js, adsb.js, ais.js, radarNews.js        (Fase 2, já funcionam)
  dataProviders/celestrak.js, ngaMsi.js, faaNotam.js, acled.js, gfw.js  (Fase 4)
docs/mapa/data/
  geopolitics/  conflitos, disputas, aliancas, grupos-nao-estatais
  bases/        bases-navais, bases-aereas, bases-exercito, bases-nucleares
  militaryAssets/ grupos-navais, exercicios, defesa-aerea, navwarns, no-fly-zones, industria-belica
  maritimeAirSpace/ chokepoints, portos, navios-fantasma, areas-sts, pirataria, zee-rotas-articas,
                corredores-aereos, hubs-aeroportuarios, notams, espacoportos, satelites, estacoes-terrestres
  infrastructure/ cabos-submarinos, dutos, usinas, refinarias-gnl, data-centers-ixp, transmissao,
                corredores-terrestres, bacias-barragens
  economy/      minerais-criticos, semicondutores, centros-financeiros
collector/mapa.py                  ALTERA (Fase 4: NAVWARNs NGA, TLE CelesTrak, provedores com chave)
```
Os arquivos antigos `docs/mapa/mapa.js` e `docs/mapa/data/{bases,aliancas,regioes}.json` saem na Fase 2. O conteúdo deles migra para o formato novo.

## Fontes grátis e pagas por camada (resumo)
- Aviões militares: adsb.lol (grátis, já funciona). Pago: ADS-B Exchange (~US$ 10/mês), um pouco mais de cobertura.
- Navios: Open Waters (grátis, já funciona; fraca em alto-mar). Pago: AIS por satélite (Spire, MarineTraffic), planos empresariais.
- NAVWARNs: NGA MSI (grátis, sem chave).
- Satélites: CelesTrak (grátis, sem chave).
- NOTAMs: FAA NOTAM API (grátis, exige cadastro e chave). Fora dos EUA a cobertura é limitada; a cobertura mundial completa é paga.
- Conflitos: ACLED (grátis para uso não comercial, exige cadastro). Alternativa sem cadastro: UCDP (anual) e as notícias do Radar.
- Navios fantasma e STS: Global Fishing Watch (grátis não comercial, exige token). Sem token, a camada mostra as áreas conhecidas, sem os eventos.
- Cabos submarinos: TeleGeography (CC BY-NC-SA). Dutos: Global Energy Monitor (CC BY 4.0). Usinas: Global Power Plant Database (CC BY 4.0). IXPs: PeeringDB (grátis).
- Bases, ativos, grupos navais, A2/AD: listas curadas de fontes abertas (FAS, IISS, CSIS, USNI, documentos oficiais), com data e grau de confiança em cada item. Não há API grátis. As pagas (Janes) custam milhares de dólares por ano.

## Limites a deixar claros
- **Posição de porta-aviões não é ao vivo**: navios de guerra desligam o AIS. A fonte aberta mais usada é o USNI Fleet Tracker, semanal. O mapa mostra a última posição conhecida e a data dela.
- **"Ativos presentes" vem de fontes abertas**: unidades e modelos publicados oficialmente ou por institutos. Números de ogivas são estimativas (FAS). Cada item traz o grau de confiança.
- Os dados de referência vão até meados de 2026. O que mudou depois entra pelas notícias do Radar e pelos provedores ao vivo.

## Situação da Fase 3 (18/12/2026)

- Bases: 72 navais, 109 aéreas, 70 do exército e 67 nucleares, cada uma com operador, anfitrião, força, comando, situação e lista de ativos (unidades, modelos, quantidades, presença e grau de confiança).
- Ativos militares: 18 grupos navais (posições do USNI de 14/12/2026; porta-aviões de outros países no porto-base quando a posição não é pública), 45 sítios de defesa aérea e antimíssil, 16 exercícios, 14 zonas de exclusão aérea e 53 fábricas e estaleiros de armamento.
- NAVWARNs ficam para o robô do NGA MSI na Fase 4, porque mudam todos os dias.
- Dados compilados de fontes abertas (IISS, FAS, CSIS, USNI, sites oficiais e imprensa) até meados de 2026. Números em texto são aproximações; ogivas são estimativas da FAS.

## Situação da Fase 4 (18/12/2026)

- Infraestrutura: 19 cabos submarinos, 20 dutos, 20 usinas, 24 refinarias e terminais de GNL, 16 data centers e IXPs, 10 interligações elétricas, 9 corredores terrestres e 10 bacias e barragens disputadas.
- Mar, ar e espaço: 34 portos, 9 zonas de pirataria e ataques a navios, 8 áreas de transferência navio-a-navio, 3 rotas árticas e a ZEE do Brasil, 8 corredores aéreos e desvios, 22 aeroportos, 28 espaçoportos e 21 estações terrestres.
- Geopolítica e economia: 25 disputas territoriais, 20 grupos armados não estatais, linha de frente aproximada da Ucrânia (meados de 2026), 33 minas e refinarias de minerais críticos, 35 instalações de semicondutores e 28 bolsas, bancos centrais e câmaras.
- Robô `collector/mapa_fontes.py`, dentro do `collect.yml`, com intervalo mínimo por fonte:

| Camada | Fonte | Chave | A cada |
|---|---|---|---|
| Satélites | CelesTrak (elementos OMM, propagação no robô) | não | 3 h |
| Testes de mísseis (NAVWARNs) | NGA MSI, avisos de navegação ativos | não | 3 h |
| Pirataria (ataques do último ano) | NGA MSI, ASAM | não | 12 h |
| Conflitos (eventos de 30 dias) | ACLED | grátis com cadastre: `ACLED_EMAIL` e `ACLED_PASSWORD` | 24 h |
| Navios fantasma | Global Fishing Watch, eventos de AIS desligado | grátis, uso não comercial: `GFW_TOKEN` | 24 h |
| NOTAMs | FAA NOTAM API | grátis com cadastro: `FAA_CLIENT_ID` e `FAA_CLIENT_SECRET` | 3 h |

- As chaves ficam só nos segredos do repositório (Settings → Secrets and variables → Actions). O site nunca vê a chave: recebe só o JSON pronto em `docs/data/map/<camada>.json`.
- Sem chave, a camada mostra os dados curados e a nota "desligado"; com erro de rede, o robô mantém o arquivo anterior.
- Fichas passaram a mostrar o resumo (`description`) de cada item e rótulos legíveis para tipos, países e datas.
- Alternativas pagas, se um dia fizer sentido: ACLED comercial (uso empresarial), Spire ou MarineTraffic (AIS por satélite, cobre o Mar Vermelho), Kpler (frota fantasma), LeoLabs (rastreamento de satélites), Flightradar24 Business.
