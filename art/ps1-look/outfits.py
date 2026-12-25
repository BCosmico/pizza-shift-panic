"""Paints the twelve courier outfits over the stock atlas and writes src/outfit-skins.ts.

    python art/ps1-look/outfits.py [preview.png]

The paintings are the trial mockups in art/rider-concepts/outfits, drawn again here in code. Each one is checked against
its committed mockup PNG, and the script stops if an owned pixel differs. An outfit owns the clothes; the four masked
outfits (bones, astro, ninja, robot) also own the hands and face. Headgear is a separate skin for nine outfits, so no
outfit changes the helmet. Only pixels that differ from the stock atlas are stored: one character per pixel, with '.'
for the stock pixel. The stored patches are decoded again and compared with the paintings before the file is written.
"""
import io
import json
import math
import struct
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
GLB = ROOT / 'src/assets/courier.glb'
MOCKUPS = ROOT / 'art/rider-concepts/outfits'
OUT = ROOT / 'src/outfit-skins.ts'
ATLAS = 128
CLOTHES = [(0, 0, 64, 64), (0, 72, 64, 88), (80, 72, 128, 88), (0, 88, 32, 104), (76, 104, 128, 128), (0, 120, 32, 128)]
SKIN = [(32, 88, 64, 104), (32, 104, 76, 128)]  # hands and face
HEADGEAR = [(64, 0, 128, 64), (64, 72, 80, 88), (64, 88, 96, 104)]  # helmet panel, peak, shell and crown
MASKED = ['bones', 'astro', 'ninja', 'robot']
HELMETS = ['racer', 'bee', 'ninja', 'robot', 'astro', 'bones', 'aloha', 'dino', 'shark']
# Printable ASCII for palette keys, minus '.' (keep stock), the quote, the backslash and the backtick.
CHARS = [chr(code) for code in range(33, 127) if chr(code) not in ".'\\`"]
BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]


def stock_atlas():
    """The stock atlas as RGB, decoded from the PNG inside courier.glb (the image's bufferView)."""
    raw = GLB.read_bytes()
    size = struct.unpack('<I', raw[12:16])[0]
    gltf = json.loads(raw[20:20 + size])
    view = gltf['bufferViews'][gltf['images'][0]['bufferView']]
    start = 28 + size + view.get('byteOffset', 0)
    return Image.open(io.BytesIO(raw[start:start + view['byteLength']])).convert('RGB')


stock = stock_atlas()


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def dith(x, y):
    return (BAYER[(y % 4) * 4 + x % 4] + .5) / 16


def shaded(im, box, color, lift=.28, drop=.38):
    """Dithered top light to bottom shade, in five steps like the stock enamel."""
    c = rgb(color)
    x0, y0, x1, y1 = box
    ramp = [mix(c, (255, 255, 255), lift), mix(c, (255, 255, 255), lift / 2), c,
            mix(c, (20, 14, 40), drop / 2), mix(c, (20, 14, 40), drop)]
    for y in range(y0, y1):
        for x in range(x0, x1):
            im.putpixel((x, y), ramp[min(4, int((y - y0) / (y1 - y0) * 4 + dith(x, y)))])


def ribs(im, box, color):
    c = rgb(color)
    for y in range(box[1], box[3]):
        for x in range(box[0], box[2]):
            im.putpixel((x, y), [mix(c, (255, 255, 255), .2), c, mix(c, (0, 0, 0), .28)][x // 2 % 3])


def checkers(im, box, light, dark):
    for y in range(box[1], box[3]):
        for x in range(box[0], box[2]):
            im.putpixel((x, y), rgb(light) if (x // 4 + y // 4) % 2 else rgb(dark))


def star(cx, cy, r, q=.42):
    return [(cx + math.sin(i * math.pi / 5) * (r if i % 2 == 0 else r * q),
             cy - math.cos(i * math.pi / 5) * (r if i % 2 == 0 else r * q)) for i in range(10)]


def paint_skin(im, color):
    """Hands and face for the masked outfits."""
    shaded(im, (32, 88, 48, 104), color, .15, .15)
    shaded(im, (48, 88, 64, 104), color, .25, .1)


def base(coat, yoke, trim, collar, cuff, pants, shoe, sole, helm, peak, crown=None):
    im = stock.copy()
    d = ImageDraw.Draw(im)
    shaded(im, (0, 0, 64, 64), coat, .2, .25)
    d.rectangle((0, 54, 63, 58), fill=mix(rgb(coat), (0, 0, 0), .35))
    d.rectangle((0, 55, 63, 55), fill=rgb(trim))
    d.polygon([(0, 0), (63, 0), (63, 11), (34, 16), (0, 11)], fill=rgb(yoke))
    ribs(im, (0, 72, 16, 88), collar)
    shaded(im, (16, 72, 32, 88), coat)
    shaded(im, (32, 72, 48, 88), yoke)
    ribs(im, (48, 72, 64, 88), cuff)
    d.rectangle((64, 72, 79, 87), fill=rgb(peak))
    shaded(im, (80, 72, 96, 88), pants)
    shaded(im, (96, 72, 112, 88), pants)
    shaded(im, (112, 72, 128, 88), cuff)
    shaded(im, (0, 88, 16, 104), sole)
    shaded(im, (16, 88, 32, 104), shoe)
    shaded(im, (64, 0, 128, 64), helm)
    d.rectangle((64, 88, 79, 103), fill=rgb(helm))
    d.rectangle((80, 88, 95, 103), fill=rgb(crown) if crown else mix(rgb(helm), (255, 255, 255), .25))
    shaded(im, (76, 104, 128, 128), coat, .12, .2)
    d.polygon([(76, 104), (97, 104), (100, 109), (94, 108)], fill=rgb(yoke))
    d.polygon([(105, 104), (127, 104), (108, 109), (102, 110)], fill=rgb(yoke))
    d.rectangle((100, 105, 101, 127), fill=rgb(trim))
    shaded(im, (0, 120, 32, 128), pants)
    return im, d


def chef():
    im, d = base('#f6f1e6', '#ffffff', '#d8372c', '#d8372c', '#ffffff', '#5a6070', '#2c2a33', '#e8e4da',
                 '#fbf7ee', '#d8372c', '#ffffff')
    checkers(im, (80, 72, 112, 88), '#f4f1ea', '#3a3f4c')
    checkers(im, (0, 120, 32, 128), '#f4f1ea', '#3a3f4c')
    for x in range(64, 128, 5):
        d.line((x, 0, x, 45), fill=rgb('#d6cdb9'))
        d.line((x + 1, 0, x + 1, 45), fill=(255, 255, 255))
    d.rectangle((64, 45, 127, 57), fill=rgb('#d8372c'))
    d.rectangle((64, 45, 127, 46), fill=rgb('#ff7a63'))
    d.rectangle((64, 56, 127, 57), fill=rgb('#8c1c1a'))
    # The pizza he made: stock pixels, minus the clay.
    pizza = stock.crop((13, 12, 52, 52))
    mask = Image.new('1', pizza.size)
    clay = {rgb('#cf6841'), rgb('#e6864b')}
    for y in range(pizza.height):
        for x in range(pizza.width):
            mask.putpixel((x, y), pizza.getpixel((x, y)) not in clay)
    im.paste(pizza, (13, 13), mask)
    for y in (112, 118, 124):
        for x in (92, 110):
            d.rectangle((x, y, x + 1, y + 1), fill=rgb('#d8372c'))
    # The moustache (x 45..62, y 117..119) is on the face, so outfits.py drops it for chef.
    d.line((47, 119, 60, 119), fill=rgb('#3b2018'), width=2)
    d.point([(46, 118), (61, 118), (45, 117), (62, 117)], fill=rgb('#3b2018'))
    return im


def astro():
    im, d = base('#eef1f6', '#ffffff', '#ff7a1c', '#9aa6b8', '#ff7a1c', '#e2e7ef', '#c9d1dd', '#59647a',
                 '#f4f6fa', '#8d99ad', '#ffffff')
    d.rounded_rectangle((13, 17, 49, 49), 4, fill=rgb('#aeb9ca'), outline=rgb('#4d5870'))
    d.rectangle((15, 18, 47, 19), fill=(255, 255, 255))
    d.rectangle((18, 23, 30, 31), fill=rgb('#1c2550'), outline=rgb('#4d5870'))
    d.rectangle((20, 25, 24, 27), fill=rgb('#5ce0ff'))
    for i, c in enumerate(['#ff3b30', '#ffcc22', '#3ddc62']):
        d.rectangle((34 + i * 4, 24, 36 + i * 4, 27), fill=rgb(c))
    for x in (19, 33):
        d.rounded_rectangle((x, 35, x + 10, 46), 3, fill=rgb('#ff7a1c'), outline=rgb('#8a3a08'))
        d.line((x + 3, 37, x + 3, 43), fill=rgb('#ffc48a'))
    d.rectangle((64, 24, 127, 33), fill=rgb('#ff7a1c'))
    d.rectangle((64, 24, 127, 25), fill=rgb('#ffb06a'))
    d.rectangle((64, 33, 127, 33), fill=rgb('#9a4208'))
    for y in range(104, 128):
        for x in range(32, 76):
            t = (y - 104) / 24 + dith(x, y) * .2
            im.putpixel((x, y), rgb('#fff2a8') if t < .2 else rgb('#ffc93a') if t < .5
                        else rgb('#ee8f1c') if t < .85 else rgb('#a04c18'))
    d.polygon([(38, 106), (44, 106), (38, 119), (35, 119)], fill=(255, 255, 255))
    paint_skin(im, '#f0a42c')
    return im


def bones():
    im, d = base('#1d1b2c', '#1d1b2c', '#1d1b2c', '#1d1b2c', '#f2ecd4', '#1d1b2c', '#f2ecd4', '#141220',
                 '#1d1b2c', '#141220')
    b, s = rgb('#f7f1da'), rgb('#b9ab8a')
    d.rectangle((29, 3, 33, 52), fill=b)
    d.line((33, 3, 33, 52), fill=s)
    for y in range(4, 53, 5):
        d.line((28, y, 34, y), fill=rgb('#1d1b2c'))
    for i, y in enumerate((11, 19, 27, 35)):
        w = 20 - i * 2
        d.line([(31 - w, y + 4), (31 - w // 2, y), (28, y + 1)], fill=b, width=3)
        d.line([(31 + w, y + 4), (31 + w // 2, y), (34, y + 1)], fill=b, width=3)
    d.polygon([(16, 44), (28, 46), (31, 52), (34, 46), (46, 44), (42, 53), (20, 53)], fill=b)
    d.rectangle((22, 72, 25, 87), fill=b)
    d.rectangle((38, 72, 41, 87), fill=b)
    for x in (86, 102):
        d.rectangle((x, 72, x + 3, 87), fill=b)
    d.rectangle((0, 122, 31, 125), fill=b)
    # Skull on the shell, seen on every side.
    for ox in (64, 84, 104):
        d.ellipse((ox + 2, 8, ox + 18, 40), fill=b)
        d.rectangle((ox + 6, 36, ox + 14, 48), fill=b)
        d.ellipse((ox + 4, 20, ox + 9, 33), fill=rgb('#1d1b2c'))
        d.ellipse((ox + 12, 20, ox + 17, 33), fill=rgb('#1d1b2c'))
        for x in (8, 10, 12):
            d.line((ox + x, 42, ox + x, 48), fill=rgb('#1d1b2c'))
    d.rectangle((32, 104, 75, 127), fill=b)
    paint_skin(im, '#f2ecd4')
    for x in (39, 56):
        d.ellipse((x, 106, x + 10, 117), fill=rgb('#1d1b2c'))
        d.rectangle((x + 4, 110, x + 6, 112), fill=rgb('#ff5a2a'))
    d.line((40, 122, 67, 122), fill=rgb('#1d1b2c'))
    for x in range(42, 67, 4):
        d.line((x, 120, x, 125), fill=rgb('#1d1b2c'))
    return im


def racer():
    im, d = base('#e42a2e', '#ffffff', '#ffffff', '#1b2c78', '#ffffff', '#f4f4f8', '#1b2c78', '#22222c',
                 '#e42a2e', '#1b2c78', '#ffffff')
    d.rectangle((0, 12, 63, 15), fill=rgb('#1b2c78'))
    d.ellipse((14, 17, 48, 51), fill=(255, 255, 255), outline=rgb('#1b2c78'), width=2)
    d.polygon([(41, 23), (21, 23), (21, 28), (33, 28), (26, 46), (33, 46), (41, 28)], fill=rgb('#1b2c78'))
    # The atlas is mirrored: flip the digit.
    digit = im.crop((18, 22, 45, 47)).transpose(Image.FLIP_LEFT_RIGHT)
    im.paste(digit, (18, 22))
    for x0 in (74, 94, 114):
        d.rectangle((x0 - 3, 0, x0 + 3, 63), fill=(255, 255, 255))
        d.line((x0 + 4, 0, x0 + 4, 63), fill=rgb('#1b2c78'))
        d.line((x0 - 4, 0, x0 - 4, 63), fill=rgb('#1b2c78'))
    d.rectangle((86, 72, 89, 87), fill=rgb('#e42a2e'))
    d.rectangle((102, 72, 105, 87), fill=rgb('#e42a2e'))
    d.rectangle((22, 72, 25, 87), fill=(255, 255, 255))
    d.rectangle((84, 104, 88, 127), fill=(255, 255, 255))
    d.rectangle((114, 104, 118, 127), fill=(255, 255, 255))
    return im


def bee():
    im, d = base('#ffc51c', '#fff0c0', '#2a1d1a', '#fff0c0', '#2a1d1a', '#2a1d1a', '#ffc51c', '#2a1d1a',
                 '#ffc51c', '#2a1d1a', '#ffd95a')
    k = rgb('#2a1d1a')
    for y in (12, 26, 40):
        d.rectangle((0, y, 63, y + 6), fill=k)
        d.line((0, y, 63, y), fill=rgb('#5c443a'))
    w, o = rgb('#dff6ff'), rgb('#6fb4d8')
    for s in (-1, 1):
        e = sorted([31 + s * 3, 31 + s * 21])
        d.ellipse((e[0], 9, e[1], 30), fill=w, outline=o)
        e = sorted([31 + s * 3, 31 + s * 16])
        d.ellipse((e[0], 28, e[1], 44), fill=w, outline=o)
    for y in (76, 84):
        d.rectangle((16, y, 47, y + 2), fill=k)
    for y in (18, 42):
        d.rectangle((64, y, 127, y + 9), fill=k)
    for y in (111, 119):
        d.rectangle((76, y, 127, y + 3), fill=k)
    return im


def robot():
    im, d = base('#8fa3b8', '#b8c8d8', '#4b5a6c', '#39434f', '#ffb21e', '#74879c', '#ffb21e', '#39434f',
                 '#9db0c4', '#39434f', '#c6d4e2')
    k, h = rgb('#3b4858'), rgb('#dbe7f2')
    d.line((0, 12, 63, 12), fill=k)
    d.ellipse((15, 17, 47, 49), fill=rgb('#3b4858'))
    d.ellipse((18, 20, 44, 46), fill=rgb('#17324a'))
    d.ellipse((21, 23, 41, 43), fill=rgb('#17b7e8'))
    d.ellipse((24, 26, 38, 40), fill=rgb('#8df0ff'))
    d.ellipse((28, 30, 34, 36), fill=(255, 255, 255))
    for x, y in ((5, 17), (57, 17), (5, 48), (57, 48)):
        d.rectangle((x, y, x + 2, y + 2), fill=k)
        d.point((x, y), fill=h)
    for x in range(64, 128, 20):
        d.line((x + 10, 0, x + 10, 63), fill=k)
        d.line((x + 11, 0, x + 11, 63), fill=h)
    d.rectangle((64, 40, 127, 44), fill=rgb('#ffb21e'))
    d.line((64, 45, 127, 45), fill=k)
    for y in (12, 54):
        for x in range(66, 128, 5):
            d.rectangle((x, y, x + 1, y + 2), fill=k)
    paint_skin(im, '#aebccb')
    d.rectangle((32, 104, 75, 127), fill=rgb('#aebccb'))
    d.rectangle((36, 107, 71, 116), fill=rgb('#17202c'))
    for x in (42, 59):
        d.rectangle((x, 109, x + 6, 114), fill=rgb('#ff3a24'))
        d.rectangle((x + 2, 110, x + 3, 111), fill=rgb('#ffd9a0'))
    for x in range(42, 66, 4):
        d.rectangle((x, 120, x + 1, 125), fill=k)
    d.line((23, 72, 23, 87), fill=k)
    d.rectangle((80, 78, 111, 79), fill=k)
    return im


def ninja():
    im, d = base('#2b2f5c', '#363b72', '#e0243a', '#e0243a', '#e0243a', '#23264b', '#15162c', '#e0243a',
                 '#2b2f5c', '#e0243a', '#363b72')
    d.polygon([(0, 40), (63, 8), (63, 15), (0, 47)], fill=rgb('#e0243a'))
    d.line((0, 40, 63, 8), fill=rgb('#ff7180'))
    c = (31, 29)
    pts = [(c[0] + math.sin(i * math.pi / 4) * (17 if i % 2 == 0 else 5.5),
            c[1] - math.cos(i * math.pi / 4) * (17 if i % 2 == 0 else 5.5)) for i in range(8)]
    d.polygon(pts, fill=rgb('#e4ebf5'), outline=rgb('#12132a'))
    for a in (0, 2, 4, 6):
        d.polygon([pts[a], pts[a + 1], c], fill=rgb('#9fb0c8'))
    d.ellipse((28, 26, 34, 32), fill=rgb('#12132a'))
    d.rectangle((64, 30, 127, 42), fill=rgb('#e0243a'))
    d.rectangle((64, 30, 127, 31), fill=rgb('#ff7180'))
    d.rectangle((64, 42, 127, 42), fill=rgb('#7d1022'))
    paint_skin(im, '#363b72')
    # Mask cloth from the eyes down: everything below y 116 is cloth.
    d.rectangle((32, 116, 75, 127), fill=rgb('#363b72'))
    d.line((32, 116, 75, 116), fill=rgb('#5a60a8'))
    d.line((40, 106, 48, 108), fill=rgb('#2a1712'), width=2)
    d.line((56, 108, 64, 106), fill=rgb('#2a1712'), width=2)
    return im


def santa():
    im, d = base('#d3202c', '#fff8ee', '#ffffff', '#fff8ee', '#fff8ee', '#d3202c', '#2a2430', '#17141c',
                 '#d3202c', '#fff8ee', '#e8414a')
    d.rectangle((0, 47, 63, 53), fill=rgb('#2a2430'))
    d.rectangle((26, 45, 37, 55), fill=rgb('#ffca2a'))
    d.rectangle((29, 48, 34, 52), fill=rgb('#2a2430'))
    d.rectangle((0, 56, 63, 63), fill=rgb('#fff8ee'))
    d.polygon([(31, 15), (40, 26), (36, 26), (44, 35), (39, 35), (47, 43), (15, 43), (23, 35), (18, 35),
               (26, 26), (22, 26)], fill=rgb('#23a34c'), outline=rgb('#0c5526'))
    d.polygon(star(31, 16, 5), fill=rgb('#ffd93a'))
    for x, y, c in ((28, 29, '#ffd93a'), (35, 32, '#5cc8ff'), (26, 39, '#ff6a5a'), (36, 40, '#ffd93a')):
        d.rectangle((x, y, x + 1, y + 1), fill=rgb(c))
    for y in range(40, 62):
        for x in range(64, 128):
            im.putpixel((x, y), (255, 255, 255) if dith(x, y) > .35 else rgb('#e2ddec'))
    for y in range(0, 9):
        for x in range(64, 128):
            im.putpixel((x, y), (255, 255, 255) if dith(x, y) > .35 else rgb('#e2ddec'))
    d.rectangle((80, 88, 95, 103), fill=(255, 255, 255))
    # The beard and mouth (x 38..69, y 117..127) are on the face, so outfits.py drops them for santa.
    d.rectangle((38, 117, 69, 127), fill=(255, 255, 255))
    d.rectangle((47, 120, 60, 121), fill=rgb('#8f4a3a'))
    d.rectangle((96, 104, 105, 127), fill=rgb('#fff8ee'))
    return im


def aloha():
    im, d = base('#18a8b8', '#18a8b8', '#ffffff', '#dfa47c', '#dfa47c', '#f0e2c0', '#a86a3a', '#ffffff', '#ffffff',
                 '#ffffff')

    def flower(x, y, c):
        for a in range(5):
            q = a * math.tau / 5
            d.ellipse((x + math.cos(q) * 4 - 3, y + math.sin(q) * 4 - 3, x + math.cos(q) * 4 + 3, y + math.sin(q) * 4 + 3),
                      fill=rgb(c))
        d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=rgb('#ffe45a'))
    for x, y, c in ((12, 10, '#ff5a7a'), (34, 16, '#ffffff'), (52, 8, '#ff9a2a'), (20, 32, '#ff9a2a'), (44, 34, '#ff5a7a'),
                    (8, 50, '#ffffff'), (32, 52, '#ff5a7a'), (56, 54, '#ffffff'), (84, 112, '#ff5a7a'), (92, 122, '#ffffff'),
                    (110, 120, '#ff9a2a'), (120, 111, '#ff5a7a'), (24, 80, '#ff5a7a'), (40, 80, '#ffffff')):
        flower(x, y, c)
    return im


def dino():
    im, d = base('#4cb83a', '#3a9a2e', '#ffd84a', '#4cb83a', '#ffd84a', '#4cb83a', '#ffd84a', '#2a7020', '#4cb83a', '#2a7020',
                 '#6cd850')
    for x, y in ((8, 20), (16, 40), (52, 24), (47, 46), (56, 44), (6, 56)):
        d.ellipse((x - 4, y - 3, x + 4, y + 3), fill=rgb('#2f8a26'))
    for x, y in ((70, 12), (84, 30), (98, 14), (112, 34), (122, 12), (76, 48), (104, 50)):
        d.ellipse((x - 3, y - 4, x + 3, y + 4), fill=rgb('#2f8a26'))
    d.rectangle((90, 104, 112, 127), fill=rgb('#ffe890'))
    for y in range(106, 128, 4):
        d.line((90, y, 112, y), fill=rgb('#d8b850'))
    return im


def dapper():
    im, d = base('#20202c', '#20202c', '#20202c', '#ffffff', '#ffffff', '#20202c', '#17151c', '#0c0a10', '#20202c', '#17151c')
    d.line((31, 18, 31, 53), fill=rgb('#444458'))
    d.rectangle((25, 28, 37, 30), fill=rgb('#444458'))
    d.rectangle((27, 28, 28, 30), fill=rgb('#ffd23a'))
    d.rectangle((34, 28, 35, 30), fill=rgb('#ffd23a'))
    d.polygon([(90, 104), (112, 104), (101, 126)], fill=(255, 255, 255))
    d.polygon([(94, 105), (94, 112), (101, 109), (108, 112), (108, 105), (101, 108)], fill=rgb('#e0243a'))
    for y in (114, 119):
        d.point((101, y), fill=(0, 0, 0))
    return im


def shark():
    im, d = base('#4a86b0', '#4a86b0', '#ffffff', '#4a86b0', '#4a86b0', '#4a86b0', '#3a6a90', '#ffffff', '#4a86b0', '#3a6a90',
                 '#6aa6d0')
    d.chord((12, 18, 50, 54), 180, 360, fill=rgb('#a01830'))
    d.rectangle((12, 36, 50, 44), fill=rgb('#a01830'))
    for x in range(12, 50, 6):
        d.polygon([(x, 20 + abs(x - 29) // 3), (x + 6, 20 + abs(x - 25) // 3), (x + 3, 29 + abs(x - 28) // 4)], fill=(255, 255, 255))
        d.polygon([(x, 45), (x + 6, 45), (x + 3, 36)], fill=(255, 255, 255))
    for x in (68, 88, 108):
        d.ellipse((x + 4, 22, x + 12, 34), fill=(255, 255, 255))
        d.ellipse((x + 7, 25, x + 11, 32), fill=rgb('#17151f'))
    for x in range(64, 128, 6):
        d.polygon([(x, 62), (x + 6, 62), (x + 3, 50)], fill=(255, 255, 255))
    d.rectangle((90, 104, 112, 127), fill=rgb('#eef6fa'))
    return im


PAINTERS = {'chef': chef, 'racer': racer, 'bee': bee, 'ninja': ninja, 'robot': robot, 'astro': astro,
            'bones': bones, 'santa': santa, 'aloha': aloha, 'dino': dino, 'dapper': dapper, 'shark': shark}


def owned(name):
    return CLOTHES + (SKIN if name in MASKED else [])


def within(boxes, x, y):
    return any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in boxes)


def paste(base_image, painted, boxes):
    """A copy of `base_image` with the pixels of `painted` copied in over each box."""
    out = base_image.copy()
    for box in boxes:
        out.paste(painted.crop(box), box[:2])
    return out


def differing(a, b, boxes):
    """Positions inside `boxes` where two images differ."""
    return [(x, y) for y in range(ATLAS) for x in range(ATLAS)
            if within(boxes, x, y) and a.getpixel((x, y)) != b.getpixel((x, y))]


def encode(image, boxes):
    """Palette patches for the pixels that differ from stock inside each box: one patch per box, trimmed to its changes."""
    keys, patches = {}, []
    for box in boxes:
        changed = differing(image, stock, [box])
        if not changed:
            continue
        left, top = min(x for x, _ in changed), min(y for _, y in changed)
        right, bottom = max(x for x, _ in changed) + 1, max(y for _, y in changed) + 1
        rows = []
        for y in range(top, bottom):
            row = ''
            for x in range(left, right):
                if image.getpixel((x, y)) == stock.getpixel((x, y)):
                    row += '.'
                    continue
                code = '#%02x%02x%02x' % image.getpixel((x, y))
                if code not in keys:
                    if len(keys) == len(CHARS):
                        sys.exit('more colors than palette characters')
                    keys[code] = CHARS[len(keys)]
                row += keys[code]
            rows.append(row)
        patches.append({'x': left, 'y': top, 'rows': rows})
    return {'colors': {char: code for code, char in keys.items()}, 'patches': patches}


def decode(skin):
    """The atlas that a skin's patches give over stock, the same way the game reads them."""
    out = stock.copy()
    for patch in skin['patches']:
        for dy, row in enumerate(patch['rows']):
            for dx, char in enumerate(row):
                if char != '.':
                    out.putpixel((patch['x'] + dx, patch['y'] + dy), rgb(skin['colors'][char]))
    return out


def ts_entry(name, skin):
    colors = list(skin['colors'].items())
    lines = [f'  {name}: {{', '    colors: {']
    for i in range(0, len(colors), 8):
        lines.append('      ' + ', '.join(f"'{char}': '{code}'" for char, code in colors[i:i + 8]) + ',')
    lines += ['    },', '    patches: [']
    for patch in skin['patches']:
        lines.append(f"      {{ x: {patch['x']}, y: {patch['y']}, rows: [")
        lines += [f"        '{row}'," for row in patch['rows']]
        lines.append('      ] },')
    lines += ['    ],', '  },']
    return '\n'.join(lines) + '\n'


def brighten(name, im):
    """Changes made after the mockup was checked. The ninja's navy sleeves and legs were lost against a night road."""
    if name == 'ninja':
        d = ImageDraw.Draw(im)
        for x in (22, 38, 86, 102):
            d.rectangle((x, 72, x + 3, 87), fill=rgb('#e0243a'))
            d.line((x, 72, x, 87), fill=rgb('#ff7180'))
    return im


if __name__ == '__main__':
    everything = (0, 0, ATLAS, ATLAS)
    outfits, helmets, looks, failed = {}, {}, [], []
    for name, paint in PAINTERS.items():
        mockup = paint()
        committed = Image.open(MOCKUPS / f'{name}.png').convert('RGB')
        result = paste(stock, mockup, owned(name))
        wrong = len(differing(result, committed, owned(name)))
        stray = [p for p in differing(mockup, stock, [everything]) if not within(CLOTHES + SKIN + HEADGEAR, *p)]
        print(f'{name}: {wrong} owned pixels differ from the mockup PNG, {len(stray)} changes outside every area')
        if wrong or stray:
            failed.append(name)
        look = result = brighten(name, result)
        outfits[name] = encode(result, owned(name))
        if differing(decode(outfits[name]), result, [everything]):
            failed.append(name + ' (patches)')
        if name in HELMETS:
            helmet = paste(stock, mockup, HEADGEAR)
            wrong = len(differing(helmet, committed, HEADGEAR))
            print(f'  headgear: {wrong} pixels differ from the mockup PNG')
            if wrong:
                failed.append(name + ' (headgear)')
            helmets[name] = encode(helmet, HEADGEAR)
            if differing(decode(helmets[name]), helmet, [everything]):
                failed.append(name + ' (headgear patches)')
            look = paste(result, mockup, HEADGEAR)
        looks.append(look)
    if failed:
        sys.exit('mismatch: ' + ', '.join(failed))

    text = '// Generated by art/ps1-look/outfits.py. Do not edit by hand.\n' \
           "import type { Skin } from './outfits.ts';\n\n" \
           '/** Each outfit\'s clothes, and its hands and face when masked: pixels that differ from the stock atlas. */\n' \
           'export const outfitSkins: Record<string, Skin> = {\n'
    text += ''.join(ts_entry(name, outfits[name]) for name in PAINTERS)
    text += '};\n\n/** Each helmet\'s headgear: the panel, peak, shell and crown. Racer, bee, ninja, robot, astro, bones, aloha, dino and shark only. */\n'
    text += 'export const helmetSkins: Record<string, Skin> = {\n'
    text += ''.join(ts_entry(name, helmets[name]) for name in HELMETS)
    text += '};\n'
    OUT.write_text(text, encoding='utf8', newline='\n')

    if len(sys.argv) > 1:
        sheet = Image.new('RGB', (4 * 512 + 3 * 8, 2 * 512 + 8), (0x20, 0x20, 0x20))
        for i, look in enumerate(looks):
            sheet.paste(look.resize((512, 512), Image.NEAREST), ((i % 4) * 520, (i // 4) * 520))
        sheet.save(sys.argv[1])
