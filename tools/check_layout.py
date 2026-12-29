#!/usr/bin/env python3
"""Validate local extension and website file references; no network calls."""
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
errors = []
checked = 0

def check(path, owner, *, relative=ROOT):
    global checked
    url = urlsplit(path)
    if not url.path or url.scheme or url.netloc:
        return
    target = relative / unquote(url.path)
    checked += 1
    if not target.is_file():
        errors.append(f"{owner}: missing {path}")

m = json.loads((ROOT / "manifest.json").read_text())
for value in [m["background"]["service_worker"], m["options_page"],
              m["action"]["default_popup"], *m["action"]["default_icon"].values(),
              *m["icons"].values()]:
    check(value, "manifest.json")
for script in m.get("content_scripts", []):
    for value in [*script.get("js", []), *script.get("css", [])]:
        check(value, "manifest.json")

class Resources(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for attr in ("src", "href"):
            value = a.get(attr)
            if not value:
                continue
            # External content and same-page anchors are outside this test.
            check(value, self.path.name, relative=self.path.parent)

for file in ("index.html", "guide.html", "playground.html", "options.html", "popup.html"):
    parser = Resources(ROOT / file)
    parser.feed(parser.path.read_text())

for file in ("background.js", "ui/popup.js", "ui/options.js"):
    source = (ROOT / file).read_text()
    # Chrome scripting APIs resolve files relative to the extension root.
    for match in re.finditer(r"""files:\s*\[([^\]]+)\]""", source):
        for path in re.findall(r"""["']([^"']+\.(?:js|css))["']""", match.group(1)):
            check(path, file)
    for path in re.findall(r"""importScripts\(\s*["']([^"']+)["']""", source):
        check(path, file)
    for path in re.findall(r"""chrome\.runtime\.getURL\(\s*["']([^"']+\.(?:html|js|css|png))["']""", source):
        check(path, file)

assert (ROOT / "index.html").read_bytes() == (ROOT / "guide.html").read_bytes(), "Existing website and extension guide must remain in sync."
if errors:
    raise SystemExit("\n".join(errors))
print(f"PASS: {checked} local file references resolved; index and guide match.")
