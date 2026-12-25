"""Cut the chosen ramp deck concept (concepts/deck-a.png) down to pixels.

Usage: python art/slice-trail/build_assets.py
Writes art/ps1-look/sources/base/slice-trail-deck.png. art/ps1-look/build.py keeps its checked rails, adds the pizza,
and draws the slice, star, counter and sunburst.
"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
CONCEPTS = HERE / "concepts"
BASE = HERE.parent / "ps1-look" / "sources" / "base"


def load(name):
    return Image.open(CONCEPTS / f"{name}.png").convert("RGBA")


def shrink(image, width, height, colors=24):
    """Area-average with the cut-out kept out of the colours, then hard alpha and a small palette."""
    small = image.convert("RGBa").resize((width, height), Image.BOX).convert("RGBA")
    alpha = small.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    flat = small.convert("RGB").quantize(colors, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGBA")
    flat.putalpha(alpha)
    return flat


def deck_art():
    return shrink(load("deck-a"), 64, 96, 16).convert("RGB")


if __name__ == "__main__":
    path = BASE / "slice-trail-deck.png"
    image = deck_art()
    image.save(path, optimize=True)
    print("deck", image.size, path.stat().st_size)
