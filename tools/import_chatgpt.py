#!/usr/bin/env python3
"""Baut die ChatGPT-Bilder ein: python3 tools/import_chatgpt.py RASTER.png PORTRAETS.png
RASTER: 4 Spalten × 3 Zeilen (Reihenfolge wie EVENTS-Liste unten), PORTRAETS: 2 Brustbilder nebeneinander."""
import sys, base64, io, json, re, pathlib
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent
ORDER = ['harvest', 'storm', 'market', 'wolves', 'craft', 'landslide', 'mercy', 'neighbor', 'tax', 'festival', 'calm', 'pirate']
def webp(im, q=80):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
if len(sys.argv) > 1 and sys.argv[1] != '-':
    g = Image.open(sys.argv[1]).convert('RGB'); W, H = g.size; cw, ch = W / 4, H / 3; out = {}
    for i, k in enumerate(ORDER):
        x, y = (i % 4) * cw, (i // 4) * ch; pad = min(cw, ch) * 0.04
        c = g.crop((int(x + pad), int(y + pad), int(x + cw - pad), int(y + ch - pad)))
        s = min(c.size); c = c.crop(((c.size[0] - s) // 2, (c.size[1] - s) // 2, (c.size[0] + s) // 2, (c.size[1] + s) // 2)).resize((360, 360), Image.LANCZOS)
        out[k] = webp(c)
    (R / 'src/img-events.js').write_text('\nwindow.EVENT_IMG = ' + json.dumps(out) + ';\n')
    print('Ereigniskarten:', len(out))
if len(sys.argv) > 2:
    p = Image.open(sys.argv[2]).convert('RGB'); W, H = p.size; imgs = []
    for k in range(2):
        half = p.crop((k * W // 2, 0, (k + 1) * W // 2, int(H * 0.78))); hw, hh = half.size
        tw = int(hh * 96 / 121); tw = min(tw, hw); half = half.crop(((hw - tw) // 2, 0, (hw + tw) // 2, hh)).resize((192, 242), Image.LANCZOS)
        imgs.append(webp(half, 86))
    s = (R / 'src/img-extra.js').read_text()
    s = re.sub(r'\n\(function\(\)\{ if \(window\.IMG2 && IMG2\.portraits.*?// Übergangs-Porträts Spieler 5/6\n', '\n', s, flags=re.S)
    s += '\n(function(){ if (window.IMG2 && IMG2.portraits && IMG2.portraits.length < 7) IMG2.portraits.push("%s", "%s"); })(); // Porträts Spieler 5/6 (ChatGPT)\n' % tuple(imgs)
    (R / 'src/img-extra.js').write_text(s); print('Porträts: 2')
