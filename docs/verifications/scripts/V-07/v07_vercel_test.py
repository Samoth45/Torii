"""V-07 : mesures sur les deux projets Vercel temporaires (torii-v07-echo, torii-v07-proxy, cdg1).

Script jetable. Les sources des projets sont dans vercel-test/ (même dossier).
Requêtes séquentielles, une par seconde au plus. Images : jamais écrites ni
affichées, seulement hachées (SHA-256) ; format et dimensions lus dans l'en-tête.
Avant écriture, l'IP du poste est remplacée par <IP visiteur> et les jetons
(OIDC, signatures de proxy) sont retirés.

Usage : python -I v07_vercel_test.py <manga_id> <cover_file_name> <ip_du_poste> <fichier_sortie.json>
"""
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request

import struct

sys.stdout.reconfigure(encoding="utf-8")
manga_id, file_name, my_ip, out = sys.argv[1:5]
BASE = "https://torii-v07-proxy.vercel.app"
cover = f"{manga_id}/{file_name}.256.jpg"
VISITOR = {"User-Agent": "V07-visitor-test", "Referer": "https://example.com/page", "Cookie": "v07=visitor-cookie"}
NO_REF = {"User-Agent": "V07-visitor-test"}
REF = {"User-Agent": "V07-visitor-test", "Referer": "https://example.com/page"}
SECRET_KEYS = {"x-vercel-oidc-token", "x-vercel-proxy-signature", "x-vercel-proxy-signature-ts", "x-vercel-ja4-digest"}
# Géolocalisation du poste : retirée après coup du fichier de sortie, quand x-forwarded-for vaut <IP visiteur>.
GEO_KEYS = {"x-vercel-ip-city", "x-vercel-ip-postal-code", "x-vercel-ip-latitude", "x-vercel-ip-longitude",
            "x-vercel-ip-country-region", "x-vercel-ip-as-number"}

CASES = [
    ("echo-next-rewrite", "/rw-echo/x", VISITOR, "json"),
    ("echo-proxy-ts-rewrite", "/mw-echo/x", VISITOR, "json"),
    ("echo-route-fetch", "/api/echo-fetch", VISITOR, "json"),
    ("cover-next-rewrite-no-referer-1", f"/rw-cover/{cover}", NO_REF, "img"),
    ("cover-next-rewrite-no-referer-2", f"/rw-cover/{cover}", NO_REF, "img"),
    ("cover-next-rewrite-third-party-referer", f"/rw-cover/{cover}", REF, "img"),
    ("cover-proxy-ts-third-party-referer", f"/mw-cover/{cover}", REF, "img"),
    ("cover-route-third-party-referer-1", f"/api/cover/{cover}", REF, "img"),
    ("cover-route-third-party-referer-2", f"/api/cover/{cover}", REF, "img"),
    ("cover-route-no-referer-3", f"/api/cover/{cover}", NO_REF, "img"),
    ("cover-route-bad-path", "/api/cover/not-a-cover", NO_REF, "raw"),
]


def redact(obj):
    if isinstance(obj, dict):
        return {k: ("<retiré>" if k.lower() in SECRET_KEYS else redact(v)) for k, v in obj.items()}
    if isinstance(obj, list):
        return [redact(v) for v in obj]
    if isinstance(obj, str):
        s = obj.replace(my_ip, "<IP visiteur>")
        return re.sub(r"sig=[^;]+", "sig=<retiré>", s)
    return obj


# Copie de sniff() de v07_images.py.
def sniff(b):
    if b[:3] == b"\xff\xd8\xff":
        i = 2
        while i + 9 < len(b):
            if b[i] != 0xFF:
                i += 1
                continue
            marker = b[i + 1]
            seg = struct.unpack(">H", b[i + 2:i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", b[i + 5:i + 9])
                return {"format": "jpeg", "width": w, "height": h}
            i += 2 + seg
        return {"format": "jpeg"}
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", b[16:24])
        return {"format": "png", "width": w, "height": h}
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return {"format": "webp"}
    if b[:6] in (b"GIF87a", b"GIF89a"):
        w, h = struct.unpack("<HH", b[6:10])
        return {"format": "gif", "width": w, "height": h}
    return {"format": "unknown", "first_bytes_hex": b[:8].hex()}


results = []
for label, path, headers, kind in CASES:
    req = urllib.request.Request(BASE + path, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            status, rh, body = r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        status, rh, body = e.code, dict(e.headers), e.read()
    res = {"label": label, "path": path.replace(cover, "<cover>.256.jpg"), "request_headers": headers,
           "status": status, "response_headers": rh, "size": len(body)}
    if kind == "img":
        res.update(sha256=hashlib.sha256(body).hexdigest(), **sniff(body))
    elif kind == "json":
        try:
            res["echo"] = json.loads(body)
        except ValueError:
            res["body_start"] = body[:300].decode("utf-8", "replace")
    else:
        res["body_start"] = body[:100].decode("utf-8", "replace")
    del body
    res = redact(res)
    eh = res.get("echo", {}).get("headers", {})
    if eh.get("x-forwarded-for") == "<IP visiteur>":
        for k in GEO_KEYS & set(eh):
            eh[k] = "<géolocalisation du poste retirée>"
    results.append(res)
    print(label, status, res["size"], rh.get("x-vercel-cache") or rh.get("X-Vercel-Cache"),
          res.get("sha256", "")[:16], res.get("width"), res.get("height"))
    time.sleep(1.0)

with open(out, "w", encoding="utf-8") as f:
    json.dump({"date": time.strftime("%Y-%m-%d %H:%M:%S %z"), "base": BASE, "cover": "<cover> = " + cover,
               "results": results}, f, ensure_ascii=False, indent=1)
