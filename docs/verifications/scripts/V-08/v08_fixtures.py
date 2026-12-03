"""V-08 : fixtures Jikan (instance Tenrai) tirées des réponses de v08_fetch.py.

Usage : python -I v08_fixtures.py <dossier_brut> <dossier_fixtures>
Réduction : textes longs (synopsis, background) tronqués à 120 caractères ;
listes de personnages et de staff limitées à 3 entrées (2 doubleurs par personnage) ;
relations limitées à 4 groupes de 2 entrées au plus. Le reste est inchangé.
Chaque fichier commence par une clé `_fixture` (requête, statut, date, en-têtes utiles),
qui n'appartient pas à l'API.
"""
import json
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8")
raw = pathlib.Path(sys.argv[1]) / "tenrai"
out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
KEEP_HEADERS = ("cache-control", "etag", "retry-after", "content-type")


def load(label):
    return json.loads(next(raw.glob(f"*-{label}.json")).read_text(encoding="utf-8"))


def cut(text):
    if text and len(text) > 120:
        return text[:120] + "…"
    return text


def reduce_relations(rels):
    return [{**g, "entry": g["entry"][:2]} for g in (rels or [])[:4]]


def fixture(name, label, reducer, note):
    rec = load(label)
    body = reducer(rec["body"])
    meta = {
        "request": "GET " + rec["url"],
        "status": rec["status"],
        "fetched_at": rec["fetched_at"],
        "headers": {k.lower(): v for k, v in rec["headers"].items() if k.lower() in KEEP_HEADERS},
        "reduced": note,
    }
    (out / name).write_text(json.dumps({"_fixture": meta, **body}, ensure_ascii=False, indent=1) + "\n",
                            encoding="utf-8")
    print(name, rec["status"], len((out / name).read_bytes()))


def full(body):
    d = dict(body["data"])
    d["synopsis"], d["background"] = cut(d.get("synopsis")), cut(d.get("background"))
    d["relations"] = reduce_relations(d.get("relations"))
    return {"data": d}


def characters(body):
    return {"data": [{**c, "voice_actors": c["voice_actors"][:2]} for c in body["data"][:3]]}


fixture("anime-full.json", "16498-full", full,
        "synopsis et background tronqués à 120 caractères ; relations : 4 groupes, 2 entrées au plus")
fixture("anime-full-default-is-english.json", "1535-full", full,
        "idem ; titre par défaut identique au titre anglais (LANG-02 CA2), pas de titre français")
fixture("anime-full-r-plus.json", "11617-full", full,
        "idem ; classification R+ (ADR-018)")
fixture("anime-relations.json", "16498-relations", lambda b: {"data": reduce_relations(b["data"])},
        "4 groupes, 2 entrées au plus")
fixture("anime-characters.json", "52991-characters", characters,
        "3 personnages, 2 doubleurs chacun")
fixture("anime-staff.json", "52991-staff", lambda b: {"data": b["data"][:3]}, "3 personnes")
fixture("error-not-found.json", "404-not-found", lambda b: b, "aucune")
