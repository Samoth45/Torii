"""V-01 — part des changements hebdomadaires due au seul score, et survie à l'arrondi à 2 décimales.

Usage : python -I v01_score_rounding.py <ancien.jsonl> <nouveau.jsonl>
Rattachement simplifié par la première URL de `sources`.
"""
import collections
import json
import sys


def load(p):
    r = {}
    with open(p, "rb") as f:
        next(f)
        for line in f:
            e = json.loads(line)
            r[e["sources"][0]] = e
    return r


o, n = load(sys.argv[1]), load(sys.argv[2])
c = collections.Counter()
deltas = []
for k, e in n.items():
    if k not in o:
        continue
    a, b = o[k].get("score"), e.get("score")
    if a == b:
        continue
    rest_same = {x: y for x, y in e.items() if x != "score"} == {x: y for x, y in o[k].items() if x != "score"}
    c["score_changed"] += 1
    c["score_only_change"] += rest_same
    if a and b:
        r = round(a["arithmeticGeometricMean"], 2) != round(b["arithmeticGeometricMean"], 2)
        c["agm_differs_at_2_decimals"] += r
        c["agm_only_change_at_2dec"] += (r and rest_same)
        deltas.append(abs(a["arithmeticGeometricMean"] - b["arithmeticGeometricMean"]))
    else:
        c["score_appeared_or_vanished"] += 1
deltas.sort()
print(dict(c))
print("median delta", deltas[len(deltas) // 2], "p90", deltas[int(len(deltas) * .9)], "max", deltas[-1])
