"""V-03 — Vérification des correspondances et repli par recherche TMDB (script jetable).

Usage :
  python -I v03_tmdb.py verify <data_dir>   # sous-échantillon de correspondances -> verify.json
  python -I v03_tmdb.py search <data_dir>   # 30 œuvres sans correspondance      -> search.json

Jeton : lu dans la variable d'environnement TMDB_API_TOKEN ; si elle est absente, lu dans
le fichier .env du dépôt (ignoré par git) et placé dans l'environnement du seul processus.
Le jeton n'est jamais affiché ni écrit. Débit : 1 requête toutes les 0,5 s, sans parallélisme.

Les sorties brutes (verify.json, search.json, search-matched.json, granularity-tmdb.json) contiennent
du contenu TMDB (titres, dates, plateformes) : elles ne sont pas versionnées (conditions TMDB,
V-03 § 1.3). Seules leurs versions réduites (identifiants, verdicts, compteurs) le sont.
"""
import json
import os
import random
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

SEED = 20261129
API = "https://api.themoviedb.org/3"
MIN_INTERVAL = 0.5  # 2 requêtes par seconde au plus
_last = [0.0]


def token():
    t = os.environ.get("TMDB_API_TOKEN")
    if not t:
        env = os.path.join(os.path.dirname(__file__), "..", "..", "..", ".env")
        with open(env, encoding="utf-8") as f:
            for line in f:
                if line.startswith("TMDB_API_TOKEN="):
                    t = line.split("=", 1)[1].strip().strip('"').strip("'")
        os.environ["TMDB_API_TOKEN"] = t
    if not t:
        sys.exit("TMDB_API_TOKEN absent")
    return t


def get(path, **params):
    wait = MIN_INTERVAL - (time.monotonic() - _last[0])
    if wait > 0:
        time.sleep(wait)
    url = f"{API}{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token()}",
                                               "Accept": "application/json"})
    for attempt in range(3):
        _last[0] = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {"_status": 404}
            if e.code == 429:
                time.sleep(5 * (attempt + 1))
                continue
            return {"_status": e.code}
    return {"_status": 429}


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return "".join(c for c in s if c.isalnum())


def tmdb_summary(v):
    if v["kind"] == "movie":
        m = get(f"/movie/{v['id']}")
        return {"title": m.get("title"), "original_title": m.get("original_title"),
                "date": m.get("release_date"), "original_language": m.get("original_language"),
                "genres": [g["name"] for g in m.get("genres", [])], "status": m.get("_status")}
    s = get(f"/tv/{v['id']}")
    out = {"title": s.get("name"), "original_title": s.get("original_name"),
           "date": s.get("first_air_date"), "original_language": s.get("original_language"),
           "genres": [g["name"] for g in s.get("genres", [])],
           "number_of_seasons": s.get("number_of_seasons"), "status": s.get("_status")}
    if v.get("season") is not None:
        se = get(f"/tv/{v['id']}/season/{v['season']}")
        eps = se.get("episodes") or []
        off = v.get("episode_offset") or 0
        first = eps[off] if off < len(eps) else None
        out["season"] = {"n": v["season"], "name": se.get("name"), "air_date": se.get("air_date"),
                         "episode_count": len(eps), "episode_offset": off,
                         "first_mapped_episode": first and {"number": first.get("episode_number"),
                                                            "name": first.get("name"),
                                                            "air_date": first.get("air_date")},
                         "status": se.get("_status")}
    return out


def verify(data_dir):
    d = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    rng = random.Random(SEED)
    picked = []
    for name in ("popular", "random"):
        matched = [r for r in d[name] if r["fribb"]["tmdb"]]
        picked += [(name, r) for r in rng.sample(matched, 20)]
    out = []
    for name, r in picked:
        v = r["fribb"]["tmdb"][0]
        out.append({"sample": name, "rank": r["rank"], "title": r["title"], "type": r["type"],
                    "year": r["year"], "season": r["season"], "episodes": r["episodes"],
                    "synonyms": r["synonyms"][:8], "mapping": v, "tmdb": tmdb_summary(v)})
        print(len(out), r["title"], "->", v["kind"], v["id"], out[-1]["tmdb"].get("title"), flush=True)
    # Films du socle rattachés à une série (saison 0) dans l'échantillon populaire :
    # existe-t-il une fiche « movie » TMDB pour le même film ?
    movie_as_tv = []
    for r in d["popular"]:
        tm = r["fribb"]["tmdb"]
        if r["type"] == "MOVIE" and tm and tm[0]["kind"] == "tv":
            res = get("/search/movie", query=r["title"], year=r["year"] or "")
            movie_as_tv.append({"title": r["title"], "year": r["year"], "mapping": tm[0],
                                "movie_search_top3": [{"id": x["id"], "title": x["title"],
                                                       "original_title": x["original_title"],
                                                       "date": x.get("release_date")}
                                                      for x in res.get("results", [])[:3]]})
    with open(f"{data_dir}/verify.json", "w", encoding="utf-8") as f:
        json.dump({"seed": SEED, "checked": out, "popular_movies_mapped_to_tv": movie_as_tv},
                  f, ensure_ascii=False, indent=1)


def auto_accept(r, cand, kind):
    """Règle automatique candidate : titre normalisé identique (titre ou synonyme du socle
    contre name/original_name TMDB), année ±1, langue originale ja."""
    names = {norm(r["title"])} | {norm(s) for s in r["synonyms"]}
    t = cand.get("name" if kind == "tv" else "title")
    o = cand.get("original_name" if kind == "tv" else "original_title")
    date = cand.get("first_air_date" if kind == "tv" else "release_date") or ""
    year_ok = r["year"] is not None and date[:4].isdigit() and abs(int(date[:4]) - r["year"]) <= 1
    return bool(({norm(t), norm(o)} & names) and year_ok and cand.get("original_language") == "ja")


def search(data_dir):
    d = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    pool = [r for name in ("popular", "random") for r in d[name] if not r["fribb"]["tmdb"]]
    cases = random.Random(SEED).sample(pool, 30)
    out = []
    for r in cases:
        # Ordre : le type du socle choisit l'endpoint principal ; l'autre sert de second essai.
        kinds = ["movie", "tv"] if r["type"] == "MOVIE" else ["tv", "movie"]
        tries = []
        for kind in kinds:
            ykey = "primary_release_year" if kind == "movie" else "first_air_date_year"
            params = {"query": r["title"]}
            if r["year"]:
                params[ykey] = r["year"]
            res = get(f"/search/{kind}", **params)
            top = res.get("results", [])[:3]
            tries.append({"kind": kind, "year_filter": bool(r["year"]), "total": res.get("total_results"),
                          "top3": [{"id": x["id"],
                                    "title": x.get("name") or x.get("title"),
                                    "original_title": x.get("original_name") or x.get("original_title"),
                                    "date": x.get("first_air_date") or x.get("release_date"),
                                    "original_language": x.get("original_language"),
                                    "genre_ids": x.get("genre_ids"),
                                    "auto_accept": auto_accept(r, x, kind)} for x in top]})
        # Diagnostic : premiers synonymes, sans année (savoir si l'œuvre existe chez TMDB sous un autre titre)
        diag = []
        for syn in r["synonyms"][:3]:
            res = get("/search/multi", query=syn)
            diag.append({"query": syn, "top3": [{"media_type": x.get("media_type"), "id": x["id"],
                                                 "title": x.get("name") or x.get("title"),
                                                 "original_title": x.get("original_name") or x.get("original_title"),
                                                 "date": x.get("first_air_date") or x.get("release_date")}
                                                for x in res.get("results", [])[:3]
                                                if x.get("media_type") in ("tv", "movie")]})
        out.append({"title": r["title"], "type": r["type"], "year": r["year"], "episodes": r["episodes"],
                    "ids": r["ids"], "synonyms": r["synonyms"][:8], "title_year_search": tries,
                    "synonym_search_diag": diag})
        print(len(out), r["type"], r["year"], r["title"], "->",
              [(t["kind"], t["total"], t["top3"][0]["title"] if t["top3"] else None) for t in tries], flush=True)
    with open(f"{data_dir}/search.json", "w", encoding="utf-8") as f:
        json.dump({"seed": SEED, "pool_size": len(pool), "cases": out}, f, ensure_ascii=False, indent=1)


def search_matched(data_dir):
    """Recherche titre + année sur les 40 œuvres de verify.json (correspondance connue) :
    estime ce que donnerait la recherche TMDB seule."""
    v = json.load(open(f"{data_dir}/verify.json", encoding="utf-8"))
    out = []
    for c in v["checked"]:
        kinds = ["movie", "tv"] if c["type"] == "MOVIE" else ["tv", "movie"]
        r = {"title": c["title"], "synonyms": c["synonyms"], "year": c["year"]}
        tries = []
        for kind in kinds:
            ykey = "primary_release_year" if kind == "movie" else "first_air_date_year"
            params = {"query": c["title"]}
            if c["year"]:
                params[ykey] = c["year"]
            res = get(f"/search/{kind}", **params)
            tries.append({"kind": kind, "top3": [{"id": x["id"], "title": x.get("name") or x.get("title"),
                                                  "date": x.get("first_air_date") or x.get("release_date"),
                                                  "auto_accept": auto_accept(r, x, kind)}
                                                 for x in res.get("results", [])[:3]]})
        out.append({"sample": c["sample"], "title": c["title"], "type": c["type"], "year": c["year"],
                    "fribb": f"{c['mapping']['kind']}:{c['mapping']['id']}", "search": tries})
        print(len(out), c["title"], c["out"] if "out" in c else "", [(t["kind"], [(x["id"], x["auto_accept"]) for x in t["top3"][:1]]) for t in tries], flush=True)
    with open(f"{data_dir}/search-matched.json", "w", encoding="utf-8") as f:
        json.dump({"cases": out}, f, ensure_ascii=False, indent=1)


def clean_chain(data_dir):
    """Option « licence claire » : Wikidata, puis recherche titre + année avec la règle automatique,
    sur toutes les œuvres des échantillons sans valeur TMDB Wikidata (série/film ou saison).
    Comparaison avec Fribb (référence à 95 % / 80 % d'exactitude, § 6)."""
    wd = json.load(open(f"{data_dir}/wikidata.json", encoding="utf-8"))
    ws = json.load(open(f"{data_dir}/wikidata-seasons.json", encoding="utf-8"))["detail"]
    m = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    out = {}
    for name in ("popular", "random"):
        rows = {r["title"]: r for r in m[name]}
        res = []
        for x in wd[name]["detail"]:
            r = rows[x["title"]]
            fribb = [f"{v['kind']}:{v['id']}" for v in r["fribb"]["tmdb"]]
            if x["tmdb"]:
                res.append({"title": x["title"], "type": x["type"], "via": "wikidata", "value": x["tmdb"][0], "fribb": fribb})
                continue
            if x["tmdb_season"] and x["items"] and ws.get(x["items"][0]):
                res.append({"title": x["title"], "type": x["type"], "via": "wikidata_season",
                            "value": f"tv:{ws[x['items'][0]][0][1]}", "fribb": fribb})
                continue
            kinds = ["movie", "tv"] if r["type"] == "MOVIE" else ["tv", "movie"]
            accepted = None
            for i, kind in enumerate(kinds):
                ykey = "primary_release_year" if kind == "movie" else "first_air_date_year"
                params = {"query": r["title"]}
                if r["year"]:
                    params[ykey] = r["year"]
                found = get(f"/search/{kind}", **params).get("results", [])[:3]
                hit = next((c for c in found if auto_accept(r, c, kind)), None)
                if hit:
                    accepted = f"{kind}:{hit['id']}"
                if found or accepted:
                    break  # l'endpoint secondaire seulement si le principal ne renvoie rien
            res.append({"title": x["title"], "type": x["type"], "via": "search" if accepted else "none",
                        "value": accepted, "fribb": fribb})
        out[name] = res
        print(name, len(res), flush=True)
    with open(f"{data_dir}/clean-chain.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


def granularity(data_dir):
    """Œuvres populaires rattachées à une série TMDB autrement qu'en « saison 1 sans décalage » :
    le synopsis et les disponibilités existent-ils au niveau de la saison ?"""
    d = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    cases = []
    for r in d["popular"]:
        tm = r["fribb"]["tmdb"]
        if tm and tm[0]["kind"] == "tv" and tm[0]["season"] is not None \
                and not (tm[0]["season"] == 1 and not tm[0]["episode_offset"]):
            cases.append((r, tm[0]))
    series = {}
    out = []
    for r, v in cases:
        sid = v["id"]
        if sid not in series:
            fr = get(f"/tv/{sid}", language="fr-FR")
            en = get(f"/tv/{sid}", language="en-US")
            wp = get(f"/tv/{sid}/watch/providers")
            series[sid] = {"overview_fr": bool(fr.get("overview")), "overview_en": bool(en.get("overview")),
                           "providers_FR": sorted({p["provider_name"] for k in ("flatrate", "buy", "rent", "free", "ads")
                                                   for p in (wp.get("results", {}).get("FR", {}).get(k) or [])})}
        sfr = get(f"/tv/{sid}/season/{v['season']}", language="fr-FR")
        sen = get(f"/tv/{sid}/season/{v['season']}", language="en-US")
        swp = get(f"/tv/{sid}/season/{v['season']}/watch/providers")
        out.append({"title": r["title"], "type": r["type"], "tmdb_tv": sid, "season": v["season"],
                    "episode_offset": v["episode_offset"], "season_status": sfr.get("_status"),
                    "season_overview_fr": bool(sfr.get("overview")), "season_overview_en": bool(sen.get("overview")),
                    "season_providers_FR": sorted({p["provider_name"] for k in ("flatrate", "buy", "rent", "free", "ads")
                                                   for p in (swp.get("results", {}).get("FR", {}).get(k) or [])}),
                    "season_providers_status": swp.get("_status"),
                    "series": series[sid]})
        print(len(out), r["title"], v["season"], v["episode_offset"], out[-1]["season_overview_fr"],
              out[-1]["season_providers_FR"][:3], flush=True)
    with open(f"{data_dir}/granularity-tmdb.json", "w", encoding="utf-8") as f:
        json.dump({"cases": out}, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    {"verify": verify, "search": search, "granularity": granularity,
     "search-matched": search_matched, "clean-chain": clean_chain}[sys.argv[1]](sys.argv[2])
