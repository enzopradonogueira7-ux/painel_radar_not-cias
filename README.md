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

## Mapa geopolítico (`docs/mapa/`)

Mapa-múndi interativo aberto pelo botão 🌍 do Radar: alianças (OTAN, UE, BRICS, OCX, OTSC, QUAD,
AUKUS, Cinco Olhos, G7, Mercosul, ASEAN, OPEP+), bases militares, pontos estratégicos (estreitos,
canais, Santos), zonas de conflito e tensão, aviões militares com rastro de 24 h, navios nos pontos
estratégicos e notícias militares do Radar por país.

- `collector/mapa.py`: roda junto com o Radar, mas só coleta quando a última coleta tem mais de 55 min.
  Aviões: ADS-B aberto (adsb.lol, reserva airplanes.live e adsb.fi). Navios: Open Waters AIS
  (anônimo, sem chave). Grava `docs/data/map/air.json` e `ships.json`.
- `docs/mapa/data/bases.json`, `aliancas.json`, `regioes.json`: listas editáveis à mão.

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
