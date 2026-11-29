"""V-03 (complément) — Kometa-Team/Anime-IDs et notseteve/AnimeAggregations (script jetable).

Usage :
  python -I v03_aggregations.py <kometa anime_ids.json> <AnimeToExternal.json> <data_dir>

- Kometa : compte les champs présents (dont tmdb_show_id / tmdb_movie_id).
- AnimeAggregations : liens TMDB relevés sur les fiches AniDB (« resources.TMDB » : 'tv/ID' ou
  'movie/ID'), joints au socle par l'identifiant AniDB, sur les mêmes échantillons que
  v03_coverage.py (matches.json) ; comparaison avec Fribb et avec les verdicts de verify-verdicts.json.
Sortie : aggregations.json.
"""
import collections
import json
import sys


def main(kometa_path, agg_path, data_dir):
    sys.stdout.reconfigure(encoding="utf-8")
    kometa = json.load(open(kometa_path, encoding="utf-8"))
    kfields = collections.Counter(f for v in kometa.values() for f in v)
    agg = json.load(open(agg_path, encoding="utf-8"))["animes"]
    agg_tmdb = {k: v["resources"]["TMDB"] for k, v in agg.items() if v.get("resources", {}).get("TMDB")}
    matches = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    verdicts = {c["title"]: c for c in json.load(open(f"{data_dir}/verify-verdicts.json", encoding="utf-8"))["cases"]}

    def agg_values(r):
        out = []
        for i in r["ids"]:
            if i.startswith("anidb:"):
                for x in agg_tmdb.get(i.split(":", 1)[1], []):
                    kind, _, tid = x.partition("/")
                    v = f"{kind}:{tid}"
                    if v not in out:
                        out.append(v)
        return out

    def fribb_values(r):
        return [f"{v['kind']}:{v['id']}" for v in r["fribb"]["tmdb"]]

    report = {"kometa_entries": len(kometa), "kometa_fields": dict(kfields),
              "aggregations_entries": len(agg), "aggregations_with_tmdb": len(agg_tmdb)}
    for name, rows in matches.items():
        by_type = collections.defaultdict(lambda: [0, 0])
        cmp_ = collections.Counter()
        only_agg = []
        for r in rows:
            a, f = agg_values(r), fribb_values(r)
            by_type[r["type"]][0] += bool(a)
            by_type[r["type"]][1] += 1
            if a and f:
                cmp_["both_same" if set(a) == set(f) else
                     ("both_overlap" if set(a) & set(f) else "both_disagree")] += 1
            elif a:
                cmp_["agg_only"] += 1
                only_agg.append({"title": r["title"], "type": r["type"], "agg": a})
            elif f:
                cmp_["fribb_only"] += 1
            else:
                cmp_["neither"] += 1
        m = sum(v[0] for v in by_type.values())
        report[name] = {"matched": m, "n": len(rows), "rate": round(m / len(rows), 3),
                        "by_type": {t: f"{v[0]}/{v[1]}" for t, v in by_type.items()},
                        "vs_fribb": dict(cmp_), "agg_only": only_agg}
    # Les 40 correspondances vérifiées : que donne AnimeAggregations ?
    checked = []
    for name, rows in matches.items():
        for r in rows:
            if r["title"] in verdicts and verdicts[r["title"]]["sample"] == name:
                checked.append({"title": r["title"], "type": r["type"], "fribb": verdicts[r["title"]]["fribb"],
                                "fribb_verdict": verdicts[r["title"]]["verdict"], "agg": agg_values(r)})
    report["verified_40"] = checked
    with open(f"{data_dir}/aggregations.json", "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in report.items() if k != "verified_40"}, ensure_ascii=False, indent=1))
    for c in checked:
        print(c["fribb_verdict"], c["type"], c["title"], "| fribb", c["fribb"], "| agg", c["agg"])


if __name__ == "__main__":
    main(*sys.argv[1:4])
