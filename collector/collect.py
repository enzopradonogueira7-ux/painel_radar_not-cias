#!/usr/bin/env python3
"""Coletor do feed de noticias.

Le as fontes RSS e as buscas do GDELT em sources.json, marca tema e regiao de
cada materia, agrupa a mesma historia contada por varios veiculos e grava
docs/data/feed.json, que o app web le.

So usa a biblioteca padrao do Python. A traducao para ingles de materias em
outros idiomas usa o Argos Translate (codigo aberto, gratis) se estiver
instalado; sem ele, o titulo original e mantido.

Uso: python collector/collect.py
"""
from __future__ import annotations

import concurrent.futures as cf
import email.utils
import hashlib
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extras  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "collector" / "sources.json"
OUT = ROOT / "docs" / "data" / "feed.json"
KEEP_HOURS = 48
MAX_ITEMS = 2000
DEADLINE = 180  # segundos para todas as fontes responderem
UA = "Mozilla/5.0 (compatible; PersonalNewsFeed/1.0)"
NOW = datetime.now(timezone.utc)

# ---------------------------------------------------------------- palavras-chave
# Cada tema tem palavras fortes (quase sempre indicam o tema) e fracas (so contam junto com outras).
# Pontos: forte no titulo 3, forte no resumo 2, fraca no titulo 1, fraca no resumo 0,5, secao do feed 1.
# A materia entra no tema com 2 pontos ou mais; se nenhum tema chega la, vale a secao do feed.
TOPICS = {
    "financas": {
        "strong": ["bolsa de valores", "ibovespa", "b3", "ações", "acoes", "dólar", "dolar", "câmbio", "cambio",
                   "tesouro direto", "renda fixa", "cdb", "debêntures", "debentures", "fundos imobiliários",
                   "criptomoeda", "criptomoedas", "bitcoin", "ethereum", "stocks", "stock market", "shares", "bonds",
                   "treasury yields", "treasuries", "nasdaq", "s&p 500", "dow jones", "wall street", "crypto",
                   "forex", "ipo", "earnings", "dividendos", "dividends", "hedge fund", "private equity", "etf",
                   "investidores", "investors", "mercado financeiro", "balanço trimestral", "lucro líquido",
                   "fusão", "aquisição", "merger", "acquisition", "valuation", "bond market", "sell-off"],
        "weak": ["bank", "banco", "banks", "bancos", "fund", "fundo", "investimento", "investment", "lucro", "profit",
                 "yield", "currency", "moeda", "mercado", "markets", "trading", "investor", "shareholders", "acionistas",
                 "stake", "rally", "pension", "previdência", "seguradora", "insurer"],
    },
    "economia": {
        "strong": ["inflação", "inflacao", "ipca", "pib", "juros", "selic", "copom", "banco central", "desemprego",
                   "arcabouço fiscal", "arcabouco fiscal", "déficit", "deficit", "dívida pública", "divida publica",
                   "economy", "inflation", "gdp", "interest rate", "interest rates", "federal reserve", "fomc", "ecb",
                   "bce", "central bank", "unemployment", "jobless", "payrolls", "tariff", "tariffs", "tarifa",
                   "tarifas", "recession", "recessão", "recessao", "opec", "commodities", "minério de ferro",
                   "iron ore", "cpi", "consumer prices", "trade deficit", "trade war", "guerra comercial",
                   "economia", "econômico", "economico", "economic", "reforma tributária", "imposto de renda",
                   "salário mínimo", "salario minimo", "bank of japan", "pboc", "rate cut", "rate hike"],
        "weak": ["fiscal", "orçamento", "orcamento", "budget", "debt", "dívida", "trade", "comércio", "comercio",
                 "exportações", "exports", "imports", "importações", "petróleo", "petroleo", "oil", "jobs",
                 "emprego", "wages", "salários", "growth", "crescimento", "imposto", "impostos", "tax", "taxes",
                 "soja", "soybean", "agronegócio", "agro", "indústria", "industria", "varejo", "retail",
                 "housing", "consumo", "fed", "rates"],
    },
    "politica": {
        "strong": ["eleição", "eleicao", "eleições", "eleicoes", "congresso nacional", "senado", "câmara dos deputados",
                   "camara dos deputados", "stf", "supremo", "tse", "planalto", "lula", "bolsonaro", "deputado",
                   "deputados", "senador", "senadores", "election", "elections", "congress", "senate", "parliament",
                   "white house", "supreme court", "campaign", "democrats", "republicans", "democrat", "republican",
                   "gop", "midterms", "impeachment", "veto", "legislação", "ministro do stf", "pec",
                   "prime minister", "primeiro-ministro", "trump", "governador", "prefeito", "partido", "party leader",
                   "lawmakers", "parlamentares", "indictment", "attorney general"],
        "weak": ["governo", "government", "ministro", "minister", "presidente", "president", "vote", "votação",
                 "votacao", "policy", "política", "politica", "political", "lei", "law", "bill", "justiça", "court",
                 "tribunal", "investigação", "investigation", "polls", "pesquisa eleitoral"],
    },
    "geopolitica": {
        "strong": ["guerra", "otan", "nato", "militar", "militares", "sanções", "sancoes", "sanctions", "diplomacia",
                   "diplomacy", "war", "military", "missile", "míssil", "missil", "troops", "tropas", "invasion",
                   "invasão", "ceasefire", "cessar-fogo", "nuclear weapons", "armas nucleares", "taiwan", "ukraine",
                   "ucrânia", "ucrania", "gaza", "hamas", "hezbollah", "kremlin", "pentagon", "pentágono",
                   "brics", "g7", "g20", "un security council", "conselho de segurança", "geopolitics", "geopolítica",
                   "drone strike", "airstrike", "bombardeio", "ataque aéreo", "foreign minister", "chanceler",
                   "itamaraty", "state department", "embaixada", "embassy", "coup", "golpe de estado", "annexation"],
        "weak": ["conflito", "conflict", "fronteira", "border", "israel", "iran", "irã", "russia", "rússia", "china",
                 "putin", "xi jinping", "summit", "cúpula", "alliance", "aliança", "defense", "defence", "defesa",
                 "nuclear", "attack", "ataque", "talks", "negociações", "refugees", "refugiados", "venezuela"],
    },
    "tecnologia": {
        "strong": ["inteligência artificial", "inteligencia artificial", "artificial intelligence", "chatgpt",
                   "openai", "anthropic", "nvidia", "semicondutor", "semicondutores", "semiconductor",
                   "semiconductors", "chipmaker", "big tech", "startup", "startups", "software", "cybersecurity",
                   "ciberataque", "cyberattack", "hacker", "hackers", "ransomware", "5g", "quantum computing",
                   "computação quântica", "smartphone", "iphone", "android", "data center", "data centers",
                   "tecnologia", "technology", "tech", "machine learning", "llm", "robótica", "robotics",
                   "tiktok", "microsoft", "alphabet", "meta platforms", "tesla", "spacex", "tsmc", "samsung"],
        "weak": ["ai", "ia", "chip", "chips", "apple", "google", "amazon", "meta", "app", "aplicativo", "internet",
                 "online", "digital", "plataforma", "platform", "redes sociais", "social media", "robot", "robô"],
    },
    "ciencia": {
        "strong": ["ciência", "ciencia", "cientistas", "scientists", "science", "nasa", "esa", "astronomia",
                   "astronomy", "astronomers", "astrônomos", "physics", "física", "biology", "biologia", "vacina",
                   "vaccine", "genome", "genoma", "species", "espécie", "espécies", "telescope", "telescópio",
                   "fossil", "fóssil", "dinosaur", "dinossauro", "mudanças climáticas", "climate change",
                   "aquecimento global", "global warming", "peer-reviewed", "nature journal", "estudo publicado",
                   "study published", "researchers found", "pesquisadores", "researchers", "asteroid", "asteroide"],
        "weak": ["pesquisa", "research", "estudo", "study", "clima", "climate", "espaço", "space", "saúde",
                 "health", "doença", "disease", "cancer", "câncer", "medicine", "medicina", "planeta", "planet",
                 "energia", "energy", "lua", "moon", "mars", "marte"],
    },
}

REGIONS = {
    "BR": ["brasil", "brazil", "brasília", "brasilia", "lula", "são paulo", "sao paulo", "rio de janeiro",
           "petrobras", "ibovespa", "selic", "copom", "stf", "planalto", "real brasileiro", "brazilian"],
    "US": ["estados unidos", "eua", "united states", "u.s.", "america", "washington", "white house",
           "casa branca", "federal reserve", "fed", "wall street", "congress", "pentagon", "trump", "american"],
    "EU": ["união europeia", "uniao europeia", "european union", "brussels", "bruxelas",
           "european commission", "comissão europeia", "ecb", "bce", "eurozone", "zona do euro", "von der leyen"],
    "EUROPE": ["europa", "europe", "germany", "alemanha", "france", "frança", "britain", "british",
               "reino unido", "italy", "itália", "spain", "espanha", "poland", "polônia", "london", "paris",
               "berlin", "nato", "otan"],
    "CN": ["china", "chinese", "chinês", "chines", "beijing", "pequim", "xi jinping", "taiwan", "hong kong",
           "shanghai", "yuan"],
    "RU": ["russia", "rússia", "russian", "russo", "kremlin", "kremlim", "putin", "moscow", "moscou", "ukraine",
           "ucrânia", "ucrania"],
    "JP": ["japan", "japão", "japao", "japanese", "japonês", "tokyo", "tóquio", "bank of japan", "nikkei", "yen",
           "iene"],
}

STOP = set("a o e de da do das dos em no na nos nas um uma para por com que se ao à the of and to in on for at by "
           "with from as is are was be after over its it this that how why what new says say".split())


def norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c))


def strip_html(text: str) -> str:
    text = re.sub(r"<[^>]+>", " ", text or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _pattern(words: list[str]) -> re.Pattern:
    alts = "|".join(re.escape(norm(w)) for w in sorted(set(words), key=len, reverse=True))
    return re.compile(rf"(?<![a-z0-9])(?:{alts})(?![a-z0-9])")


TOPIC_RE = {k: (_pattern(v["strong"]), _pattern(v["weak"])) for k, v in TOPICS.items()}


def classify(title: str, summary: str, src_topics: list[str]) -> list[str]:
    """Temas da materia por pontos (veja o comentario de TOPICS). No maximo 3, os de mais pontos."""
    t, s = norm(title), norm(summary)
    pts = {}
    for k, (strong, weak) in TOPIC_RE.items():
        p = 3 * bool(strong.search(t)) + 2 * bool(strong.search(s)) + 1 * bool(weak.search(t)) + 0.5 * bool(weak.search(s))
        p += 0.5 * max(0, len(set(strong.findall(t + " " + s))) - 1)  # varias palavras fortes diferentes
        if k in src_topics:
            p += 1
        if p >= 2:
            pts[k] = p
    if not pts:
        return sorted(src_topics)
    return sorted(sorted(pts, key=pts.get, reverse=True)[:3])
REGION_RE = {k: _pattern(v) for k, v in REGIONS.items()}


def tag(text: str, table: dict[str, re.Pattern]) -> list[str]:
    """Temas/regioes cujas palavras aparecem como palavra inteira no texto."""
    hay = norm(text)
    return [k for k, rx in table.items() if rx.search(hay)]


# ---------------------------------------------------------------- coleta
def fetch(url: str, timeout: int = 15) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    value = value.strip()
    try:
        d = email.utils.parsedate_to_datetime(value)
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        pass
    for parse in (datetime.fromisoformat, lambda v: datetime.strptime(v, "%Y%m%dT%H%M%SZ")):
        try:
            d = parse(value)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def local(tag_name: str) -> str:
    return tag_name.rsplit("}", 1)[-1].lower()


def parse_feed(data: bytes) -> list[dict]:
    """Le RSS 2.0, RSS 1.0 (RDF) e Atom."""
    root = ET.fromstring(data)
    out = []
    for el in root.iter():
        if local(el.tag) not in ("item", "entry"):
            continue
        f = {local(c.tag): c for c in el}
        title = strip_html((f.get("title").text if f.get("title") is not None else "") or "")
        link_el = f.get("link")
        link = ""
        if link_el is not None:
            link = (link_el.text or link_el.get("href") or "").strip()
        if not link and f.get("guid") is not None:
            link = (f["guid"].text or "").strip()
        summary, raw_html = "", ""
        for k in ("description", "summary", "content", "encoded"):
            if f.get(k) is not None and (f[k].text or "").strip():
                raw_html = f[k].text
                summary = strip_html(raw_html)[:400]
                break
        image = find_image(el, raw_html)
        date = None
        for k in ("pubdate", "published", "updated", "date"):
            if f.get(k) is not None:
                date = parse_date(f[k].text)
                if date:
                    break
        if title and link.startswith("http"):
            out.append({"title": title, "url": link, "summary": summary, "date": date, "image": image})
    return out


IMG_RE = re.compile(r"""<img[^>]+src=["'](https://[^"']+)""", re.I)


def find_image(el, raw_html: str) -> str | None:
    """Foto da materia: media:thumbnail, media:content, enclosure ou primeira <img> do texto."""
    best, best_w = None, -1
    for c in el.iter():
        name = local(c.tag)
        url = c.get("url") or ""
        if not url.startswith("https://"):
            continue
        if name == "thumbnail" or (name == "content" and (c.get("medium") == "image" or "image" in (c.get("type") or "")
                                                          or re.search(r"\.(jpe?g|png|webp)(\?|$)", url, re.I))):
            w = int(c.get("width") or 0)
            if w > best_w:
                best, best_w = url, w
        elif name == "enclosure" and "image" in (c.get("type") or ""):
            best = best or url
    if not best and raw_html:
        m = IMG_RE.search(raw_html)
        best = m.group(1) if m else None
    return best


def collect_rss(src: dict) -> list[dict]:
    items = []
    for it in parse_feed(fetch(src["url"])):
        if src.get("gnews"):
            # Google News: titulo vem com " - Reuters" no fim e o resumo e so a lista de links
            head, _, tail = it["title"].rpartition(" - ")
            if head and not tail.strip().lower().startswith(src["gnews"].lower()):  # "Reuters", "AP News"
                continue  # outro veiculo que o Google misturou na busca
            it["title"], it["summary"], it["image"] = head or it["title"], "", None
        items.append({**it, "source": src["name"], "srcRegion": src["region"], "lang": src["lang"],
                      "srcTopics": src.get("topics", []), "via": "rss"})
    return items


GDELT_LANG = {"English": "en", "Portuguese": "pt", "Spanish": "es", "French": "fr", "German": "de",
              "Italian": "it", "Russian": "ru", "Chinese": "zh", "Japanese": "ja", "Arabic": "ar",
              "Korean": "ko", "Ukrainian": "uk", "Turkish": "tr", "Dutch": "nl", "Polish": "pl"}
TRANSLATE = None  # preenchido em main()


def collect_gdelt(src: dict) -> list[dict]:
    query = src["query"]
    if TRANSLATE is None:  # sem tradutor, so ingles e portugues
        query += " (sourcelang:english OR sourcelang:portuguese)"
    q = urllib.parse.urlencode({"query": query, "mode": "artlist", "format": "json",
                                "maxrecords": 75, "timespan": "1d", "sort": "datedesc"})
    raw = fetch("https://api.gdeltproject.org/api/v2/doc/doc?" + q)
    try:
        arts = json.loads(raw).get("articles", [])
    except json.JSONDecodeError:  # GDELT responde texto quando a busca e invalida
        return []
    items = []
    allowed = set(src.get("domains") or [])
    for a in arts:
        dom = (a.get("domain") or "").lower()
        if allowed and not any(dom == x or dom.endswith("." + x) for x in allowed):
            continue  # sites agregadores de baixa qualidade inflavam a contagem de veiculos
        lang = GDELT_LANG.get(a.get("language", ""), "other")
        if lang not in ("en", "pt") and TRANSLATE is None:
            continue
        img = a.get("socialimage") or None
        items.append({"title": a.get("title", "").strip(), "url": a.get("url", ""), "summary": "",
                      "image": img if img and img.startswith("https://") else None,
                      "date": parse_date(a.get("seendate")), "source": a.get("domain", "GDELT"),
                      "srcRegion": src["region"], "lang": lang, "srcTopics": [], "via": "gdelt"})
    return items


# ---------------------------------------------------------------- traducao
def translator():
    """Traducao gratis e offline via Argos Translate, se instalado."""
    try:
        import argostranslate.translate as tr  # type: ignore
    except ImportError:
        return None

    def run(text: str, lang: str) -> str | None:
        try:
            return tr.translate(text, lang, "en")
        except Exception:
            return None
    return run


# ---------------------------------------------------------------- agrupamento
def tokens(title: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", norm(title)) if len(w) > 2 and w not in STOP}


def cluster(items: list[dict]) -> None:
    """Junta materias de veiculos diferentes com titulos parecidos (Jaccard)."""
    toks = [tokens(i["titleEn"] or i["title"]) for i in items]
    parent = list(range(len(items)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    index: dict[str, list[int]] = {}
    for i, t in enumerate(toks):
        for w in t:
            index.setdefault(w, []).append(i)
    for i, t in enumerate(toks):
        if len(t) < 3:
            continue
        cand = {j for w in t for j in index[w] if j > i}
        for j in cand:
            if items[i]["source"] == items[j]["source"] or len(toks[j]) < 3:
                continue
            inter = len(t & toks[j])
            if inter >= 3 and inter / len(t | toks[j]) >= 0.45:
                parent[find(j)] = find(i)
    for i, it in enumerate(items):
        it["cluster"] = hashlib.sha1(items[find(i)]["url"].encode()).hexdigest()[:10]


# ---------------------------------------------------------------- principal
def enrich(it: dict, translate) -> dict:
    it["titleEn"] = None
    if it["lang"] not in ("en", "pt") and translate:
        it["titleEn"] = translate(it["title"], it["lang"])
    text = " ".join(filter(None, [it["title"], it.get("titleEn"), it["summary"]]))
    it["topics"] = classify(" ".join(filter(None, [it["title"], it.get("titleEn")])), it["summary"], it.pop("srcTopics", []))
    # Regiao pelo conteudo; se o texto nao cita nenhuma, vale a regiao do veiculo.
    regions = tag(text, REGION_RE)
    if not regions and it["srcRegion"] != "GLOBAL":
        regions = [it["srcRegion"]]
    it["regions"] = regions
    it["tone"] = extras.tone(text)
    it["countries"] = extras.countries(text)
    d = it["date"] or NOW
    it["date"] = min(d, NOW).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    it["id"] = hashlib.sha1(it["url"].encode()).hexdigest()[:12]
    return it


def load_previous() -> list[dict]:
    try:
        return json.loads(OUT.read_text(encoding="utf-8")).get("items", [])
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def main() -> int:
    global TRANSLATE
    TRANSLATE = translator()
    cfg = json.loads(SOURCES.read_text(encoding="utf-8"))
    raw, errors = [], []

    def gdelt_all() -> list[dict]:
        # O GDELT aceita uma busca a cada ~5 s; mais rapido que isso ele responde 429.
        out = []
        for i, s in enumerate(cfg.get("gdelt", [])):
            if i:
                time.sleep(10)
            try:
                out.extend(collect_gdelt(s))
            except Exception as e:
                errors.append({"source": s["name"], "error": str(e)[:200]})
        return out

    # Prazo total: uma fonte que trava nao segura a coleta inteira.
    pool = cf.ThreadPoolExecutor(max_workers=8)
    futs = {pool.submit(collect_rss, s): s["name"] for s in cfg["rss"]}
    futs[pool.submit(gdelt_all)] = "GDELT"
    try:
        for fut in cf.as_completed(futs, timeout=DEADLINE):
            try:
                raw.extend(fut.result())
            except Exception as e:  # uma fonte fora do ar nao derruba o resto
                errors.append({"source": futs[fut], "error": str(e)[:200]})
    except cf.TimeoutError:
        for fut, name in futs.items():
            if not fut.done():
                errors.append({"source": name, "error": f"sem resposta em {DEADLINE} s"})
    pool.shutdown(wait=False, cancel_futures=True)

    translate = TRANSLATE
    cutoff = NOW - timedelta(hours=KEEP_HOURS)
    seen: dict[str, dict] = {}
    allowed_gdelt = {x for g in cfg.get("gdelt", []) for x in (g.get("domains") or [])}
    src_topics = {s["name"]: s.get("topics", []) for s in cfg["rss"]}
    for it in load_previous():
        dom = it["source"].lower()
        if it.get("via") == "gdelt" and "." in dom and not dom.endswith(("reuters.com", "apnews.com")) \
                and allowed_gdelt and not any(dom == x or dom.endswith("." + x) for x in allowed_gdelt):
            continue
        # temas recalculados a cada rodada, para valer sempre a classificacao mais nova
        it["topics"] = classify(" ".join(filter(None, [it["title"], it.get("titleEn")])), it.get("summary") or "",
                                src_topics.get(it["source"], []))
        seen[it["url"]] = it
    for it in raw:
        old = seen.get(it["url"])
        if old is not None:
            # completa materias antigas com campos que vieram em versoes novas do coletor
            if not old.get("image") and it.get("image"):
                old["image"] = it["image"]
            if "countries" not in old:
                t = " ".join(filter(None, [old["title"], old.get("titleEn"), old.get("summary")]))
                old["countries"], old["tone"] = extras.countries(t), extras.tone(t)
            continue
        it = enrich(it, translate)
        seen[it["url"]] = it
    items = [i for i in seen.values() if parse_date(i["date"]) and parse_date(i["date"]) >= cutoff]
    items.sort(key=lambda i: i["date"], reverse=True)
    items = items[:MAX_ITEMS]
    for i in items:
        i.setdefault("titleEn", None)
        i.setdefault("image", None)
        i.setdefault("tone", 0)
        i.setdefault("countries", [])
    # foto da pagina para as materias mais recentes que vieram sem imagem (prioriza as mais novas)
    extras.fill_images([i for i in items if i["via"] == "rss" and "news.google.com" not in i["url"]])
    cluster(items)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "generated": NOW.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "errors": errors,
        "items": items,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    extras.write_markets(OUT.parent / "markets.json", fetch)
    extras.send_alerts(items, ROOT / "collector" / "alerts.json", OUT.parent / "alerted.json", fetch_previous=True)
    print(f"{len(items)} materias, {len(raw)} lidas agora, {len(errors)} fontes com erro")
    for e in errors:
        print(f"  erro: {e['source']}: {e['error']}")
    return 0


if __name__ == "__main__":
    code = main()
    sys.stdout.flush()
    os._exit(code)  # encerra mesmo se alguma conexao travada ainda estiver aberta
