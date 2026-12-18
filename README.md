# Radar de Notícias

Feed de notícias pessoal: um robô roda a cada 15 minutos no GitHub Actions, lê os jornais em
`collector/sources.json` (RSS e GDELT), marca tema e região, agrupa a mesma história contada por
vários veículos e publica o app em GitHub Pages. O app funciona no celular, no tablet e no
computador e pode ser instalado na tela inicial.

- `collector/collect.py`: coletor (só biblioteca padrão do Python).
- `collector/sources.json`: lista de fontes. Para incluir ou tirar um jornal, edite este arquivo.
- `docs/`: o app web (HTML, CSS e JavaScript, sem build).
- `.github/workflows/collect.yml`: agenda da coleta e publicação.

Rodar localmente: `python collector/collect.py` e abra `docs/` com um servidor estático
(`python -m http.server -d docs`).

## Mapa Estratégico (`docs/mapa/`)

Aba "Mapa" do site. MapLibre GL JS (WebGL) com fundo escuro do OpenFreeMap, grátis e sem chave. São 39 camadas
em 6 grupos (geopolítica, bases e ativos militares, tráfego marítimo, aéreo/espacial, infraestrutura,
economia), com busca, filtros, ficha detalhada e botões de câmera por teatro.

- `docs/mapa/js/`: código em módulos ES, sem build (`config/`, `map/`, `ui/`, `data/`, `dataProviders/`).
- `docs/mapa/data/<domínio>/<camada>.json`: dados de cada camada, editáveis à mão (formato em `types/mapa.d.ts`).
- `collector/mapa.py`: aviões militares (ADS-B, adsb.lol) e navios (Open Waters AIS) de hora em hora.
- `collector/mapa_fontes.py`: satélites (CelesTrak), avisos de navegação e ataques a navios (NGA MSI), sem chave; conflitos (ACLED),
  navios com AIS desligado (Global Fishing Watch) e NOTAMs (FAA) com chaves grátis guardadas nos segredos do repositório:
  `ACLED_EMAIL`, `ACLED_PASSWORD`, `GFW_TOKEN`, `FAA_CLIENT_ID`, `FAA_CLIENT_SECRET`. Sem a chave, a camada só fica desligada.
- Verificação de tipos: `npm ci && npm run typecheck` (também roda no GitHub Actions). Não faz parte da publicação.
- Plano das fases: `planejamento/mapa-estrategico.md`.

## Funcionalidades do app

Destaques do momento, fotos, prévia com linha do tempo e comparação entre países, modo compacto,
tema claro/escuro e tamanho de letra, seções por tema, colunas por região, mapa de calor, assuntos
em alta, agenda (`docs/events.json`), faixa de mercado (`data/markets.json`), seguir assuntos,
salvar e pastas com anotações, esconder histórias e silenciar veículos, "mais/menos como esta",
modos de leitura, busca avançada, novas desde a última visita, puxar para atualizar e ouvir as
manchetes. Tudo roda no navegador; as preferências ficam no próprio aparelho.

## Alertas no celular

Instale o app gratuito **ntfy** (Android ou iPhone), escolha um nome de canal difícil de adivinhar,
assine esse canal no app e coloque o mesmo nome em `collector/alerts.json` (`topic`). O robô avisa
quando uma história aparece em muitos veículos ou cita um dos `terms`.
