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
