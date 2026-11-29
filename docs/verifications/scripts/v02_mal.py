"""V-02 : classement MAL (rating, genres) via Tenrai API (schéma Jikan v4).

L'API publique Jikan est arrêtée depuis le 01/10/2026 (jikan-me/jikan-rest#613) ;
Tenrai (https://api.tenrai.org/v1) en reprend le schéma.
Script jetable, séquentiel. Une requête toutes les 1,1 s au plus
(limites officielles Tenrai sans clé : 4 req/s et 120 req/min). Métadonnées seulement :
les URL d'images des réponses ne sont ni conservées ni ouvertes.
Reprise possible : les mal_id / pages déjà présents dans la sortie sont sautés.

Usage :
  python -I v02_mal.py list <filtre> <sortie.jsonl> [max_calls]   # /anime?<filtre>, trié par mal_id
      <filtre> : par ex. "rating=rx" ou "genres=12"
  python -I v02_mal.py ids <fichier_ids.txt> <sortie.jsonl> [max_calls]  # /anime/{id}
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
BASE = "https://api.tenrai.org/v1"
UA = "Torii-dev/0.1"
MIN_INTERVAL = 1.1
_last = 0.0
n_calls = 0


def get(url):
    global _last, n_calls
    for attempt in range(5):
        wait = MIN_INTERVAL - (time.monotonic() - _last)
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        n_calls += 1
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                _last = time.monotonic()
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            _last = time.monotonic()
            if e.code == 404:
                return 404, None
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(5 * (attempt + 1))
                continue
            return e.code, None
        except (urllib.error.URLError, TimeoutError):
            _last = time.monotonic()
            time.sleep(10 * (attempt + 1))
    return 0, None


def compact(a):
    names = lambda key: [g["name"] for g in a.get(key) or []]
    return {
        "mal_id": a["mal_id"],
        "title": a.get("title"),
        "type": a.get("type"),
        "year": (a.get("aired") or {}).get("prop", {}).get("from", {}).get("year"),
        "rating": a.get("rating"),
        "genres": names("genres"),
        "explicit_genres": names("explicit_genres"),
        "themes": names("themes"),
        "demographics": names("demographics"),
        "approved": a.get("approved"),
    }


def done_keys(path, key):
    if not os.path.exists(path):
        return set()
    with open(path, encoding="utf-8") as f:
        return {json.loads(l)[key] for l in f if l.strip()}


def main():
    mode, arg, out = sys.argv[1:4]
    max_calls = int(sys.argv[4]) if len(sys.argv) > 4 else 10**9
    with open(out, "a", encoding="utf-8") as f:
        if mode == "list":
            pages = done_keys(out, "_page")
            page, last = 1, None
            while (last is None or page <= last) and n_calls < max_calls:
                if page in pages:
                    page += 1
                    continue
                url = f"{BASE}/anime?{arg}&order_by=mal_id&sort=asc&limit=100&page={page}"
                status, body = get(url)
                if body is None:
                    print("échec", status, url)
                    break
                last = body["pagination"]["last_visible_page"]
                for a in body["data"]:
                    f.write(json.dumps({**compact(a), "_page": page}, ensure_ascii=False) + "\n")
                f.flush()
                print(f"{arg} page {page}/{last} total={body['pagination']['items']['total']}")
                page += 1
        elif mode == "ids":
            seen = done_keys(out, "mal_id")
            with open(arg, encoding="utf-8") as g:
                ids = [int(l) for l in g if l.strip()]
            for i in ids:
                if i in seen or n_calls >= max_calls:
                    continue
                status, body = get(f"{BASE}/anime/{i}")
                rec = compact(body["data"]) if body else {"mal_id": i, "error": status}
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
                f.flush()
                print(i, rec.get("rating"), rec.get("explicit_genres"), rec.get("error"))
    print("appels :", n_calls)


main()
