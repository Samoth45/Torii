"""V-08 : analyse des réponses enregistrées par v08_fetch.py.

Usage : python -I v08_analyze.py <dossier_brut> <jikan-v4-openapi.json> <sortie.json>
- relève, pour chaque anime et chaque instance, les données utiles à Torii ;
- compare les clés des réponses Tenrai et Jikan-Edge aux schémas Jikan v4
  (anime_full, anime_characters, anime_staff, relation, mal_url, title).
"""
import json
import pathlib
import sys

sys.stdout.reconfigure(encoding="utf-8")
raw = pathlib.Path(sys.argv[1])
spec = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding="utf-8"))["components"]["schemas"]
sample = json.loads((raw / "sample.json").read_text(encoding="utf-8"))
calls = json.loads((raw / "calls.json").read_text(encoding="utf-8"))


def load(inst, label):
    f = next((raw / inst).glob(f"*-{label}.json"))
    return json.loads(f.read_text(encoding="utf-8"))


def props(name):
    return set(spec[name]["properties"])


def item_props(name):
    return set(spec[name]["properties"]["data"]["items"]["properties"])


V4 = {
    "anime_full": props("anime_full"),
    "characters_item": item_props("anime_characters"),
    "staff_item": item_props("anime_staff"),
    "relation": props("relation"),
    "mal_url": props("mal_url"),
    "title": props("title"),
}


def diff(expected, got):
    return {"missing": sorted(expected - set(got)), "extra": sorted(set(got) - expected)}


def tenrai_row(full, chars, staff, rels):
    d = full["data"]
    titles = {t["type"]: t["title"] for t in d.get("titles", [])}
    return {
        "default_title": titles.get("Default"),
        "english": titles.get("English"),
        "french": titles.get("French"),
        "title_types": sorted(titles),
        "synopsis_chars": len(d.get("synopsis") or ""),
        "relations": sum(len(r["entry"]) for r in d.get("relations") or []),
        "relation_types": sorted({r["relation"] for r in d.get("relations") or []}),
        "relations_endpoint": sum(len(r["entry"]) for r in rels.get("data") or []),
        "characters": len(chars.get("data") or []),
        "staff": len(staff.get("data") or []),
        "rating": d.get("rating"),
        "genres": [g["name"] for g in d.get("genres") or []],
        "explicit_genres": [g["name"] for g in d.get("explicit_genres") or []],
        "themes": [g["name"] for g in d.get("themes") or []],
    }


def edge_row(full, chars, staff, rels):
    d = full["data"]
    return {
        "default_title": d.get("title"),
        "english": d.get("titleEnglish"),
        "french": None,  # aucun champ ne porte le type de titre (voir french_anywhere)
        "synonyms": d.get("titleSynonyms"),
        "synopsis_chars": len(d.get("synopsis") or ""),
        "relations": len(d.get("relations") or []),
        "relation_types": sorted({r["relation"] for r in d.get("relations") or []}),
        "relations_endpoint": len(rels.get("data") or []),
        "characters": len(chars.get("data") or []),
        "staff": len(staff.get("data") or []),
        "staff_distinct_people": len({s["malId"] for s in staff.get("data") or []}),
        "rating": d.get("rating"),
        "genres": [g["name"] for g in d.get("genres") or []],
        "themes": [g["name"] for g in d.get("themes") or []],
        "meta": full.get("meta"),
    }


rows = []
schema = {"tenrai": {}, "edge": {}}
for s in sample:
    i = s["mal_id"]
    b = {inst: {k: load(inst, f"{i}-{k}")["body"] for k in ("full", "characters", "staff", "relations")}
         for inst in ("tenrai", "edge")}
    t = tenrai_row(*(b["tenrai"][k] for k in ("full", "characters", "staff", "relations")))
    e = edge_row(*(b["edge"][k] for k in ("full", "characters", "staff", "relations")))
    # Le titre français de Tenrai apparaît-il quelque part dans la réponse Jikan-Edge ?
    e["french_anywhere"] = bool(t["french"]) and t["french"] in json.dumps(b["edge"]["full"], ensure_ascii=False)
    e["english_matches_tenrai"] = e["english"] == t["english"]
    rows.append({**s, "tenrai": t, "edge": e})

    for inst, body in b.items():
        sch = schema[inst]
        sch.setdefault("anime_full", diff(V4["anime_full"], body["full"]["data"]))
        if body["characters"].get("data"):
            sch.setdefault("characters_item", diff(V4["characters_item"], body["characters"]["data"][0]))
        if body["staff"].get("data"):
            sch.setdefault("staff_item", diff(V4["staff_item"], body["staff"]["data"][0]))
        rel = body["full"]["data"].get("relations") or []
        if rel:
            sch.setdefault("relation", diff(V4["relation"], rel[0]))
            if inst == "tenrai":
                sch.setdefault("mal_url", diff(V4["mal_url"], rel[0]["entry"][0]))
        sch.setdefault("top_level", sorted(body["full"]))

# En-têtes de limite et de cache relevés.
hdr = {}
for inst in ("tenrai", "edge"):
    seen = {}
    for f in (raw / inst).glob("*.json"):
        for k, v in json.loads(f.read_text(encoding="utf-8"))["headers"].items():
            kl = k.lower()
            if "rate" in kl or "retry" in kl or "cache" in kl or "etag" in kl or "age" == kl:
                seen.setdefault(kl, set()).add(v if "etag" not in kl else "…")
    hdr[inst] = {k: sorted(v)[:6] for k, v in seen.items()}

statuses = {}
for c in calls:
    statuses.setdefault(c["instance"], {}).setdefault(str(c["status"]), 0)
    statuses[c["instance"]][str(c["status"])] += 1
elapsed = {inst: sorted(c["elapsed_s"] for c in calls if c["instance"] == inst) for inst in ("tenrai", "edge")}
timing = {inst: {"n": len(v), "median_s": v[len(v) // 2], "max_s": v[-1]} for inst, v in elapsed.items()}

result = {"sample": rows, "schema_vs_jikan_v4": schema, "headers": hdr, "statuses": statuses, "timing": timing}
pathlib.Path(sys.argv[3]).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")

for r in rows:
    t, e = r["tenrai"], r["edge"]
    print(f"{r['mal_id']:>6} {r['title'][:28]:28} | T en={bool(t['english'])} fr={t['french']!r} rel={t['relations']} ch={t['characters']} st={t['staff']} {t['rating']}"
          f" | E en={bool(e['english'])} fr_any={e['french_anywhere']} rel={e['relations']} ch={e['characters']} st={e['staff']}/{e['staff_distinct_people']} {e['rating']}")
print(json.dumps(schema, ensure_ascii=False, indent=1))
print(json.dumps(hdr, ensure_ascii=False, indent=1))
print(statuses, timing)
