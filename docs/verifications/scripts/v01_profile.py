"""V-01 — profilage jetable de la release cedya77 (pas du code de production).

Usage : python -I v01_profile.py <dossier_release> > profile.json
Le dossier contient anime-offline-database.jsonl et les fichiers <source>-minified.json
(dead entries). Aucune dépendance hors bibliothèque standard.
"""
import collections
import json
import os
import re
import sys
from urllib.parse import urlsplit

release_dir = sys.argv[1]
jsonl_path = os.path.join(release_dir, "anime-offline-database.jsonl")

KNOWN = ["sources", "title", "type", "episodes", "status", "animeSeason", "picture",
         "thumbnail", "duration", "score", "synonyms", "studios", "producers",
         "relatedAnime", "tags"]
LIST_FIELDS = ["sources", "synonyms", "studios", "producers", "relatedAnime", "tags"]
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def type_name(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, int):
        return "int"
    if isinstance(v, float):
        return "float" if not v.is_integer() else "float_integral"
    return type(v).__name__


def path_shape(url):
    """Remplace chaque segment numérique par {n} et chaque segment non numérique par {s}
    sauf le premier segment (souvent 'anime')."""
    parts = urlsplit(url)
    segs = [s for s in parts.path.split("/") if s != ""]
    shape = []
    for i, s in enumerate(segs):
        if s.isdigit():
            shape.append("{n}")
        elif i == 0 and s in ("anime", "a", "anime-ranking", "encyclopedia"):
            shape.append(s)
        else:
            shape.append("{s}")
    q = "?" + re.sub(r"=\d+", "={n}", parts.query) if parts.query else ""
    return f"{parts.scheme}://{parts.netloc}/" + "/".join(shape) + q


field_presence = collections.Counter()
field_types = collections.defaultdict(collections.Counter)
unknown_keys = collections.Counter()
enum_values = {k: collections.Counter() for k in ("type", "status", "season")}
duration_units = collections.Counter()
season_keys = collections.Counter()
score_keys = collections.Counter()
stats = collections.defaultdict(lambda: {"min": None, "max": None})
list_totals = collections.Counter()
list_max = collections.Counter()
list_empty = collections.Counter()
list_dup_exact = collections.Counter()      # doublons exacts dans une même entrée
list_dup_casefold = collections.Counter()   # doublons après casefold (ex. PK sur app.normalize)
distinct = {k: collections.Counter() for k in ("tags", "studios", "producers")}
str_maxlen = collections.Counter()
str_empty = collections.Counter()
control_chars = collections.Counter()
source_shapes = collections.Counter()
source_shape_example = {}
related_shapes = collections.Counter()
related_shape_example = {}
picture_hosts = collections.Counter()
thumbnail_hosts = collections.Counter()
picture_values = collections.Counter()
thumbnail_values = collections.Counter()
hosts_per_entry_dups = collections.Counter()  # même hôte plusieurs fois dans sources d'une entrée
source_url_owner = collections.Counter()      # nombre d'entrées par URL source
entries_without = collections.Counter()
title_in_synonyms = 0
line_bytes = []
episodes_zero = 0
year_missing = 0
score_missing = 0
duration_missing = 0
meta = None
n = 0
examples = {}

with open(jsonl_path, "rb") as fh:
    for i, raw in enumerate(fh):
        line = raw.rstrip(b"\n")
        if i == 0:
            meta = json.loads(line)
            continue
        n += 1
        line_bytes.append(len(line))
        e = json.loads(line)
        for k, v in e.items():
            field_presence[k] += 1
            field_types[k][type_name(v)] += 1
            if k not in KNOWN:
                unknown_keys[k] += 1
        enum_values["type"][e.get("type")] += 1
        enum_values["status"][e.get("status")] += 1
        season = e.get("animeSeason") or {}
        season_keys[tuple(sorted(season.keys()))] += 1
        enum_values["season"][season.get("season")] += 1
        year = season.get("year")
        if year is None:
            year_missing += 1
        else:
            s = stats["year"]
            s["min"] = year if s["min"] is None else min(s["min"], year)
            s["max"] = year if s["max"] is None else max(s["max"], year)
        ep = e.get("episodes")
        if ep == 0:
            episodes_zero += 1
        if isinstance(ep, (int, float)):
            s = stats["episodes"]
            s["min"] = ep if s["min"] is None else min(s["min"], ep)
            s["max"] = ep if s["max"] is None else max(s["max"], ep)
        dur = e.get("duration")
        if dur is None:
            duration_missing += 1
        else:
            duration_units[dur.get("unit")] += 1
            field_types["duration.value"][type_name(dur.get("value"))] += 1
            s = stats["duration.value"]
            v = dur.get("value")
            s["min"] = v if s["min"] is None else min(s["min"], v)
            s["max"] = v if s["max"] is None else max(s["max"], v)
        sc = e.get("score")
        if sc is None:
            score_missing += 1
        else:
            score_keys[tuple(sorted(sc.keys()))] += 1
            for sk, sv in sc.items():
                field_types[f"score.{sk}"][type_name(sv)] += 1
                s = stats[f"score.{sk}"]
                s["min"] = sv if s["min"] is None else min(s["min"], sv)
                s["max"] = sv if s["max"] is None else max(s["max"], sv)
        for k in ("title", "picture", "thumbnail"):
            v = e.get(k)
            if isinstance(v, str):
                str_maxlen[k] = max(str_maxlen[k], len(v))
                if v == "":
                    str_empty[k] += 1
                if CONTROL.search(v):
                    control_chars[k] += 1
        for k in LIST_FIELDS:
            vals = e.get(k) or []
            list_totals[k] += len(vals)
            list_max[k] = max(list_max[k], len(vals))
            if not vals:
                list_empty[k] += 1
            if len(set(vals)) != len(vals):
                list_dup_exact[k] += 1
            if len({v.casefold() for v in vals}) != len(vals):
                list_dup_casefold[k] += 1
            for v in vals:
                str_maxlen[k] = max(str_maxlen[k], len(v))
                if v == "":
                    str_empty[k] += 1
                if CONTROL.search(v):
                    control_chars[k] += 1
            if k in distinct:
                distinct[k].update(vals)
        if e.get("title") in (e.get("synonyms") or []):
            title_in_synonyms += 1
        hosts = collections.Counter()
        for u in e.get("sources") or []:
            shp = path_shape(u)
            source_shapes[shp] += 1
            source_shape_example.setdefault(shp, u)
            hosts[urlsplit(u).netloc] += 1
            source_url_owner[u] += 1
        for h, c in hosts.items():
            if c > 1:
                hosts_per_entry_dups[h] += 1
                examples.setdefault(f"dup_host:{h}", e.get("sources"))
        for h in ("myanimelist.net", "anidb.net", "anilist.co", "kitsu.app"):
            if h not in hosts:
                entries_without[h] += 1
        for u in e.get("relatedAnime") or []:
            shp = path_shape(u)
            related_shapes[shp] += 1
            related_shape_example.setdefault(shp, u)
        pic, thu = e.get("picture"), e.get("thumbnail")
        picture_hosts[urlsplit(pic).netloc if pic else None] += 1
        thumbnail_hosts[urlsplit(thu).netloc if thu else None] += 1
        picture_values[pic] += 1
        thumbnail_values[thu] += 1

shared_sources = {u: c for u, c in source_url_owner.items() if c > 1}

dead = {}
live_ids = collections.defaultdict(set)
for u in source_url_owner:
    p = urlsplit(u)
    segs = [s for s in p.path.split("/") if s]
    if segs:
        live_ids[p.netloc].add(segs[-1])
for fname in sorted(os.listdir(release_dir)):
    if not fname.endswith("-minified.json") or fname.startswith("anime-offline-database"):
        continue
    with open(os.path.join(release_dir, fname), encoding="utf-8") as fh:
        d = json.load(fh)
    items = d.get("deadEntries", [])
    kinds = collections.Counter("digits" if x.isdigit() else "other" for x in items)
    host = {"anidb": "anidb.net", "anilist": "anilist.co", "animenewsnetwork": "animenewsnetwork.com",
            "kitsu": "kitsu.app", "myanimelist": "myanimelist.net"}.get(fname.split("-")[0])
    still_live = sorted(x for x in items if x in live_ids.get(host, set()))
    dead[fname] = {
        "top_level_keys": sorted(d.keys()),
        "lastUpdate": d.get("lastUpdate"),
        "count": len(items),
        "kinds": dict(kinds),
        "examples": items[:5],
        "non_digit_examples": [x for x in items if not x.isdigit()][:10],
        "max_len": max((len(x) for x in items), default=0),
        "still_present_in_live_sources": {"count": len(still_live), "examples": still_live[:10]},
    }

line_bytes.sort()
out = {
    "meta_line": meta,
    "entries": n,
    "jsonl_bytes": os.path.getsize(jsonl_path),
    "line_bytes": {"min": line_bytes[0], "median": line_bytes[n // 2], "p99": line_bytes[int(n * .99)],
                   "max": line_bytes[-1], "sum": sum(line_bytes)},
    "field_presence": dict(field_presence),
    "field_types": {k: dict(v) for k, v in field_types.items()},
    "unknown_keys": dict(unknown_keys),
    "enums": {k: dict(v.most_common()) for k, v in enum_values.items()},
    "animeSeason_keys": {"|".join(k): v for k, v in season_keys.items()},
    "year_missing": year_missing,
    "episodes_zero": episodes_zero,
    "duration_missing": duration_missing,
    "duration_units": dict(duration_units),
    "score_missing": score_missing,
    "score_keys": {"|".join(k): v for k, v in score_keys.items()},
    "stats": dict(stats),
    "string_max_len": dict(str_maxlen),
    "string_empty": dict(str_empty),
    "control_chars": dict(control_chars),
    "lists": {k: {"total": list_totals[k], "max_per_entry": list_max[k], "entries_empty": list_empty[k],
                  "entries_with_exact_dup": list_dup_exact[k],
                  "entries_with_casefold_dup": list_dup_casefold[k]} for k in LIST_FIELDS},
    "distinct": {k: len(v) for k, v in distinct.items()},
    "title_in_synonyms": title_in_synonyms,
    "source_shapes": dict(source_shapes.most_common()),
    "source_shape_examples": source_shape_example,
    "related_shapes": dict(related_shapes.most_common()),
    "related_shape_examples": related_shape_example,
    "same_host_twice_in_sources": dict(hosts_per_entry_dups),
    "same_source_url_in_several_entries": {"count": len(shared_sources),
                                           "examples": dict(list(shared_sources.items())[:10])},
    "entries_without_host": dict(entries_without),
    "picture_hosts": dict(picture_hosts.most_common()),
    "thumbnail_hosts": dict(thumbnail_hosts.most_common()),
    "picture_top_values": dict(picture_values.most_common(3)),
    "thumbnail_top_values": dict(thumbnail_values.most_common(3)),
    "examples": examples,
    "dead_entries": dead,
}
json.dump(out, sys.stdout, ensure_ascii=False, indent=1, default=str)
