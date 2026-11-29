"""V-02 : comportement réel de contentRating sur l'API MangaDex.

Script jetable. Métadonnées seulement : aucune couverture n'est demandée
(pas de includes[]=cover_art) ni téléchargée.
Débit : une requête toutes les 0,6 s au plus (< 2 req/s, limite officielle ~5 req/s).

Usage : python -I v02_mangadex.py <fichier_sortie.json>
"""
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

BASE = "https://api.mangadex.org"
UA = "Torii-dev/0.1"
MIN_INTERVAL = 0.6
_last = 0.0
calls = []


def get(path, params=None, label=""):
    global _last
    wait = MIN_INTERVAL - (time.monotonic() - _last)
    if wait > 0:
        time.sleep(wait)
    query = urllib.parse.urlencode(params or [], doseq=True)
    url = f"{BASE}{path}" + (f"?{query}" if query else "")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            status, body = r.status, json.load(r)
    except urllib.error.HTTPError as e:
        status, body = e.code, json.loads(e.read() or b"{}")
    _last = time.monotonic()
    calls.append({"label": label, "url": url, "status": status, "summary": summarize(body)})
    print(status, label, json.dumps(calls[-1]["summary"], ensure_ascii=False)[:300])
    return status, body


def _title(t):
    if isinstance(t, dict):
        return next(iter(t.values()), None)
    return t


def summarize(body):
    out = {k: body.get(k) for k in ("result", "total", "limit", "offset") if k in body}
    if "errors" in body:
        out["errors"] = [{"status": e.get("status"), "detail": e.get("detail")} for e in body["errors"]]
    data = body.get("data")
    items = data if isinstance(data, list) else ([data] if isinstance(data, dict) else [])
    out["items"] = [
        {
            "id": d.get("id"),
            "type": d.get("type"),
            "title": _title(d.get("attributes", {}).get("title")),
            "contentRating": d.get("attributes", {}).get("contentRating"),
        }
        for d in items
    ]
    return out


CR = "contentRating[]"
ALL = ["safe", "suggestive", "erotica", "pornographic"]

# 1. Totaux par valeur, sans paramètre, avec le défaut documenté, avec tout.
get("/manga", [("limit", 1)], "manga: sans contentRating")
for v in ALL:
    get("/manga", [("limit", 1), (CR, v)], f"manga: {v}")
get("/manga", [("limit", 1)] + [(CR, v) for v in ALL[:3]], "manga: safe+suggestive+erotica (défaut documenté)")
get("/manga", [("limit", 1)] + [(CR, v) for v in ALL], "manga: les 4 valeurs")
get("/manga", [("limit", 1), (CR, "safe"), (CR, "suggestive")], "manga: safe+suggestive (requête Torii sans PREF-02)")

# 2. Valeur invalide, paramètre vide.
get("/manga", [("limit", 1), (CR, "hentai")], "manga: valeur invalide")
get("/manga", [("limit", 1), (CR, "")], "manga: valeur vide")

# 3. Répartition d'une page sans paramètre (100 œuvres les plus récentes).
_, page = get("/manga", [("limit", 100)], "manga: 100 sans contentRating")
dist = {}
for d in page.get("data", []):
    v = d["attributes"]["contentRating"]
    dist[v] = dist.get(v, 0) + 1
calls[-1]["distribution"] = dist
calls[-1]["summary"]["items"] = calls[-1]["summary"]["items"][:5]
print("distribution", dist)

# 4. Une œuvre pornographic et une erotica : sont-elles accessibles sans filtre ?
_, porn = get("/manga", [("limit", 2), (CR, "pornographic"), ("order[followedCount]", "desc")], "manga: 2 pornographic")
_, ero = get("/manga", [("limit", 2), (CR, "erotica"), ("order[followedCount]", "desc")], "manga: 2 erotica")
for label, body in (("pornographic", porn), ("erotica", ero)):
    mid = body["data"][0]["id"]
    get(f"/manga/{mid}", None, f"manga/{{id}} ({label}), sans filtre")
    get("/manga", [("ids[]", mid)], f"manga?ids[] ({label}), sans contentRating")
    get("/manga", [("ids[]", mid), (CR, "safe"), (CR, "suggestive")], f"manga?ids[] ({label}), safe+suggestive")
    title = next(iter(body["data"][0]["attributes"]["title"].values()))
    get("/manga", [("title", title), ("limit", 5)], f"manga?title ({label}), sans contentRating")
    get(f"/manga/{mid}/feed", [("limit", 1)], f"manga/{{id}}/feed ({label}), sans filtre")
    get("/chapter", [("manga", mid), ("limit", 1)], f"chapter?manga ({label}), sans contentRating")
    get("/chapter", [("manga", mid), ("limit", 1)] + [(CR, v) for v in ALL], f"chapter?manga ({label}), 4 valeurs")

# 5. /manga/random sans paramètre : 10 tirages.
rnd = {}
for i in range(10):
    _, body = get("/manga/random", None, f"manga/random #{i + 1}")
    v = body.get("data", {}).get("attributes", {}).get("contentRating")
    rnd[v] = rnd.get(v, 0) + 1
print("random", rnd)

with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump({"date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "user_agent": UA,
               "random_distribution": rnd, "calls": calls}, f, ensure_ascii=False, indent=1)
