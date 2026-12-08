"""V-03 (complément) — Correspondances anime -> TMDB dans Wikidata (script jetable).

Usage : python -I v03_wikidata.py <data_dir>

Interroge le point SPARQL public de Wikidata avec 3 requêtes ciblées (une par clé : MyAnimeList
P4086, AniList P8729, AniDB P5646), limitées aux identifiants des deux échantillons (VALUES),
espacées de 65 s : le 29/11/2026, le point limitait à 1 requête par minute (« active wdqs outage »).
Valeurs relevées : TMDB série (P4983), film (P4947), saison (P12558), Crunchyroll (P11330),
Netflix (P1874). Jointure avec matches.json (v03_coverage.py).
Sortie : wikidata.json (identifiants seulement).
"""
import collections
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://query.wikidata.org/sparql"
UA = "verification-script/1.0 (one-off coverage check)"
KEYS = {"mal": "P4086", "anilist": "P8729", "anidb": "P5646"}
VALUES = {"P4983": "tmdb_tv", "P4947": "tmdb_movie", "P12558": "tmdb_season",
          "P11330": "crunchyroll", "P1874": "netflix"}


def sparql(q):
    data = urllib.parse.urlencode({"query": q, "format": "json"}).encode()
    req = urllib.request.Request(ENDPOINT, data=data, headers={
        "User-Agent": UA, "Accept": "application/sparql-results+json",
        "Content-Type": "application/x-www-form-urlencoded"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.load(r)["results"]["bindings"]
        except urllib.error.HTTPError as e:
            if e.code in (429, 502, 503) and attempt < 3:
                time.sleep(70)
                continue
            raise


def main(data_dir):
    sys.stdout.reconfigure(encoding="utf-8")
    matches = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    wanted = collections.defaultdict(set)
    for rows in matches.values():
        for r in rows:
            for i in r["ids"]:
                s, _, v = i.partition(":")
                if s in KEYS:
                    wanted[s].add(v)
    index = collections.defaultdict(lambda: collections.defaultdict(set))
    first = True
    for src, pk in KEYS.items():
        if not first:
            time.sleep(65)
        first = False
        vals = " ".join(f'"{v}"' for v in sorted(wanted[src]))
        opt = " ".join(f"OPTIONAL {{ ?item wdt:{p} ?{n} . }}" for p, n in VALUES.items())
        q = (f"SELECT ?item ?key {' '.join('?' + n for n in VALUES.values())} "
             f"WHERE {{ VALUES ?key {{ {vals} }} ?item wdt:{pk} ?key . {opt} }}")
        for b in sparql(q):
            key = (src, b["key"]["value"])
            index[key]["_item"].add(b["item"]["value"].rsplit("/", 1)[1])
            for n in VALUES.values():
                if n in b:
                    index[key][n].add(b[n]["value"])
        print(src, len(wanted[src]), "identifiants demandés,", len([k for k in index if k[0] == src]), "trouvés", flush=True)

    report = {"date": time.strftime("%Y-%m-%d"),
              "requested": {s: len(v) for s, v in wanted.items()}}
    for name, rows in matches.items():
        by_type = collections.defaultdict(lambda: [0, 0, 0, 0])
        cmp_ = collections.Counter()
        detail = []
        for r in rows:
            got = collections.defaultdict(set)
            for i in r["ids"]:
                s, _, v = i.partition(":")
                for n, vals in index.get((s, v), {}).items():
                    got[n] |= vals
            tmdb = {f"tv:{x}" for x in got.get("tmdb_tv", ())} | {f"movie:{x}" for x in got.get("tmdb_movie", ())}
            fribb = {f"{v['kind']}:{v['id']}" for v in r["fribb"]["tmdb"]}
            t = by_type[r["type"]]
            t[0] += bool(got.get("_item"))
            t[1] += bool(tmdb)
            t[2] += bool(got.get("tmdb_season"))
            t[3] += 1
            if tmdb and fribb:
                cmp_["same" if tmdb == fribb else ("overlap" if tmdb & fribb else "disagree")] += 1
            elif tmdb:
                cmp_["wikidata_only"] += 1
            elif fribb:
                cmp_["fribb_only"] += 1
            else:
                cmp_["neither"] += 1
            cmp_["has_crunchyroll"] += bool(got.get("crunchyroll"))
            cmp_["has_netflix"] += bool(got.get("netflix"))
            detail.append({"title": r["title"], "type": r["type"], "items": sorted(got.get("_item", ())),
                           "tmdb": sorted(tmdb), "tmdb_season": sorted(got.get("tmdb_season", ())),
                           "fribb": sorted(fribb), "crunchyroll": sorted(got.get("crunchyroll", ()))})
        tot = [sum(v[i] for v in by_type.values()) for i in range(4)]
        report[name] = {"with_item": tot[0], "tmdb_matched": tot[1], "with_tmdb_season": tot[2], "n": tot[3],
                        "by_type(item/tmdb/season/n)": {k: "/".join(map(str, v)) for k, v in by_type.items()},
                        "vs_fribb": dict(cmp_), "detail": detail}
    with open(f"{data_dir}/wikidata.json", "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: ({kk: vv for kk, vv in v.items() if kk != "detail"} if isinstance(v, dict) else v)
                      for k, v in report.items()}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
