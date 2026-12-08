"""V-07 : construit les fixtures MangaDex à partir des réponses brutes de v07_mangadex.py.

Usage : python -I v07_fixtures.py <dossier_brut> <dossier_fixtures>
Les listes sont réduites à 3 œuvres (les champs total/limit/offset de la réponse
d'origine sont conservés), les descriptions et biographies tronquées à 120
caractères (vidées pour l'œuvre pornographic), les relations « manga » des
fiches limitées à 2. Aucune image : seuls les noms de fichier de couverture
figurent, comme dans la réponse réelle.
"""
import json
import pathlib
import sys

raw = pathlib.Path(sys.argv[1])
dst = pathlib.Path(sys.argv[2])
dst.mkdir(parents=True, exist_ok=True)
CUT = 120


def load(label):
    return json.loads(next(raw.glob(f"[0-9][0-9]-{label}.json")).read_text(encoding="utf-8"))


def cut_text(s, n=CUT):
    return s if len(s) <= n else s[:n] + "…"


def trim_manga(d, n=CUT, keep_manga_rel=2):
    a = d["attributes"]
    if isinstance(a.get("description"), dict):
        a["description"] = {k: (cut_text(v, n) if n else "[vidé pour la fixture]") for k, v in a["description"].items()
                            if k in ("en", "fr", "ja", "ja-ro")}
    rels, kept = [], 0
    for r in d.get("relationships", []):
        if r["type"] == "manga":
            kept += 1
            if kept > keep_manga_rel:
                continue
        ra = r.get("attributes")
        if r["type"] in ("author", "artist") and ra:
            ra["biography"] = {k: cut_text(v) for k, v in (ra.get("biography") or {}).items() if k == "en"}
        rels.append(r)
    d["relationships"] = rels
    return d


def write(name, label, body):
    rec = load(label)
    out = {"_fixture": {"source": "api.mangadex.org", "request": rec["url"], "status": rec["status"],
                        "recorded": "2026-12-02", "note": "réduite, voir README.md"}, **body}
    (dst / name).write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(name, len(json.dumps(out)))


for name, label in (("search-order-rating.json", "rating-sfw-top100"),
                    ("search-order-followedCount.json", "follows-sfw-top100")):
    b = load(label)["body"]
    b["data"] = [trim_manga(d) for d in b["data"][:3]]
    write(name, label, b)

ids3 = [d["id"] for d in load("rating-sfw-top100")["body"]["data"][:3]]
st = load("stats-rating-top100")["body"]
st["statistics"] = {k: v for k, v in st["statistics"].items() if k in ids3}
rec = load("stats-rating-top100")
rec_url = "https://api.mangadex.org/statistics/manga?" + "&".join(f"manga%5B%5D={i}" for i in ids3)
(dst / "statistics-manga.json").write_text(json.dumps(
    {"_fixture": {"source": "api.mangadex.org", "request": rec_url, "status": rec["status"], "recorded": "2026-12-02",
                  "note": "extrait de la requête sur les 100 premières œuvres du tri par note (3 œuvres gardées)"},
     **st}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

d1 = load("stats-detail-rating-01")["body"]
write("statistics-manga-detail.json", "stats-detail-rating-01", d1)

b = load("manga-detail-top-follows")["body"]
b["data"] = trim_manga(b["data"])
write("manga-detail.json", "manga-detail-top-follows", b)

b = load("manga-detail-pornographic")["body"]
b["data"] = trim_manga(b["data"], n=0)
write("manga-detail-pornographic.json", "manga-detail-pornographic", b)
