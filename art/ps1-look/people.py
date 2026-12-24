"""Paint the people: the three pedestrians' atlases and the courier's face and clothes.

    python art/ps1-look/people.py [--out DIR]

Needs only Pillow. Without --out it writes the pictures beside the Blender builders that use them (art/pedestrians and
art/courier). Run those builders afterwards. Art rules: plans/PS1_ART_PLAN.md. Faces are simple on purpose: white eyes
with a black pupil, no iris, no outline, and a short neutral mouth.
"""
import argparse
from pathlib import Path

from PIL import Image

ART = Path(__file__).resolve().parents[1]
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]  # ordered dither, repeats every 4 pixels
WHITE = (248, 248, 240)

PEOPLE = {
    'market-shopper': dict(skin='d8966a', hair='6e3a22', coat='d8606a', accent='fff0c8', pants='5a3a6c', shoe='f0f0e8',
                           accessory='e8c878', lip='b8404c', blush='e87858', kind='denim'),
    'commuter': dict(skin='a4683f', hair='30221e', coat='2f9088', accent='f4f0dc', pants='b89868', shoe='584038',
                     accessory='e07830', lip='8a3c30', blush='b86040', kind='zip'),
    'record-shop-regular': dict(skin='eaae84', hair='8a4428', coat='e0a030', accent='f8f0d8', pants='3c5a90',
                                shoe='e04838', accessory='c83838', lip='c05850', blush='f08868', kind='varsity'),
}


def rgb(color):
    return tuple(int(color[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def shade(c, f):
    """Darker below 1, toward white above it."""
    return tuple(max(0, min(255, round(v * f if f <= 1 else v + (255 - v) * (f - 1)))) for v in c)


class Art:
    def __init__(self, w, h, mode='RGB'):
        self.image = Image.new(mode, (w, h))
        self.w, self.h = w, h

    def px(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            c = tuple(v >> 3 << 3 for v in c)  # 15-bit color
            self.image.putpixel((int(x), int(y)), c if self.image.mode == 'RGB' else c + (255,))

    def rect(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.px(i, j, c)

    def tex(self, x, y, w, h, color):
        """color(u, v, dither) for each pixel, with u and v counted from the corner."""
        for j in range(h):
            for i in range(w):
                self.px(x + i, y + j, color(i, j, (BAYER[(y + j) % 4][(x + i) % 4] + .5) / 16))

    def ellipse(self, cx, cy, rx, ry, c, top=0):
        for j in range(max(int(cy - ry) - 1, 0), int(cy + ry) + 2):
            for i in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if j >= top and ((i + .5 - cx) / rx) ** 2 + ((j + .5 - cy) / ry) ** 2 <= 1:
                    self.px(i, j, c)


def cloth(art, x, y, w, h, c, kind):
    """One tile of a material. A quad on the model shows the whole tile."""
    def color(u, v, q):
        k = 1.0
        if kind == 'fold':
            k = 1.08 - .014 * v + (.5 - q) * .07
        elif kind == 'rib':
            k = .72 if u % 4 == 0 else 1.14 if u % 4 == 1 else .96
        elif kind == 'denim':
            k = (1.12 if (u + v) % 4 == 0 else .94 if (u + v) % 4 == 2 else 1.02) - .02 * v
            k = .62 if u == w - 1 else 1.3 if u == w - 3 and v % 2 else k
        elif kind == 'cuff':
            k = 1.22 if v < 2 else .68 if v == 2 else 1.35 if v == 4 and u % 3 else 1.02
        elif kind == 'stitch':
            k = .7 if v == h - 2 else 1.4 if v == h - 4 and u % 3 else 1.08 + (.5 - q) * .1
        elif kind == 'shoe':
            k = .55 if 4 < v < 8 and u % 5 == 0 else 1.25 if v < 2 else .8 if v > h - 3 else 1.0
        elif kind == 'sole':
            k = 1.2 if v < h // 2 else .7 if u % 3 == 0 else 1.0
        elif kind == 'hair':
            k = .82 if u % 5 == 0 else 1.1 if u % 5 == 2 else 1.0
        elif kind == 'shine':
            k = (.84 if u % 5 == 0 else 1.1 if u % 5 == 2 else 1.0) + .16 * (1 - v / h)
        elif kind == 'curl':  # small uneven curls, with no visible grid
            n = ((u * 7 + v * 13 + (u * v) % 5 * 3) % 11) / 11
            k = .72 + .5 * n if (u + v) % 2 else .85 + .25 * n
        elif kind == 'fade':  # short hair fading into the commuter's skin
            return mix(c, (150, 94, 62), max(0, min(1, (v / (h - 1) + (q - .5) * .35) * 1.05)))
        elif kind == 'knit':
            k = (.74 if u % 4 == 0 else 1.18 if u % 4 == 2 else 1.0) * (1 if v % 3 else .9)
        elif kind == 'skin':
            k = 1.05 - .16 * v / h + (.5 - q) * .015
        elif kind == 'bag':
            k = (.62 if v in (0, h - 1) or u in (0, w - 1) else 1.3 if v in (2, h - 3) and u % 3
                 else .7 if v == h // 2 else 1.25 if v == h // 2 + 1 else 1.0 + (.5 - q) * .1)
        return shade(c, k)
    art.tex(x, y, w, h, color)


def face(art, name, d):
    """96 x 48, over three facets. Pixels are about 1.7 times taller than wide on the head, so eyes are painted wide."""
    skin, hair, blush = rgb(d['skin']), rgb(d['hair']), rgb(d['blush'])

    def base(x, y, q):
        side = abs(x - 48) / 48
        # Lit in the middle, darker toward the ears and under the jaw.
        f = 1 + .14 * (1 - side) - .22 * max(0, side - .45) / .55 - .26 * max(0, y - 35) / 12
        c = shade(skin, round(f * 14 + q - .5) / 14)
        for cx in (22, 74):
            r = ((x - cx) / 11) ** 2 + ((y - 28) / 4.6) ** 2
            if r < 1 and (1 - r) * .7 > q:
                c = mix(c, blush, .4)
        return c
    art.tex(0, 0, 96, 48, base)
    for x in range(96):
        if name == 'market-shopper':  # a fringe swept from a side part
            depth = 3.5 + (abs(x - 36) * .26 if x > 36 else (36 - x) * .34)
        elif name == 'commuter':  # a crisp short hairline
            depth = 5 if 9 < x < 87 else 15
        else:
            depth = 7 if 5 < x < 91 else 15
        for y in range(int(depth)):
            strand = int(x + y * (1 if x > 36 else -1)) % 6
            art.px(x, y, shade(hair, .72 if y >= int(depth) - 1 and name != 'commuter'
                               else 1.12 if strand == 0 else .82 if strand == 3 else .97))
    for side, cx in ((-1, 33), (1, 63)):
        art.ellipse(cx, 18.6, 8.6, 4.8, WHITE, top=17)
        art.ellipse(cx - side, 18.6, 4, 3.6, (24, 18, 26), top=17)
        for k in range(16):
            art.rect(cx - 8 + k, 11, 1, 2, shade(hair, .85))
    art.rect(41, 33, 15, 1, shade(rgb(d['lip']), .72))
    art.rect(44, 35, 9, 1, shade(skin, .8))


def coat(art, d):
    """96 x 52 below the face, over the three front facets: collar, closure and pockets."""
    c, accent, kind = rgb(d['coat']), rgb(d['accent']), d['kind']
    dark, light = shade(c, .62), shade(c, 1.3)
    art.tex(0, 48, 96, 52, lambda u, v, q: shade(c, 1.12 - .0065 * v - .16 * (abs(u - 47) / 47) ** 2 + (.5 - q) * .08))
    for r in range(14):  # the shirt in the open collar
        i = round(r * 1.5)
        art.rect(27 + i, 50 + r, 42 - 2 * i, 1, shade(accent, 1.0 - .012 * r))
        for k in range(4):
            art.px(23 + i + k, 50 + r, light if k == 1 else shade(c, 1.12))
            art.px(72 - i - k, 50 + r, light if k == 1 else shade(c, 1.12))
        art.px(27 + i, 50 + r, dark)
        art.px(68 - i, 50 + r, dark)
    if kind == 'denim':
        art.rect(47, 63, 2, 31, dark)
        for y in range(65, 93, 7):
            art.rect(49, y, 3, 2, (248, 216, 96))
            art.px(51, y + 1, (168, 112, 32))
        for x in (14, 64):
            for y in (68, 73, 86):
                art.rect(x, y, 18, 1, dark)
            art.rect(x, 69, 18, 4, shade(c, 1.14))
            art.rect(x + 8, 71, 2, 1, (248, 216, 96))
            art.rect(x, 74, 1, 12, dark)
            art.rect(x + 17, 74, 1, 12, dark)
            for k in range(x + 2, x + 16, 3):
                art.px(k, 84, (255, 216, 150))
                art.px(k, 70, (255, 216, 150))
    elif kind == 'zip':
        for y in range(62, 94):
            art.rect(46, y, 4, 1, dark)
            art.rect(47, y, 2, 1, (216, 216, 208) if y % 2 else (120, 120, 128))
        art.rect(47, 65, 2, 4, (248, 200, 64))
        for r in range(12):  # a striped tie
            wide = 3 < r < 9
            art.rect(46 - wide, 51 + r, 4 + 2 * wide, 1, shade(rgb('d84838'), 1.15 if (r // 2) % 2 else .85))
        for x in (8, 50):
            art.rect(x, 70, 38, 3, shade(accent, .96))
            art.rect(x, 73, 38, 1, dark)
        for x in (14, 66):
            art.rect(x, 82, 15, 1, dark)
            art.rect(x, 83, 15, 1, light)
    else:
        art.rect(46, 62, 4, 32, shade(c, .86))
        for y in range(65, 93, 8):
            art.ellipse(48, y + 1, 2.4, 1.6, accent)
            art.px(48, y + 1, dark)
        art.ellipse(74, 72, 9, 6.5, (24, 20, 32))  # a record on the chest
        art.ellipse(74, 72, 3.2, 2.4, rgb('e04838'))
        art.px(74, 72, (250, 240, 220))
        for k in range(5):
            art.px(68 + k, 69 - k // 2, (110, 100, 130))
        for x in (12, 64):
            art.rect(x, 83, 17, 2, accent)
            art.rect(x, 85, 17, 1, dark)
    cloth(art, 0, 94, 96, 6, rgb(d['accessory']) if kind == 'varsity' else shade(c, .7), 'rib')


def pedestrian(name):
    """128 x 128. The 16 tiles at the bottom follow COLORS in art/pedestrians/build_pedestrians.py."""
    d = PEOPLE[name]
    c, pants, skin, hair, accessory = (rgb(d[k]) for k in ('coat', 'pants', 'skin', 'hair', 'accessory'))
    zipped, varsity, curly = d['kind'] == 'zip', d['kind'] == 'varsity', name == 'commuter'
    art = Art(128, 128)
    art.rect(0, 0, 128, 128, c)
    face(art, name, d)
    coat(art, d)
    tiles = [
        (rgb('f4e6c4') if varsity else c, 'fold'), (shade(c, .7), 'rib'), (shade(c, 1.12), 'stitch'),
        (pants, 'fold' if zipped else 'denim'), (shade(pants, 1.1), 'fold' if zipped else 'cuff'),
        (rgb('3a3440'), 'sole'), (rgb(d['shoe']), 'shoe'), (skin, 'skin'),
        (shade(skin, 1.18), 'skin'), (shade(skin, .7), 'skin'),
        (hair, 'curl' if curly else 'hair'), (shade(hair, 1.1), 'fade' if curly else 'shine'),
        (accessory, 'knit' if varsity else 'bag'), (shade(accessory, .72), 'rib'),
        (rgb(d['accent']), 'knit' if varsity else 'stitch'), (rgb(d['lip']), 'skin'),
    ]
    for i, (color, kind) in enumerate(tiles):
        cloth(art, 16 * (i % 8), 104 + 12 * (i // 8), 16, 12, color, kind)
    return art.image


# Left eye, nose on the right. The right eye is its mirror image.
EYE = ('...wwwww..', '.wwwwwwwww', 'wwwwwkkkkw', 'wwwwkkkkkk', 'wwwwkkkkkk', 'wwwwkkkkkk',
       'wwwwkkkkkk', 'wwwwkkkkkk', 'wwwwwkkkkw', '.wwwwwwwww', '...wwwww..')


def courier_face():
    """44 x 24, one facet. Tall white eyes close to the nose, with a big black pupil turned slightly inward."""
    skin, art = rgb('dfa47c'), Art(44, 24)

    def base(u, v, q):
        if ((min(abs(u - 5), abs(u - 38)) / 5) ** 2 + ((v - 15) / 2.6) ** 2) < 1 and q < .3:
            return mix(skin, rgb('f08a68'), .55)
        return shade(skin, 1.1 - .008 * v - .10 * (abs(u - 21.5) / 22) ** 2 + (.5 - q) * .02)
    art.tex(0, 0, 44, 24, base)
    for left, brow, rows in ((9, 9, EYE), (25, 26, [row[::-1] for row in EYE])):
        for y, row in enumerate(rows):
            for x, char in enumerate(row):
                if char != '.':
                    art.px(left + x, 2 + y, WHITE if char == 'w' else (20, 16, 24))
        art.rect(brow, 0, 9, 1, rgb('4a2c24'))
    art.rect(16, 19, 12, 1, rgb('8a4a3c'))
    return art.image


def courier_clothes():
    """128 x 32: the first 12 swatches of art/courier/build_courier.py. The helmet's four stay transparent."""
    art = Art(128, 32, 'RGBA')
    for i, (color, kind) in enumerate([
        ('ae5439', 'rib'), ('cf6841', 'fold'), ('e6864b', 'stitch'), ('ffbf79', 'rib'),
        ('25303c', 'sole'), ('3c5c84', 'denim'), ('607589', 'denim'), ('899499', 'cuff'),
        ('393035', 'sole'), ('a36a41', 'shoe'), ('d29a70', 'skin'), ('e8b088', 'skin'),
    ]):
        cloth(art, i % 8 * 16, i // 8 * 16, 16, 16, rgb(color), kind)
    return art.image


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', type=Path, default=ART, help='folder that gets pedestrians/ and courier/ (default: art)')
    out = parser.parse_args().out
    for path, image in [*((f'pedestrians/{name}.png', pedestrian(name)) for name in PEOPLE),
                        ('courier/face.png', courier_face()), ('courier/clothes.png', courier_clothes())]:
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        image.save(out / path)
        print(path)


if __name__ == '__main__':
    main()
