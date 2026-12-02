"""V-07 : tris, pagination, en-têtes de limite et champ links de l'API MangaDex.

Script jetable. Endpoints de métadonnées uniquement (/manga, /manga/{id},
/manga/random, /statistics/manga, /cover) : jamais /chapter, /at-home ni
MangaDex@Home. Aucune image n'est demandée ici (voir v07_images.py).
Débit : une requête toutes les 0,6 s au plus (< 2 req/s), séquentiel,
User-Agent « Torii-dev/0.1 ».

Usage : python -I v07_mangadex.py <dossier_sortie> [--relevance]
Chaque réponse brute (statut, en-têtes, corps) est écrite dans
<dossier_sortie>/<nn>-<label>.json ; un index calls.json résume l'ensemble.
"""
import json
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

BASE = "https://api.mangadex.org"
UA = "Torii-dev/0.1"
MIN_INTERVAL = 0.6
SFW = [("contentRating[]", "safe"), ("contentRating[]", "suggestive")]
COVER = [("includes[]", "cover_art")]
PORN_ID = "c2c8e42b-b242-4c69-ad99-6b3ce4ad55de"  # V-02 § 5
ROMANCE = "423e2eae-a7a2-4a8b-ac03-a8351462d71d"  # V-02-data/mangadex-tags.json

out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
_last = 0.0
index = []


def get(label, path, params=()):
    global _last
    wait = MIN_INTERVAL - (time.monotonic() - _last)
    if wait > 0:
        time.sleep(wait)
    query = urllib.parse.urlencode(list(params))
    url = f"{BASE}{path}" + (f"?{query}" if query else "")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            status, headers, raw = r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        status, headers, raw = e.code, dict(e.headers), e.read()
    _last = time.monotonic()
    try:
        body = json.loads(raw or b"{}")
    except ValueError:
        body = {"_raw": raw[:500].decode("utf-8", "replace")}
    n = len(index) + 1
    rec = {"label": label, "url": url, "status": status, "headers": headers, "body": body}
    (out / f"{n:02d}-{label}.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
    index.append({"n": n, "label": label, "url": url, "status": status,
                  "total": body.get("total"), "errors": [e.get("detail") for e in body.get("errors", [])]})
    print(n, status, label, body.get("total", ""), index[-1]["errors"] or "")
    if status == 429:
        sys.exit("429 reçu : arrêt immédiat")
    return body


def ids(body):
    return [d["id"] for d in body.get("data", [])]


def stats_batch(label, manga_ids):
    return get(label, "/statistics/manga", [("manga[]", i) for i in manga_ids])


if "--relevance" in sys.argv:
    # Ajout du même jour (IO-04) : ordre par défaut d'une recherche par titre.
    # Les fichiers sont numérotés 58 et 59, à la suite des 57 appels du passage principal.
    index.extend([None] * 57)
    get("title-default-order", "/manga", [("title", "solo leveling"), ("limit", 5)] + SFW)
    get("title-relevance-order", "/manga",
        [("title", "solo leveling"), ("limit", 5), ("order[relevance]", "desc")] + SFW)
    sys.exit(0)

# --- Classement par note -------------------------------------------------
rating = get("rating-sfw-top100", "/manga", [("order[rating]", "desc"), ("limit", 100)] + SFW + COVER)
get("rating-with-erotica-top20", "/manga",
    [("order[rating]", "desc"), ("limit", 20)] + SFW + [("contentRating[]", "erotica")])
get("rating-default-cr-top20", "/manga", [("order[rating]", "desc"), ("limit", 20)])
stats_batch("stats-rating-top100", ids(rating))
for i, mid in enumerate(ids(rating)[:20]):
    get(f"stats-detail-rating-{i + 1:02d}", f"/statistics/manga/{mid}")
for off in (1000, 5000, 9990):
    page = get(f"rating-sfw-offset{off}", "/manga",
               [("order[rating]", "desc"), ("limit", 10), ("offset", off)] + SFW)
    stats_batch(f"stats-rating-offset{off}", ids(page))
    for j, mid in enumerate(ids(page)[:3]):
        get(f"stats-detail-rating-offset{off}-{j + 1}", f"/statistics/manga/{mid}")

# --- Classement par follows ----------------------------------------------
follows = get("follows-sfw-top100", "/manga", [("order[followedCount]", "desc"), ("limit", 100)] + SFW + COVER)
stats_batch("stats-follows-top100", ids(follows))
get("follows-sfw-offset2000", "/manga", [("order[followedCount]", "desc"), ("limit", 100), ("offset", 2000)] + SFW)

# --- Combinaisons avec les filtres ---------------------------------------
get("rating-seinen-completed-romance", "/manga",
    [("order[rating]", "desc"), ("limit", 10), ("publicationDemographic[]", "seinen"),
     ("status[]", "completed"), ("includedTags[]", ROMANCE)] + SFW)
get("rating-hasAvailableChapters", "/manga",
    [("order[rating]", "desc"), ("limit", 10), ("hasAvailableChapters", "true")] + SFW)
get("rating-title-search", "/manga", [("order[rating]", "desc"), ("limit", 10), ("title", "frieren")] + SFW)
get("rating-then-follows", "/manga",
    [("order[rating]", "desc"), ("order[followedCount]", "desc"), ("limit", 10)] + SFW)
get("order-invalid-value", "/manga", [("order[rating]", "down"), ("limit", 1)] + SFW)
get("order-unknown-key", "/manga", [("order[score]", "desc"), ("limit", 1)] + SFW)

# --- Pagination -----------------------------------------------------------
get("page-offset9991-limit10", "/manga", [("order[rating]", "desc"), ("limit", 10), ("offset", 9991)] + SFW)
get("page-offset10000-limit1", "/manga", [("order[rating]", "desc"), ("limit", 1), ("offset", 10000)] + SFW)
get("page-limit101", "/manga", [("order[rating]", "desc"), ("limit", 101)] + SFW)
get("page-offset9900-limit100", "/manga", [("order[rating]", "desc"), ("limit", 100), ("offset", 9900)] + SFW)

# --- En-têtes de limite (endpoint à limite propre) -----------------------
get("random-sfw", "/manga/random", SFW)

# --- links : échantillon récent ------------------------------------------
get("recent-sfw-100", "/manga", [("order[createdAt]", "desc"), ("limit", 100)] + SFW)

# --- Fiches complètes ------------------------------------------------------
top = ids(follows)[0]
get("manga-detail-top-follows", f"/manga/{top}",
    [("includes[]", "cover_art"), ("includes[]", "author"), ("includes[]", "artist")])
get("cover-list-top-follows", "/cover", [("manga[]", top), ("limit", 10)])
get("manga-detail-pornographic", f"/manga/{PORN_ID}",
    [("includes[]", "cover_art"), ("includes[]", "author"), ("includes[]", "artist")])

(out / "calls.json").write_text(json.dumps({"date": time.strftime("%Y-%m-%d %H:%M:%S %z"), "user_agent": UA,
                                            "calls": index}, ensure_ascii=False, indent=1), encoding="utf-8")
print(len(index), "appels")

