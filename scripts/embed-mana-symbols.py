"""Embed the existing mana artwork in the HTML shell for first-paint rendering."""
from pathlib import Path
import re
from xml.etree import ElementTree

root = Path(__file__).resolve().parents[1]
start, end = "<!-- mana-symbols:start -->", "<!-- mana-symbols:end -->"
artwork = []
for path in sorted((root / "mana").glob("*.svg")):
    symbol = ElementTree.parse(path).getroot()
    symbol.tag = "symbol"
    symbol.set("id", f"mana-pip-{path.stem}")
    for node in symbol.iter():
        node.tag = node.tag.split("}")[-1]
        if node is not symbol:
            node.attrib.pop("id", None)
    artwork.append(ElementTree.tostring(symbol, encoding="unicode"))

sprite = "\n".join([
    start,
    '<svg aria-hidden="true" width="0" height="0" style="position:absolute;overflow:hidden">',
    *artwork,
    "</svg>",
    end,
])
index = root / "index.html"
html = index.read_text(encoding="utf-8")
if start in html:
    html = re.sub(re.escape(start) + ".*?" + re.escape(end), lambda _: sprite, html, flags=re.S)
else:
    html = html.replace('<body class="si">', '<body class="si">\n' + sprite, 1)
index.write_text(html, encoding="utf-8")
