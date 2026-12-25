"""Paints the three jacket prints a courier earns (flame, bolt, crown) and writes src/jacket-prints.ts.

    python art/ps1-look/jackets.py [preview.png]

Drawn in code with Pillow, so there is no source picture. Each print is 47 x 41, which fits the area of the stock
pizza slice (SLICE_BOX) around its center, and is stored as seen from behind the rider. Light comes from the upper left, as on the stock helmet.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
W, H = 47, 41
S = 8  # shapes are drawn this much larger, then reduced to hard-edged pixels
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def rgb(*colors):
    return [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in colors]


def mix(ramp, t, x, y):
    """A step of the ramp for t from 0 (first color) to 1 (last), dithered between neighbours."""
    at = max(0, min(1, t)) * (len(ramp) - 1) + (BAYER[y % 4][x % 4] + .5) / 16 - .5
    return ramp[max(0, min(len(ramp) - 1, round(at)))]


class Shape:
    """A hard-edged silhouette: `draw(d, k)` gets an ImageDraw and a function that scales coordinates."""

    def __init__(self, draw):
        big = Image.new('L', (W * S, H * S))
        draw(ImageDraw.Draw(big), lambda points: [(x * S, y * S) for x, y in points])
        self.small = big.resize((W, H), Image.BOX)

    def __call__(self, x, y):
        return 0 <= x < W and 0 <= y < H and self.small.getpixel((x, y)) > 127

    def edge(self, x, y):
        """1 on a lit edge, -1 on a shaded edge, 0 inside."""
        if not self(x - 1, y) or not self(x, y - 1):
            return 1
        return -1 if not self(x + 1, y) or not self(x, y + 1) else 0

    def outline(self, out, color):
        for y in range(H):
            for x in range(W):
                if not self(x, y) and any(self(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                    out.putpixel((x, y), (*color, 255))


def ball(out, cx, cy, radius, ramp, outline=None):
    """A shaded ball, or a dome seen from above. The ramp runs from light to dark."""
    for y in range(H):
        for x in range(W):
            dx, dy = (x + .5 - cx) / radius, (y + .5 - cy) / radius
            r = math.hypot(dx, dy)
            if r <= 1:
                t = math.hypot(dx + .38, dy + .42) / 1.45
                out.putpixel((x, y), (*mix(ramp, t, x, y), 255))
            elif outline and r <= 1 + 1.25 / radius:
                out.putpixel((x, y), (*outline, 255))


def flame():
    """A hot pizza with flames around it."""
    out = Image.new('RGBA', (W, H))
    # Tongues around the pie, tallest in the middle.
    tips = [(3, 12), (9.5, 5), (16.5, 8), (24.5, 0), (31.5, 7), (38, 4), (44, 12)]
    points = [(5, 30)]
    for i, (x, y) in enumerate(tips):
        points += [(x - 1.6, y + 8), (x, y)]
        after = tips[i + 1] if i + 1 < len(tips) else (45, 26)
        points += [(x + 2.4, y + 7), ((x + after[0]) / 2 + .8, max(y, after[1]) + 9)] if i + 1 < len(tips) else [(x + 1.5, y + 12)]
    points += [(42, 30), (34, 39), (13, 39)]
    fire = Shape(lambda d, k: d.polygon(k(points), fill=255))
    heat = rgb('fff3a0', 'ffd21f', 'ff9c18', 'ff6a14', 'e8331f', 'c01c18')
    fire.outline(out, rgb('5a1014')[0])
    cx, cy = 23.5, 25.5
    for y in range(H):
        for x in range(W):
            if fire(x, y):
                # Hottest next to the pie, red at the tips and edges.
                away = (math.hypot(x + .5 - cx, y + .5 - cy) - 13.5) / 11
                near = min((abs(dx) + abs(dy) for dx in range(-3, 4) for dy in range(-3, 4) if not fire(x + dx, y + dy)),
                           default=4)
                out.putpixel((x, y), (*mix(heat, max(away, .85 - near * .22), x, y), 255))
    crust = rgb('ffd890', 'f0a848', 'd07828', '9c4c18')
    cheese = rgb('fff0a0', 'ffdc58', 'ffc030', 'f09c20')
    outline = rgb('5a2410')[0]
    for y in range(H):
        for x in range(W):
            dx, dy = x + .5 - cx, y + .5 - cy
            r = math.hypot(dx, dy)
            light = .5 + (dx + dy) / 38
            if r <= 14.6:
                if r > 13.6:
                    color = outline
                elif r > 10.6:
                    # A round rim: lit on its outer side at the upper left and on its inner side at the lower right.
                    lean = (dx + dy) / (r * 1.42)
                    color = mix(crust, .45 + .55 * lean * (r - 11.8) / 1.6 + .15 * lean, x, y)
                elif r > 9.8:
                    color = rgb('b84818')[0]
                else:
                    color = mix(cheese, light, x, y)
                out.putpixel((x, y), (*color, 255))
    meat = rgb('ff7048', 'e03828', 'b82020', '801418')
    for px, py in ((19.6, 19.8), (28.2, 21), (17.6, 27.8), (24.2, 26.6), (29.6, 29.4), (22.6, 33)):
        ball(out, px, py, 2.45, meat)
    return out


def bolt():
    """A dark, polished bolt on a domed gold disc."""
    out = Image.new('RGBA', (W, H))
    cx, cy = 23.5, 20.5
    ball(out, cx, cy, 19.8, rgb('141c48', '101638'))
    ball(out, cx, cy, 18.6, rgb('a85c10', 'd88818', 'ffc830', 'fff0a0'))  # the rim catches light on its far side
    ball(out, cx, cy, 16.8, rgb('fffbd0', 'ffee70', 'ffd428', 'ffb818', 'e08c10'))
    shape = Shape(lambda d, k: d.polygon(k([(19.5, 4), (32, 4), (27.5, 15), (36, 15), (17.5, 37), (21, 23), (12, 23)]), fill=255))
    ink = rgb('5878d8', '3850b0', '283888', '1c2660')
    shape.outline(out, rgb('141a44')[0])
    for y in range(H):
        for x in range(W):
            if shape(x, y):
                edge = shape.edge(x, y)
                color = rgb('a8c8ff')[0] if edge > 0 else rgb('101638')[0] if edge < 0 else mix(ink, y / 36, x, y)
                out.putpixel((x, y), (*color, 255))
    return out


def crown():
    """A gold crown with a red velvet band and stones."""
    out = Image.new('RGBA', (W, H))
    outline = rgb('501018')[0]
    gold = rgb('fff8c8', 'ffe470', 'ffc62e', 'f09c18', 'b86810')
    body = Shape(lambda d, k: d.polygon(k([(5.5, 9), (14.5, 19), (23.5, 6), (32.5, 19), (41.5, 9), (39.5, 30), (7.5, 30)]), fill=255))
    band = Shape(lambda d, k: d.rounded_rectangle([6 * S, 27 * S, 41 * S, 39 * S], 2 * S, fill=255))
    for shape in (body, band):
        shape.outline(out, outline)
    for y in range(H):
        for x in range(W):
            if body(x, y):
                edge = body.edge(x, y)
                # Each point is folded: lit on its left face and shaded on its right.
                fold = min((abs(x + .5 - p), x + .5 - p) for p in (5.5, 23.5, 41.5))[1]
                t = .3 + .012 * (y - 6) + (.2 if fold > 0 else -.12)
                out.putpixel((x, y), (*(gold[0] if edge > 0 else gold[4] if edge < 0 else mix(gold, t, x, y)), 255))
    red = rgb('ff7060', 'e03838', 'b82028', '801420')
    for y in range(H):
        for x in range(W):
            if band(x, y):
                rim = y < 30 or y > 35
                edge = band.edge(x, y)
                if rim:
                    row = y - 27 if y < 30 else y - 36
                    color = gold[0] if edge > 0 or row == 0 else gold[4] if edge < 0 or row == 2 else gold[2]
                else:
                    color = red[3] if y == 30 else mix(red, .2 + (y - 30) / 8, x, y)
                out.putpixel((x, y), (*color, 255))
    stones = {'teal': rgb('e8fff8', '60e8d0', '18a8a0', '0c6870'), 'white': rgb('ffffff', 'fff0c0', 'ffd050', 'c87818')}
    for px, paint in ((12.5, 'white'), (23.5, 'teal'), (34.5, 'white')):
        ball(out, px, 33, 2.5, stones[paint], outline)
    for px, py, radius in ((6.5, 7.5, 2.8), (23.5, 4.5, 3.3), (40.5, 7.5, 2.8)):
        ball(out, px, py, radius, rgb('ffb0a0', 'f04840', 'c02030', '801420'), outline)
    return out


KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'


def data(picture):
    """The picture as a palette and rows of one character per pixel; '.' keeps the jacket."""
    colors, rows = {}, []
    for y in range(H):
        row = ''
        for x in range(W):
            r, g, b, a = picture.getpixel((x, y))
            row += colors.setdefault(f'#{r:02x}{g:02x}{b:02x}', KEYS[len(colors)]) if a else '.'
        rows.append(row)
    return {key: color for color, key in colors.items()}, rows


if __name__ == '__main__':
    pictures = {'flame': flame(), 'bolt': bolt(), 'crown': crown()}
    text = '// Made by art/ps1-look/jackets.py. Do not edit by hand.\n' \
           "import type { Print } from './courier-atlas.ts';\n\n" \
           '/** The earned jacket prints, after the concepts the owner chose (art/courier-tickets). */\n' \
           'export const prints: Record<string, Print> = {\n'
    for name, picture in pictures.items():
        colors, rows = data(picture)
        entries = [f"{key if key.isalpha() else repr(key)}: '{color}'" for key, color in colors.items()]
        lines = [', '.join(entries[i:i + 8]) + ',' for i in range(0, len(entries), 8)]
        text += f'  {name}: {{\n    colors: {{\n' + ''.join(f'      {line}\n' for line in lines) + '    },\n    rows: [\n'
        text += ''.join(f"      '{row}',\n" for row in rows) + '    ],\n  },\n'
    text += '};\n'
    (ROOT / 'src/jacket-prints.ts').write_text(text, encoding='utf8', newline='\n')
    if len(sys.argv) > 1:
        sheet = Image.new('RGBA', (3 * 50 + 2, 45), (0xcf, 0x68, 0x41, 255))
        for i, picture in enumerate(pictures.values()):
            sheet.paste(picture, (2 + i * 50, 2), picture)
        sheet.resize((sheet.width * 8, sheet.height * 8), Image.NEAREST).save(sys.argv[1])
