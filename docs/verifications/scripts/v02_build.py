"""V-02 : construit la liste versionnée des tags adultes et compte ses effets.

Script jetable. Entrées :
  argv[1] : anime-offline-database.jsonl (release du socle)
  argv[2] : dossier des listes MAL (sorties de v02_mal.py)
  argv[3] : mangadex-tags.json (sortie de l'appel GET /manga/tag)
  argv[4] : fichier de sortie (V-02-adult-tags.json)

Règles proposées (V-02.md § 3) :
  R1  tag « hentai »                                  -> pornographic (œuvre exclue)
  R2  tag « erotica »                                 -> erotica (œuvre masquée par défaut)
  R3  « hentai » mais MAL genre Erotica, rating ≠ Rx  -> erotica (correction tirée de MAL)
  R4  « erotica » seul mais MAL rating G/PG/PG-13 sans genre Erotica -> pas de marquage
  R5  MAL Rx ou genre Hentai sans tag « hentai »      -> pornographic ; MAL Erotica sans tag -> erotica
  M   corrections manuelles des cas limites (V-02.md § 6)
"""
import collections
import glob
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")
release, mal_dir, mdx_tags_path, out_path = sys.argv[1:5]
VERSION = "1"
DATE = "2026-11-29"

# Corrections manuelles proposées (cas limites de V-02.md § 6), clé = identifiant MAL.
MANUAL = {
    36765: ("safe", "MAL G ; seul tag adulte « hentai », aucun autre tag sexuel : tag erroné."),
    31634: ("safe", "MAL R (violence) ; horreur sans aucun tag sexuel hors « hentai » : tag erroné."),
    3220: ("erotica", "Film Animerama (1973) ; MAL R+ sans genre Hentai ni Erotica."),
    3038: ("erotica", "Film Animerama (1969) ; MAL R+ sans genre Hentai ni Erotica."),
    2755: ("erotica", "Film Animerama (1970) ; MAL R+ sans genre Hentai ni Erotica."),
    49430: ("erotica", "MAL R+ (Boys Love) sans genre Hentai ; tags « hentai » et « adult audience only » seuls."),
}

mal = {}
for f in sorted(glob.glob(os.path.join(mal_dir, "*.jsonl"))):
    with open(f, encoding="utf-8") as g:
        for line in g:
            a = json.loads(line)
            m = mal.setdefault(a["mal_id"], {"rating": None, "genres": set(), "title": a["title"]})
            m["rating"] = a.get("rating") or m["rating"]
            m["genres"].update(a.get("genres", []) + a.get("explicit_genres", []))


def mal_info(ids):
    found = [mal[i] for i in ids if i in mal]
    if not found:
        return None
    rx = any((m["rating"] or "").startswith("Rx") or "Hentai" in m["genres"] for m in found)
    ero = any("Erotica" in m["genres"] for m in found)
    low = all((m["rating"] or "").split(" ")[0] in ("G", "PG", "PG-13") for m in found)
    return {"rx": rx, "erotica": ero, "low": low and not ero and not rx}


counts = collections.Counter()
tag_counts = collections.Counter()
overrides = []
total = 0
with open(release, encoding="utf-8") as f:
    for i, line in enumerate(f):
        if i == 0:
            meta = json.loads(line)
            continue
        total += 1
        r = json.loads(line)
        tags = set(r["tags"])
        ids = [int(u.rsplit("/", 1)[1]) for u in r["sources"] if "myanimelist.net/anime/" in u]
        for t in ("hentai", "erotica"):
            if t in tags:
                tag_counts[t] += 1
        tag_counts["erotica_without_hentai"] += "erotica" in tags and "hentai" not in tags
        by_tag = "pornographic" if "hentai" in tags else "erotica" if "erotica" in tags else None
        m = mal_info(ids)
        verdict, rule = by_tag, "R1" if by_tag == "pornographic" else "R2" if by_tag else None
        if m:
            if by_tag == "pornographic" and m["erotica"] and not m["rx"]:
                verdict, rule = "erotica", "R3"
            elif by_tag == "erotica" and m["low"]:
                verdict, rule = None, "R4"
            elif by_tag is None and m["rx"]:
                verdict, rule = "pornographic", "R5"
            elif by_tag is None and m["erotica"]:
                verdict, rule = "erotica", "R5"
        manual = next((MANUAL[i] for i in ids if i in MANUAL), None)
        if manual:
            verdict, rule = (None if manual[0] == "safe" else manual[0]), "M"
        counts[(rule, verdict)] += 1
        if rule in ("R3", "R4", "R5", "M"):
            overrides.append({
                "source": "mal", "value": str(ids[0]), "title": r["title"],
                "tags_verdict": by_tag, "classification": verdict, "rule": rule,
                "note": manual[1] if manual else {
                    "R3": "MAL : genre Erotica, pas Rx.",
                    "R4": "MAL : rating G/PG/PG-13 sans genre Erotica.",
                    "R5": "MAL classe l'œuvre, aucun tag ne la marque.",
                }[rule],
            })

excluded = sum(v for (rule, verdict), v in counts.items() if verdict == "pornographic")
erotica = sum(v for (rule, verdict), v in counts.items() if verdict == "erotica")
print("release", meta["$schema"].split("/tags/")[1].split("/")[0], "| entrées", total)
print("par règle :", {f"{k[0]}->{k[1]}": v for k, v in sorted(counts.items(), key=str) if k[0]})
print("tags seuls : exclues", tag_counts["hentai"], "| erotica", tag_counts["erotica_without_hentai"])
print("avec MAL et corrections : exclues", excluded, "| erotica", erotica, "| corrections", len(overrides))

release_name = meta["$schema"].split("/tags/")[1].split("/")[0]
with open(mdx_tags_path, encoding="utf-8") as f:
    mdx = {t["name"]: t for t in json.load(f)["tags"]}

doc = {
    "version": VERSION,
    "date": DATE,
    "dataset_release": release_name,
    "dataset_last_update": meta.get("lastUpdate"),
    "tags": [
        {"source": "anime_dataset", "tag": "hentai", "classification": "pornographic",
         "work_count": tag_counts["hentai"],
         "note": "Seul marqueur retenu pour l'exclusion. Couvre les 1 655 œuvres que MAL classe Rx ou Hentai (aucune oubliée). "
                 "1 697 œuvres taguées sont connues de MAL : 1 655 Rx/Hentai, 22 Erotica, 20 R+/R/G (V-02.md § 4)."},
        {"source": "anime_dataset", "tag": "erotica", "classification": "erotica",
         "work_count": tag_counts["erotica"],
         "note": f"1 032 œuvres taguées, dont {tag_counts['erotica_without_hentai']} sans « hentai » (seules marquées par ce tag). "
                 "Couvre les 93 œuvres du genre MAL Erotica."},
    ],
    "reviewed_not_classified": [
        {"source": "anime_dataset", "tag": t, "note": n} for t, n in [
            ("pornography", "334 œuvres, dont 142 MAL « safe » (ex. Kamisama Hajimemashita◎, DanMachi) : trop bruité."),
            ("adult audience only", "1 844 œuvres ; hors « hentai », 158 œuvres dont Ajin OVA, Air Master : trop large."),
            ("borderline porn", "181 œuvres, 144 MAL R+/Ecchi : relève du « suggestive », pas de l'érotique."),
            ("18 restricted", "22 œuvres, toutes déjà taguées « hentai » : n'ajoute rien."),
            ("plot with porn", "16 œuvres, toutes déjà taguées « hentai » : n'ajoute rien."),
            ("erotic game", "152 œuvres (adaptations d'eroge), 88 MAL « safe » : désigne l'origine, pas le contenu."),
            ("eroge", "15 œuvres, 13 déjà « hentai »."),
            ("eroticism", "104 œuvres, réparties sur tous les classements MAL."),
            ("animefesta", "38 œuvres, 35 déjà « hentai »."),
            ("tl", "12 œuvres, 11 déjà « hentai »."),
            ("futanari", "41 œuvres, 39 déjà « hentai »."),
            ("ecchi", "1 902 œuvres, 972 MAL suggestive, 747 safe : non adulte au sens de SRC-05."),
            ("nudity", "1 591 œuvres : non adulte au sens de SRC-05."),
        ]
    ] + [
        {"source": "mangadex", "tag": mdx[n]["id"], "name": n,
         "note": "Groupe « content » de MangaDex : violence, pas un classement adulte. Le classement manga vient de contentRating."}
        for n in ("Sexual Violence", "Gore") if n in mdx
    ],
    "work_overrides": sorted(overrides, key=lambda o: (o["rule"], o["title"])),
    "counts": {
        "entries": total,
        "excluded_by_tags": tag_counts["hentai"],
        "erotica_by_tags": tag_counts["erotica_without_hentai"],
        "excluded_final": excluded,
        "erotica_final": erotica,
    },
}
with open(out_path, "w", encoding="utf-8", newline="\n") as f:
    json.dump(doc, f, ensure_ascii=False, indent=2)
    f.write("\n")
