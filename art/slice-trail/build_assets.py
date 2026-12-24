"""Cut the chosen concepts (concepts/*-a.png, counter B) down to the game's pixel textures in src/assets.

Usage: python art/slice-trail/build_assets.py
deck, star and sunburst come from the concept images. The slice comes from art/ps1-look/build.py, which also repaints
the deck: the deck written here goes to art/ps1-look/sources/base/ and only its checked rails survive.
 counter.png is drawn here:
the counter B concept has the wrong wedge count, so the game's pizza has exactly five.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
CONCEPTS = HERE / "concepts"
OUT = HERE.parent.parent / "src" / "assets"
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


def keyed(image, outside):
    """Clear every pixel connected to the border for which `outside` holds."""
    mask = Image.new("L", image.size, 0)
    rgb = image.convert("RGB").tobytes()
    mask.putdata([255 if outside(*rgb[i:i + 3]) else 0 for i in range(0, len(rgb), 3)])
    framed = Image.new("L", (image.width + 2, image.height + 2), 255)
    framed.paste(mask, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), 128)
    clear = framed.crop((1, 1, image.width + 1, image.height + 1))
    result = image.copy()
    result.putalpha(clear.point(lambda v: 0 if v == 128 else 255))
    return result


def squared(image):
    box = image.getchannel("A").getbbox()
    cut = image.crop(box)
    side = max(cut.size)
    canvas = Image.new("RGBA", (side, side))
    canvas.paste(cut, ((side - cut.width) // 2, (side - cut.height) // 2))
    return canvas


def deck_art():
    return shrink(load("deck-a"), 64, 96, 16).convert("RGB")


def star_art():
    ring = keyed(load("collect-a"), lambda r, g, b: r + g < 200)
    # The top star of the ring.
    return shrink(squared(ring.crop((280, 105, 360, 180))), 16, 16, 4)


def pizza_art():
    """The whole pizza and, separately, the gold starburst that turns behind it."""
    art = keyed(load("fullset-a"), lambda r, g, b: r + g < 90)
    cx, cy, radius = 488, 260, 160
    disc = Image.new("L", art.size, 0)
    ImageDraw.Draw(disc).ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=255)
    pizza = Image.new("RGBA", art.size)
    pizza.paste(art, (0, 0), disc)
    burst = art.copy()
    ImageDraw.Draw(burst).ellipse((cx - radius - 2, cy - radius - 2, cx + radius + 2, cy + radius + 2),
                                  fill=(255, 201, 74, 255))
    box = (cx - 204, cy - 204, cx + 204, cy + 204)
    return shrink(pizza.crop(box), 64, 64), shrink(burst.crop(box), 64, 64, 8)


RIM, CRUST, CRUST_LIGHT = (92, 22, 24), (232, 150, 48), (255, 209, 92)
CHEESE, PEPPERONI = (255, 232, 140), (196, 36, 30)
EMPTY, EMPTY_LINE, GOLD = (92, 30, 46), (150, 66, 66), (255, 226, 90)


def counter_art():
    """Six 48 px frames, 0 to 5 slices: wedge n fills clockwise from twelve o'clock as slice n is collected."""
    size, mid = 48, 23.5
    sheet = Image.new("RGBA", (size * 6, size))
    for count in range(6):
        for y in range(size):
            for x in range(size):
                dx, dy = x - mid, y - mid
                r = math.hypot(dx, dy)
                angle = math.degrees(math.atan2(dx, -dy)) % 360
                wedge = int(angle // 72)
                if r > 23.5:
                    continue
                full = count == 5
                if r > 21.5:
                    color = GOLD if full else RIM
                elif r > 18:
                    color = CRUST_LIGHT if r <= 19.5 else CRUST
                else:
                    # Cuts between the five wedges.
                    cut = min(abs((angle - edge + 180) % 360 - 180) for edge in range(0, 360, 72))
                    if r * math.sin(math.radians(min(cut, 90))) < 0.8 or r < 1.5:
                        color = RIM
                    elif wedge < count:
                        color = CHEESE
                        for turn, out, spot in ((24, 13, 2.6), (50, 8, 2.1), (48, 15.5, 1.6)):
                            a = math.radians(wedge * 72 + turn)
                            if math.hypot(dx - out * math.sin(a), dy + out * math.cos(a)) <= spot:
                                color = PEPPERONI
                    else:
                        color = EMPTY_LINE if 16.5 < r else EMPTY
                sheet.putpixel((count * size + x, y), (*color, 255))
    return sheet


if __name__ == "__main__":
    burst = pizza_art()[1]
    for name, image in (("deck", deck_art()), ("star", star_art()),
                        ("sunburst", burst), ("counter", counter_art())):
        path = (BASE if name == "deck" else OUT) / f"slice-trail-{name}.png"
        image.save(path, optimize=True)
        print(name, image.size, path.stat().st_size)
