"""Turn the stored source pictures into the game's PS1-style textures.

    python art/ps1-look/build.py [--out DIR] [names...]

Needs only Pillow (checked with 13.0.0). No ComfyUI and no network. The same sources give the same bytes, whatever
folder you run it from. Without --out it writes to src/assets; without names it builds everything whose source exists.
Prompts and seeds for the sources are in generate.py.

To add art, drop the picture into sources/ and add or edit one row in TILES (walls and barricade) or CELLS
(windows and shopfronts) below. Art rules: plans/PS1_ART_PLAN.md.
"""
import argparse
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

HERE = Path(__file__).resolve().parent
SOURCES = HERE / 'sources'
BASE = SOURCES / 'base'  # pictures from older builders (road panels, effect atlas, ramp deck), which this script edits
ASSETS = HERE.parents[1] / 'src/assets'


# --- helpers -----------------------------------------------------------------------------------------------------

def load(name, crop=None):
    """sources/NAME.png as RGB, cut to the crop box (left, top, right, bottom) in source pixels."""
    image = Image.open(SOURCES / f'{name}.png').convert('RGB')
    return image.crop(crop) if crop else image


def reduce(image, colors=16):
    """15-bit colour and a small palette, as in a PS1 4-bit texture."""
    snap = lambda v: v >> 3 << 3
    steps = image.convert('RGB').point(snap)
    # Snapped again because the palette averages its colours.
    return steps.quantize(colors, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG).convert('RGB').point(snap)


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
# A tile has a source, a crop, and one of these recipes:
#   brick    the crop already holds whole brick rows, so it repeats without a seam; joints stay soft, never black
#   surface  any even surface (plaster, concrete, road): made seamless, then tinted
#   panel    moulded concrete or slabs, cropped to whole panels so it already repeats
#   item     painted parts that keep their own colour (barricade boards, feet, arrow)
# mean, saturation and contrast only matter for the first three.

def brick(picture, mean, saturation):
    flat = tint(small(picture, (64, 64), 1.4, 1), mean, saturation, 1)
    return reduce(flat.point(lambda v: v if v > 190 else int(138 + v * 52 / 190)))


def surface(picture, mean, saturation, contrast):
    return reduce(tint(small(seamless(picture), (64, 64)), mean, saturation, contrast))


def panel(picture, mean, saturation, contrast):
    return reduce(tint(small(picture, (64, 64)), mean, saturation, contrast))


def even(picture):
    """Take out the light falling across the whole picture, so a repeated tile shows no pattern of bright corners."""
    grey = picture.convert('L')
    wide = grey.filter(ImageFilter.GaussianBlur(picture.width / 6))
    flat = ImageChops.add(ImageChops.subtract(grey, wide, 1, 128), Image.new('L', grey.size, 40))
    return Image.merge('RGB', [flat] * 3)


def plate(picture, mean, contrast, across, shifted):
    """Painted steel: one stud or panel repeated `across` times each way, every other row shifted by half."""
    size = 64 // across
    one = small(picture.convert('L').convert('RGB'), (size, size), 1.5, 1)
    if shifted:  # keep only the stud: its surroundings would show as squares
        mask, middle, gap = Image.new('L', (size, size)), size / 2 - .5, size // 8
        one = one.resize((size - 2 * gap,) * 2, Image.LANCZOS)
        one = ImageOps.expand(one, gap, (128,) * 3)
        ImageDraw.Draw(mask).polygon([(middle, gap), (size - 1 - gap, middle), (middle, size - 1 - gap), (gap, middle)], 255)
        one = Image.composite(one, Image.new('RGB', one.size, (128,) * 3), mask)
    out = Image.new('RGB', (64, 64))
    for row in range(across):
        line = Image.new('RGB', (64, size))
        for column in range(across):
            line.paste(one, (column * size, 0))
        out.paste(ImageChops.offset(line, size // 2 if shifted and row % 2 else 0, 0), (0, row * size))
    return reduce(tint(out, mean, 0, contrast))


def item(picture):
    return reduce(small(picture, (64, 64)))


def arrow_board(picture):
    """The roadworks arrow: one shiny light bulb repeated in an arrow, in a rounded navy case with a yellow rim."""
    k = 8  # drawn large, then shrunk like every other picture
    board = Image.new('RGB', (64 * k, 64 * k), (22, 20, 36))
    draw = ImageDraw.Draw(board)
    for inset, radius, color in ((1, 11, (196, 132, 18)), (1.6, 10, (255, 216, 72)), (4, 8, (150, 96, 12)), (5, 7, (24, 30, 66))):
        draw.rounded_rectangle([inset * k, inset * k, (64 - inset) * k, (64 - inset) * k], radius * k, color)
    mask = Image.new('L', picture.size)
    ImageDraw.Draw(mask).ellipse([1, 1, picture.width - 2, picture.height - 2], 255)
    size = (int(10 * k), int(10.6 * k))
    bulb, mask = picture.resize(size, Image.LANCZOS), mask.resize(size, Image.LANCZOS)
    for row, line in enumerate(('..#..', '...#.', '#####', '...#.', '..#..')):
        for column, mark in enumerate(line):
            if mark == '#':
                board.paste(bulb, (int((8 + column * 9.6) * k), int((7 + row * 9.9) * k)), mask)
    return reduce(small(board, (64, 64), 1.3, 1.05))


# name: (source, crop, recipe, recipe settings). The name is the file written to the output folder.
# A row whose source file is missing is skipped.
TILES = {
    'brick': ('brick', (0, 3, 512, int(256 * 512 / 300)), brick, (212, .45)),
    'train-brick': ('big-brick', (0, 3, 512, int(264 * 512 / 300)), brick, (212, .9)),  # the game's `bigBrick` tile, also on the train depots
    'asphalt': ('asphalt', (0, 150, 165, 315), surface, (226, .3, .2)),
    'plaster': ('plaster', (6, 4, 508, 508), panel, (222, .45, .3)),
    'concrete': ('concrete', (12, 12, 256, 262), panel, (215, .3, .6)),
    'stripes': ('stripes', (98, 16, 714, 304), item, ()),  # two whole stripes, so it repeats sideways
    'arrow-board': ('bulb', (383, 226, 443, 286), arrow_board, ()),
    'grass': ('grass', (200, 260, 440, 500), surface, (205, .5, .32)),
    'slabs': ('slabs', (18, 18, 496, 496), panel, (212, .3, .4)),
    'fence': ('fence', (303, 46, 632, 292), item, ()),
    'deck-plate': ('deck-plate', (260, 262, 484, 484), plate, (214, .7, 2, False)),
    'train-plate': ('chequer', (133, 131, 251, 249), plate, (184, .28, 2, True)),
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


def joined(source, spans, top, bottom):
    """Cut one window out of each span of a row and join them, without the wall between them."""
    row = load(source)
    width = max(right - left for left, right in spans)
    out = Image.new('RGB', (width * len(spans), bottom - top))
    for i, (left, right) in enumerate(spans):
        out.paste(row.crop((left, top, right, bottom)).resize((width, bottom - top), Image.LANCZOS), (i * width, 0))
    return reduce(small(out, (64, 64)), 64)


def lit_window():
    """The approved warm lit window."""
    k = 1024 / 300
    crop = (int(10 * k), int(9 * k), int(293 * k), int(112 * k))
    return reduce(small(load('shop-lit', crop), (64, 64)), 32)


# One row per atlas cell, in the frozen order 0, 1, 2, 3 (top left, top right, bottom left, bottom right):
# (source, crop). While sources/SOURCE.png is missing, the cell shows the approved picture instead.
CELLS = {
    'windows': (three_windows, [
        ('window-blinds', lambda: joined('window-blinds', ((37, 323), (366, 653), (701, 988)), 35, 377)),
        ('window-curtains', lambda: joined('window-curtains', ((25, 306), (368, 653), (705, 997)), 38, 375)),
        ('window-shutters', lambda: joined('window-shutters', ((370, 666),) * 3, 44, 369)),
        ('window-flowerbox', three_windows),  # the approved picture has its own recipe
    ]),
    'shop': (lit_window, [
        ('shop-lit', lit_window),
        ('shop-bakery', (98, 8, 945, 397)),
        ('shop-records', (80, 0, 940, 366)),
        ('shop-pizzeria', (141, 4, 937, 392)),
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


def shop_sign():
    """The pizzeria sign's frame and red panel, carrying the game's slice in place of the picture's own."""
    panel = load('sign')
    # Cover the drawn slice: each row of the panel beside it, stretched across.
    panel.paste(panel.crop((58, 58, 70, 452)).resize((392, 394), Image.NEAREST), (60, 58))
    out = reduce(small(panel.crop((4, 4, 508, 508)), (64, 64))).convert('RGBA')
    slice_ = fit(pizza(), 44, 46)
    out.paste(slice_, (10, 10), slice_)
    return reduce(out)


def whole_pizza(size, gap=0.0, pan=None, count=5):
    """The finished pizza: five wedges cut from twelve o'clock, one pepperoni each, `size` pixels across.

    The source has six wedges. The one at the top is dropped and the other five are spread to fill the circle. The
    spreading happens between the pepperoni, so they stay round, and no wedge turns far enough to bend the light.
    `gap` is the width of the cuts in output pixels. Wedges past `count` show the `pan` picture instead.
    """
    source = cut_out(load('whole-pizza')).resize((512, 512), Image.LANCZOS)
    # As rich as the single slice, so both read as the same pizza.
    source = Image.merge('RGBA', (*ImageEnhance.Color(source.convert('RGB')).enhance(1.25).split(), source.getchannel('A')))
    big = 512
    out = Image.new('RGBA', (big, big))
    read, write = source.load(), out.load()
    mid, half_gap = (big - 1) / 2, gap * big / size / 2
    for y in range(big):
        for x in range(big):
            dx, dy = x - mid, y - mid
            r, angle = math.hypot(dx, dy), math.degrees(math.atan2(dx, -dy)) % 360
            wedge = int(angle // 72)
            off = angle - (wedge * 72 + 36)
            if r > mid or wedge >= count or r * math.sin(math.radians(36 - abs(off))) < half_gap:
                continue
            # 15 degrees either side of the pepperoni are copied as they are; the rest is stretched from 15 to 21.
            wide = abs(off)
            wide = wide if wide <= 15 else 15 + (wide - 15) * 15 / 21
            turn = math.radians((wedge + 1) * 60 + math.copysign(wide, off))
            write[x, y] = read[round(mid + r * math.sin(turn)), round(mid - r * math.cos(turn))]
    drawn = out.resize((size, size), Image.LANCZOS)
    alpha = drawn.getchannel('A').point(lambda v: 255 if v > 120 else 0)
    color = reduce(small(flatten(out), (size, size))).convert('RGBA')
    color.putalpha(alpha)
    if pan:
        base = pan.copy()
        base.paste(color, ((pan.width - size) // 2, (pan.height - size) // 2), color)
        return base
    return color


def flatten(picture, color=(96, 24, 16)):
    """The picture over a dark crust colour, so shrinking does not bleed black into the cut edges."""
    back = Image.new('RGB', picture.size, color)
    back.paste(picture, (0, 0), picture)
    return back


def counter_pan(size, full):
    """The round pan under the counter's pizza: a shaded rim (gold for a full set) and five faint places."""
    rim = ('7a3c08', 'c87818', 'f0b030', 'ffe078', 'fff8c8') if full else ('301020', '501828', '782838', 'a04848', 'd07860')
    floor = ('381028', '481830', '582038')
    rgb = lambda text: tuple(int(text[i:i + 2], 16) for i in (0, 2, 4))
    out = Image.new('RGBA', (size, size))
    mid = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            dx, dy = x - mid, y - mid
            r = math.hypot(dx, dy)
            if r > size / 2 - .3:
                continue
            # Light from the upper left; a 2 x 2 dither between the tones.
            light = -(dx + dy) / (r * 1.4142 + .01)
            dither = ((x + y) % 2 - .5) * .5
            if r > size / 2 - 2.6:
                level = round((light + 1) / 2 * 4 + dither)
                color = rgb(rim[max(0, min(4, level))])
            else:
                angle = math.degrees(math.atan2(dx, -dy)) % 72
                cut = r * math.sin(math.radians(min(angle, 72 - angle))) < .7
                level = 0 if cut else max(1, min(2, round(1.5 - light * r / size * 1.6 + dither)))
                color = rgb(floor[level])
            out.putpixel((x, y), (*color, 255))
    return out


def slice_counter():
    """The HUD counter: six 48 px frames, 0 to 5 slices. Wedges fill clockwise from twelve o'clock."""
    sheet = Image.new('RGBA', (48 * 6, 48))
    for count in range(6):
        sheet.paste(whole_pizza(44, 1.3, counter_pan(48, count == 5), count), (count * 48, 0))
    return sheet


def ramp_deck():
    """The SLICE RAMP deck: the old deck's checked rails, with the whole five-slice pizza on its cream middle.

    The other pizza ramp (road_panels) carries an arrow and one slice, so this one shows the finished pizza.
    """
    deck = Image.open(BASE / 'slice-trail-deck.png').convert('RGB')
    deck.paste(deck.getpixel((10, 4)), (7, 2, 57, 94))
    deck = deck.resize((128, 192), Image.NEAREST)
    # The ramp shows the deck about twice as long as it is wide from a low camera, so the pizza is drawn tall.
    pie = whole_pizza(144, 4).resize((98, 144), Image.NEAREST)
    # One shadow under the whole pizza also fills the cuts evenly.
    draw = ImageDraw.Draw(deck)
    for x, y in ((15, 24), (18, 29)):
        draw.ellipse((x + 1, y + 1, x + 96, y + 142), fill=(176, 112, 72))
    deck.paste(pie, (15, 24), pie)
    return deck


# --- the courier's jacket ----------------------------------------------------------------------------------------

def jacket_slice():
    """The slice on the courier's jacket: 48 x 41, placed at atlas (8, 12) by art/courier/build_courier.py, which is
    src/courier-atlas.ts's SLICE_BOX (the area the jacket prints paint over). The mesh mirrors the atlas, so the
    picture is stored mirrored.
    """
    out = Image.new('RGBA', (48, 41))
    out.paste(ImageOps.mirror(fit(pizza(), 42, 38)), (3, 1))
    return out


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]  # ordered dither, repeats every 4 pixels


def helmet():
    """The stock helmet's painted panel, 64 x 64 at atlas (64, 0): glossy teal enamel with a bevelled bolt.

    The shading depends only on the row and the dither, so src/courier-atlas.ts can read it from the first four
    columns and give it to the other helmets.
    """
    def mix(ramp, t, x, y):
        """A step of the ramp for t from 0 to 1, dithered between neighbours."""
        at = max(0, min(1, t)) * (len(ramp) - 1) + (BAYER[y % 4][x % 4] + .5) / 16 - .5
        return ramp[max(0, min(len(ramp) - 1, round(at)))]

    def rgb(*colors):
        return [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in colors]

    shell = rgb('58c8c0', '38a8a0', '208888', '207078', '185860')
    gold = rgb('fff8d0', 'ffe088', 'ffc048', 'f09828')
    light, low, outline = rgb('fffff0', 'c86818', '103840')
    out = Image.new('RGB', (64, 64))
    for y in range(64):
        for x in range(64):
            # Bright by the crown, plain in the middle, darker under the curve and at the rim.
            t = .5 * min(1, y / 15) if y < 34 else .5 + .5 * (y - 34) / 23
            out.putpixel((x, y), shell[-1] if y >= 58 else mix(shell, t, x, y))
    shape = [(6, 4), (43, 6), (31, 24), (45, 23), (18, 58), (23, 34), (12, 35), (20, 18)]
    big = Image.new('L', (256, 256))
    ImageDraw.Draw(big).polygon([(x * 4, y * 4) for x, y in shape], fill=255)
    bolt = big.resize((64, 64), Image.BOX).point(lambda v: 255 if v > 127 else 0)
    inside = lambda x, y: 0 <= x < 64 and 0 <= y < 58 and bolt.getpixel((x, y)) > 0
    for y in range(58):
        for x in range(4, 64):
            if inside(x, y):
                # The mesh mirrors the panel, so light from the upper left comes from the right here.
                if not inside(x + 1, y) or not inside(x + 2, y) or not inside(x, y - 1):
                    color = light
                elif not inside(x - 1, y) or not inside(x - 2, y) or not inside(x, y + 1):
                    color = low
                else:
                    color = mix(gold, y / 50, x, y)
                out.putpixel((x, y), color)
            elif any(inside(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (2, 0), (-2, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), outline)
    return out


def ribs():
    """The port's container: 128 x 64, a ribbed side on the left and the doors on the right.

    Pale and neutral, because the game multiplies it by the paint color. art/mega-events/build_events.py uses it too.
    """
    out = Image.new('RGB', (128, 64))

    def put(x, y, value, tint=(1, 1, 1)):
        step = round(value / 10 + (BAYER[y % 4][x % 4] + .5) / 16 - .5) * 10
        out.putpixel((x, y), tuple(max(0, min(255, round(step * t))) for t in tint))
    for y in range(64):
        fall = 10 - y * .62  # lit from above
        for x in range(64):
            # Pressed ribs, 6 pixels each: lit slope, face, shaded slope, groove.
            value = (244, 222, 222, 188, 148, 170)[(x - 5) % 6]
            if x < 4 or x > 59:  # corner posts
                value = (232, 250, 226, 176)[x % 4]
            elif y < 4 or y > 58:  # rails
                value = {0: 252, 1: 238, 2: 214, 3: 150, 59: 140, 60: 236, 61: 214, 62: 196, 63: 160}[y]
            put(x, y, value + fall)
        for x in range(64):
            half = x if x < 32 else 63 - x  # two mirrored doors
            value = 214 + (12 if half % 9 == 5 else -26 if half % 9 == 7 else 0)
            tint = (1, 1, 1)
            if half < 4:
                value = (232, 250, 226, 160)[half]
            elif y < 4 or y > 58:
                value = {0: 252, 1: 238, 2: 214, 3: 140, 59: 130, 60: 236, 61: 214, 62: 196, 63: 160}[y]
            elif half == 31:
                value = 120  # the gap between the doors
            elif half in (13, 14, 23, 24):  # locking bars
                value = 255 if half in (13, 23) else 176
                if y in (12, 13, 50, 51):
                    value = 120
            elif 30 <= y <= 33 and half in (15, 16, 17, 18, 25, 26, 27, 28):  # handles
                value = 252 if y == 30 else 206 if y < 33 else 128
            elif half in (4, 5) and y in (10, 11, 28, 29, 46, 47):  # hinges
                value = 250 if y % 2 == 0 else 150
            put(64 + x, y, value + fall, tint)
    return out


def tones(image, colors, count=16):
    """Recolor a picture by its brightness, from the darkest to the brightest of the given colors."""
    light = ImageOps.autocontrast(image.convert('L'), cutoff=1)
    ramp = [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in colors]
    steps = [min(len(ramp) - 2, v * (len(ramp) - 1) // 255) for v in range(256)]
    table = [round(ramp[s][k] + (ramp[s + 1][k] - ramp[s][k]) * (v * (len(ramp) - 1) / 255 - s))
             for k in range(3) for v, s in enumerate(steps)]
    return reduce(Image.merge('RGB', [light] * 3).point(table), count)


def water(*colors):
    """Waves across the street with foam on their crests."""
    return tones(small(seamless(even(load('water', (60, 190, 380, 510)))), (64, 64), 1.3, 1.3), colors)


def planks():
    """Six scaffold boards across the deck, cut from two boards of the picture. They repeat along the deck."""
    out = Image.new('RGB', (64, 64), (104, 72, 48))
    for i in range(6):
        y0, y1 = round(i * 64 / 6), round((i + 1) * 64 / 6)
        top, bottom = ((30, 126), (376, 474))[i % 2]
        board = small(load('planks', (12, top, 496, bottom)), (64, y1 - y0 - 1), 1.3, 1.1)
        out.paste(ImageEnhance.Brightness(board).enhance((.98, .9, 1, .92, .96, .88)[i]), (0, y0))
    return reduce(out)


def star_coin():
    """The landing coin of the Cloud Hop. The game cuts it out with a round mesh, so the corners never show."""
    coin = load('star-coin')
    box = coin.convert('L').point(lambda v: 255 if v > 40 else 0).getbbox()
    coin = ImageEnhance.Brightness(ImageEnhance.Color(coin.crop(box)).enhance(1.15)).enhance(1.35)
    return reduce(small(coin, (64, 64), 1.6, 1.1))


def pipe():
    """A round painted tube, lit from above. Neutral, because the game multiplies it by the paint color."""
    out = Image.new('RGB', (8, 16))
    for y in range(16):
        value = (214, 240, 255, 255, 248, 236, 226, 214, 202, 190, 178, 166, 152, 140, 132, 146)[y]
        for x in range(8):
            out.putpixel((x, y), (max(0, min(255, value + (BAYER[y % 4][x % 4] - 8) // 8 * 8)),) * 3)
    return out


def cloud_ramp():
    """The Cloud Hop ramp, 128 x 128 over the whole deck: a painted sky with two shaded clouds, seen from the bottom edge."""
    def step(ramp, t, x, y):
        at = max(0, min(1, t)) * (len(ramp) - 1) + (BAYER[y % 4][x % 4] + .5) / 16 - .5
        return ramp[max(0, min(len(ramp) - 1, round(at)))]

    def rgb(*colors):
        return [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in colors]

    sky = rgb('b0f0f8', '88dcf8', '60c0f8', '40a0f0', '2880e0', '2068c8')
    cloud = rgb('ffffff', 'f8f8ff', 'e0e4fc', 'b8c0f0', '9098d8')
    out = Image.new('RGB', (128, 128))
    # Puffs of one cloud: across, up, radius. A cloud is drawn twice as long as wide, against the low view.
    puffs = [(-2.9, .75, .75), (-1.75, 1.15, 1.25), (0, 1.75, 1.8), (1.85, 1.2, 1.3), (3, .75, .75)]
    for y in range(128):
        for x in range(128):
            color = step(sky, y / 127, x, y)
            for cx, base, size in ((64, 47, 7), (64, 116, 11.5), (17, 92, 5), (112, 84, 5)):
                a, b = (x - cx) / size, (base - y) / (size * 1.75)
                hits = [(b - py + r * .2, a - px, b - py, r) for px, py, r in puffs if (a - px) ** 2 + (b - py) ** 2 < r * r]
                if b >= 0 and hits:
                    _, dx, dy, r = max(hits, key=lambda h: h[3] - (h[1] ** 2 + h[2] ** 2) ** .5)
                    # Lit from the top left, shaded along the flat bottom.
                    shade = .42 + .4 * (dx * .5 - dy * .8) / r + max(0, .55 - b) * .7
                    color = step(cloud, shade, x, y)
            out.putpixel((x, y), color)
    return out


def shutter():
    """One slatted roller door, 64 x 64, neutral like the walls. It repeats sideways, so its posts join up."""
    out = Image.new('RGB', (64, 64))
    for y in range(64):
        for x in range(64):
            if x < 4 or x > 59:
                value = (206, 236, 250, 150)[x] if x < 4 else (140, 244, 226, 206)[x - 60]
            elif y < 9:  # the box it rolls into
                value = (252, 240, 228, 218, 210, 202, 192, 168, 118)[y]
            elif y > 57:  # the bottom bar
                value = (140, 246, 224, 206, 184, 130)[y - 58]
                if y in (60, 61) and 27 <= x <= 36:
                    value = 110 if y == 60 else 250  # handle
            else:
                value = (238, 220, 206, 192, 176, 128)[(y - 9) % 6]
                if x in (4, 5):
                    value -= 34  # shade of the post
            value = round((value + 8 - y * .4) / 10 + (BAYER[y % 4][x % 4] + .5) / 16 - .5) * 10
            out.putpixel((x, y), (max(0, min(255, value)),) * 3)
    return out


def hexes(*colors):
    return [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in colors]


def step(ramp, t, x, y):
    """A color of the ramp for t from 0 to 1, dithered between neighbours."""
    at = max(0, min(1, t)) * (len(ramp) - 1) + (BAYER[y % 4][x % 4] + .5) / 16 - .5
    return ramp[max(0, min(len(ramp) - 1, round(at)))]


def times(color, k):
    """Darker below 1, toward white above it."""
    return tuple(int(v * k if k <= 1 else v + (255 - v) * (k - 1)) for v in color)


def road_panels():
    """The eight ramp and alley panels, 128 x 256 each: bevelled arrows on shaded deck plates.

    The stored copy gives the arrow shapes, the checked rails and each panel's color. Column order is fixed
    (roadPanels in src/city.ts).
    """
    old = Image.open(BASE / 'road-panels.png').convert('RGB')
    out = old.copy()
    cream, dash = hexes('fffdeb', 'fff3cb')
    for column in range(8):
        left, alley, pizza_ = column * 128, column == 7, column == 2
        source = old.crop((left, 0, left + 128, 256)).load()
        shapes = hexes('5ce2bc', '229998') if alley else [cream, dash]
        face = hexes('58e8c8', '38c0b0', '289898') if alley else hexes('fffff0', 'fff4d0', 'ffe8b0')
        light, low, depth = hexes('c0ffe8', '187078', '105060') if alley else hexes('ffffff', 'e0a050', 'a85828')
        inside = lambda x, y: (18 <= x < 110 and 0 <= y < 256 and source[x, y] in shapes and not (pizza_ and y >= 136))
        for y in range(256):
            row = [source[18, k] for k in range(max(10, min(245, y)) - 2, max(10, min(245, y)) + 3)]
            base = max(row, key=sum)
            rail = y < 8 or y > 247
            for x in range(128):
                here = source[x, y]
                if not 16 <= x < 112:
                    if x < 3 or x > 124:  # the painted edge
                        color = times(here, (1.45, 1, .8)[x if x < 3 else x - 125])
                    else:  # checks, each lit along its top
                        above, below = source[x, max(0, y - 1)], source[x, min(255, y + 1)]
                        color = times(here, 1.22 if above != here else .8 if below != here else 1)
                elif rail and not alley:
                    color = times(here, (1.5, 1.2, 1, 1, 1, .9, .8, .6)[y if y < 8 else y - 248])
                elif inside(x, y):
                    if not all(inside(x - i, y) and inside(x, y - i) for i in ((1,) if alley else (1, 2))):
                        color = light
                    elif not all(inside(x + i, y) and inside(x, y + i) for i in (1, 2, 3)):
                        color = low
                    else:
                        color = step(face, y % 128 / 128 if alley else y / 220, x, y)
                elif any(inside(x, y - i) for i in range(1, 6)):  # the thickness of the arrow
                    color = depth
                elif any(inside(x - i // 2, y - i) for i in range(6, 11)):  # its shadow
                    color = times(base, .6)
                else:
                    # Deck plates, two across: lit upper left edges, dark seams, a bolt in each corner.
                    px, py = (x - 16) % 48, y % 64
                    k = 1.05 - .16 * py / 64 + ((BAYER[y % 4][x % 4] + .5) / 16 - .5) * .07
                    k = round(k * 24) / 24
                    if py == 63 or px == 47:
                        k = .66
                    elif py < 2 or px < 1:
                        k = 1.24
                    elif py > 60 or px > 45:
                        k = .84
                    elif px in (4, 5, 42, 43) and py in (5, 6, 57, 58):
                        k = 1.5 if px in (4, 42) and py in (5, 57) else .7
                    color = times(base, k)
                out.putpixel((left + x, y), color)
    slice_ = fit(pizza(), 80, 96)
    shadow = Image.new('RGBA', slice_.size, (96, 40, 16, 255))
    out.paste(shadow, (256 + 28, 146), slice_)
    out.paste(slice_, (256 + 24, 140), slice_)
    return out.point(lambda v: v >> 3 << 3)


# --- ramps, crates and barrels -----------------------------------------------------------------------------------

def ramp_side():
    """The side of a ramp, 64 x 64 for 3 x 3 m: a bright rail, a hazard stripe and framed panels under it.

    Neutral, because the game multiplies it by the ramp's color. It hangs from the deck, so the top is always whole.
    Stored turned a quarter clockwise: a strip's texture runs up the wall along u (src/world.ts).
    """
    out = Image.new('RGB', (64, 64))
    for y in range(64):
        for x in range(64):
            px, py = x % 32, y - 14
            if y < 3:
                value = (255, 244, 190)[y]
            elif y < 12:
                value = (255 if (x + y) % 16 < 8 else 92) - (y - 3) * 4
            elif y < 14:
                value = (130, 84)[y - 12]
            else:
                value = 212 - py * 1.1
                if px in (0, 31):
                    value = 110 if px else 236
                elif px in (4, 27) or py == 3:
                    value -= 46 if px == 4 or py == 3 else -26
                elif 4 < px < 27 and py > 3:
                    value -= 22 - 12 * (px + py) / 75
                if px in (1, 2, 29, 30) and py % 16 in (6, 7):
                    value = 250 if py % 16 == 6 else 120
            value = round(value / 10 + (BAYER[y % 4][x % 4] + .5) / 16 - .5) * 10
            out.putpixel((x, y), (max(0, min(255, value)),) * 3)
    return out.transpose(Image.ROTATE_270)


PROP_CHIPS = ('553747', 'ff6936', 'fff4db', 'ffce49', 'f5812e', 'dc3344')  # cone and beacon, in art/city/props.py


def street_props():
    """The atlas of the street props, 128 x 128, for art/city/props.py: crate, barrel side, barrel lid, color chips."""
    out = Image.new('RGB', (128, 128))
    # Cut just inside the crate's rounded corners.
    crate = ImageEnhance.Brightness(small(load('crate', (22, 20, 490, 490)), (64, 64), 1.6, 1.05)).enhance(1.12)
    out.paste(reduce(crate, 24), (0, 0))
    blue, gold, cream = hexes('b0d8ff', '68a0f0', '3870d8', '2850a8', '203878'), \
        hexes('fff0a0', 'ffc040', 'f89020', 'd06818', '984818'), hexes('ffffff', 'fff4c8', 'f0d090', 'c89860', '906848')
    # Plain bands of color: stretched over a wide drum, dither looks woven.
    band_of = lambda ramp, t: ramp[round(max(0, min(1, t)) * 4)]
    navy = hexes('90b0e0', '405898', '283870', '202858', '181c40')
    for y in range(64):
        up = (63.5 - y) / 64 * 1.65  # metres
        hoop = next((up - h for h in (0, .45, 1.12, 1.53) if 0 <= up - h < .115), None)
        band = blue if up < .55 or up > 1.12 else cream if .94 < up < 1.06 else gold
        for x in range(64):
            # x runs round the drum. The player sees x = 48 straight on, and the light comes from the upper left.
            turn = math.cos((x - 40) / 64 * math.tau)
            t = .56 - .44 * turn
            if hoop is not None:
                color = band_of(navy, t + .1 if hoop < .08 else t - .3)
            else:
                shade = .16 if any(0 < h - up < .05 for h in (.45, 1.12, 1.53)) else 0
                color = band_of(band, t + shade)
            if 38 <= x < 40 and hoop is None:
                color = band[0]  # one crisp highlight
            out.putpixel((64 + x, y), color)
    for y in range(32):
        for x in range(32):
            r = math.hypot(x - 15.5, y - 15.5)
            slope = (x + y - 31) / 40
            t = .3 + slope if r < 11 else .3 - slope * 1.5 if r < 13 else .1 + slope * .6
            if math.hypot(x - 21, y - 10) < 3:
                t = .9 if math.hypot(x - 21, y - 10) < 2 else 0
            out.putpixel((x, 64 + y), step(blue, t, x, y))
    for i, chip in enumerate(hexes(*PROP_CHIPS)):
        for y in range(16):
            for x in range(16):
                out.putpixel((32 + i * 16 + x, 64 + y), times(chip, round((1.18 - y * .028) * 20 + (BAYER[y % 4][x % 4] - 8) / 16) / 20))
    return out.point(lambda v: v >> 3 << 3)


# --- the beach ---------------------------------------------------------------------------------------------------

def rippled(*colors):
    return tones(small(seamless(even(load('sand'))), (64, 64), 1.1, 1), colors)


DRIFT_SAND = ('c89858', 'e8c080', 'f8dca0', 'fff0c8')


def ragged(x, width, *waves):
    """A wavy line that repeats after `width` pixels: 0 to 1."""
    return .5 + sum(k * math.sin(math.tau * n * x / width + p) for n, k, p in waves)


def sand_fringe():
    """The edge of a sand patch, 64 x 32: whole sand along the bottom, breaking up over the road toward the top."""
    sand = rippled(*DRIFT_SAND).crop((0, 32, 64, 64)).convert('RGBA')
    for x in range(64):
        reach = 6 + 18 * ragged(x, 64, (1, .16, 0), (3, .18, 1), (7, .12, 2))
        for y in range(32):
            up = 31 - y
            solid = (reach - up) / 7 + .55
            on = solid > (BAYER[y % 4][x % 4] + .5) / 16
            color = times(sand.getpixel((x, y))[:3], .82 if reach - up < 3 else 1)
            sand.putpixel((x, y), (*(v >> 3 << 3 for v in color), 255 if on else 0))
    return sand


def shore_foam():
    """The foam where the sea meets the sand, 64 x 32: the sea is along the bottom, lace and a wet edge at the top."""
    out = Image.new('RGBA', (64, 32))
    white, pale, wet = hexes('f8fff8', 'b8f0e8', 'c8a870')
    for x in range(64):
        reach = 9 + 15 * ragged(x, 64, (1, .2, .4), (2, .16, 2), (5, .08, 1))
        back = 5 + 6 * ragged(x, 64, (2, .3, 1), (4, .2, 0))
        for y in range(32):
            up = 31 - y
            dots = (BAYER[y % 4][x % 4] + .5) / 16
            if up < reach:
                hole = up < reach - 4 and math.sin(x * .9 + up * .5) * math.cos(up * .8 - x * .35) > .45
                color = pale if hole or (reach - 5 < up < reach - 3.5) else white
                on = up > back or dots < up / back
            else:
                color, on = wet, dots < (reach + 5 - up) / 5 * .8
            out.putpixel((x, y), (*color, 255 if on else 0))
    return out


# --- coins, stars and bursts -------------------------------------------------------------------------------------

GOLD_RAMP = hexes('fffff0', 'fff0a0', 'ffd850', 'f8b028', 'd88018', 'a05010')


def tip_coin(frame):
    """The tip coin turning: face, half turned, edge on. Rim lit from the top left, a raised bar in the middle."""
    out = Image.new('RGBA', (32, 32))
    half = (11.6, 7.6, 3.4)[frame]
    for y in range(32):
        for x in range(32):
            a, b = (x - 15.5) / half, (y - 15.5) / 11.6
            r = math.hypot(a, b)
            if r > 1.02:
                continue
            slope = (a + b) / 2  # -1 toward the light, 1 away from it
            if r > .92:
                color = hexes('7a4010')[0]
            elif frame == 2:
                color = step(GOLD_RAMP, .45 + a * .5 + b * .2, x, y)
            elif r > .7:
                color = step(GOLD_RAMP, .38 + slope * .8, x, y)
            elif r > .62:
                color = step(GOLD_RAMP, .55 - slope * .8, x, y)
            else:
                color = step(GOLD_RAMP, .34 + slope * .3, x, y)
                if abs(a) < .2 and abs(b) < .42:  # the bar
                    color = GOLD_RAMP[0] if a < -.08 or b < -.34 else GOLD_RAMP[4] if a > .1 or b > .34 else GOLD_RAMP[1]
            out.putpixel((x, y), (*color, 255))
    return out


def faceted(points, inner, outer, size, ramp, core=0., fade=.25):
    """A star of folded paper: each point has a lit half and a shaded half. Radii are shares of half the size.

    `fade` runs the ramp outward, toward the tips.
    """
    out = Image.new('RGBA', (size, size))
    middle = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            dx, dy = (x - middle) / (size / 2), (y - middle) / (size / 2)
            r = math.hypot(dx, dy)
            at = math.atan2(dx, -dy) / math.tau * points % 1
            fold = at if at < .5 else 1 - at  # 0 on a tip, .5 in a notch
            span = math.pi / points
            # The straight edge from the tip (outer, 0) to the notch (inner, span).
            angle = fold * 2 * span
            edge = outer * inner * math.sin(span) / (outer * math.sin(angle) + inner * math.sin(span - angle))
            if r > edge:
                continue
            tip = math.atan2(dx, -dy) - ((at if at < .5 else at - 1) / points * math.tau)
            normal = tip + (math.pi / 2 if at < .5 else -math.pi / 2)
            light = -math.sin(normal) * .6 + math.cos(normal) * .8  # from the top left
            t = .45 - .3 * light + fade * (r / outer - .5)
            if r < core:
                t = 0
            out.putpixel((x, y), (*step(ramp, t, x, y), 255))
    return out


def burst(frame):
    """The impact star, growing over three frames: white core, yellow, orange points."""
    reach = (.5, .74, .96)[frame]
    return faceted(8, reach * .46, reach, 32, hexes('ffffff', 'fff8b0', 'ffd840', 'ff9828', 'f05820'), core=reach * .3, fade=1)


def glint():
    return faceted(4, .24, .94, 32, hexes('ffffff', 'fff8c0', 'ffe050', 'f8b028'), core=.12)


# --- effects atlas -----------------------------------------------------------------------------------------------
# 8 x 8 cells of 32 px, addressed row by row (src/effects.ts). art/effects/build_effects.py draws every other cell
# into sources/base/effects.png; this script fills flame (0-5), smoke (8-13), dust (14-16),
# impact stars (17-19), the slice (21), the glint (23) and the coin (29-31), and adds a seventh row with the blue
# Super Turbo flame (48-53). Cells 56-61 are the player's own turbo flame, the same orange frames as 0-5; src/flames.ts
# recolors them at runtime. The shared orange cells 0-5 stay as they are. Cells 62-63 are left empty.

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


def blue(cell):
    """The same fire burning blue: red and blue trade places and the middle is lifted, so the core stays white-hot."""
    r, g, b, a = cell.split()
    return Image.merge('RGBA', (b, g.point(lambda v: min(255, int(v * .8 + 34))), r, a))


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
    base = Image.open(BASE / 'effects.png').convert('RGBA')
    atlas_ = Image.new('RGBA', (256, 256))
    atlas_.paste(base, (0, 0))

    def put(index, picture):
        atlas_.paste(picture, (index % 8 * 32, index // 8 * 32))

    put(21, fit(pizza(), 32, 32))
    put(23, glint())
    for k in range(3):
        put(17 + k, burst(k))
        put(29 + k, tip_coin(k))
    fire = bright_part('fire', 40)
    for k in range(6):
        put(k, flame(fire, k))
        put(56 + k, flame(fire, k))  # the player's flame, recolored at runtime
        put(48 + k, blue(flame(fire, k)))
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
        'slice': shop_sign,
        'slice-trail-deck': ramp_deck,
        'jacket-slice': jacket_slice,  # for art/courier/build_courier.py
        'helmet': helmet,  # the same
        'slice-trail-slice': lambda: fit(pizza(), 48, 48),
        'ribs': ribs,
        'shutter': shutter,
        'cloud': lambda: tones(small(seamless(load('cloud', (120, 90, 440, 410))), (64, 64), 1, 1),
                               ('b0b8e8', 'd0d8f8', 'e8ecff', 'f8f8ff', 'ffffff')),
        'flood-water': lambda: water('186878', '208898', '38a8b0', '78d0d0', 'f8fff8'),
        'canal-water': lambda: water('186090', '2878a8', '3890c0', '58b0d8', 'e8f8f8'),
        'planks': planks,
        'star-coin': star_coin,
        'pipe': pipe,
        'cloud-ramp': cloud_ramp,
        'road-panels': road_panels,
        'ramp-side': ramp_side,
        'street-props': street_props,  # for art/city/props.py
        # Nearly neutral: the game gives it the sand color, or white in snow.
        'sand': lambda: rippled('d0c0b0', 'ece0d0', 'fcf0e4', 'fffcf8'),
        'sand-drift': lambda: rippled(*DRIFT_SAND),
        'sand-fringe': sand_fringe,
        'shore-foam': shore_foam,
        'slice-trail-counter': slice_counter,
        'slice-trail-sunburst': lambda: faceted(12, .74, .98, 64, GOLD_RAMP[:5]),
        'slice-trail-star': lambda: faceted(5, .46, .98, 32, GOLD_RAMP[:5]),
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
        # These are read by a Blender builder, not by the game.
        builder = {'jacket-slice': 'courier', 'helmet': 'courier', 'street-props': 'city'}.get(name)
        folder = HERE.parent / builder if builder and args.out == ASSETS else args.out
        table[name]().save(folder / f'{name}.png')
        print(name)


if __name__ == '__main__':
    main()
