"""V-03 — Choix de la définition de « populaire » (script jetable).

Usage : python -I v03_popularity_proxies.py <socle.jsonl>

Compare plusieurs classements tirés du seul socle avec le classement de popularité
d'AniList (500 premiers anime non adultes, API GraphQL publique, 10 requêtes espacées de 1 s).
AniList ne sert qu'à valider l'indicateur ; il n'entre pas dans la définition retenue.
"""
import collections
import json
import re
import sys
import time
import urllib.request

AL_RE = re.compile(r"^https://anilist\.co/anime/(\d+)$")


def anilist_top(n_pages=10):
    out = []
    for p in range(1, n_pages + 1):
        q = {"query": "{Page(page:%d,perPage:50){media(type:ANIME,sort:POPULARITY_DESC,isAdult:false){id}}}" % p}
        req = urllib.request.Request("https://graphql.anilist.co", data=json.dumps(q).encode(),
                                     headers={"Content-Type": "application/json", "Accept": "application/json",
                                              "User-Agent": "verification-script/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            out += [m["id"] for m in json.load(r)["data"]["Page"]["media"]]
        time.sleep(1)
    return out


def main(socle):
    sys.stdout.reconfigure(encoding="utf-8")
    rows = [json.loads(l) for l in open(socle, encoding="utf-8")][1:]
    top = anilist_top()
    top200, top500 = set(top[:200]), set(top)

    def al(r):
        return {int(m.group(1)) for s in r["sources"] for m in [AL_RE.match(s)] if m}

    def prov(r):
        return len({s.split("/")[2] for s in r["sources"]})

    def sc(r):
        return (r.get("score") or {}).get("arithmeticGeometricMean")

    released = [r for r in rows if r["status"] in ("FINISHED", "ONGOING")]
    pool10 = [r for r in released if prov(r) == 10 and sc(r)]
    by_syn = {id(r): i for i, r in enumerate(sorted(pool10, key=lambda r: -len(r["synonyms"])))}
    by_score = {id(r): i for i, r in enumerate(sorted(pool10, key=lambda r: -sc(r)))}
    candidates = {
        "synonymes (sorties)": sorted(released, key=lambda r: -len(r["synonyms"])),
        "synonymes (10 fournisseurs)": sorted(pool10, key=lambda r: -len(r["synonyms"])),
        "score (sorties, tous)": sorted([r for r in released if sc(r)], key=lambda r: -sc(r)),
        "score (10 fournisseurs) [retenu]": sorted(pool10, key=lambda r: (-sc(r), r["title"])),
        "rang synonymes + rang score (10 fournisseurs)": sorted(pool10, key=lambda r: by_syn[id(r)] + by_score[id(r)]),
        "nombre de relatedAnime (10 fournisseurs)": sorted(pool10, key=lambda r: -len(r["relatedAnime"])),
    }
    print(f"pool 10 fournisseurs + sorties + score : {len(pool10)}")
    for name, lst in candidates.items():
        t = lst[:200]
        h2 = sum(1 for r in t if al(r) & top200)
        h5 = sum(1 for r in t if al(r) & top500)
        types = dict(collections.Counter(r["type"] for r in t))
        print(f"{name:48s} dans top 200 AniList : {h2:3d} · top 500 : {h5:3d} · types {types}")


if __name__ == "__main__":
    main(sys.argv[1])
