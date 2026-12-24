"""Turn the stored source pictures into the game's PS1-style textures.

    python art/ps1-look/build.py [--out DIR] [names...]

Needs only Pillow (checked with 13.0.0). No ComfyUI and no network. The same sources give the same bytes, whatever
folder you run it from. Without --out it writes to src/assets; without names it builds everything whose source exists.
Prompts and seeds for the sources are in generate.py.

To add art, drop the picture into sources/ and add or edit one row in TILES (walls and barricade) or CELLS
(windows and shopfronts) below. Art rules: plans/PS1_ART_PLAN.md.
"""
import argparse
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps

HERE = Path(__file__).resolve().parent
SOURCES = HERE / 'sources'
BASE = SOURCES / 'base'  # today's road panels and effect atlas, which this script edits
ASSETS = HERE.parents[1] / 'src/assets'


# --- helpers -----------------------------------------------------------------------------------------------------

def load(name, crop=None):
    """sources/NAME.png as RGB, cut to the crop box (left, top, right, bottom) in source pixels."""
    image = Image.open(SOURCES / f'{name}.png').convert('RGB')
    return image.crop(crop) if crop else image


def reduce(image, colors=16):
    """15-bit colour and a small palette, as in a PS1 4-bit texture."""
    steps = image.convert('RGB').point(lambda v: v >> 3 << 3)
    return steps.quantize(colors, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG).convert('RGB')


def small(image, size, sharp=1.5, contrast=1.12):
    """Shrink, then give back the crispness and contrast that shrinking takes away."""
    image = ImageEnhance.Sharpness(image.resize(size, Image.LANCZOS)).enhance(sharp)
    return ImageEnhance.Contrast(image).enhance(contrast)


def seamless(image):
    """Make a tile repeat: fade its edges into a copy shifted by half a tile."""
    w, h = image.size
    shifted = ImageChops.offset(image, w // 2, h // 2)
    mask = Image.new('L', (w, h))
    mask.putdata([int(255 * min(1, min(x, w - 1 - x, y, h - 1 - y) / (w * .12))) for y in range(h) for x in range(w)])
    return Image.composite(image, shifted, mask)


def tint(image, mean, saturation, contrast):
    """Light and nearly neutral, with the given mean brightness: the game multiplies walls by the district colour."""
    flat = ImageEnhance.Color(ImageOps.autocontrast(image, cutoff=1)).enhance(saturation)
    flat = ImageEnhance.Contrast(flat).enhance(contrast)
    grey = flat.convert('L').tobytes()
    return ImageEnhance.Brightness(flat).enhance(mean * len(grey) / sum(grey))


# --- wall tiles --------------------------------------------------------------------------------------------------
# A tile has a source, a crop, and one of three recipes:
#   brick    the crop already holds whole brick rows, so it repeats without a seam; joints stay soft, never black
#   surface  any even surface (plaster, concrete, road): made seamless, then tinted
#   item     painted parts that keep their own colour (barricade boards, feet, arrow)
# mean, saturation and contrast only matter for brick and surface.

def brick(picture, mean, saturation):
    flat = tint(small(picture, (64, 64), 1.4, 1), mean, saturation, 1)
    return reduce(flat.point(lambda v: v if v > 190 else int(138 + v * 52 / 190)))


def surface(picture, mean, saturation, contrast):
    return reduce(tint(small(seamless(picture), (64, 64)), mean, saturation, contrast))


def item(picture):
    return reduce(small(picture, (64, 64)))


# name: (source, crop, recipe, recipe settings). The name is the file written to the output folder.
# A row whose source file is missing is skipped, so the last three wait for their pictures. Fix their crops then.
TILES = {
    'stucco': ('brick', (0, 3, 512, int(256 * 512 / 300)), brick, (212, .45)),  # the plan's `brick` tile
    'train-brick': ('big-brick', (0, 3, 512, int(264 * 512 / 300)), brick, (212, .9)),  # the plan's `bigBrick` tile
    'asphalt': ('asphalt', (0, 150, 165, 315), surface, (226, .3, .2)),
    'plaster': ('plaster', None, surface, (212, .45, .8)),
    'concrete': ('concrete', None, surface, (215, .3, .6)),
    'barricade': ('barricade', None, item, ()),
}


def tile(name):
    source, crop, recipe, settings = TILES[name]
    return recipe(load(source, crop), *settings)


# --- windows and shopfronts --------------------------------------------------------------------------------------

def three_windows():
    """The approved flower-box window: three windows cut from one row and joined into one unit."""
    row = load('window-flowerbox')
    k = 1024 / 300  # offsets measured on a 300 px wide preview
    joined = Image.new('RGB', (3 * 297, 400))
    for i, x in enumerate((8, 107, 207)):
        joined.paste(row.crop((int(x * k), 14, int(x * k) + 297, 414)), (i * 297, 0))
    joined = joined.crop((0, 0, 891, 372))
    flowers = joined.crop((0, 296, 891, 372))
    flowers = ImageEnhance.Brightness(ImageEnhance.Color(flowers).enhance(1.7)).enhance(1.5)
    joined.paste(flowers, (0, 296))
    return reduce(small(joined, (64, 64)), 64)


def lit_window():
    """The approved warm lit window."""
    k = 1024 / 300
    crop = (int(10 * k), int(9 * k), int(293 * k), int(112 * k))
    return reduce(small(load('shop-lit', crop), (64, 64)), 32)


# One row per atlas cell, in the frozen order 0, 1, 2, 3 (top left, top right, bottom left, bottom right):
# (source, crop). While sources/SOURCE.png is missing, the cell shows the approved picture instead.
CELLS = {
    'windows': (three_windows, [
        ('window-blinds', None),
        ('window-curtains', None),
        ('window-shutters', None),
        ('window-flowerbox', three_windows),  # the approved picture has its own recipe
    ]),
    'shop': (lit_window, [
        ('shop-lit', lit_window),
        ('shop-bakery', None),
        ('shop-records', None),
        ('shop-pizzeria', None),
    ]),
}


def cell(approved, source, how):
    """One 64 x 64 cell. `how` is a recipe function, or the crop box (None = whole picture) of a new source."""
    if not (SOURCES / f'{source}.png').exists():
        return approved()
    if callable(how):
        return how()
    return reduce(small(load(source, how), (64, 64)), 64)


def atlas(cells):
    """Place four 64 x 64 cells 2 x 2 in a 128 x 128 picture.

    Each cell's outermost pixel ring is overwritten with a copy of the pixels next to it, so that a neighbouring cell
    cannot bleed in at a distance. The art is the inner 62 x 62: UVs should inset each cell by 1 px, that is, cell
    column c covers u from (c * 64 + 1) / 128 to (c * 64 + 63) / 128, and rows the same way from the top.
    """
    out = Image.new('RGB', (128, 128))
    for i, picture in enumerate(cells):
        inner = picture.crop((1, 1, 63, 63))
        padded = Image.new('RGB', (64, 64))
        # Shifted copies fill the ring (corners come from the diagonal ones); the last paste is the art itself.
        for dx, dy in ((0, 0), (2, 0), (0, 2), (2, 2), (1, 0), (1, 2), (0, 1), (2, 1), (1, 1)):
            padded.paste(inner, (dx, dy))
        out.paste(padded, (i % 2 * 64, i // 2 * 64))
    return out


def sheet(name):
    approved, rows = CELLS[name]
    return atlas([cell(approved, source, how) for source, how in rows])


# --- signs and the pizza -----------------------------------------------------------------------------------------

def sign(source, border):
    """A square shop sign, with the picture's soft outer border cut off."""
    return reduce(small(load(source, (border, border, 512 - border, 512 - border)), (64, 64)))


def cut_out(image, threshold=26):
    """Lift an object off a black background."""
    mask = image.convert('L').point(lambda v: 255 if v > threshold else 0).filter(ImageFilter.MedianFilter(9))
    out = image.convert('RGBA')
    out.putalpha(mask)
    return out.crop(mask.getbbox())


def fit(picture, w, h, colors=16):
    """Scale a cut-out into a w x h transparent picture, keeping its shape, with a hard edge."""
    k = min(w / picture.width, h / picture.height)
    size = (max(1, round(picture.width * k)), max(1, round(picture.height * k)))
    resized = picture.resize(size, Image.LANCZOS)
    alpha = resized.getchannel('A').point(lambda v: 255 if v > 120 else 0)
    color = reduce(small(resized.convert('RGB'), size), colors).convert('RGBA')
    color.putalpha(alpha)
    out = Image.new('RGBA', (w, h))
    out.paste(color, ((w - size[0]) // 2, (h - size[1]) // 2), color)
    return out


def pizza():
    """The one slice design used everywhere."""
    return cut_out(load('pizza'))


def road_panels():
    """Replace the slice painted on the third ramp panel (column 2, x 256 to 383)."""
    panels = Image.open(BASE / 'road-panels.png').convert('RGB')
    # Cover the old slice with a strip of plain background stretched sideways, then paste the new one.
    plain = panels.crop((256 + 24, 128, 256 + 28, 240)).resize((80, 112), Image.NEAREST)
    panels.paste(plain, (256 + 24, 136))
    slice_ = fit(pizza(), 80, 96)
    panels.paste(slice_, (256 + 24, 140), slice_)
    return panels


# --- effects atlas -----------------------------------------------------------------------------------------------
# 8 x 6 cells of 32 px, addressed row by row (src/effects.ts). art/effects/build_effects.py draws every other cell
# into sources/base/effects.png; this script fills flame (0-5), smoke (8-13), dust (14-16) and the slice (21).

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def dither(rgb, alpha):
    """One-bit alpha: transparency is faked by a 4 x 4 ordered pattern, as on the PS1."""
    out = rgb.convert('RGBA')
    wanted = alpha.load()
    out.putalpha(Image.new('L', alpha.size))
    pixels = out.load()
    for y in range(alpha.height):
        for x in range(alpha.width):
            solid = wanted[x, y] / 255 > (BAYER[y % 4][x % 4] + .5) / 16
            pixels[x, y] = (*pixels[x, y][:3], 255 if solid else 0)
    return out


def bright_part(name, threshold):
    """The part of a picture on black that is brighter than the threshold."""
    picture = load(name)
    return picture.crop(picture.convert('L').point(lambda v: 255 if v > threshold else 0).getbbox())


def flame(fire, k):
    """Flame frame k of 6, standing on the cell's bottom edge. Odd frames are mirrored so it flickers."""
    size = (20 + [0, 3, 1, 4, 2, 3][k], 25 + [0, 4, 7, 2, 5, 6][k])
    g = (ImageOps.mirror(fire) if k % 2 else fire).resize(size, Image.LANCZOS)
    g = ImageEnhance.Color(ImageEnhance.Brightness(g).enhance(1.05)).enhance(1.25)
    alpha = g.convert('L').point(lambda v: 0 if v < 22 else min(255, int((v - 10) * 2.6)))
    art = dither(reduce(g), alpha)
    out = Image.new('RGBA', (32, 32))
    out.paste(art, ((32 - size[0]) // 2, 32 - size[1]), art)
    return out


def puff(smoke, size, tones, opacity, angle):
    """One smoke or dust cell: solid lit lobes, where only the thin parts and the outline break into the pattern."""
    s = (size, size)
    g = smoke.rotate(angle, Image.BICUBIC).resize(s, Image.LANCZOS)
    light = ImageOps.autocontrast(g.convert('L'))
    body = light.point(lambda v: 0 if v < 20 else 255).filter(ImageFilter.GaussianBlur(size / 16))
    soft = light.filter(ImageFilter.GaussianBlur(size / 20))
    alpha = Image.new('L', s)
    alpha.putdata([int(max(0, min(255, b * (opacity * 2.1 - .5 * (1 - v / 255)))))
                   for b, v in zip(body.tobytes(), soft.tobytes())])
    art = dither(reduce(ImageOps.colorize(light, *tones), 8), alpha)
    out = Image.new('RGBA', (32, 32))
    out.paste(art, ((32 - size) // 2, (32 - size) // 2), art)
    return out


SMOKE_TONES = ((62, 54, 72), (148, 140, 154), (236, 230, 228))  # black, white, mid, as ImageOps.colorize takes them
DUST_TONES = ((104, 72, 44), (182, 142, 96), (240, 212, 164))


def effects():
    atlas_ = Image.open(BASE / 'effects.png').convert('RGBA')

    def put(index, picture):
        atlas_.paste(picture, (index % 8 * 32, index // 8 * 32))

    put(21, fit(pizza(), 32, 32))
    fire = bright_part('fire', 40)
    for k in range(6):
        put(k, flame(fire, k))
    smoke = bright_part('smoke', 30)
    for k, (size, opacity) in enumerate([(12, 1), (17, .92), (22, .78), (26, .6), (29, .42), (31, .26)]):
        put(8 + k, puff(smoke, size, SMOKE_TONES, opacity, k * 37))
    for k, (size, opacity) in enumerate([(20, .85), (26, .6), (31, .36)], start=1):
        put(13 + k, puff(smoke, size, DUST_TONES, opacity, k * 50))
    return atlas_


# --- outputs -----------------------------------------------------------------------------------------------------

def outputs():
    """Output name (file name without .png) -> a function that draws it."""
    table = {name: (lambda n=name: tile(n)) for name, row in TILES.items() if (SOURCES / f'{row[0]}.png').exists()}
    table.update({
        'windows': lambda: sheet('windows'),
        'shop': lambda: sheet('shop'),
        'bolt': lambda: sign('bolt', 6),
        'disc': lambda: sign('disc', 6),
        'slice': lambda: sign('sign', 4),
        'slice-trail-slice': lambda: fit(pizza(), 48, 48),
        'road-panels': road_panels,
        'effects': effects,
    })
    return table


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', type=Path, default=ASSETS, help='output folder (default: src/assets)')
    parser.add_argument('names', nargs='*', help='outputs to build, without .png (default: all)')
    args = parser.parse_args()
    table = outputs()
    unknown = [n for n in args.names if n not in table]
    if unknown:
        parser.error(f'unknown or without a source: {", ".join(unknown)}. Known: {", ".join(table)}')
    args.out.mkdir(parents=True, exist_ok=True)
    for name in args.names or table:
        table[name]().save(args.out / f'{name}.png')
        print(name)


if __name__ == '__main__':
    main()
