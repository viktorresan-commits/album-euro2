"""Impronte del catalogo, calcolate una volta. Il telefono non scarica centinaia di immagini."""
import json
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "coins", "sm")
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "coins", "prints.json")


def imprint(im: Image.Image) -> dict:
    im = im.convert("RGB").resize((32, 32), Image.Resampling.BILINEAR)
    px = im.load()
    cells = []
    for y in range(8):
        for x in range(8):
            total = 0.0
            for py in range(y * 4, y * 4 + 4):
                for px_ in range(x * 4, x * 4 + 4):
                    r, g, b = px[px_, py]
                    total += r * 0.299 + g * 0.587 + b * 0.114
            cells.append(total / 16)
    ordered = sorted(cells)
    mid = ordered[32]
    bits = "".join("1" if cell > mid else "0" for cell in cells)
    gray = []
    for y in range(0, 8, 2):
        for x in range(0, 8, 2):
            gray.append(max(0, min(255, round(cells[y * 8 + x]))))
    return {"b": bits, "g": gray}


rows = []
for name in sorted(os.listdir(ROOT)):
    if not name.endswith(".webp"):
        continue
    rows.append({"id": name[:-5], **imprint(Image.open(os.path.join(ROOT, name)))})

with open(OUT, "w", encoding="utf-8") as handle:
    json.dump(rows, handle, separators=(",", ":"))
print(len(rows), os.path.getsize(OUT))
