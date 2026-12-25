"""Paints the four pizza box designs (melon, gift, cheese, dice) and writes src/box-art.ts.

    python art/ps1-look/boxes.py [preview.png]

Drawn in code with Pillow, copied from the mockup in art/rider-concepts/outfits/scoots.py. Each box has a 64 x 48 top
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


BOXES = dict(melon=bx_melon, gift=bx_gift, cheese=bx_cheese, dice=bx_dice)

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
