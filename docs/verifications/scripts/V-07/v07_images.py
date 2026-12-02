"""V-07 : comportement réel de uploads.mangadex.org selon l'en-tête Referer.

Script jetable. Une seule couverture d'un manga classé « safe » (miniature 256 px).
Le corps de chaque réponse n'est ni écrit sur disque ni affiché : seuls sont
relevés le statut, les en-têtes, la taille, l'empreinte SHA-256, et le format
et les dimensions lus dans les premiers octets (signature et en-tête du fichier).
Redirections non suivies (enregistrées telles quelles).
Débit : une requête par seconde au plus, séquentiel, User-Agent « Torii-dev/0.1 ».

Usage : python -I v07_images.py <manga_id> <cover_file_name> <fichier_sortie.json>
"""
import hashlib
import json
import struct
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
UA = "Torii-dev/0.1"
manga_id, file_name, out = sys.argv[1:4]
url = f"https://uploads.mangadex.org/covers/{manga_id}/{file_name}.256.jpg"

# En-têtes qu'un navigateur ajoute pour une balise <img> d'un autre site (Fetch Metadata).
IMG_FETCH = {"Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
             "Sec-Fetch-Dest": "image", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Site": "cross-site"}
CASES = [
    ("referer-mangadex", {"Referer": "https://mangadex.org/"}),
    ("no-referer", {}),
    ("referer-third-party", {"Referer": "https://example.com/"}),
    ("no-referer-img-fetch-metadata", dict(IMG_FETCH)),  # ce qu'enverrait <img referrerpolicy="no-referrer">
    ("referer-third-party-img-fetch-metadata", {**IMG_FETCH, "Referer": "https://example.com/"}),
    ("no-referer-repeat", {}),
    ("referer-third-party-repeat", {"Referer": "https://example.com/"}),
]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = urllib.request.build_opener(NoRedirect)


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
for label, extra in CASES:
    headers = {"User-Agent": UA, **extra}
    req = urllib.request.Request(url, headers=headers)
    try:
        with opener.open(req, timeout=30) as r:
            status, rh, body = r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        status, rh, body = e.code, dict(e.headers), e.read()
    res = {"label": label, "request_headers": headers, "status": status, "response_headers": rh,
           "size": len(body), "sha256": hashlib.sha256(body).hexdigest(), **sniff(body)}
    del body
    results.append(res)
    print(label, status, res["size"], res["sha256"][:16], res.get("format"), res.get("width"), res.get("height"))
    time.sleep(1.0)

with open(out, "w", encoding="utf-8") as f:
    json.dump({"date": time.strftime("%Y-%m-%d %H:%M:%S %z"), "url": url, "results": results},
              f, ensure_ascii=False, indent=1)
