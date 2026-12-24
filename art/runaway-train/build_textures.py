"""Paint the Runaway Train fence. Run: python art/runaway-train/build_textures.py (needs Pillow).

The back row's brick and the ramp's chequer plate come from art/ps1-look/build.py.
"""

from pathlib import Path

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parents[2] / "src" / "assets"
SIZE = 32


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
    chainlink().save(ASSETS / "train-chainlink.png")
