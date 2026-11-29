"""V-02 : tags adultes du socle comparés au classement MAL.

Script jetable. Entrées :
  argv[1] : anime-offline-database.jsonl (release du socle)
  argv[2] : dossier des listes MAL (sorties de v02_mal.py : rating-*.jsonl, genres-*.jsonl)
  argv[3] : fichier de sortie JSON (mesures)
Les verdicts MAL :
  pornographic : rating « Rx - Hentai » ou genre Hentai ;
  erotica      : genre Erotica (et pas pornographic) ;
  suggestive   : rating « R+ - Mild Nudity » ou genre Ecchi (ni l'un ni l'autre ci-dessus) ;
  safe         : œuvre présente dans une liste de classement MAL, sans rien de ce qui précède ;
  unknown      : œuvre absente des listes (pas d'identifiant MAL, ou entrée non trouvée).
"""
import collections
import glob
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")
release, mal_dir, out_path = sys.argv[1:4]

# Tags étudiés : candidats repérés par mots-clés puis par co-occurrence avec « hentai ».
CANDIDATES = [
    "hentai", "18 restricted", "plot with porn", "pornography", "adult audience only", "erotica",
    "borderline porn", "erotic game", "eroge", "eroticism", "animefesta", "comicfesta anime zone",
    "tl", "futanari", "ecchi", "nudity", "sex", "fanservice", "sexual fantasies", "sexual humour",
]

# Jeux de règles évalués (porn = tags pornographic, ero = tags erotica).
RULES = {
    "A: hentai | erotica": ({"hentai"}, {"erotica"}),
    "B: hentai+18r+pwp | erotica": ({"hentai", "18 restricted", "plot with porn"}, {"erotica"}),
    "C: hentai | erotica+borderline porn": ({"hentai"}, {"erotica", "borderline porn"}),
    "D: hentai | erotica+adult audience only": ({"hentai"}, {"erotica", "adult audience only"}),
    "E: hentai+pornography | erotica": ({"hentai", "pornography"}, {"erotica"}),
    "F: hentai | erotica+animefesta": ({"hentai"}, {"erotica", "animefesta"}),
}

# --- MAL ---
mal = {}
for f in sorted(glob.glob(os.path.join(mal_dir, "*.jsonl"))):
    with open(f, encoding="utf-8") as g:
        for line in g:
            a = json.loads(line)
            m = mal.setdefault(a["mal_id"], {"rating": None, "genres": set(), "title": a["title"], "type": a["type"]})
            if a.get("rating"):
                m["rating"] = a["rating"]
            m["genres"].update(a.get("genres", []) + a.get("explicit_genres", []))
            m["themes"] = a.get("themes", [])


def mal_verdict(ids):
    found = [mal[i] for i in ids if i in mal]
    if not found:
        return "unknown", None
    rank = {"pornographic": 3, "erotica": 2, "suggestive": 1, "safe": 0}
    best = "safe"
    for m in found:
        g, r = m["genres"], m["rating"] or ""
        v = ("pornographic" if r.startswith("Rx") or "Hentai" in g else
             "erotica" if "Erotica" in g else
             "suggestive" if r.startswith("R+") or "Ecchi" in g else "safe")
        best = max(best, v, key=rank.get)
    return best, found[0]


# --- Socle ---
rows = []
with open(release, encoding="utf-8") as f:
    for i, line in enumerate(f):
        if i == 0:
            meta = json.loads(line)
            continue
        r = json.loads(line)
        ids = [int(u.rsplit("/", 1)[1]) for u in r["sources"] if "myanimelist.net/anime/" in u]
        v, m = mal_verdict(ids)
        rows.append({"title": r["title"], "type": r["type"], "year": r["animeSeason"].get("year"),
                     "mal_ids": ids, "tags": set(r["tags"]), "mal": v,
                     "mal_rating": m["rating"] if m else None,
                     "mal_genres": sorted(m["genres"]) if m else []})

total = len(rows)
with_mal = sum(1 for r in rows if r["mal_ids"])
known = sum(1 for r in rows if r["mal"] != "unknown")
print(f"release {meta.get('$schema', '')[-60:]} | entrées {total} | avec id MAL {with_mal} | trouvées dans MAL {known}")
print("verdicts MAL sur le socle :", collections.Counter(r["mal"] for r in rows))

# --- Par tag ---
per_tag = []
for t in CANDIDATES:
    m = [r for r in rows if t in r["tags"]]
    c = collections.Counter(r["mal"] for r in m)
    per_tag.append({"tag": t, "works": len(m), "mal": dict(c)})
    print(f"{t:24} {len(m):5}  " + "  ".join(f"{k}={c.get(k, 0)}" for k in ("pornographic", "erotica", "suggestive", "safe", "unknown")))

# Œuvres MAL pornographic / erotica sans le tag attendu.
print("\nMAL pornographic sans « hentai » :", sum(1 for r in rows if r["mal"] == "pornographic" and "hentai" not in r["tags"]))
print("MAL erotica sans « erotica » ni « hentai » :",
      sum(1 for r in rows if r["mal"] == "erotica" and not r["tags"] & {"erotica", "hentai"}))


def ours(r, porn, ero):
    return "pornographic" if r["tags"] & porn else "erotica" if r["tags"] & ero else "other"


def to3(v):
    return v if v in ("pornographic", "erotica") else "other"


rules_out = {}
for name, (porn, ero) in RULES.items():
    conf = collections.Counter((ours(r, porn, ero), to3(r["mal"])) for r in rows if r["mal"] != "unknown")
    excl = sum(1 for r in rows if r["tags"] & porn)
    marked = sum(1 for r in rows if not r["tags"] & porn and r["tags"] & ero)
    agree = sum(v for (a, b), v in conf.items() if a == b)
    rules_out[name] = {"excluded": excl, "erotica": marked,
                       "confusion": {f"{a}/{b}": v for (a, b), v in sorted(conf.items())},
                       "agreement": agree, "compared": sum(conf.values())}
    print(f"\n{name}: exclues {excl}, erotica {marked}, accord {agree}/{sum(conf.values())}")
    for a in ("pornographic", "erotica", "other"):
        print("   nous", a.ljust(13), "  ".join(f"MAL {b}={conf.get((a, b), 0)}" for b in ("pornographic", "erotica", "other")))


def brief(r):
    return {"title": r["title"], "type": r["type"], "year": r["year"], "mal_ids": r["mal_ids"],
            "mal": r["mal"], "mal_rating": r["mal_rating"], "mal_genres": r["mal_genres"],
            "adult_tags": sorted(r["tags"] & set(CANDIDATES))}


porn, ero = RULES["A: hentai | erotica"]
dis = collections.defaultdict(list)
for r in rows:
    if r["mal"] == "unknown":
        continue
    a, b = ours(r, porn, ero), to3(r["mal"])
    if a != b:
        dis[f"{a}/{b}"].append(brief(r))
print("\nDésaccords (règle A) :", {k: len(v) for k, v in dis.items()})

# Extrait MAL conservé : œuvres non tout public (R+, Rx, ou genre Hentai / Erotica / Ecchi).
extract = os.path.join(os.path.dirname(out_path), "mal-adult-extract.csv")
with open(extract, "w", encoding="utf-8", newline="\n") as f:
    f.write("mal_id,rating,adult_genres,title\n")
    for i in sorted(mal):
        m = mal[i]
        ag = sorted(m["genres"] & {"Hentai", "Erotica", "Ecchi"})
        if ag or (m["rating"] or "").startswith(("R+", "Rx")):
            title = m["title"].replace('"', '""')
            f.write(f'{i},{m["rating"] or ""},{"|".join(ag)},"{title}"\n')

with open(out_path, "w", encoding="utf-8") as f:
    json.dump({"mal_source": "https://api.tenrai.org/v1/anime (2026-11-29)",
               "mal_list_counts": {os.path.basename(p): sum(1 for _ in open(p, encoding="utf-8"))
                                   for p in sorted(glob.glob(os.path.join(mal_dir, "*.jsonl")))},
               "release_schema": meta.get("$schema"), "lastUpdate": meta.get("lastUpdate"),
               "entries": total, "with_mal_id": with_mal, "found_in_mal": known,
               "mal_verdicts": dict(collections.Counter(r["mal"] for r in rows)),
               "per_tag": per_tag, "rules": rules_out,
               "disagreements_rule_A": {k: sorted(v, key=lambda x: x["title"]) for k, v in dis.items()},
               "unknown_with_adult_tag": [brief(r) for r in rows if r["mal"] == "unknown" and r["tags"] & (porn | ero)]},
              f, ensure_ascii=False, indent=1)
