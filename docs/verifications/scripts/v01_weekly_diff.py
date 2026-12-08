"""V-01 — taux de changement entre deux releases (estimation du volume réécrit par l'import).

Usage : python -I v01_weekly_diff.py <ancien.jsonl> <nouveau.jsonl>
Rattachement simplifié : une ligne nouvelle correspond à une ligne ancienne si elles partagent
au moins une URL de `sources` (approximation de 6.5, sans règle de fusion/scission).
"""
import collections
import hashlib
import json
import sys


def load(path):
    rows = []
    with open(path, "rb") as fh:
        next(fh)
        for raw in fh:
            line = raw.rstrip(b"\n")
            e = json.loads(line)
            rows.append((hashlib.sha256(line).hexdigest(), e["sources"], e))
    return rows


old, new = load(sys.argv[1]), load(sys.argv[2])
old_by_url = {}
for i, (_, srcs, _) in enumerate(old):
    for u in srcs:
        old_by_url[u] = i

counts = collections.Counter()
changed_fields = collections.Counter()
matched_old = set()
for fp, srcs, e in new:
    cands = {old_by_url[u] for u in srcs if u in old_by_url}
    if not cands:
        counts["new"] += 1
        continue
    if len(cands) > 1:
        counts["matches_several_old (merge)"] += 1
    j = min(cands)
    matched_old |= cands
    if old[j][0] == fp:
        counts["unchanged"] += 1
    else:
        counts["modified"] += 1
        for k in set(e) | set(old[j][2]):
            if e.get(k) != old[j][2].get(k):
                changed_fields[k] += 1
counts["disappeared"] = len(old) - len(matched_old)
print(json.dumps({"old_entries": len(old), "new_entries": len(new), "counts": dict(counts),
                  "modified_by_field": dict(changed_fields.most_common())}, indent=1))
