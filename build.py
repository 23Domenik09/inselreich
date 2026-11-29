#!/usr/bin/env python3
"""Baut dist/index.html aus src/ (head.html + JS-Module in src/ORDER + tail.html)."""
import pathlib, sys
R = pathlib.Path(__file__).parent
src = R / 'src'
parts = [(src / 'head.html').read_text(encoding='utf-8')]
for name in (src / 'ORDER').read_text().split():
    parts.append((src / name).read_text(encoding='utf-8'))
parts.append((src / 'tail.html').read_text(encoding='utf-8'))
out = ''.join(parts)
(R / 'dist').mkdir(exist_ok=True)
(R / 'dist' / 'index.html').write_text(out, encoding='utf-8')
(R / 'index.html').write_text(out, encoding='utf-8')
import re, json
m = re.search(r"const APP_VERSION = '([^']+)'", out)
if m: (R / 'version.json').write_text(json.dumps({'v': m.group(1)}))
print('dist/index.html', len(out.encode('utf-8')) // 1024, 'KB')
