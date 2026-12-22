"""Paint the three small Runaway Train textures. Run: python art/runaway-train/build_textures.py (needs Pillow)."""

from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parents[2] / "src" / "assets"
SIZE = 32


def brick():
    """Pale so the district's facade color tints it (back row, concept A)."""
    random = Random(7)
    image = Image.new("RGB", (SIZE, SIZE), (178, 172, 170))
    draw = ImageDraw.Draw(image)
    for row in range(4):
        shift = 0 if row % 2 else 4
        for column in range(-1, 4):
            x, y = column * 8 + shift, row * 8
            shade = random.randint(232, 255)
            for wrap in (0, SIZE):
                draw.rectangle((x + wrap, y + 1, x + wrap + 6, y + 7), fill=(shade, shade, shade))
    return image


def plate():
    """Chequer plate for the loading ramp deck (concept A)."""
    image = Image.new("RGB", (SIZE, SIZE), (112, 116, 128))
    draw = ImageDraw.Draw(image)
    for row in range(4):
        for column in range(4):
            x, y = column * 8 + (row % 2) * 4, row * 8
            draw.rectangle((x + 1, y + 2, x + 3, y + 4), fill=(188, 193, 204))
            draw.point((x + 3, y + 4), fill=(70, 73, 84))
    return image


def chainlink():
    """Diamond mesh on a clear background (corridor fence A)."""
    image = Image.new("RGBA", (SIZE * 2, SIZE * 2), (92, 94, 106, 0))
    pixels = image.load()
    for y in range(SIZE * 2):
        for x in range(SIZE * 2):
            if (x + y) % 16 < 2 or (x - y) % 16 < 2:
                pixels[x, y] = (108, 111, 124, 255)
    return image


if __name__ == "__main__":
    brick().save(ASSETS / "train-brick.png")
    plate().save(ASSETS / "train-plate.png")
    chainlink().save(ASSETS / "train-chainlink.png")
