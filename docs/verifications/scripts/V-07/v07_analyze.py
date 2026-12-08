"""V-07 : analyse des réponses brutes enregistrées par v07_mangadex.py.

Usage : python -I v07_analyze.py <dossier_brut> <fichier_sortie.json>
Produit un résumé : classements (note, votes, follows), en-têtes de réponse,
forme du champ links, forme de la relation cover_art.
"""
import collections
import json
import pathlib
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
raw = pathlib.Path(sys.argv[1])
recs = {}
for f in sorted(raw.glob("[0-9][0-9]-*.json")):
    r = json.loads(f.read_text(encoding="utf-8"))
    recs[r["label"]] = r


def title(a):
    t = a.get("title", {})
    return t.get("en") or next(iter(t.values()), None)


def stats_of(label):
    return recs[label]["body"].get("statistics", {})


def votes(label):
    st = next(iter(stats_of(label).values()))
    dist = st["rating"].get("distribution") or {}
    return sum(dist.values()), st


def ranking(list_label, stats_label, details_prefix=None, n=None):
    data = recs[list_label]["body"]["data"]
    st = stats_of(stats_label)
    rows = []
    for i, d in enumerate(data[:n] if n else data):
        s = st.get(d["id"], {})
        row = {"rank": i + 1, "id": d["id"], "title": title(d["attributes"]),
               "contentRating": d["attributes"]["contentRating"],
               "bayesian": s.get("rating", {}).get("bayesian"), "average": s.get("rating", {}).get("average"),
               "follows": s.get("follows")}
        if details_prefix:
            key = details_prefix(i)
            if key in recs:
                row["votes"] = votes(key)[0]
        rows.append(row)
    return rows


def monotonic(values):
    v = [x for x in values if x is not None]
    return all(a >= b for a, b in zip(v, v[1:]))


res = {}

# Classement par note
top = ranking("rating-sfw-top100", "stats-rating-top100", lambda i: f"stats-detail-rating-{i + 1:02d}")
res["rating_top20"] = top[:20]
res["rating_top100_sorted_by_bayesian"] = monotonic([r["bayesian"] for r in top])
res["rating_top100_sorted_by_average"] = monotonic([r["average"] for r in top])
res["rating_top100_follows_min_median_max"] = sorted(r["follows"] for r in top)[::49] + [max(r["follows"] for r in top)]
res["rating_top20_votes_min"] = min(r["votes"] for r in top[:20])
res["rating_top100_bayesian_range"] = [top[0]["bayesian"], top[-1]["bayesian"]]
for off in (1000, 5000, 9990):
    res[f"rating_offset{off}"] = ranking(f"rating-sfw-offset{off}", f"stats-rating-offset{off}",
                                         lambda i, off=off: f"stats-detail-rating-offset{off}-{i + 1}")
res["rating_with_erotica_top20_cr"] = collections.Counter(
    d["attributes"]["contentRating"] for d in recs["rating-with-erotica-top20"]["body"]["data"])
res["rating_default_cr_equals_with_erotica"] = (
    [d["id"] for d in recs["rating-default-cr-top20"]["body"]["data"]]
    == [d["id"] for d in recs["rating-with-erotica-top20"]["body"]["data"]])
res["rating_then_follows_equals_rating"] = (
    [d["id"] for d in recs["rating-then-follows"]["body"]["data"]]
    == [d["id"] for d in recs["rating-sfw-top100"]["body"]["data"][:10]])
for lbl in ("rating-seinen-completed-romance", "rating-hasAvailableChapters", "rating-title-search"):
    b = recs[lbl]["body"]
    res[lbl] = {"status": recs[lbl]["status"], "total": b.get("total"),
                "titles": [title(d["attributes"]) for d in b.get("data", [])[:5]]}

# Classement par follows
fol = ranking("follows-sfw-top100", "stats-follows-top100")
res["follows_top20"] = [{k: r[k] for k in ("rank", "id", "title", "contentRating", "follows", "bayesian")} for r in fol[:20]]
res["follows_top100_sorted_by_follows"] = monotonic([r["follows"] for r in fol])
res["follows_top100_range"] = [fol[0]["follows"], fol[-1]["follows"]]

# Pagination et erreurs
res["errors"] = {lbl: {"status": r["status"], "body": r["body"]} for lbl, r in recs.items() if r["status"] >= 400}
res["page_offset9900_limit100"] = {"status": recs["page-offset9900-limit100"]["status"],
                                   "count": len(recs["page-offset9900-limit100"]["body"].get("data", []))}

# En-têtes
skip = {"date", "content-length", "content-type", "connection"}
hdrs = collections.defaultdict(set)
for lbl, r in recs.items():
    group = lbl.split("-")[0]
    for k, v in r["headers"].items():
        if k.lower() not in skip:
            hdrs[k.lower()].add(group if k.lower() not in ("x-request-id", "x-correlation-id") else "*")
res["header_names_by_call_group"] = {k: sorted(v) for k, v in sorted(hdrs.items())}
res["headers_manga_list"] = recs["rating-sfw-top100"]["headers"]
res["headers_manga_random"] = recs["random-sfw"]["headers"]
res["headers_400"] = recs["page-offset9991-limit10"]["headers"]


# links
def classify(key, v):
    if re.fullmatch(r"https?://\S+", v):
        return "url:" + re.sub(r"^https?://(www\.)?([^/]+).*", r"\2", v)
    if re.fullmatch(r"\d+", v):
        return "digits"
    if key == "bw" and v.startswith("series/"):
        return "series/<n>"
    return "other"


link_keys = collections.Counter()
link_forms = collections.defaultdict(collections.Counter)
examples = collections.defaultdict(list)
official_present = collections.Counter()
n_works = 0
seen = set()
for lbl in ("rating-sfw-top100", "follows-sfw-top100", "follows-sfw-offset2000", "recent-sfw-100"):
    for d in recs[lbl]["body"]["data"]:
        if d["id"] in seen:
            continue
        seen.add(d["id"])
        n_works += 1
        a = d["attributes"]
        links = a.get("links") or {}
        official_present["officialLinks key present" if "officialLinks" in a else "officialLinks key absent"] += 1
        if a.get("officialLinks"):
            official_present["officialLinks non empty"] += 1
        if not links:
            link_keys["(links null or empty)"] += 1
        if isinstance(links, list):
            link_forms["(links is a list)"]["list"] += 1
            continue
        for k, v in links.items():
            link_keys[k] += 1
            form = classify(k, v)
            link_forms[k][form] += 1
            if len(examples[(k, form)]) < 2:
                examples[(k, form)].append(v)
res["links_sample_works"] = n_works
res["links_key_counts"] = dict(link_keys.most_common())
res["links_value_forms"] = {k: dict(v.most_common()) for k, v in link_forms.items()}
res["links_examples"] = {f"{k} | {f}": v for (k, f), v in sorted(examples.items())}
res["officialLinks"] = dict(official_present)
res["links_types_seen"] = sorted({type(recs[l]["body"]["data"][0]["attributes"].get("links")).__name__
                                  for l in ("rating-sfw-top100", "recent-sfw-100")})

# cover_art
d0 = recs["rating-sfw-top100"]["body"]["data"][0]
res["cover_art_in_list"] = [r for r in d0["relationships"] if r["type"] == "cover_art"]
det = recs["manga-detail-top-follows"]["body"]["data"]
res["detail_top_follows"] = {"id": det["id"], "title": title(det["attributes"]),
                             "attribute_keys": sorted(det["attributes"]),
                             "links": det["attributes"].get("links"),
                             "officialLinks": det["attributes"].get("officialLinks"),
                             "relationships": [{"type": r["type"], "attr_keys": sorted(r.get("attributes") or {})}
                                               for r in det["relationships"]]}
covers = recs["cover-list-top-follows"]["body"]["data"]
res["cover_list"] = {"total": recs["cover-list-top-follows"]["body"].get("total"),
                     "fileName_extensions": collections.Counter(c["attributes"]["fileName"].rsplit(".", 1)[-1] for c in covers),
                     "attribute_keys": sorted(covers[0]["attributes"]) if covers else []}
porn = recs["manga-detail-pornographic"]
res["detail_pornographic"] = {"status": porn["status"], "contentRating": porn["body"]["data"]["attributes"]["contentRating"]}

pathlib.Path(sys.argv[2]).write_text(json.dumps(res, ensure_ascii=False, indent=1, default=list), encoding="utf-8")
print(json.dumps(res, ensure_ascii=False, indent=1, default=list)[:20000])
