"""Renders the 18 district postcards into media/. Run: python3 tools/portraits.py"""
import base64, os, pathlib, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chrome import Chrome
root = pathlib.Path(__file__).resolve().parent.parent
page = root / 'tools' / 'blank.html'
c = Chrome(700, 700)
try:
    c.goto(page.as_uri())
    ids = c.eval('Engine.DISTRICTS.map(d => d.id)')
    for i, name in enumerate(ids):
        url = c.eval('World.portrait(%d, 480, %s)' % (i, [3.6, 0.2, 5, 1.2, 5.6, 2, 3.2, 4.3, 1, 0, 4, 2.4, 1.6, 5.2, 3.4, 4.1, 0.4, 3.9][i]))
        (root / 'media' / ('d-%s.jpg' % name)).write_bytes(base64.b64decode(url.split(',')[1]))
    print('ok', len(ids), c.errors)
finally: c.close()
