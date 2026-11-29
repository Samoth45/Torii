"""V-03 — Couverture du mapping anime -> TMDB (script jetable).

Usage :
  python -I v03_coverage.py <socle.jsonl> <fribb anime-list-full.json> <athanasso minified.json> <out_dir>

- Échantillons : 200 « populaires » (voir POPULAR_RULE) et 200 au hasard (graine SEED).
- Jointure : identifiants source:valeur du socle (motifs d'URL de V-01 § 5) contre les
  identifiants de chaque mapping ; une œuvre obtient un TMDB si au moins une entrée du
  mapping qui partage un identifiant avec elle porte un identifiant TMDB.
- Sorties : samples.json, coverage.json, matches.json (détail par œuvre), granularity.json.
"""
import collections
import json
import random
import re
import sys

SEED = 20261129
SAMPLE_SIZE = 200
POPULAR_RULE = ("status FINISHED ou ONGOING, présente chez les 10 fournisseurs, score présent ; "
                "tri par score.arithmeticGeometricMean décroissant, puis titre")

# V-01 § 5
URL_PATTERNS = {
    "mal": r"^https://myanimelist\.net/anime/(\d+)$",
    "anime_planet": r"^https://anime-planet\.com/anime/([a-z0-9-]+)$",
    "kitsu": r"^https://kitsu\.app/anime/(\d+)$",
    "anisearch": r"^https://anisearch\.com/anime/(\d+)$",
    "anilist": r"^https://anilist\.co/anime/(\d+)$",
    "anidb": r"^https://anidb\.net/anime/(\d+)$",
    "animecountdown": r"^https://animecountdown\.com/(\d+)$",
    "simkl": r"^https://simkl\.com/anime/(\d+)$",
    "ann": r"^https://animenewsnetwork\.com/encyclopedia/anime\.php\?id=(\d+)$",
    "livechart": r"^https://livechart\.me/anime/(\d+)$",
}
URL_RE = {k: re.compile(v) for k, v in URL_PATTERNS.items()}
TMDB_URL_RE = re.compile(r"^https://www\.themoviedb\.org/(tv|movie)/([\d,]+)$")

FRIBB_KEYS = {
    "mal_id": "mal", "anidb_id": "anidb", "anilist_id": "anilist", "kitsu_id": "kitsu",
    "anime-planet_id": "anime_planet", "anisearch_id": "anisearch", "livechart_id": "livechart",
    "simkl_id": "simkl", "animenewsnetwork_id": "ann", "animecountdown_id": "animecountdown",
}
TYPES = ["TV", "MOVIE", "OVA", "ONA", "SPECIAL", "UNKNOWN"]


def ids_of(urls):
    out = set()
    for u in urls:
        for src, rx in URL_RE.items():
            m = rx.match(u)
            if m:
                out.add((src, m.group(1)))
                break
    return out


def load_socle(path):
    with open(path, encoding="utf-8") as f:
        lines = f.readlines()
    rows = [json.loads(l) for l in lines[1:]]
    for i, r in enumerate(rows):
        r["_idx"] = i
        r["_ids"] = ids_of(r["sources"])
    return json.loads(lines[0]), rows


def popular_sample(rows):
    def providers(r):
        return {s for s, _ in r["_ids"]}
    pool = [r for r in rows if r["status"] in ("FINISHED", "ONGOING")
            and len(providers(r)) == 10 and r.get("score")]
    pool.sort(key=lambda r: (-r["score"]["arithmeticGeometricMean"], r["title"]))
    return pool[:SAMPLE_SIZE], len(pool)


def random_sample(rows):
    # Ordre du fichier de la release 2026-47 ; random.Random(SEED).sample sur les indices.
    idx = random.Random(SEED).sample(range(len(rows)), SAMPLE_SIZE)
    return [rows[i] for i in idx]


def fribb_index(entries):
    idx = collections.defaultdict(list)
    for n, e in enumerate(entries):
        for k, src in FRIBB_KEYS.items():
            if e.get(k) is not None:
                idx[(src, str(e[k]))].append(n)
    return idx


def fribb_tmdb(e):
    """Liste de valeurs 'tv:ID' / 'movie:ID' + saison/décalage TMDB."""
    t = e.get("themoviedb_id") or {}
    vals = []
    if "tv" in t:
        vals.append({"kind": "tv", "id": t["tv"],
                     "season": (e.get("season") or {}).get("tmdb"),
                     "episode_offset": (e.get("episode_offset") or {}).get("tmdb")})
    for mid in t.get("movie", []) or []:
        vals.append({"kind": "movie", "id": mid})
    return vals


def atha_index(entries):
    idx = collections.defaultdict(list)
    for n, e in enumerate(entries):
        e["_ids"] = ids_of(e["sources"])
        e["_tmdb"] = []
        for s in e["sources"]:
            m = TMDB_URL_RE.match(s)
            if m:
                for part in m.group(2).split(","):  # URL mal formée « movie/1,2 » relevée par V-03
                    e["_tmdb"].append({"kind": m.group(1), "id": int(part),
                                       "malformed_url": "," in m.group(2)})
        for key in e["_ids"]:
            idx[key].append(n)
    return idx


def resolve(row, idx, entries, tmdb_fn):
    hits = sorted({n for key in row["_ids"] for n in idx.get(key, [])})
    tmdb = []
    for n in hits:
        for v in tmdb_fn(entries[n]):
            if v not in tmdb:
                tmdb.append(v)
    return {"mapping_entries": len(hits), "tmdb": tmdb}


def summarize(sample, results, source):
    by_type = collections.defaultdict(lambda: [0, 0])
    tot = [0, 0]
    distinct_series = 0
    ambiguous = 0
    for r in sample:
        res = results[r["_idx"]][source]
        ok = bool(res["tmdb"])
        by_type[r["type"]][0] += ok
        by_type[r["type"]][1] += 1
        tot[0] += ok
        tot[1] += 1
        if len({(v["kind"], v["id"]) for v in res["tmdb"]}) > 1:
            ambiguous += 1
        if not res["mapping_entries"]:
            distinct_series += 1
    return {
        "total": {"matched": tot[0], "n": tot[1], "rate": round(tot[0] / tot[1], 3)},
        "by_type": {t: {"matched": v[0], "n": v[1], "rate": round(v[0] / v[1], 3)}
                    for t, v in sorted(by_type.items(), key=lambda kv: TYPES.index(kv[0]))},
        "several_tmdb_values": ambiguous,
        "no_mapping_entry_at_all": distinct_series,
    }


def main(socle_path, fribb_path, atha_path, out_dir):
    meta, rows = load_socle(socle_path)
    with open(fribb_path, encoding="utf-8") as f:
        fribb = json.load(f)
    with open(atha_path, encoding="utf-8") as f:
        atha_doc = json.load(f)
    atha = atha_doc["data"]
    fidx = fribb_index(fribb)
    aidx = atha_index(atha)

    popular, pool_size = popular_sample(rows)
    rnd = random_sample(rows)
    samples = {"popular": popular, "random": rnd}

    results = {}
    for r in rows:  # tout le socle, pour la granularité globale
        results[r["_idx"]] = {
            "fribb": resolve(r, fidx, fribb, fribb_tmdb),
            "athanasso": resolve(r, aidx, atha, lambda e: e["_tmdb"]),
        }

    coverage = {"seed": SEED, "popular_rule": POPULAR_RULE, "popular_pool_size": pool_size,
                "socle_lastUpdate": meta.get("lastUpdate"), "socle_schema": meta.get("$schema")}
    for name, sample in samples.items():
        coverage[name] = {}
        for src in ("fribb", "athanasso"):
            coverage[name][src] = summarize(sample, results, src)
        # combinaison : l'une ou l'autre
        comb = collections.defaultdict(lambda: [0, 0])
        for r in sample:
            ok = bool(results[r["_idx"]]["fribb"]["tmdb"] or results[r["_idx"]]["athanasso"]["tmdb"])
            comb[r["type"]][0] += ok
            comb[r["type"]][1] += 1
        m = sum(v[0] for v in comb.values())
        coverage[name]["either"] = {"total": {"matched": m, "n": len(sample), "rate": round(m / len(sample), 3)},
                                    "by_type": {t: {"matched": v[0], "n": v[1], "rate": round(v[0] / v[1], 3)}
                                                for t, v in sorted(comb.items(), key=lambda kv: TYPES.index(kv[0]))}}
        # désaccords entre les deux sources quand les deux répondent
        dis = 0
        for r in sample:
            f_ = {(v["kind"], v["id"]) for v in results[r["_idx"]]["fribb"]["tmdb"]}
            a_ = {(v["kind"], v["id"]) for v in results[r["_idx"]]["athanasso"]["tmdb"]}
            if f_ and a_ and f_ != a_:
                dis += 1
        coverage[name]["fribb_vs_athanasso_disagree"] = dis

    # Socle entier
    whole = {}
    for src in ("fribb", "athanasso"):
        whole[src] = summarize(rows, results, src)
    coverage["whole_socle"] = whole

    # Granularité (Fribb) : combien d'œuvres du socle partagent une même série TMDB, saisons
    tv_users = collections.defaultdict(set)
    season_hist = collections.Counter()
    with_offset = 0
    kinds = collections.Counter()
    for r in rows:
        tm = results[r["_idx"]]["fribb"]["tmdb"]
        for v in tm:
            kinds[v["kind"]] += 1
            if v["kind"] == "tv":
                tv_users[v["id"]].add(r["_idx"])
                season_hist["none" if v["season"] is None else ("0" if v["season"] == 0 else ("1" if v["season"] == 1 else ">=2"))] += 1
                if v.get("episode_offset"):
                    with_offset += 1
    share = collections.Counter(min(len(s), 10) for s in tv_users.values())
    # exemple : séries TMDB les plus partagées
    top_shared = sorted(tv_users.items(), key=lambda kv: -len(kv[1]))[:10]
    granularity = {
        "fribb_tmdb_values_by_kind": dict(kinds),
        "fribb_tv_season_hist": dict(season_hist),
        "fribb_tv_with_episode_offset": with_offset,
        "distinct_tmdb_tv_series": len(tv_users),
        "works_per_tmdb_tv_series_hist(10=10+)": dict(sorted(share.items())),
        "top_shared_series": [{"tmdb_tv": k, "works": len(v),
                               "titles": [rows[i]["title"] for i in sorted(v)][:8]} for k, v in top_shared],
    }
    # même chose pour athanasso (pas de saison)
    atv = collections.defaultdict(set)
    for r in rows:
        for v in results[r["_idx"]]["athanasso"]["tmdb"]:
            if v["kind"] == "tv":
                atv[v["id"]].add(r["_idx"])
    granularity["athanasso_distinct_tmdb_tv_series"] = len(atv)
    granularity["athanasso_malformed_movie_urls_in_release"] = sum(
        1 for e in atha for v in e["_tmdb"] if v["malformed_url"])
    granularity["athanasso_entries"] = len(atha)
    granularity["athanasso_lastUpdate"] = atha_doc.get("lastUpdate")
    # œuvres du socle absentes d'athanasso (aucune entrée partagée)
    granularity["socle_entries_without_any_athanasso_entry"] = sum(
        1 for r in rows if not results[r["_idx"]]["athanasso"]["mapping_entries"])

    detail = {}
    for name, sample in samples.items():
        detail[name] = [{
            "rank": i, "title": r["title"], "type": r["type"], "year": r["animeSeason"].get("year"),
            "season": r["animeSeason"].get("season"), "episodes": r["episodes"],
            "status": r["status"], "synonyms": r["synonyms"][:15],
            "ids": sorted(f"{s}:{v}" for s, v in r["_ids"]),
            "fribb": results[r["_idx"]]["fribb"], "athanasso": results[r["_idx"]]["athanasso"],
        } for i, r in enumerate(sample)]

    def dump(name, obj):
        with open(f"{out_dir}/{name}", "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)
    dump("coverage.json", coverage)
    dump("granularity.json", granularity)
    dump("matches.json", detail)
    print(json.dumps(coverage, ensure_ascii=False, indent=1))
    print(json.dumps(granularity, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:5])
