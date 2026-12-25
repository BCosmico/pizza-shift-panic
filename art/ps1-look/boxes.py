"""Paints the pizza box designs and writes src/box-art.ts.

    python art/ps1-look/boxes.py [preview.png]

Drawn in code with Pillow, copied from the mockup in art/rider-concepts/outfits/scoots.py (bx_*). Each box has a 64 x 48 top
and a 64 x 24 side, one picture for all four sides. src/pizza-boxes.ts places them on the cuboid and adds the gift's bow.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'


def R(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def art(fn_top, fn_side):
    t = Image.new('RGB', (64, 48))
    s = Image.new('RGB', (64, 24))
    fn_top(ImageDraw.Draw(t))
    fn_side(ImageDraw.Draw(s))
    return t, s


def bx_melon():
    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#1f8a3a'))
        d.rectangle((4, 4, 59, 43), fill=R('#f0f8d8'))
        d.rectangle((7, 7, 56, 40), fill=R('#ff4a5e'))
        for x, y in ((15, 14), (30, 12), (46, 15), (22, 24), (38, 25), (14, 33), (30, 35), (48, 33)):
            d.ellipse((x - 1, y - 2, x + 1, y + 2), fill=R('#2a1a1e'))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#58c04a'))
        for x in range(2, 64, 10):
            d.line([(x, 0), (x + 3, 6), (x, 12), (x + 3, 18), (x, 23)], fill=R('#1f7a34'), width=4)
    return art(t, s)


def bx_gift():
    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#d8243a'))
        for x in range(4, 64, 10):
            for y in range(4, 48, 10):
                d.rectangle((x, y, x + 1, y + 1), fill=(255, 255, 255))
        d.rectangle((28, 0, 35, 47), fill=R('#ffd23a'))
        d.rectangle((0, 20, 63, 27), fill=R('#ffd23a'))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#d8243a'))
        d.rectangle((28, 0, 35, 23), fill=R('#ffd23a'))
    return art(t, s)


def bx_cheese():
    def h(d, ps):
        for x, y, r in ps:
            d.ellipse((x - r, y - r, x + r, y + r), fill=R('#d8921a'))
            d.ellipse((x - r + 1, y - r + 2, x + r, y + r), fill=R('#f0ae28'))

    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#ffd84a'))
        h(d, ((12, 12, 6), (34, 20, 8), (54, 10, 5), (18, 36, 7), (50, 36, 7)))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#ffce38'))
        h(d, ((10, 10, 5), (30, 15, 6), (50, 9, 5)))
    return art(t, s)


def bx_dice():
    def dots(d, ps):
        for x, y in ps:
            d.ellipse((x - 4, y - 4, x + 4, y + 4), fill=R('#1c1a26'))

    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#fffaf0'))
        dots(d, ((13, 10), (50, 10), (32, 24), (13, 38), (50, 38)))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#f0e8d8'))
        dots(d, ((12, 12), (32, 12), (52, 12)))
    return art(t, s)


def bx_check():
    def pattern(d, h):
        for x in range(0, 64, 8):
            for y in range(0, h, 8):
                d.rectangle((x, y, x + 7, y + 7), fill=R('#f8f4ea' if (x // 8 + y // 8) % 2 else '#1c1a26'))
    return art(lambda d: pattern(d, 48), lambda d: pattern(d, 24))


def bx_bug():
    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#e8281e'))
        d.rectangle((30, 0, 33, 47), fill=R('#1c1620'))
        d.rectangle((0, 0, 63, 7), fill=R('#1c1620'))
        for x, y in ((14, 18), (49, 18), (20, 35), (43, 35), (6, 42), (57, 42)):
            d.ellipse((x - 5, y - 5, x + 5, y + 5), fill=R('#1c1620'))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#e8281e'))
        d.rectangle((0, 17, 63, 23), fill=R('#1c1620'))
        for x in (12, 32, 52):
            d.ellipse((x - 4, 4, x + 4, 12), fill=R('#1c1620'))
    return art(t, s)


def bx_chest():
    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#8a4e24'))
        for y in range(0, 48, 8):
            d.line((0, y, 63, y), fill=R('#5a2e14'))
        for x in (6, 52):
            d.rectangle((x, 0, x + 5, 47), fill=R('#ffc62e'))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#7a4420'))
        d.rectangle((0, 8, 63, 11), fill=R('#ffc62e'))
        for x in (6, 52):
            d.rectangle((x, 0, x + 5, 23), fill=R('#ffc62e'))
        d.rectangle((27, 5, 36, 16), fill=R('#ffe27a'), outline=R('#5a2e14'))
        d.rectangle((31, 9, 32, 13), fill=R('#2a1408'))
    return art(t, s)


def bx_boom():
    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#2c2a3c'))
        for i, c in enumerate(('#ff4a6a', '#ffd23a', '#46e080', '#46c8f0', '#c86aff', '#ffffff')):
            d.rectangle((10 + i * 8, 18, 14 + i * 8, 28), fill=R(c))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#c0c8d8'))
        for x in (3, 42):
            d.ellipse((x, 2, x + 18, 21), fill=R('#1c1a26'))
            d.ellipse((x + 4, 6, x + 14, 17), fill=R('#5a5870'))
            d.ellipse((x + 7, 9, x + 11, 14), fill=R('#ff4a6a'))
        d.rectangle((24, 4, 39, 11), fill=R('#17324a'))
        for i, h in enumerate((3, 5, 2, 4)):
            d.rectangle((26 + i * 3, 10 - h, 27 + i * 3, 10), fill=R('#46e080'))
    return art(t, s)


def bx_gold():
    def t(d):
        d.rectangle((0, 0, 63, 47), fill=R('#ffc62e'))
        d.rectangle((3, 3, 60, 44), outline=R('#fff3a0'), width=2)
        d.polygon([(8, 44), (26, 3), (36, 3), (18, 44)], fill=R('#fff3a0'))
        d.rectangle((3, 44, 60, 47), fill=R('#c8821a'))

    def s(d):
        d.rectangle((0, 0, 63, 23), fill=R('#f0a81e'))
        d.rectangle((0, 0, 63, 2), fill=R('#fff3a0'))
        d.rectangle((0, 20, 63, 23), fill=R('#b87014'))
        d.rectangle((24, 7, 39, 16), fill=R('#ffdf60'), outline=R('#b87014'))
    return art(t, s)


BOXES = dict(melon=bx_melon, gift=bx_gift, cheese=bx_cheese, dice=bx_dice, check=bx_check, ladybug=bx_bug,
             chest=bx_chest, boombox=bx_boom, goldbar=bx_gold)

if __name__ == '__main__':
    pictures = {name: paint() for name, paint in BOXES.items()}
    text = '// Made by art/ps1-look/boxes.py. Do not edit by hand.\n' \
           '/** Pizza box pictures: a 64 x 48 top and a 64 x 24 side, one character per pixel (see src/pizza-boxes.ts). */\n' \
           'export const boxArt: Record<string, { colors: Record<string, string>; top: string[]; side: string[] }> = {\n'
    for name, (top, side) in pictures.items():
        colors = {}

        def rows(picture):
            out = []
            for y in range(picture.height):
                row = ''
                for x in range(picture.width):
                    r, g, b = picture.getpixel((x, y))
                    hexed = f'#{r:02x}{g:02x}{b:02x}'
                    if hexed not in colors:
                        colors[hexed] = KEYS[len(colors)]
                    row += colors[hexed]
                out.append(row)
            return out
        top_rows, side_rows = rows(top), rows(side)
        text += f'  {name}: {{\n    colors: {{\n'
        entries = [f"{key}: '{color}'" for color, key in colors.items()]
        text += ''.join(f"      {', '.join(entries[i:i + 8])},\n" for i in range(0, len(entries), 8))
        text += '    },\n    top: [\n' + ''.join(f"      '{row}',\n" for row in top_rows)
        text += '    ],\n    side: [\n' + ''.join(f"      '{row}',\n" for row in side_rows) + '    ],\n  },\n'
    text += '};\n'
    (ROOT / 'src/box-art.ts').write_text(text, encoding='utf8', newline='\n')
    if len(sys.argv) > 1:
        sheet = Image.new('RGB', (4 * 72 + 8, 48 + 24 + 16), (0xcf, 0x68, 0x41))
        for i, (top, side) in enumerate(pictures.values()):
            sheet.paste(top, (8 + i * 72, 8))
            sheet.paste(side, (8 + i * 72, 8 + 48 + 8))
        sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(sys.argv[1])
    print('ok')
