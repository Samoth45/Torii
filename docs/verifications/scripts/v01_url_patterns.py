"""V-01 — vérifie la table des motifs d'URL (URL -> 'source:valeur') sur la release réelle.

Usage : python -I v01_url_patterns.py <dossier_release>
Jetable : la table définitive sera écrite par la tâche d'import (apps/jobs).
"""
import collections
import json
import os
import re
import sys

# source (valeurs de external_ids.source, specs 2.4) -> motif strict
URL_PATTERNS = {
    "mal": r"^https://myanimelist\.net/anime/(\d+)$",
    "anilist": r"^https://anilist\.co/anime/(\d+)$",
    "anidb": r"^https://anidb\.net/anime/(\d+)$",
    "kitsu": r"^https://kitsu\.app/anime/(\d+)$",
    "anime_planet": r"^https://anime-planet\.com/anime/([a-z0-9-]+)$",
    "anisearch": r"^https://anisearch\.com/anime/(\d+)$",
    "livechart": r"^https://livechart\.me/anime/(\d+)$",
    "simkl": r"^https://simkl\.com/anime/(\d+)$",
    "ann": r"^https://animenewsnetwork\.com/encyclopedia/anime\.php\?id=(\d+)$",
    "animecountdown": r"^https://animecountdown\.com/(\d+)$",
}
COMPILED = {k: re.compile(v) for k, v in URL_PATTERNS.items()}


def to_source_id(url):
    hits = [(s, m.group(1)) for s, rx in COMPILED.items() if (m := rx.match(url))]
    return hits


release_dir = sys.argv[1]
unmatched = collections.Counter()
ambiguous = 0
per_source = collections.Counter()
values_leading_zero = collections.Counter()
entries = []
with open(os.path.join(release_dir, "anime-offline-database.jsonl"), "rb") as fh:
    next(fh)
    for raw in fh:
        e = json.loads(raw)
        ids = []
        for u in e["sources"]:
            hits = to_source_id(u)
            if len(hits) != 1:
                unmatched[u] += 1 if not hits else 0
                ambiguous += 1 if len(hits) > 1 else 0
                continue
            s, v = hits[0]
            per_source[s] += 1
            if v.isdigit() and v != str(int(v)):
                values_leading_zero[s] += 1
            ids.append(f"{s}:{v}")
        entries.append((ids, e["relatedAnime"], e["sources"]))

live = collections.Counter(i for ids, _, _ in entries for i in ids)
dup_ids = [i for i, c in live.items() if c > 1]

rel_total = rel_unmatched = rel_resolved = rel_self = 0
rel_unmatched_examples = []
src_url_of = {}
for idx, (ids, _, _) in enumerate(entries):
    for i in ids:
        src_url_of[i] = idx
for idx, (ids, rel, _) in enumerate(entries):
    for u in rel:
        rel_total += 1
        hits = to_source_id(u)
        if len(hits) != 1:
            rel_unmatched += 1
            if len(rel_unmatched_examples) < 10:
                rel_unmatched_examples.append(u)
            continue
        key = f"{hits[0][0]}:{hits[0][1]}"
        if key in src_url_of:
            rel_resolved += 1
            if src_url_of[key] == idx:
                rel_self += 1

# simkl et animecountdown : même identifiant ?
simkl_eq_ac = simkl_ne_ac = 0
for ids, _, _ in entries:
    s = sorted(i.split(":", 1)[1] for i in ids if i.startswith("simkl:"))
    a = sorted(i.split(":", 1)[1] for i in ids if i.startswith("animecountdown:"))
    if s or a:
        if s == a:
            simkl_eq_ac += 1
        else:
            simkl_ne_ac += 1

# entrées avec plusieurs identifiants MAL (colonne mal_id unique, 6.5)
multi_mal = [ids for ids, _, _ in entries if sum(i.startswith("mal:") for i in ids) > 1]

# dead entries : 'source:valeur' et collisions de la valeur brute entre fichiers
FILE_TO_SOURCE = {"anidb": "anidb", "anilist": "anilist", "animenewsnetwork": "ann",
                  "kitsu": "kitsu", "myanimelist": "mal"}
raw_seen = collections.defaultdict(set)
dead_total = 0
for fname in sorted(os.listdir(release_dir)):
    if fname.endswith("-minified.json") and not fname.startswith("anime-offline-database"):
        src = FILE_TO_SOURCE[fname.split("-")[0]]
        with open(os.path.join(release_dir, fname), encoding="utf-8") as fh:
            for v in json.load(fh)["deadEntries"]:
                raw_seen[v].add(src)
                dead_total += 1
raw_collisions = sum(1 for v, s in raw_seen.items() if len(s) > 1)
dead_in_related = 0
dead_keys = {f"{s}:{v}" for v, ss in raw_seen.items() for s in ss}
for _, rel, _ in entries:
    for u in rel:
        hits = to_source_id(u)
        if len(hits) == 1 and f"{hits[0][0]}:{hits[0][1]}" in dead_keys:
            dead_in_related += 1

print(json.dumps({
    "sources_matched_per_source": dict(per_source.most_common()),
    "sources_unmatched": dict(unmatched),
    "sources_ambiguous": ambiguous,
    "values_with_leading_zero": dict(values_leading_zero),
    "source_ids_shared_by_several_entries": len(dup_ids),
    "entries_with_several_mal_ids": {"count": len(multi_mal), "examples": multi_mal[:3]},
    "simkl_vs_animecountdown": {"same_ids": simkl_eq_ac, "different": simkl_ne_ac},
    "related": {"total": rel_total, "unmatched": rel_unmatched, "unmatched_examples": rel_unmatched_examples,
                "resolved_to_live_entry": rel_resolved, "pointing_to_itself": rel_self,
                "pointing_to_dead_entry": dead_in_related},
    "dead": {"total": dead_total, "distinct_raw_values": len(raw_seen),
             "raw_values_in_several_source_files": raw_collisions},
}, ensure_ascii=False, indent=1))
