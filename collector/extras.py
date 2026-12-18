"""Extras do coletor: tom da materia, paises citados, cotacoes de mercado e alertas no celular.

Tudo gratis e sem chave de API.
"""
from __future__ import annotations

import json
import re
import unicodedata
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path


def _norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", (text or "").lower())
    return "".join(c for c in text if not unicodedata.combining(c))


# ------------------------------------------------------------------ tom
# Lista curta de palavras positivas e negativas (pt e en). E uma estimativa grosseira,
# boa para comparar veiculos entre si, nao para julgar uma materia isolada.
POS = """alta sobe subiu avanca avanço cresce crescimento recorde lucro ganho acordo paz recupera recuperacao
melhora otimismo aprova aprovado vitoria sucesso expansao queda-da-inflacao alivio estabilidade investimento
rise rises rose gain gains growth record profit deal agreement peace recovery recovers improve improves optimism
approve approved win wins victory success expansion relief boost boosts surge surges rally rallies breakthrough""".split()
NEG = """queda cai caiu despenca crise guerra ataque morte mortos morre conflito sancao sancoes perda prejuizo
recessao inflacao desemprego tensao ameaca escandalo corrupcao fraude colapso falencia greve protesto violencia
fall falls fell drop drops plunge plunges crisis war attack attacks death deaths dead killed conflict sanction
sanctions loss losses recession inflation unemployment tension threat threatens scandal corruption fraud collapse
bankruptcy strike protest violence fear fears slump slumps crash warns warning""".split()
_POS, _NEG = set(_norm(" ".join(POS)).split()), set(_norm(" ".join(NEG)).split())


def tone(text: str) -> float:
    words = re.findall(r"[a-z]+", _norm(text))
    p = sum(w in _POS for w in words)
    n = sum(w in _NEG for w in words)
    return round((p - n) / (p + n), 2) if p + n else 0.0


# ------------------------------------------------------------------ paises
# Codigo ISO 3166 numerico (o mesmo do mapa) -> nomes em pt e en.
COUNTRIES = {
    "076": "brasil brazil brasilia brazilian brasileiro brasileira lula",
    "840": "estados unidos eua united states u.s. washington american americano americana trump white house casa branca",
    "124": "canada canadense canadian ottawa",
    "484": "mexico mexicano mexican",
    "032": "argentina argentino argentine buenos aires milei",
    "152": "chile chileno chilean",
    "170": "colombia colombiano colombian",
    "862": "venezuela venezuelano venezuelan maduro caracas",
    "604": "peru peruano peruvian",
    "858": "uruguai uruguay",
    "600": "paraguai paraguay",
    "068": "bolivia",
    "192": "cuba cubano cuban havana",
    "826": "reino unido united kingdom britain british britanico london londres",
    "250": "franca france french frances paris macron",
    "276": "alemanha germany german alemao berlin berlim",
    "380": "italia italy italian italiano rome roma",
    "724": "espanha spain spanish espanhol madrid",
    "620": "portugal portugues portuguese lisboa lisbon",
    "528": "holanda netherlands dutch amsterdam",
    "056": "belgica belgium belgian brussels bruxelas",
    "756": "suica switzerland swiss",
    "040": "austria",
    "616": "polonia poland polish warsaw varsovia",
    "752": "suecia sweden swedish",
    "578": "noruega norway norwegian",
    "246": "finlandia finland finnish",
    "208": "dinamarca denmark danish greenland groenlandia",
    "300": "grecia greece greek atenas athens",
    "348": "hungria hungary hungarian orban",
    "642": "romenia romania",
    "804": "ucrania ukraine ukrainian kiev kyiv zelensky",
    "643": "russia russian russo kremlin moscou moscow putin",
    "112": "belarus bielorrussia",
    "792": "turquia turkey turkish ancara ankara erdogan",
    "376": "israel israeli israelense netanyahu jerusalem tel aviv",
    "275": "palestina palestine palestinian palestino gaza cisjordania west bank",
    "422": "libano lebanon hezbollah",
    "760": "siria syria syrian damasco damascus",
    "368": "iraque iraq iraqi baghdad bagda",
    "364": "iran iranian iraniano teera tehran",
    "682": "arabia saudita saudi arabia riyadh",
    "784": "emirados arabes united arab emirates uae dubai abu dhabi",
    "634": "catar qatar doha",
    "887": "iemen yemen houthi houthis",
    "818": "egito egypt egyptian cairo",
    "566": "nigeria",
    "710": "africa do sul south africa johannesburg pretoria",
    "231": "etiopia ethiopia",
    "404": "quenia kenya",
    "729": "sudao sudan",
    "012": "argelia algeria",
    "504": "marrocos morocco",
    "356": "india indian indiano nova delhi new delhi modi",
    "586": "paquistao pakistan",
    "004": "afeganistao afghanistan taliban",
    "156": "china chinese chines pequim beijing xi jinping shanghai",
    "158": "taiwan taipei taiwanese",
    "344": "hong kong",
    "392": "japao japan japanese japones toquio tokyo",
    "410": "coreia do sul south korea seoul seul",
    "408": "coreia do norte north korea pyongyang kim jong",
    "704": "vietna vietnam",
    "764": "tailandia thailand",
    "360": "indonesia",
    "608": "filipinas philippines",
    "458": "malasia malaysia",
    "702": "singapura singapore",
    "036": "australia australian sydney canberra",
    "554": "nova zelandia new zealand",
}
def _build():
    out = {}
    for code, names in COUNTRIES.items():
        # expressoes de varias palavras primeiro; o resto vira palavras soltas
        multi = re.findall(r"(?:estados unidos|united states|white house|casa branca|reino unido|united kingdom|"
                           r"buenos aires|tel aviv|west bank|arabia saudita|saudi arabia|emirados arabes|"
                           r"united arab emirates|abu dhabi|africa do sul|south africa|nova delhi|new delhi|"
                           r"xi jinping|hong kong|coreia do sul|south korea|coreia do norte|north korea|"
                           r"kim jong|nova zelandia|new zealand)", names)
        rest = names
        for m in multi:
            rest = rest.replace(m, " ")
        terms = multi + [w for w in rest.split() if len(w) > 2 or w in ("eua", "u.s.", "uae")]
        out[code] = re.compile(r"(?<![a-z0-9])(?:" + "|".join(re.escape(t) for t in sorted(set(terms), key=len, reverse=True)) + r")(?![a-z0-9])")
    return out


_COUNTRY_RE = _build()


def countries(text: str) -> list[str]:
    hay = _norm(text)
    return [code for code, rx in _COUNTRY_RE.items() if rx.search(hay)]


# ------------------------------------------------------------------ mercado
# Cotacoes com atraso de ~15 min. Fonte: grafico publico do Yahoo Finance (nao oficial). Se uma fonte falhar, o indicador some da faixa sem derrubar o resto.
YAHOO = [
    ("BRL=X", "Dólar", "R$"), ("EURBRL=X", "Euro", "R$"), ("BTC-USD", "Bitcoin", "US$"),
    ("^BVSP", "Ibovespa", "pts"), ("^GSPC", "S&P 500", "pts"), ("^STOXX50E", "Euro Stoxx 50", "pts"),
    ("^N225", "Nikkei", "pts"), ("BZ=F", "Petróleo Brent", "US$"), ("GC=F", "Ouro", "US$"),
    ("^TNX", "Juro EUA 10a", "%"), ("TIO=F", "Minério de ferro", "US$"),
]


def write_markets(path: Path, fetch) -> None:
    quotes = []
    for sym, name, unit in YAHOO:
        try:
            url = "https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(sym) + "?range=5d&interval=1d"
            meta = json.loads(fetch(url))["chart"]["result"][0]["meta"]
            price, prev = meta["regularMarketPrice"], meta.get("chartPreviousClose") or meta.get("previousClose")
            quotes.append({"name": name, "unit": unit, "price": price,
                           "change": round((price / prev - 1) * 100, 2) if prev else 0})
        except Exception as e:
            print(f"  mercado: {name} indisponivel:", str(e)[:120])
    indicators = bcb_indicators(fetch)
    if quotes or indicators:
        path.write_text(json.dumps({"generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                                    "quotes": quotes, "indicators": indicators}, ensure_ascii=False), encoding="utf-8")


# ------------------------------------------------------------------ alertas
def send_alerts(items: list[dict], cfg_path: Path, state_path: Path, fetch_previous: bool = True) -> None:
    """Manda notificacao pelo ntfy.sh (gratis) para historias grandes ou termos seguidos.

    Configuracao em collector/alerts.json. Sem "topic", nada e enviado.
    """
    import urllib.request
    try:
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return
    topic = (cfg.get("topic") or "").strip()
    if not topic:
        return
    try:
        sent = set(json.loads(state_path.read_text(encoding="utf-8")))
    except (FileNotFoundError, json.JSONDecodeError):
        sent = None  # primeira rodada: so registra, nao dispara uma enxurrada de avisos
    clusters: dict[str, list[dict]] = {}
    for it in items:
        clusters.setdefault(it["cluster"], []).append(it)
    terms = [_norm(t) for t in cfg.get("terms", []) if t.strip()]
    regions = set(cfg.get("regions", ["BR", "US", "EU"]))
    min_sources = int(cfg.get("minSources", 4))
    now = datetime.now(timezone.utc)
    picks = []
    for cid, group in clusters.items():
        newest = max(group, key=lambda i: i["date"])
        age_h = (now - datetime.fromisoformat(newest["date"].replace("Z", "+00:00"))).total_seconds() / 3600
        if age_h > 3:
            continue
        lead = next((i for i in group if i["via"] == "rss"), group[0])
        text = _norm(" ".join(i["title"] for i in group))
        hit = next((t for t in terms if re.search(r"(?<![a-z0-9])" + re.escape(t) + r"(?![a-z0-9])", text)), None)
        big = len({i["source"] for i in group}) >= min_sources and regions & set(sum((i["regions"] for i in group), []))
        if hit or big:
            picks.append((cid, lead, hit, len({i["source"] for i in group})))
    new_sent = set(sent or set()) | {p[0] for p in picks}
    if sent is not None:
        for cid, lead, hit, n in [p for p in picks if p[0] not in sent][: int(cfg.get("maxPerRun", 4))]:
            title = f"Você segue: {hit}" if hit else f"Destaque: {n} veículos"
            body = f"{lead['titleEn'] or lead['title']}\n{lead['source']}"
            qs = urllib.parse.urlencode({"title": title, "click": lead["url"], "tags": "newspaper"})
            req = urllib.request.Request("https://ntfy.sh/" + urllib.parse.quote(topic) + "?" + qs,
                                         data=body.encode("utf-8"), method="POST")
            try:
                urllib.request.urlopen(req, timeout=10).read()
            except Exception as e:
                print("  alerta nao enviado:", str(e)[:120])
    # guarda so os ultimos 2 dias de historias avisadas
    live = {it["cluster"] for it in items}
    state_path.write_text(json.dumps(sorted(new_sent & live)), encoding="utf-8")


# ------------------------------------------------------------------ indicadores do Banco Central (gratis, oficial)
BCB = [(432, "Selic (meta)", "% a.a."), (13522, "IPCA 12 meses", "%"), (24369, "Desemprego", "%"), (4390, "Selic no mês", "%")]


def bcb_indicators(fetch) -> list[dict]:
    out = []
    for code, name, unit in BCB[:3]:
        try:
            rows = json.loads(fetch(f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados/ultimos/2?formato=json"))
            last, prev = rows[-1], rows[-2] if len(rows) > 1 else rows[-1]
            v, p = float(last["valor"].replace(",", ".")), float(prev["valor"].replace(",", "."))
            out.append({"name": name, "unit": unit, "value": v, "prev": p, "date": last["data"]})
        except Exception as e:
            print(f"  indicador {name} indisponivel:", str(e)[:120])
    return out


# ------------------------------------------------------------------ foto da pagina (og:image)
OG_RE = re.compile(r"""<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*>""", re.I)
CONTENT_RE = re.compile(r"""content=["'](https://[^"']+)["']""", re.I)


def og_image(url: str) -> str | None:
    import urllib.request
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; PersonalNewsFeed/1.0)"})
    with urllib.request.urlopen(req, timeout=6) as r:
        head = r.read(150_000).decode("utf-8", "ignore")
    for tag in OG_RE.findall(head):
        m = CONTENT_RE.search(tag)
        if m:
            return html_unescape(m.group(1))
    return None


def html_unescape(s: str) -> str:
    import html
    return html.unescape(s)


def fill_images(items: list[dict], limit: int = 90, budget_s: float = 70) -> int:
    """Busca a foto principal (og:image) das materias recentes que vieram sem imagem no RSS."""
    import concurrent.futures as cf
    import time
    todo = [i for i in items if not i.get("image") and not i.get("_ogTried")][:limit]
    for i in todo:
        i["_ogTried"] = True
    if not todo:
        return 0
    found = 0
    start = time.time()
    pool = cf.ThreadPoolExecutor(max_workers=10)
    futs = {pool.submit(og_image, i["url"]): i for i in todo}
    try:
        for f in cf.as_completed(futs, timeout=budget_s):
            try:
                img = f.result()
            except Exception:
                continue
            if img:
                futs[f]["image"] = img
                found += 1
    except cf.TimeoutError:
        pass
    pool.shutdown(wait=False, cancel_futures=True)
    print(f"  fotos buscadas nas paginas: {found} de {len(todo)} em {time.time() - start:.0f} s")
    return found
