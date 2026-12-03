"""V-08 : mêmes requêtes sur Tenrai API et Jikan-Edge (instance publique).

Script jetable. Pour chaque anime de l'échantillon : fiche complète, personnages,
staff (et relations seules sur Jikan-Edge si la fiche complète ne les contient pas).
Débit : une requête toutes les 1,1 s au plus vers chaque instance, séquentiel,
sans parallélisme, User-Agent « Torii-dev/0.1 ». Arrêt immédiat sur un 429.

Usage : python -I v08_fetch.py <dossier_sortie>
Chaque réponse brute (statut, en-têtes, corps, durée) est écrite dans
<dossier_sortie>/<instance>/<nn>-<label>.json ; un index calls.json résume l'ensemble.
"""
import json
import pathlib
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

UA = "Torii-dev/0.1"
MIN_INTERVAL = 1.1
INSTANCES = {
    "tenrai": "https://api.tenrai.org/v1",
    "edge": "https://jikan.lucashdo.com/v1",
}

# Échantillon (identifiants MAL). Le titre sert seulement à lire les résultats.
SAMPLE = [
    (1, "Cowboy Bebop", "ancienne série (1998)"),
    (199, "Sen to Chihiro no Kamikakushi", "film, titre français connu"),
    (32281, "Kimi no Na wa.", "film récent"),
    (578, "Hotaru no Haka", "film ancien, titre français connu"),
    (1535, "Death Note", "titre par défaut = titre anglais (LANG-02 CA2)"),
    (16498, "Shingeki no Kyojin", "titre français connu, nombreuses suites"),
    (20, "Naruto", "beaucoup de relations"),
    (21, "One Piece", "beaucoup de relations, en cours"),
    (52991, "Sousou no Frieren", "série récente (2023)"),
    (11617, "High School DxD", "classification R+ (ADR-018)"),
    (527, "Pokemon", "classification enfants, très long"),
]

out = pathlib.Path(sys.argv[1])
_last = {k: 0.0 for k in INSTANCES}
index = []


def get(inst, label, path):
    wait = MIN_INTERVAL - (time.monotonic() - _last[inst])
    if wait > 0:
        time.sleep(wait)
    url = INSTANCES[inst] + path
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    t0 = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            status, headers, raw = r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        status, headers, raw = e.code, dict(e.headers), e.read()
    except (urllib.error.URLError, TimeoutError) as e:
        status, headers, raw = None, {}, str(e).encode()
    elapsed = round(time.monotonic() - t0, 3)
    _last[inst] = time.monotonic()
    try:
        body = json.loads(raw or b"{}")
    except ValueError:
        body = {"_raw": raw[:500].decode("utf-8", "replace")}
    d = out / inst
    d.mkdir(parents=True, exist_ok=True)
    n = sum(1 for c in index if c["instance"] == inst) + 1
    rec = {"label": label, "url": url, "status": status, "elapsed_s": elapsed,
           "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
           "headers": headers, "body": body}
    (d / f"{n:02d}-{label}.json").write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
    index.append({"instance": inst, "n": n, "label": label, "url": url, "status": status,
                  "elapsed_s": elapsed, "bytes": len(raw)})
    print(inst, n, status, elapsed, label, flush=True)
    if status == 429:
        (out / "calls.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
        sys.exit(f"429 reçu de {inst} : arrêt immédiat")
    return status, body


# Une série de la saison en cours, choisie à l'exécution (la plus suivie).
_, season = get("tenrai", "seasons-now", "/seasons/now?limit=25")
current = max(season.get("data", []), key=lambda a: a.get("members") or 0)
SAMPLE.append((current["mal_id"], current.get("title"), "saison en cours (choisie à l'exécution)"))

for mal_id, title, why in SAMPLE:
    for inst in INSTANCES:  # alternance : chaque instance attend 1,1 s entre deux de ses appels
        get(inst, f"{mal_id}-full", f"/anime/{mal_id}/full")
    for inst in INSTANCES:
        get(inst, f"{mal_id}-characters", f"/anime/{mal_id}/characters")
    for inst in INSTANCES:
        get(inst, f"{mal_id}-staff", f"/anime/{mal_id}/staff")
    for inst in INSTANCES:
        get(inst, f"{mal_id}-relations", f"/anime/{mal_id}/relations")

# Deuxième lecture d'une fiche, pour observer le cache de chaque instance.
for inst in INSTANCES:
    get(inst, "52991-full-again", "/anime/52991/full")
# Identifiant inexistant : forme de l'erreur 404 (aucun dépassement de limite).
for inst in INSTANCES:
    get(inst, "404-not-found", "/anime/999999999/full")

(out / "calls.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
(out / "sample.json").write_text(json.dumps(
    [{"mal_id": i, "title": t, "why": w} for i, t, w in SAMPLE], ensure_ascii=False, indent=1), encoding="utf-8")
print("total", len(index))
