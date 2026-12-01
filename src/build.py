"""Build a self-contained offline workbench with the Python standard library."""
import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def data_uri(path):
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def build(target):
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "studio.css").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="studio.css">', "<style>" + css + "</style>")
    images = [data_uri(ROOT / "assets" / name) for name in ("lily-side.png", "lily-open.png")]
    bindings = "window.BOTANICA_IMAGES=" + json.dumps(images) + ";"
    chips = sorted((ROOT / "assets" / "chips").glob("*.png"))
    if len(chips) == 17:
        bindings += "window.BOTANICA_CHIPS=" + json.dumps([data_uri(p) for p in chips]) + ";"
    html = html.replace('<script src="assets/beat-bank.js">', "<script>" + bindings + '</script><script src="assets/beat-bank.js">')
    html = re.sub(r'<script src="([^"]+)"></script>', lambda match: "<script>" +
                  (ROOT / match[1]).read_text(encoding="utf-8") + "</script>", html)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding="utf-8")
    print(target)


if __name__ == "__main__":
    build(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "Botanica.html")
