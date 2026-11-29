"""V-03 (complément) — Anime-Lists/anime-lists lu directement, comparé à Fribb (script jetable).

Usage : python -I v03_anime_lists.py <anime-list-master.xml> <fribb anime-list-full.json> <data_dir>

- Lit les seuls attributs utiles de anime-list-master.xml : anidbid, tmdbtv, tmdbseason,
  tmdboffset, tmdbid (README d'Anime-Lists, « Format »).
- Compare aux valeurs TMDB de Fribb, entrée par entrée, par l'identifiant AniDB.
- Couverture sur les échantillons de v03_coverage.py (matches.json).
Sortie : anime-lists.json (comptes seulement, aucune valeur de correspondance).
"""
import collections, json, sys
import xml.etree.ElementTree as ET


def ints(s):
    out = []
    for x in (s or "").split(","):
        x = x.strip()
        if x.isdigit():
            out.append(int(x))
    return out


def main(xml_path, fribb_path, data_dir):
    report = {}
    sys.stdout.reconfigure(encoding="utf-8")
    root = ET.parse(xml_path).getroot()
    al = {}
    c = collections.Counter()
    for a in root.iter("anime"):
        aid = int(a.get("anidbid"))
        tv = ints(a.get("tmdbtv"))
        mv = ints(a.get("tmdbid"))
        season = a.get("tmdbseason") or ""
        off = a.get("tmdboffset") or ""
        has_tmdb_map = any(m.get("tmdbseason") is not None for m in a.iter("mapping"))
        c["entries"] += 1
        c["tmdbtv"] += bool(tv)
        c["tmdbid(movie)"] += bool(mv)
        c["tmdbtv_and_tmdbid"] += bool(tv and mv)
        c["any_tmdb"] += bool(tv or mv)
        c["tmdbseason_set"] += bool(tv and season != "")
        c["tmdbseason_0"] += bool(tv and season == "0")
        c["tmdboffset_set"] += bool(tv and off not in ("", "0"))
        c["tmdb_mapping_list"] += has_tmdb_map
        c["tvdb_numeric"] += (a.get("tvdbid") or "").isdigit()
        c["imdb"] += bool((a.get("imdbid") or "").startswith("tt"))
        c["multi_movie"] += len(mv) > 1
        al[aid] = {"tv": tv, "movie": mv, "season": season, "offset": off,
                   "tvdb": a.get("tvdbid"), "imdb": a.get("imdbid")}
    report["anime_lists"] = dict(c)
    print("Anime-Lists master :", dict(c))

    fribb = json.load(open(fribb_path, encoding="utf-8"))
    f = collections.Counter()
    for e in fribb:
        t = e.get("themoviedb_id") or {}
        if not t:
            continue
        f["fribb_with_tmdb"] += 1
        aid = e.get("anidb_id")
        a = al.get(aid) if aid is not None else None
        ftv = t.get("tv")
        fmv = t.get("movie")
        fmv = fmv if isinstance(fmv, list) else ([fmv] if fmv else [])
        if a is None:
            f["no_anidb_or_not_in_al"] += 1
            continue
        if not (a["tv"] or a["movie"]):
            # Valeur ajoutée par Fribb (API TMDB, via TVDB/IMDb ou recherche)
            f["added_by_fribb"] += 1
            f["added_by_fribb_with_tvdb"] += (a["tvdb"] or "").isdigit()
            f["added_by_fribb_with_imdb"] += (a["imdb"] or "").startswith("tt")
            continue
        same_tv = (ftv in a["tv"]) if ftv else (not a["tv"])
        same_mv = set(fmv) == set(a["movie"]) if (fmv or a["movie"]) else True
        f["same_as_al" if same_tv and same_mv else "differs_from_al"] += 1
        fs = (e.get("season") or {}).get("tmdb")
        if ftv and a["season"] != "":
            f["season_compared"] += 1
            f["season_same"] += str(fs) == a["season"]
    report["fribb_vs_anime_lists"] = dict(f)
    print("Fribb vs Anime-Lists :", dict(f))

    matches = json.load(open(f"{data_dir}/matches.json", encoding="utf-8"))
    for name, rows in matches.items():
        k = collections.Counter()
        for r in rows:
            aids = [int(i.split(":", 1)[1]) for i in r["ids"] if i.startswith("anidb:") and i.split(":", 1)[1].isdigit()]
            got = any(al.get(x, {}).get("tv") or al.get(x, {}).get("movie") for x in aids)
            fr = bool(r["fribb"]["tmdb"])
            k["direct_al"] += got
            k["fribb"] += fr
            k["fribb_only"] += fr and not got
            k["al_only"] += got and not fr
            k["has_anidb"] += bool(aids)
            k["n"] += 1
        report[name] = dict(k)
        print(name, dict(k))
    with open(f"{data_dir}/anime-lists.json", "w", encoding="utf-8") as out:
        json.dump(report, out, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:4])
