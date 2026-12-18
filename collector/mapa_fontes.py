"""Robôs de dados do Mapa Estratégico (Fase 4): satélites, avisos de navegação, ataques a navios,
NOTAMs, conflitos e navios com AIS desligado.

Cada fonte grava docs/data/map/<camada>.json no formato DatasetFile (schema 1) e o site junta esses
itens aos dados curados da camada. Roda no mesmo workflow do Radar; cada fonte tem o seu intervalo
mínimo entre coletas. Só usa a biblioteca padrão do Python.

Fontes grátis sem chave:
- CelesTrak (elementos orbitais OMM): satélites militares, estações espaciais e GPS.
- NGA MSI (EUA): avisos de navegação NAVAREA/HYDRO (broadcast-warn) e ataques a navios (ASAM).

Fontes grátis que exigem cadastro (só rodam quando o segredo existe no repositório):
- ACLED (uso não comercial): ACLED_EMAIL e ACLED_PASSWORD.
- Global Fishing Watch (uso não comercial): GFW_TOKEN.
- FAA NOTAM API: FAA_CLIENT_ID e FAA_CLIENT_SECRET.
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "data" / "map"
ISO_TABLE = ROOT / "docs" / "mapa" / "data" / "iso-numerico-alfa3.json"
UA = "RadarMapa/1.0 (+https://github.com/enzopradonogueira7-ux/painel_radar_not-cias)"


def now() -> datetime:
    return datetime.now(timezone.utc)


def iso(d: datetime) -> str:
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def http(url: str, *, data: bytes | None = None, headers: dict | None = None, timeout: int = 40):
    h = {"User-Agent": UA, "Accept": "application/json"}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as ex:
        # Mostra a explicação do servidor no log (sem a URL, que pode ter parâmetros longos).
        detail = ex.read().decode("utf-8", "replace")[:300].replace("\n", " ")
        raise RuntimeError(f"HTTP {ex.code} em {urllib.parse.urlsplit(url).path}: {detail}") from None


def dataset(layer: str, items: list, note: str, sources: list) -> dict:
    return {"schema": 1, "layer": layer, "updated": iso(now()), "note": note, "sources": sources, "items": items}


# ============================================================================
# CelesTrak: órbitas (propagação kepleriana com perturbação J2, sem bibliotecas)
# ============================================================================
MU = 398600.4418  # km³/s²
RE = 6378.137     # km
J2 = 1.08262668e-3
CELESTRAK = "https://celestrak.org/NORAD/elements/gp.php?GROUP={g}&FORMAT=json"
SAT_GROUPS = ["stations", "military", "gps-ops"]
MAX_SATS = 160

PURPOSE_RULES = [
    (r"\bISS\b|CSS \(|TIANHE|TIANGONG", "estacao-espacial", None),
    (r"YAOGAN|JILIN|GAOFEN", "reconhecimento", "CHN"),
    (r"\bIGS\b|QZS", "reconhecimento", "JPN"),
    (r"OFEK|EROS", "reconhecimento", "ISR"),
    (r"KOSMOS|COSMOS", "outro", "RUS"),
    (r"NAVSTAR|GPS", "navegacao", "USA"),
    (r"SBIRS|DSP", "alerta-antecipado", "USA"),
    (r"WGS|MUOS|AEHF|MILSTAR|UFO|DSCS", "comunicacoes-militares", "USA"),
    (r"SKYNET", "comunicacoes-militares", "GBR"),
    (r"SYRACUSE|CSO|HELIOS|CERES", "reconhecimento", "FRA"),
    (r"SAR-LUPE|SARAH|HEINRICH HERTZ", "reconhecimento", "DEU"),
    (r"COSMO-SKYMED|SICRAL", "reconhecimento", "ITA"),
    (r"\bUSA\b|NROL", "outro", "USA"),
]


def gmst(d: datetime) -> float:
    """Tempo sideral médio de Greenwich (rad)."""
    jd = d.timestamp() / 86400.0 + 2440587.5
    t = (jd - 2451545.0) / 36525.0
    g = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t - t ** 3 / 38710000.0
    return math.radians(g % 360.0)


def propagate(el: dict, when: datetime) -> tuple[float, float, float]:
    """Posição subsatélite (lon, lat, altitude km) a partir dos elementos médios OMM."""
    epoch = datetime.fromisoformat(el["EPOCH"].replace("Z", "")).replace(tzinfo=timezone.utc)
    dt = (when - epoch).total_seconds()
    n = float(el["MEAN_MOTION"]) * 2 * math.pi / 86400.0
    e = float(el["ECCENTRICITY"])
    i = math.radians(float(el["INCLINATION"]))
    a = (MU / (n * n)) ** (1 / 3)
    p = a * (1 - e * e)
    k = 1.5 * J2 * (RE / p) ** 2 * n
    raan = math.radians(float(el["RA_OF_ASC_NODE"])) - k * math.cos(i) * dt
    argp = math.radians(float(el["ARG_OF_PERICENTER"])) + 0.5 * k * (5 * math.cos(i) ** 2 - 1) * dt
    m = (math.radians(float(el["MEAN_ANOMALY"])) + n * dt) % (2 * math.pi)
    ea = m
    for _ in range(12):
        ea -= (ea - e * math.sin(ea) - m) / (1 - e * math.cos(ea))
    nu = 2 * math.atan2(math.sqrt(1 + e) * math.sin(ea / 2), math.sqrt(1 - e) * math.cos(ea / 2))
    r = a * (1 - e * math.cos(ea))
    u = argp + nu
    x = r * (math.cos(raan) * math.cos(u) - math.sin(raan) * math.sin(u) * math.cos(i))
    y = r * (math.sin(raan) * math.cos(u) + math.cos(raan) * math.sin(u) * math.cos(i))
    z = r * math.sin(u) * math.sin(i)
    th = gmst(when)
    xe = x * math.cos(th) + y * math.sin(th)
    ye = -x * math.sin(th) + y * math.cos(th)
    lon = math.degrees(math.atan2(ye, xe))
    lat = math.degrees(math.atan2(z, math.hypot(xe, ye)))
    return round(lon, 3), round(lat, 3), round(r - RE)


def orbit_class(el: dict) -> str:
    mm, e, inc = float(el["MEAN_MOTION"]), float(el["ECCENTRICITY"]), float(el["INCLINATION"])
    if 0.9 < mm < 1.1 and e < 0.1:
        return "GEO"
    if e > 0.25:
        return "HEO"
    if mm > 11:
        return "SSO" if 96 < inc < 100 else "LEO"
    return "MEO"


def classify(name: str) -> tuple[str, str | None]:
    for rx, purpose, country in PURPOSE_RULES:
        if re.search(rx, name.upper()):
            return purpose, country
    return "outro", None


def collect_satellites() -> dict:
    t = now()
    seen, items = set(), []
    for g in SAT_GROUPS:
        try:
            rows = http(CELESTRAK.format(g=g))
        except Exception as ex:
            print(f"celestrak {g}: {ex}", file=sys.stderr)
            continue
        for el in rows:
            nid = int(el["NORAD_CAT_ID"])
            if nid in seen or "DEB" in el.get("OBJECT_NAME", "") or "R/B" in el.get("OBJECT_NAME", ""):
                continue
            seen.add(nid)
            name = el["OBJECT_NAME"].strip()
            purpose, country = classify(name)
            orbit = orbit_class(el)
            lon, lat, alt = propagate(el, t)
            if orbit == "GEO":
                path = []
            else:
                period = 1440.0 / float(el["MEAN_MOTION"])
                step = max(1.0, period / 90)
                path = [list(propagate(el, t + timedelta(minutes=k * step))[:2]) for k in range(-5, 91)]
            items.append({
                "id": f"sat-{nid}", "noradId": nid, "name": name, "operator": country, "purpose": purpose, "orbit": orbit,
                "description": f"Órbita {orbit}, altitude atual de cerca de {alt:,} km. Trajetória da próxima volta calculada a partir dos elementos da CelesTrak.".replace(",", "."),
                "countries": [country] if country else [], "confidence": "confirmado",
                "sources": [{"name": "CelesTrak", "url": f"https://celestrak.org/satcat/table-satcat.php?CATNR={nid}", "checked": iso(t)}],
                "position": [lon, lat], "paths": [path] if path else [], "altitudeKm": alt, "tleEpoch": el["EPOCH"],
                "links": [{"label": "Ficha na CelesTrak", "url": f"https://celestrak.org/satcat/table-satcat.php?CATNR={nid}"}],
            })
    priority = {"estacao-espacial": 0, "reconhecimento": 1, "alerta-antecipado": 2, "comunicacoes-militares": 3, "outro": 4, "navegacao": 5}
    items.sort(key=lambda s: priority.get(s["purpose"], 9))
    items = items[:MAX_SATS]
    if not items:
        raise RuntimeError("CelesTrak sem resposta")
    return dataset("satelites", items,
                   "Satélites públicos do catálogo da CelesTrak (estações espaciais, grupo militar e GPS). Satélites espiões secretos não aparecem em catálogos abertos. Posição atualizada a cada 3 horas.",
                   [{"name": "CelesTrak", "url": "https://celestrak.org/", "checked": iso(t)}])


# ============================================================================
# NGA MSI: avisos de navegação e ataques a navios
# ============================================================================
NGA_WARN = "https://msi.nga.mil/api/publications/broadcast-warn?output=json&status=A"
NGA_ASAM = "https://msi.nga.mil/api/publications/asam?output=json&minOccurDate={d}"
COORD = re.compile(r"(\d{1,2})-(\d{1,2}(?:\.\d+)?)\s*([NS])\s+(\d{1,3})-(\d{1,2}(?:\.\d+)?)\s*([EW])")
RADIUS = re.compile(r"(\d+(?:\.\d+)?)\s*(?:NAUTICAL\s+)?(?:MILE|NM)S?\s+RADIUS|RADIUS\s+OF\s+(\d+(?:\.\d+)?)\s*(?:NAUTICAL\s+)?(?:MILE|NM)", re.I)
REASONS = [
    (r"MISSILE|ROCKET LAUNCH|BALLISTIC", "teste-missil"),
    (r"SPACE DEBRIS|ROCKET DEBRIS|SPACE VEHICLE|SPACECRAFT|LAUNCH", "lancamento-espacial"),
    (r"GUNNERY|LIVE FIRE|FIRING EXERCISE|FIRING|ROCKET FIRING", "exercicio-tiro"),
    (r"FALLING DEBRIS|DEBRIS", "queda-detritos"),
    (r"MILITARY EXERCISE|MILITARY OPERATIONS|NAVAL EXERCISE|HAZARDOUS OPERATIONS", "operacao-militar"),
]
NAVAREA_NAME = {"4": "NAVAREA IV", "12": "NAVAREA XII", "C": "HYDROARC", "A": "HYDROLANT", "P": "HYDROPAC"}


def _coords(txt: str) -> list[list[float]]:
    out = []
    for d1, m1, ns, d2, m2, ew in COORD.findall(txt):
        lat = (int(d1) + float(m1) / 60) * (-1 if ns == "S" else 1)
        lon = (int(d2) + float(m2) / 60) * (-1 if ew == "W" else 1)
        out.append([round(lon, 4), round(lat, 4)])
    return out


def collect_navwarns() -> dict:
    t = now()
    rows = http(NGA_WARN).get("broadcast-warn", [])
    items = []
    for w in rows:
        text = str(w.get("text", ""))
        reason = next((r for rx, r in REASONS if re.search(rx, text.upper())), None)
        if not reason:
            continue
        ref = f"{NAVAREA_NAME.get(str(w.get('navArea')), 'NAVAREA ' + str(w.get('navArea')))} {w.get('msgNumber')}/{str(w.get('msgYear'))[-2:]}"
        # Avisos com várias áreas: "A. ...", "B. ..."
        parts = re.split(r"\n\s*[A-H]\.\s", text) if re.search(r"\n\s*B\.\s", text) else [text]
        polys, circles = [], []
        for part in parts:
            pts = _coords(part)
            rad = RADIUS.search(part)
            if pts and rad:
                nm = float(rad.group(1) or rad.group(2))
                circles.append({"center": pts[0], "radiusKm": round(nm * 1.852, 1)})
            elif len(pts) >= 3:
                polys.append([pts + [pts[0]]])
            elif len(pts) in (1, 2):
                circles.append({"center": pts[0], "radiusKm": 5.0})
        if not polys and not circles:
            continue
        issued = str(w.get("issueDate", ""))
        item = {
            "id": "nw-" + re.sub(r"[^a-z0-9]+", "-", ref.lower()).strip("-"), "name": f"{ref}: {reason.replace('-', ' ')}",
            "description": " ".join(text.split())[:400], "countries": [], "confidence": "confirmado",
            "sources": [{"name": "NGA MSI (EUA)", "url": "https://msi.nga.mil/NavWarnings", "checked": iso(t)}],
            "reference": ref, "issuer": str(w.get("authority") or "NGA"), "reason": reason,
            "window": {"start": issued or iso(t)}, "rawText": " ".join(text.split())[:800],
        }
        if polys:
            item["polygons"] = polys
        if circles:
            item["area"] = circles[0]
            item["extraAreas"] = circles[1:]
        items.append(item)
    return dataset("navwarns", items,
                   "Avisos de navegação em vigor da NGA (EUA) que mencionam mísseis, foguetes, tiro real, detritos espaciais ou operações militares. Atualizado a cada 3 horas.",
                   [{"name": "NGA Maritime Safety Information", "url": "https://msi.nga.mil/", "checked": iso(t)}])


def collect_asam() -> dict:
    t = now()
    since = (t - timedelta(days=365)).strftime("%Y-%m-%d")
    rows = http(NGA_ASAM.format(d=since)).get("asam", [])
    items = []
    for r in rows:
        lat, lon = r.get("latitude"), r.get("longitude")
        if lat is None or lon is None:
            pts = _coords(str(r.get("position", "")))
            if not pts:
                continue
            lon, lat = pts[0]
        ref = str(r.get("reference", ""))
        desc = " ".join(str(r.get("description", "")).split())
        items.append({
            "id": f"asam-{ref}", "name": f"Incidente {ref}: {str(r.get('hostility') or 'ataque').strip()}",
            "description": desc[:400], "countries": [], "confidence": "confirmado",
            "sources": [{"name": "NGA ASAM", "url": "https://msi.nga.mil/Queries/msi/asam", "checked": iso(t)}],
            "position": [round(float(lon), 4), round(float(lat), 4)], "kind": "ataques-a-navios",
            "actors": [str(r.get("hostility") or "").strip()] if r.get("hostility") else [],
            "victim": str(r.get("victim") or "").strip(), "occurred": str(r.get("date") or ""),
        })
    return dataset("pirataria", items,
                   "Incidentes de pirataria e ataques a navios dos últimos 12 meses (NGA ASAM), somados às áreas de risco curadas.",
                   [{"name": "NGA Anti-Shipping Activity Messages", "url": "https://msi.nga.mil/Queries/msi/asam", "checked": iso(t)}])


# ============================================================================
# ACLED: eventos de conflito (exige cadastro grátis para uso não comercial)
# ============================================================================
def collect_acled() -> dict:
    t = now()
    email, pwd = os.environ.get("ACLED_EMAIL"), os.environ.get("ACLED_PASSWORD")
    src = [{"name": "ACLED", "url": "https://acleddata.com/", "checked": iso(t)}]
    if not email or not pwd:
        return dataset("conflitos", [], "ACLED desligado: cadastre-se grátis em acleddata.com e grave ACLED_EMAIL e ACLED_PASSWORD nos segredos do repositório.", src)
    body = urllib.parse.urlencode({"username": email, "password": pwd, "grant_type": "password", "client_id": "acled", "scope": "authenticated"}).encode()
    tok = http("https://acleddata.com/oauth/token", data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})["access_token"]
    # O nível Research recebe os eventos com atraso: se os últimos 30 dias vierem vazios,
    # recua a janela até achar a mais recente com dados.
    rows, end = [], t
    for lag_days in (0, 30, 60, 90, 120, 180, 270, 365, 400):
        end = t - timedelta(days=lag_days)
        start = (end - timedelta(days=30)).strftime("%Y-%m-%d")
        q = urllib.parse.urlencode({"_format": "json", "event_date": f"{start}|{end:%Y-%m-%d}", "event_date_where": "BETWEEN", "limit": 5000,
                                    "fields": "event_id_cnty|event_date|event_type|sub_event_type|actor1|actor2|country|iso|location|latitude|longitude|fatalities|notes"})
        rows = http(f"https://acleddata.com/api/acled/read?{q}", headers={"Authorization": f"Bearer {tok}"}).get("data", [])
        if rows:
            break
    period = f"{(end - timedelta(days=30)):%d/%m/%Y} a {end:%d/%m/%Y}"
    try:
        iso_map = json.loads(ISO_TABLE.read_text("utf-8"))
    except Exception:
        iso_map = {}
    keep = {"Battles", "Explosions/Remote violence", "Violence against civilians"}
    rows = [r for r in rows if r.get("event_type") in keep and r.get("latitude") not in (None, "")]
    rows.sort(key=lambda r: -int(r.get("fatalities") or 0))
    items = []
    for r in rows[:2500]:
        fat = int(r.get("fatalities") or 0)
        a3 = iso_map.get(str(r.get("iso", "")).zfill(3), "")
        items.append({
            "id": f"acled-{r['event_id_cnty']}", "name": f"{r.get('sub_event_type') or r.get('event_type')}: {r.get('location')}",
            "description": str(r.get("notes") or "")[:400], "countries": [a3] if a3 else [], "confidence": "provável", "sources": src,
            "position": [round(float(r["longitude"]), 4), round(float(r["latitude"]), 4)],
            "intensity": "guerra" if fat >= 10 else "conflito-ativo" if fat > 0 else "tensao",
            "parties": [p for p in (r.get("actor1"), r.get("actor2")) if p], "started": r.get("event_date"),
            "casualties": f"{fat} mortos (ACLED)" if fat else "sem mortes registradas",
        })
    return dataset("conflitos", items, f"Eventos de combate, explosões e violência contra civis de {period} (ACLED; o acesso Research vem com atraso): {len(items)} pontos.", src)


# ============================================================================
# Global Fishing Watch: navios que desligaram o AIS (exige token grátis)
# ============================================================================
def collect_gfw() -> dict:
    t = now()
    token = os.environ.get("GFW_TOKEN")
    src = [{"name": "Global Fishing Watch", "url": "https://globalfishingwatch.org/", "license": "CC BY-NC 4.0", "checked": iso(t)}]
    if not token:
        return dataset("navios-fantasma", [], "Global Fishing Watch desligado: peça um token grátis (uso não comercial) e grave GFW_TOKEN nos segredos do repositório.", src)
    body = json.dumps({"datasets": ["public-global-gaps-events:latest"], "startDate": (t - timedelta(days=14)).strftime("%Y-%m-%d"),
                       "endDate": t.strftime("%Y-%m-%d")}).encode()
    res = http("https://gateway.api.globalfishingwatch.org/v3/events?offset=0&limit=1000", data=body,
               headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    items = []
    for ev in res.get("entries", []):
        pos, v = ev.get("position") or {}, ev.get("vessel") or {}
        if pos.get("lat") is None:
            continue
        items.append({
            "id": f"gfw-{ev['id']}", "name": f"AIS desligado: {v.get('name') or 'navio sem nome'}",
            "description": "Navio ficou sem transmitir AIS por um período longo, longe da costa (evento de lacuna do Global Fishing Watch).",
            "countries": [v["flag"]] if v.get("flag") else [], "confidence": "provável", "sources": src,
            "position": [round(pos["lon"], 4), round(pos["lat"], 4)], "gapStart": ev.get("start"), "gapEnd": ev.get("end"),
            "mmsi": int(v["ssvid"]) if str(v.get("ssvid", "")).isdigit() else None, "vesselName": v.get("name"), "suspected": "desconhecido",
        })
    return dataset("navios-fantasma", items, f"Lacunas de AIS dos últimos 14 dias detectadas pelo Global Fishing Watch: {len(items)} eventos.", src)


# ============================================================================
# FAA NOTAM API (exige cadastro grátis)
# ============================================================================
NOTAM_POINTS = [  # áreas de interesse: (nome, lat, lon, raio em milhas náuticas)
    ("Estreito de Taiwan", 24.0, 120.5, 250), ("Coreia", 38.0, 127.0, 250), ("Golfo Pérsico", 26.5, 53.0, 300),
    ("Mediterrâneo Oriental", 33.5, 33.5, 250), ("Mar Negro", 44.0, 35.0, 300), ("Báltico", 56.5, 19.0, 300),
]


def collect_notams() -> dict:
    t = now()
    cid, sec = os.environ.get("FAA_CLIENT_ID"), os.environ.get("FAA_CLIENT_SECRET")
    src = [{"name": "FAA NOTAM API", "url": "https://api.faa.gov/", "checked": iso(t)}]
    if not cid or not sec:
        return dataset("notams", [], "NOTAMs desligados: cadastre-se grátis em api.faa.gov e grave FAA_CLIENT_ID e FAA_CLIENT_SECRET nos segredos do repositório.", src)
    items = []
    for name, lat, lon, nm in NOTAM_POINTS:
        q = urllib.parse.urlencode({"locationLatitude": lat, "locationLongitude": lon, "locationRadius": nm, "pageSize": 200, "responseFormat": "geoJson"})
        try:
            res = http(f"https://external-api.faa.gov/notamapi/v1/notams?{q}", headers={"client_id": cid, "client_secret": sec})
        except Exception as ex:
            print(f"notam {name}: {ex}", file=sys.stderr)
            continue
        for f in res.get("items", []):
            core = ((f.get("properties") or {}).get("coreNOTAMData") or {}).get("notam") or {}
            text = str(core.get("text", ""))
            if not re.search(r"MISSILE|ROCKET|FIRING|MILITARY|EXERCISE|PROHIBITED|RESTRICTED|DANGER|CLSD|CLOSED", text.upper()):
                continue
            geom = f.get("geometry") or {}
            polys = []
            if geom.get("type") == "Polygon":
                polys = [geom["coordinates"]]
            elif geom.get("type") == "GeometryCollection":
                polys = [g["coordinates"] for g in geom.get("geometries", []) if g.get("type") == "Polygon"]
            pts = [] if polys else _coords(text)
            item = {
                "id": f"notam-{core.get('id') or core.get('number')}", "name": f"NOTAM {core.get('number', '')} ({core.get('location', name)})",
                "description": " ".join(text.split())[:400], "countries": [], "confidence": "confirmado", "sources": src,
                "reference": str(core.get("number", "")), "fir": core.get("location"),
                "window": {"start": core.get("effectiveStart") or iso(t), **({"end": core["effectiveEnd"]} if core.get("effectiveEnd") not in (None, "PERM") else {})},
                "category": "lancamento" if "MISSILE" in text.upper() or "ROCKET" in text.upper() else "zona-perigosa",
                "rawText": " ".join(text.split())[:800],
            }
            if polys:
                item["polygons"] = polys
            elif pts:
                item["area"] = {"center": pts[0], "radiusKm": 10.0}
            else:
                continue
            items.append(item)
    uniq = {i["id"]: i for i in items}
    return dataset("notams", list(uniq.values()), f"NOTAMs de restrição e perigo nas áreas de tensão: {len(uniq)} avisos.", src)


# ============================================================================
SOURCES = [  # (arquivo/camada, função, intervalo mínimo em horas)
    ("satelites", collect_satellites, 3),
    ("navwarns", collect_navwarns, 3),
    ("pirataria", collect_asam, 12),
    ("conflitos", collect_acled, 24),
    ("navios-fantasma", collect_gfw, 24),
    ("notams", collect_notams, 3),
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    force = "--force" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    for name, fn, hours in SOURCES:
        if only and name not in only:
            continue
        path = OUT / f"{name}.json"
        prev: dict = {}
        try:
            prev = json.loads(path.read_text("utf-8"))
            age_h = (now() - datetime.fromisoformat(prev["updated"].replace("Z", "+00:00"))).total_seconds() / 3600
        except Exception:
            age_h = 1e9
        if "desligad" in str(prev.get("note", "")):
            age_h = 1e9  # estava sem chave: tenta de novo a cada rodada, para ligar assim que a chave for gravada
        if not force and age_h < hours:
            print(f"{name}: coletado há {age_h:.1f} h; próxima coleta depois de {hours} h")
            continue
        try:
            res = fn()
        except Exception as ex:
            print(f"{name}: erro {ex}; mantém o arquivo anterior", file=sys.stderr)
            continue
        path.write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), "utf-8")
        print(f"{name}: {len(res['items'])} itens")


if __name__ == "__main__":
    main()
