"""Coleta de hora em hora para o mapa: aviões militares (ADS-B) e navios nos pontos estratégicos (AIS).

Roda dentro do mesmo workflow do Radar (a cada 15 min), mas só coleta de novo quando a última coleta
tem mais de 55 minutos. Só usa a biblioteca padrão do Python.

Fontes grátis (sem chave):
- Aviões: api.adsb.lol /v2/mil (reserva: api.airplanes.live e opendata.adsb.fi).
- Navios: Open Waters AIS, /v1/vessels por área (anônimo: 20 consultas/min, até 100 graus² por área).
"""
from __future__ import annotations

import json
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "data" / "map"
CHOKEPOINTS = ROOT / "docs" / "mapa" / "data" / "maritimeAirSpace" / "chokepoints.json"
UA = "RadarMapa/1.0 (+https://github.com/enzopradonogueira7-ux/painel_radar_not-cias)"
MIN_AGE_S = 55 * 60
KEEP_S = 24 * 3600

AIR_SOURCES = [
    ("adsb.lol", "https://api.adsb.lol/v2/mil"),
    ("airplanes.live", "https://api.airplanes.live/v2/mil"),
    ("adsb.fi", "https://opendata.adsb.fi/api/v2/mil"),
]

# Faixas de endereço ICAO (hex) por país: indica o país de registro da aeronave.
ICAO_RANGES = [
    ("a00000", "afffff", "EUA"), ("c00000", "c3ffff", "Canadá"), ("400000", "43ffff", "Reino Unido"),
    ("380000", "3bffff", "França"), ("3c0000", "3fffff", "Alemanha"), ("300000", "33ffff", "Itália"),
    ("340000", "37ffff", "Espanha"), ("480000", "487fff", "Países Baixos"), ("448000", "44ffff", "Bélgica"),
    ("478000", "47ffff", "Noruega"), ("4a8000", "4affff", "Suécia"), ("460000", "467fff", "Finlândia"),
    ("458000", "45ffff", "Dinamarca"), ("488000", "48ffff", "Polônia"), ("4b8000", "4bffff", "Turquia"),
    ("468000", "46ffff", "Grécia"), ("490000", "497fff", "Portugal"), ("4a0000", "4a7fff", "Romênia"),
    ("440000", "447fff", "Áustria"), ("4b0000", "4b7fff", "Suíça"), ("498000", "49ffff", "Rep. Tcheca"),
    ("508000", "50ffff", "Ucrânia"), ("100000", "1fffff", "Rússia"), ("780000", "7bffff", "China"),
    ("7c0000", "7fffff", "Austrália"), ("840000", "87ffff", "Japão"), ("718000", "71ffff", "Coreia do Sul"),
    ("800000", "83ffff", "Índia"), ("738000", "73ffff", "Israel"), ("710000", "717fff", "Arábia Saudita"),
    ("896000", "896fff", "Emirados Árabes"), ("06a000", "06a3ff", "Catar"), ("e40000", "e7ffff", "Brasil"),
    ("e00000", "e3ffff", "Argentina"), ("e80000", "e80fff", "Chile"), ("0d0000", "0d7fff", "México"),
    ("c80000", "c87fff", "Nova Zelândia"), ("750000", "757fff", "Malásia"), ("768000", "76ffff", "Singapura"),
    ("8a0000", "8affff", "Indonésia"), ("758000", "75ffff", "Filipinas"), ("880000", "887fff", "Tailândia"),
    ("899000", "8993ff", "Taiwan"), ("760000", "767fff", "Paquistão"), ("010000", "017fff", "Egito"),
    ("730000", "737fff", "Irã"), ("008000", "00ffff", "África do Sul"), ("4c0000", "4c7fff", "Sérvia"),
    ("4d0000", "4d03ff", "Luxemburgo"),
]

# Papel da aeronave pelo código de tipo ICAO.
ROLES = {
    "reabastecimento": ["K35R", "K35E", "KC46", "A332", "MRTT", "KC10", "K30M", "A310", "KC2", "IL78"],
    "vigilância": ["R135", "E3TF", "E3CF", "E7", "E737", "P8", "P8A", "Q4", "RQ4", "MQ9", "Q9", "E6", "E8",
                   "U2", "EP3", "P3", "GLF5", "GLEX", "CL60", "B350", "DH8C", "C295", "E2", "A50", "SB39", "P1"],
    "bombardeiro": ["B52", "B1", "B2", "TU95", "T160", "TU22", "H6"],
    "transporte": ["C17", "C130", "C30J", "A400", "C5M", "C5", "C2", "IL76", "Y20", "KC39", "C27J", "CN35",
                   "C12", "C40", "C32", "C37A", "C37B", "B762", "B752", "B737", "A319", "A320", "A321", "A333"],
    "caça": ["F16", "F15", "F18", "F18S", "F35", "F22", "EUFI", "RFAL", "GRIF", "F5", "HAWK", "T38", "M346", "A10"],
    "helicóptero": ["H60", "UH60", "S70", "H47", "CH47", "V22", "H53", "H64", "EC45", "NH90", "EH10", "AS32", "LYNX", "H1"],
}
ROLE_BY_TYPE = {t: r for r, ts in ROLES.items() for t in ts}


def now() -> float:
    return time.time()


def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_json(url: str, timeout: int = 25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def load(path: Path) -> dict:
    try:
        return json.loads(path.read_text("utf-8"))
    except Exception:
        return {}


def country_of(hexid: str) -> str:
    h = hexid.lower().lstrip("~")
    if len(h) != 6:
        return ""
    for lo, hi, c in ICAO_RANGES:
        if lo <= h <= hi:
            return c
    return ""


def collect_air(prev: dict) -> dict | None:
    data, src = None, ""
    for name, url in AIR_SOURCES:
        try:
            data = get_json(url)
            if isinstance(data, dict) and isinstance(data.get("ac"), list):
                src = name
                break
        except Exception as e:  # tenta a próxima fonte
            print(f"aviões: {name} falhou: {e}", file=sys.stderr)
            data = None
    if not src:
        return None
    t = now()
    tracks: dict = prev.get("tracks", {})
    ac_out = []
    for a in data["ac"]:
        lat, lon = a.get("lat"), a.get("lon")
        if lat is None or lon is None:
            continue
        hexid = str(a.get("hex", "")).lower()
        typ = str(a.get("t", "") or "").upper()
        alt = a.get("alt_baro")
        item = {
            "hex": hexid,
            "cs": str(a.get("flight", "") or "").strip(),
            "reg": str(a.get("r", "") or "").strip(),
            "t": typ,
            "desc": str(a.get("desc", "") or "").strip(),
            "lat": round(float(lat), 4), "lon": round(float(lon), 4),
            "alt": alt if isinstance(alt, (int, float)) else (0 if alt == "ground" else None),
            "gs": round(a["gs"]) if isinstance(a.get("gs"), (int, float)) else None,
            "trk": round(a["track"]) if isinstance(a.get("track"), (int, float)) else None,
            "pais": country_of(hexid),
            "papel": ROLE_BY_TYPE.get(typ, "outros"),
        }
        ac_out.append(item)
        tracks.setdefault(hexid, []).append([item["lat"], item["lon"], int(t)])
    # guarda só as últimas 24 h de cada rastro
    tracks = {h: [p for p in pts if t - p[2] <= KEEP_S][-30:] for h, pts in tracks.items()}
    tracks = {h: pts for h, pts in tracks.items() if pts}
    history = [h for h in prev.get("history", []) if t - h[0] <= 7 * 24 * 3600]
    history.append([int(t), len(ac_out)])
    return {"updated": iso(t), "ts": int(t), "source": src, "count": len(ac_out), "ac": ac_out,
            "tracks": tracks, "history": history,
            "roles": ROLE_BY_TYPE, "icao": ICAO_RANGES}


def ship_kind(code) -> str:
    try:
        c = int(code)
    except (TypeError, ValueError):
        return "outros"
    if c == 35:
        return "militar"
    if c == 55:
        return "polícia/guarda"
    if 80 <= c <= 89:
        return "petroleiro"
    if 70 <= c <= 79:
        return "carga"
    if 60 <= c <= 69:
        return "passageiros"
    if c == 30:
        return "pesca"
    if c in (31, 32, 52):
        return "rebocador"
    return "outros"


def collect_ships(prev: dict) -> dict | None:
    try:
        items = json.loads(CHOKEPOINTS.read_text("utf-8"))["items"]
        # aisBBox = [oeste, sul, leste, norte]; a API quer [latMin, lonMin, latMax, lonMax]
        regioes = [{"id": c["id"], "bbox": [c["aisBBox"][1], c["aisBBox"][0], c["aisBBox"][3], c["aisBBox"][2]]}
                   for c in items if c.get("aisBBox")]
    except Exception as e:
        print(f"navios: chokepoints.json ilegível: {e}", file=sys.stderr)
        return None
    t = now()
    ships, regions, sources, ok = [], {}, set(), 0
    for i, p in enumerate(r for r in regioes if r.get("bbox")):
        if i:
            time.sleep(3.5)  # limite anônimo: 20 consultas por minuto
        b = p["bbox"]
        url = "https://ais.openwaters.io/v1/vessels?bbox=" + ",".join(str(x) for x in b)
        try:
            fc = get_json(url, timeout=30)
        except Exception as e:
            print(f"navios: {p['id']} falhou: {e}", file=sys.stderr)
            continue
        ok += 1
        counts: dict = {}
        for f in fc.get("features", []):
            pr = f.get("properties", {}) or {}
            g = (f.get("geometry") or {}).get("coordinates") or []
            if len(g) < 2:
                continue
            kind = ship_kind(pr.get("type"))
            counts[kind] = counts.get(kind, 0) + 1
            if pr.get("source"):
                sources.add(str(pr["source"]))
            if kind in ("pesca", "rebocador", "outros", "passageiros"):
                continue  # só a contagem; mantém o arquivo leve
            ships.append({
                "mmsi": pr.get("mmsi"), "n": (pr.get("name") or "").strip(), "k": kind, "type": pr.get("type"),
                "lat": round(float(g[1]), 4), "lon": round(float(g[0]), 4),
                "sog": pr.get("sog"), "cog": pr.get("cog"), "seen": pr.get("seen"), "r": p["id"],
            })
        regions[p["id"]] = {"total": sum(counts.values()), "kinds": counts, "truncated": bool(fc.get("truncated"))}
    if not ok:
        return None
    hist = prev.get("history", {})
    for rid, r in regions.items():
        h = [x for x in hist.get(rid, []) if t - x[0] <= 7 * 24 * 3600]
        h.append([int(t), r["total"], r["kinds"].get("petroleiro", 0), r["kinds"].get("militar", 0)])
        hist[rid] = h
    return {"updated": iso(t), "ts": int(t), "source": "Open Waters AIS", "feeds": sorted(sources),
            "count": len(ships), "ships": ships, "regions": regions, "history": hist}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    force = "--force" in sys.argv
    for name, fn in (("air", collect_air), ("ships", collect_ships)):
        path = OUT / f"{name}.json"
        prev = load(path)
        age = now() - prev.get("ts", 0)
        if not force and age < MIN_AGE_S:
            print(f"{name}: última coleta há {int(age // 60)} min; fica para a próxima hora")
            continue
        try:
            res = fn(prev)
        except Exception as e:
            print(f"{name}: erro {e}", file=sys.stderr)
            res = None
        if res is None:
            print(f"{name}: sem dados novos; mantém o arquivo anterior")
            continue
        path.write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), "utf-8")
        print(f"{name}: {res['count']} itens ({res.get('source')})")


if __name__ == "__main__":
    main()
