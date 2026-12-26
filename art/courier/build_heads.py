"""Build the riders' heads, faces, ears and hair. See art/courier/README.md. Needs Python with Pillow.

    python art/courier/build_heads.py [faces-preview.png]

Writes src/assets/heads.glb. Every rider and mask has one 256 x 64 row of the texture: three 64 x 64 faces (the everyday
smirk, the delivery grin and the crash shock), then hair, skin, ear and four swatches. Nodes: head.ID, head.ID.grin and
head.ID.shock share their points and differ only in uv, so changing expression is a change of geometry and nothing else.
hair.ID is the bare-headed hair, hair.ID.flat what shows under headgear, hair.ID.swing the hinged part, ears.ID the ears
(not worn under a helmet), face.ID a beard and mask.ninja the cloth over any rider's face.

Points are in the old head's coordinates (y above the body's origin, crown at about .75); mesh.head() scales them.
"""
import sys
from math import cos, hypot, pi, sin, tau
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from mesh import (BODY_Y, HEAD_LIFT, HEAD_PIVOT, HEAD_SCALE, Geo, Glb, add, ellipse, flat, head, lerp, mix, rgb,
                  unhead, wrap)

HERE = Path(__file__).resolve().parent
GLB = HERE.parents[1]/'src/assets/heads.glb'
MOODS = ['smirk', 'grin', 'shock']  # the texture columns
W, H = 256, 64

# w: painted as a woman. a: her band or tie. jaw: width of the chin. Hands take `tone` too (art/ps1-look/riders.py).
RIDERS = {
    'marco': dict(tone='e2a074', hair='6a3a20', iris='2f9e4e', a='c8432c', jaw=1.04),
    'pepper': dict(tone='b06a40', hair='4a261c', iris='8a4a18', lips='d8364a', w=1, a='ff5a3c'),
    'roxy': dict(tone='f0b088', hair='e8601c', iris='1c9a94', lips='e0485a', w=1, a='18a09a'),
    'sal': dict(tone='eaa67c', hair='3c241c', iris='3a6ca8', a='d8372c', jaw=1.16),
    'luna': dict(tone='dc9e76', hair='46367c', iris='7a48d0', lips='c43a70', w=1, a='ff5fa2'),
    'bianca': dict(tone='f4bc98', hair='f0b83c', iris='2f86d8', lips='e84078', w=1, a='46c8f0', brow='b87c20'),
    'rosa': dict(tone='ecb494', hair='c0bccc', iris='4a7c98', lips='c84a5a', w=1, a='e0384a', brow='8c869c'),
    'coco': dict(tone='f2bc96', hair='f462ae', iris='14b4c4', lips='e84a8a', w=1, a='46e0e8', brow='a83e7c'),
    'otis': dict(tone='8c5638', hair='2c201c', iris='6a3c18', a='ffd23a', jaw=1.08),
    'kenji': dict(tone='e8b088', hair='2c2a3c', iris='5a3a22', a='e0463a'),
    'viggo': dict(tone='f0b896', hair='dc9a34', iris='2f80c8', a='7a4a2c', jaw=1.12, brow='a86a20'),
    'dex': dict(tone='e8b090', hair='5cd428', iris='2c9a3c', a='c8d0dc', brow='2c7a1c'),
}
# Masked outfits: bones, astro and robot replace the head. The ninja's cloth is worn over the rider's own face.
MASKS = {'bones': 'f2ecd4', 'astro': 'eef1f6', 'robot': 'aebccb', 'ninja': '3c417c'}
ROWS = [*RIDERS, *MASKS]


def dk(c, k): return mix(c, (60, 16, 40), k)
def lt(c, k): return mix(c, (255, 240, 205), k)


# --- paint ------------------------------------------------------------------------------------------
X = 4  # drawn this much larger, then reduced
INK, WHITE = (30, 18, 30), (252, 250, 244)


class Face:
    """A 64 x 64 face, drawn in its own pixels. The mirror() helpers draw on both sides of x 32."""
    def __init__(self, color):
        self.im = Image.new('RGB', (64*X, 64*X), color)
        self.d = ImageDraw.Draw(self.im)

    def ellipse(self, cx, cy, rx, ry, c): self.d.ellipse(((cx-rx)*X, (cy-ry)*X, (cx+rx)*X, (cy+ry)*X), fill=c)
    def poly(self, pts, c): self.d.polygon([(x*X, y*X) for x, y in pts], fill=c)
    def rect(self, x0, y0, x1, y1, c): self.d.rectangle((x0*X, y0*X, x1*X-1, y1*X-1), fill=c)
    def line(self, pts, c, w): self.d.line([(x*X, y*X) for x, y in pts], fill=c, width=round(w*X), joint='curve')

    def soft(self, shape, c, blur):
        """Blend a color in through a blurred shape."""
        m = Image.new('L', self.im.size, 0)
        shape(ImageDraw.Draw(m))
        self.im = Image.composite(Image.new('RGB', self.im.size, c), self.im, m.filter(ImageFilter.GaussianBlur(blur*X)))
        self.d = ImageDraw.Draw(self.im)

    def done(self): return self.im.resize((64, 64), Image.LANCZOS)


def oval(d, cx, cy, rx, ry, a): d.ellipse(((cx-rx)*X, (cy-ry)*X, (cx+rx)*X, (cy+ry)*X), fill=a)


def rider_face(who, mood):
    r = RIDERS[who]
    sk, hr, ir, woman = rgb(r['tone']), rgb(r['hair']), rgb(r['iris']), r.get('w', 0)
    brow = rgb(r['brow']) if 'brow' in r else dk(hr, .25)
    lips = rgb(r['lips']) if woman else dk(sk, .6)
    grin, shock = mood == 'grin', mood == 'shock'
    f = Face(sk)
    # Painted form: warm middle, shade at the temples, under the hair and along the jaw.
    f.soft(lambda d: oval(d, 32, 22, 20, 18, 150), lt(sk, .35), 7)
    f.soft(lambda d: (d.rectangle((0, 0, 7*X, 64*X), fill=170), d.rectangle((57*X, 0, 64*X, 64*X), fill=170)), dk(sk, .3), 4)
    f.soft(lambda d: d.rectangle((0, 57*X, 64*X, 64*X), fill=190), dk(sk, .32), 2.5)
    if who not in ('sal', 'dex'):
        f.soft(lambda d: d.rectangle((0, 0, 64*X, 8*X), fill=190), dk(sk, .34), 3)
    if who == 'dex':  # shaved
        f.soft(lambda d: d.rectangle((0, 0, 64*X, 4*X), fill=170), mix(sk, (90, 80, 90), .4), 2)
    blush = mix(sk, (255, 84, 70), (.45 if woman else .28) + (.12 if grin else 0))
    if not shock:
        up = 2 if grin else 0
        f.soft(lambda d: [oval(d, x, 38-up, 5.5+up/2, 4+up/4, 200) for x in (13, 51)], blush, 2)
    if who == 'bianca':
        for a, b in ((10, 37), (14, 39), (18, 36.5), (46, 36.5), (50, 39), (54, 37)):
            f.ellipse(a, b, .8, .8, mix(sk, (190, 90, 40), .55))
    if who == 'otis':  # a short goatee
        f.soft(lambda d: (oval(d, 32, 60, 9, 6, 230)), mix(sk, hr, .85), 1.2)
    if who == 'viggo':  # the beard's roots, under the modelled one
        f.soft(lambda d: d.polygon([(a*X, b*X) for a, b in ((0, 34), (12, 46), (24, 57), (40, 57), (52, 46), (64, 34), (64, 64), (0, 64))],
                                   fill=230), dk(hr, .25), 1.5)

    for s in (-1, 1):
        x = lambda v, s=s: 32 + s*v
        if shock:
            # Wide open: the white shows all round a small iris, and the brows jump.
            f.ellipse(x(12.6), 22.5, 9.2, 11.4, INK)
            f.ellipse(x(12.6), 23, 8, 10.2, WHITE)
            f.ellipse(x(12), 23.5, 3.7, 4.4, dk(ir, .35))
            f.ellipse(x(12), 24.4, 2.6, 2.8, lt(ir, .2))
            f.ellipse(x(12), 23.5, 1.7, 2.1, INK)
            f.ellipse(x(12)+1.6, 21.4, 1.1, 1.2, (255, 255, 255))
            f.line([(x(6), 8.4), (x(13), 3.8), (x(20.5), 6.6)], brow, 2 if woman else 3.4)
            if woman:
                for a, b, c, d in ((17.8, 14, 21.8, 10.4), (20.6, 17.4, 25, 14.6)):
                    f.line([(x(a), b), (x(c), d)], INK, 1.5)
            continue
        f.poly([(x(5), 17), (x(9), 13.5), (x(16), 13.5), (x(20.5), 18), (x(20), 26), (x(16), 31.5), (x(9), 31.5), (x(5.5), 27)], WHITE)
        f.poly([(x(5), 17), (x(9), 13.5), (x(16), 13.5), (x(20.5), 18), (x(20.3), 20), (x(5), 20)], mix(WHITE, (120, 120, 170), .4))
        f.ellipse(x(11.8), 23, 5.4, 8, dk(ir, .55))
        f.ellipse(x(11.8), 25, 4.5, 5.8, lt(ir, .25))
        f.ellipse(x(11.8), 22.5, 2.7, 4.6, INK)
        f.ellipse(x(11.8)+2.2, 18.8, 1.9, 2.3, (255, 255, 255))
        f.line([(x(4.6), 18), (x(9), 13.6), (x(16), 13.4), (x(21), 18.5)], INK, 2.4)
        if woman:
            f.poly([(x(18), 15), (x(24.5), 14), (x(21), 20)], INK)
        if grin:  # the cheeks push the lower lids up
            f.poly([(x(3.5), 29.5), (x(8), 27.4), (x(13), 26.8), (x(18), 27.6), (x(22), 29), (x(20), 35), (x(5), 35)], lt(mix(sk, blush, .4), .1))
            f.line([(x(4.8), 28.6), (x(8.5), 27.2), (x(13), 26.7), (x(17.5), 27.4), (x(20.6), 28.6)], dk(sk, .55), 1.2)
        elif woman:
            f.line([(x(9), 31.8), (x(16), 31.8)], dk(sk, .55), 1)
        lift = 2.4 if grin else 0
        arch = [(4.5, 9.8), (12, 7.2), (22, 8.6)] if woman else [(3.5, 11.2), (13, 7), (22, 8.5)]
        f.line([(x(a), b - lift + (0 if a > 5 else -lift*.4)) for a, b in arch], brow, 2 if woman else 3.6)
        if who == 'rosa':  # laughter lines
            f.line([(x(21.5), 27), (x(25), 28.6)], dk(sk, .3), .9)
            f.line([(x(21.5), 24.6), (x(25), 24.4)], dk(sk, .3), .9)
    if shock:
        k = 1.12 if woman else 1.25
        cy = 50.6
        f.ellipse(32, cy, 6.2*k+1.4, 7.3+1.4, lips if woman else dk(sk, .5))
        f.ellipse(32, cy, 6.2*k, 7.3, (96, 20, 32))
        f.ellipse(32, cy+4.4, 4.4*k, 2.8, (232, 96, 96))
        f.poly([(32-4.4*k, cy-5.2), (32-2*k, cy-7), (32+2*k, cy-7), (32+4.4*k, cy-5.2), (32+4*k, cy-3.6), (32-4*k, cy-3.6)], WHITE)
        # A drop of sweat.
        f.poly([(56.5, 9.5), (59.4, 16), (53.6, 16)], (150, 214, 246))
        f.ellipse(56.5, 16.4, 2.9, 2.9, (150, 214, 246))
        f.ellipse(55.6, 16.2, 1, 1.2, (255, 255, 255))
    elif grin:
        top = [(20.5, 43.2), (26, 44.8), (32, 45.3), (38, 44.8), (43.5, 43.2)]
        low = [(41, 49), (36.5, 53), (32, 54), (27.5, 53), (23, 49)]
        f.poly(top + low, (110, 24, 34))
        f.poly([(28, 51.6), (32, 50.2), (36, 51.6), (34, 53.4), (30, 53.4)], (232, 96, 96))
        f.poly([(22.3, 44.3), (26, 45.2), (32, 45.8), (38, 45.2), (41.7, 44.3), (40, 47.8), (32, 49), (24, 47.8)], WHITE)
        f.line(top, lips, 1.7)
        f.line([(43, 45), *low, (21, 45)], lips, 1.7 if woman else 1.1)
        for s in (-1, 1):
            f.line([(32+s*13, 41.6), (32+s*11.4, 43.6)], dk(sk, .5), 1.2)
    elif woman:
        f.line([(24.5, 46.3), (29, 47.8), (35, 47.6), (40, 45)], dk(lips, .45), 1.5)
        f.poly([(27, 48.2), (36.5, 48.2), (33, 51)], lips)
    else:
        f.line([(23.5, 47), (29, 48.4), (36, 47.8), (41.5, 44.5)], dk(sk, .72), 1.8)
        f.line([(29, 51.5), (35, 51.5)], dk(sk, .28), 1.4)
    if who == 'kenji':  # a plaster on the cheek
        f.poly([(39.2, 38), (50.2, 35), (51.5, 39.8), (40.5, 42.8)], dk(sk, .35))
        f.poly([(40, 38.4), (50, 35.6), (51.1, 39.4), (41.1, 42.2)], (255, 246, 226))
        f.poly([(43.5, 37.4), (47.5, 36.3), (48.6, 40.1), (44.6, 41.2)], (240, 196, 150))
    if who == 'dex':
        f.ellipse(24, 47.5 if not shock else 58.6, 1.2, 1.2, (214, 222, 234))  # a lip stud
        f.line([(47, 6.5), (49, 12)], sk, 1.6)  # a notch in one brow
    if who == 'rosa':  # round gold glasses, over the eyes' edges
        for s in (-1, 1):
            cx, cy, rx, ry = 32+s*12.6, 22.4, 11, 12.4
            ring = [(cx + rx*cos(a*tau/28), cy + ry*sin(a*tau/28)) for a in range(29)]
            f.line([(a+.7, b+.9) for a, b in ring], dk(sk, .45), 1.6)
            f.line(ring, (236, 178, 48), 1.9)
            f.line([(cx-rx*.75, cy-ry*.62), (cx-rx*.35, cy-ry*.88)], (255, 240, 170), 1.7)
        f.line([(30.4, 20.6), (32, 19.6), (33.6, 20.6)], (236, 178, 48), 1.9)
    if who == 'sal':  # his bald crown carries on from the top of the face
        m = Image.new('L', f.im.size, 0)
        for y in range(9*X):
            ImageDraw.Draw(m).line((0, y, 64*X, y), fill=int(255*(1-y/(9*X))))
        f.im = Image.composite(Image.new('RGB', f.im.size, sk), f.im, m)
    return f.done()


def mask_face(who, mood):
    c = rgb(MASKS[who])
    f = Face(c)
    f.soft(lambda d: oval(d, 32, 20, 20, 18, 150), mix(c, (255, 255, 255), .6), 7)
    f.soft(lambda d: d.rectangle((0, 56*X, 64*X, 64*X), fill=190), mix(c, (50, 40, 80), .4), 3)
    grin, shock = mood == 'grin', mood == 'shock'
    if who == 'bones':
        dark, edge = (34, 28, 48), mix(c, (90, 60, 60), .5)
        for s in (-1, 1):
            x = lambda v, s=s: 32 + s*v
            f.soft(lambda d: oval(d, x(13), 41, 6, 5, 170), mix(c, (110, 80, 90), .5), 2)
            f.ellipse(x(12.5), 23, 9.6, 11 if shock else 9.6, edge)
            f.ellipse(x(12.5), 23, 8.8, 10.4 if shock else 8.8, dark)
            if grin:  # laughing sockets
                f.poly([(x(2), 28), (x(12.5), 23.5), (x(23), 28), (x(23), 36), (x(2), 36)], c)
            r = 1.9 if shock else 3
            f.ellipse(x(11.5), 21 if grin else 23.5, r+1, r+1, (200, 50, 20))
            f.ellipse(x(11.5), 21 if grin else 23.5, r, r, (255, 122, 42))
            f.ellipse(x(11.5)+.8, 20 if grin else 22.4, .9, .9, (255, 240, 200))
        f.poly([(32, 33), (28.6, 39), (31, 40), (32, 38.6), (33, 40), (35.4, 39)], dark)
        if shock:
            f.ellipse(32, 52, 10.5, 8.6, dark)
            f.rect(24, 43.6, 40, 47, c), f.rect(25, 57.5, 39, 60.5, c)
            for v in (27, 30.3, 33.6, 36.9):
                f.line([(v, 43.6), (v, 47)], dark, .9), f.line([(v, 57.5), (v, 60.5)], dark, .9)
        else:
            up = 3 if grin else 0
            arc = [(16, 47-up), (24, 50), (32, 51), (40, 50), (48, 47-up)]
            f.line([(a, b+3) for a, b in arc], edge, 1.2)
            f.line(arc, dark, 1.8)
            for a, b in ((19, 48.4-up*.6), (23.5, 49.8), (28, 50.6), (32, 51), (36, 50.6), (40.5, 49.8), (45, 48.4-up*.6)):
                f.line([(a, b-3.4), (a, b+3.4)], dark, 1)
    if who == 'robot':
        k = (59, 72, 88)
        f.rect(0, 33, 64, 34, mix(c, k, .5))
        f.rect(5, 11, 59, 32, k), f.rect(7, 13, 57, 30, (20, 26, 38))
        f.rect(8, 14, 56, 16, (48, 62, 84))
        for s in (-1, 1):
            x = lambda v, s=s: 32 + s*v
            if grin:
                for w, q in ((4, (170, 28, 20)), (2.2, (255, 74, 46))):
                    f.line([(x(5.5), 26), (x(12), 18.5), (x(18.5), 26)], q, w)
            elif shock:
                f.ellipse(x(12), 22, 7, 7, (255, 74, 46)), f.ellipse(x(12), 22, 4, 4, (20, 26, 38)), f.ellipse(x(12), 22, 1.8, 1.8, (255, 220, 170))
            else:
                a, b = sorted((x(6), x(18)))
                f.rect(a, 18, b, 27, (170, 28, 20)), f.rect(a+1.2, 19, b-1.2, 26, (255, 74, 46)), f.rect(a+3, 20, a+6, 22.5, (255, 226, 180))
        for a, b in ((4, 38), (60, 38), (4, 56), (60, 56)):
            f.ellipse(a, b, 1.6, 1.6, k)
        if shock:
            f.rect(22, 42, 42, 59, k), f.rect(24, 44, 40, 57, (20, 26, 38))
        else:
            f.rect(16, 43, 48, 55, k)
            for v in range(18, 47, 5):
                up = abs(v+1.5-32)/16*4 if grin else 0
                f.rect(v, 45.5-up*.4, v+3, 53-up, (255, 178, 30) if grin else mix(c, (255, 255, 255), .35))
    if who == 'astro':
        f.rect(0, 0, 64, 64, c)
        f.soft(lambda d: d.rectangle((0, 54*X, 64*X, 64*X), fill=200), mix(c, (60, 70, 110), .4), 3)
        f.d.rounded_rectangle((2*X, 6*X, 62*X, 54*X), 13*X, fill=(141, 153, 173))
        gold = Image.new('RGB', f.im.size)
        for y in range(64*X):
            t = y/(64*X)
            q = mix((255, 236, 150), (255, 186, 44), min(1, t*2.2)) if t < .45 else mix((255, 186, 44), (150, 66, 26), (t-.45)/.45 if t < .9 else 1)
            ImageDraw.Draw(gold).line((0, y, 64*X, y), fill=q)
        m = Image.new('L', f.im.size, 0)
        ImageDraw.Draw(m).rounded_rectangle((5*X, 9*X, 59*X, 51*X), 11*X, fill=255)
        f.im.paste(gold, mask=m)
        f.d = ImageDraw.Draw(f.im)
        # The street in the visor: a horizon, and a glare that moves with the mood.
        f.poly([(8, 40), (18, 34), (24, 37), (34, 31), (44, 37), (56, 33), (57, 44), (50, 50), (14, 50), (7, 45)], (150, 74, 36))
        v = 8 if grin else -4 if shock else 0
        f.poly([(16+v, 11), (25+v, 11), (15+v, 32), (8+max(0, v), 30)], (255, 252, 226))
        f.poly([(29+v, 11), (32+v, 11), (21+v, 34), (18+v, 34)], (255, 246, 200))
        if grin:
            f.line([(22, 41), (27, 45), (37, 45), (42, 41)], (255, 236, 150), 2.2)
        if shock:
            f.line([(44, 10), (41, 18), (47, 23), (42, 31), (49, 38)], (255, 250, 230), 1.5), f.line([(47, 23), (55, 20)], (255, 250, 230), 1.3)
    return f.done()


def texture():
    sheet = Image.new('RGB', (W, H*len(ROWS)))
    for i, who in enumerate(ROWS):
        strip = Image.new('RGB', (W, H), rgb(MASKS.get(who, 'ffffff')) if who in MASKS else rgb(RIDERS[who]['tone']))
        if who != 'ninja':
            for k, mood in enumerate(MOODS):
                strip.paste(rider_face(who, mood) if who in RIDERS else mask_face(who, mood), (64*k, 0))
        q, r = strip.load(), RIDERS.get(who, {})
        sk, hr = rgb(r['tone'] if r else MASKS[who]), rgb(r.get('hair', '404040'))
        for y in range(32):
            for x in range(32):
                # Hair: painted strands with a band of shine. Pepper's and Otis' is curly.
                strand = [0, .10, .22, .06, -.12, 0, .26, .12][(x + y//11) % 8]
                shine = max(0, 1 - abs(y-9-2*sin(x*.8))/4.5)
                c = dk(hr, .10 + max(0, y-14)/18*.34 + max(0, strand)) if strand >= 0 else lt(hr, -strand)
                q[192+x, y] = mix(c, lt(hr, .5), shine*.62)
                if who in ('pepper', 'otis'):
                    k = 1 if who == 'pepper' else 1.7
                    a = sin((x + 3*sin(y*.8))*.8*k)*cos((y + 2*sin(x*.4))*.8*k)
                    q[192+x, y] = mix(dk(hr, .32), lt(hr, .24), max(0, min(1, .45+.6*a)))
                q[224+x, y] = mix(lt(sk, .1), dk(sk, .12), y/31)
                e = hypot((x-15)/11, (y-15)/14)
                q[192+x, 32+y] = dk(sk, .45) if .45 < e < .68 else mix(sk, (255, 100, 80), .18)
        scalp = mix(sk, (84, 84, 84), .3)  # Dex: a shaved head
        for k, c in enumerate([rgb(r.get('a', MASKS.get(who, '808080'))), scalp if who == 'dex' else (255, 244, 220), (34, 24, 34),
                               (255, 200, 60)]):
            for y in range(16):
                for x in range(16):
                    q[224+k % 2*16+x, 32+k//2*16+y] = mix(lt(c, .25), dk(c, .3), y/15)
        # 64 colors to a face, in the console's 15 bits.
        for x0 in range(0, W, 64):
            box = (x0, 0, x0+64, 64)
            strip.paste(strip.crop(box).quantize(64, kmeans=3, dither=Image.Dither.NONE).convert('RGB').point(lambda v: v >> 3 << 3 | v >> 5), box)
        sheet.paste(strip, (0, H*i))
    return sheet


def box(x0, y0, x1, y1): return x0+.5, y0+.5, x1-.5, y1-.5


HAIR, SKIN, EAR = box(192, 0, 224, 32), box(224, 0, 256, 32), box(194, 34, 222, 62)
ACCENT, CREAM, SOOT, GOLD = box(224, 32, 240, 48), box(240, 32, 256, 48), box(224, 48, 240, 64), box(240, 48, 256, 64)

# --- heads ------------------------------------------------------------------------------------------
# Bottom to top: y, then half a section (x, z) from the front centre to the back centre.
SECTIONS = [
    (.340, [(0, .205), (.030, .200), (.060, .140), (.075, .05), (.05, -.02), (0, -.045)]),
    (.352, [(0, .250), (.030, .243), (.068, .175), (.095, .06), (.075, -.04), (0, -.075)]),
    (.405, [(0, .266), (.062, .246), (.118, .175), (.140, .06), (.11, -.07), (0, -.105)]),
    (.455, [(0, .268), (.078, .250), (.146, .180), (.162, .065), (.110, -.08), (0, -.12)]),
    (.515, [(0, .256), (.082, .246), (.152, .182), (.168, .07), (.110, -.08), (0, -.13)]),
    (.565, [(0, .266), (.084, .254), (.150, .186), (.170, .07), (.110, -.08), (0, -.13)]),
    (.625, [(0, .255), (.080, .242), (.140, .175), (.165, .07), (.110, -.08), (0, -.125)]),
]
NOSE_Y, NOSE_Z = .448, .256


def rings(jaw, grow=0.0):
    out = []
    for y, half in SECTIONS:
        k = 1 + (jaw-1)*max(0, min(1, (.50-y)/.12))
        half = [(x*k*(1+grow), .07 + (z-.07)*(1+grow)) for x, z in half]
        out.append([(x, y, z) for x, z in half] + [(-x, y, z) for x, z in half[4:0:-1]])
    return out


def crown(r):
    """Sal's bald top, as rings above the last section."""
    return [r[-1]] + [[(x*k, y, .07+(z-.07)*k) for x, _, z in r[-1]] for y, k in ((.69, .88), (.735, .58), (.752, .2))]


def neck(g):
    """Skin from inside the collar up into the head, wide enough that the head never looks loose."""
    z0, bottom = .035, SECTIONS[0][0]
    hoops = [(1.595-BODY_Y, .045, 1.25), (1.675-BODY_Y, .05, 1.02), (head((0, bottom, 0))[1]+.05, .085, 1.0)]
    rows = [[unhead((.062*k*sin(tau*(j-.5)/8), y, z-.0695*k*cos(tau*(j-.5)/8))) for j in range(8)] for y, z, k in hoops]
    g.loft(rows, lambda i, j: flat(SKIN))
    return {tuple(round(v, 4) for v in p) for ring in rows for p in ring}


def build_head(who, nose=True, jaw=.92):
    g = Geo(75)
    r = rings(jaw)

    def on_face(p): return min(63.4, max(.6, 32 + p[0]/.17*32)), min(63.4, max(.6, (.625-p[1])/.31*64))

    def uv(i, j):
        k = (j+1) % 10
        return [on_face(p) for p in (r[i][j], r[i][k], r[i+1][k], r[i+1][j])] if j in (0, 1, 2, 7, 8, 9) else flat(SKIN)
    g.loft(r, uv)
    for j in range(10):
        g.tri([(0, SECTIONS[0][0]-.004, .08), r[0][j], r[0][(j+1) % 10]], flat(SKIN)[:3], (0, .5, .08))
    if nose:
        w, out, top = (.017, .026, .505) if RIDERS[who].get('w') else (.024, .036, .515)
        y, z, s = NOSE_Y, NOSE_Z, flat(SKIN)[:3]
        bridge, tip, under = (0, top, .252), (0, y+.006, z+out), (0, y-.012, z+.010)
        for side in (-1, 1):
            wing = (side*w, y-.006, z+.006)
            g.tri([bridge, wing, tip], s, (0, .47, .2))
            g.tri([wing, under, tip], s, (0, .47, .2))
    in_neck = neck(g)
    low, chin = SECTIONS[0][0]+.004, SECTIONS[1][0]+.004
    g.shade = lambda p: ((.62 if p[1] > .30 else .8) if tuple(round(v, 4) for v in p) in in_neck
                         else .62 if p[1] < low else .85 if p[1] < chin else 1)
    if who == 'sal':  # smooth the seam to the bald crown, which is part of his hair
        c = Geo()
        c.loft(crown(r), lambda i, j: flat(SKIN), (0, 1))
        g.ghosts = c.faces
    return g


def build_ears(who):
    g = Geo(60)
    s = flat(SKIN)
    x0, y0, x1, y1 = EAR
    for q in (-1, 1):
        o = [(q*.166, .535, .075), (q*.226, .553, .040), (q*.228, .492, .030), (q*.178, .432, .066)]
        b = [(q*.160, .53, .02), (q*.160, .45, .02)]
        g.quad(o, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], (0, .5, -.1))
        g.tri([o[0], o[1], b[0]], s[:3], (q*.1, .45, .05))
        g.quad([o[1], o[2], b[1], b[0]], s, (0, .5, .1))
        g.tri([o[2], o[3], b[1]], s[:3], (q*.1, .55, .05))
        if who in ('pepper', 'dex', 'rosa'):
            r = .024 if who == 'pepper' else .014  # the top sits inside the lobe
            g.ball((q*.184, .432-r*.6, .062), r, 5, 3, GOLD if who != 'dex' else ACCENT)
    return g


def strands(n, m, v0=0, v1=32, tile=None):
    """Hair wrapped twice round n columns, so the strands stay fine. v0 and v1 are the hair tile's rows at the top
    and bottom."""
    x0, y0, x1, y1 = tile or HAIR
    half = n//2

    def uv(i, j):
        a, b = x0 + (x1-x0)*(j % half)/half, x0 + (x1-x0)*(j % half+1)/half
        lo, hi = (y0 + (y1-y0)*(v1 + (v0-v1)*t)/32 for t in (i/m, (i+1)/m))
        return [(a, lo), (b, lo), (b, hi), (a, hi)]
    return uv


# --- hair -------------------------------------------------------------------------------------------
def cap(g, k=1.0, low=.43, top=.752, box_=HAIR):
    """The mass of hair, open at the face."""
    profile = [(low, .90), (.50, .98), (.585, 1.0), (.665, .92), (.72, .66), (top, .2)]
    rows = [[(.178*k*s*sin(tau*(j-.5)/10)*1.06, y, .05-.198*k*s*cos(tau*(j-.5)/10)) for j in range(10)] for y, s in profile]
    g.loft(rows, strands(10, len(profile)-1, tile=box_), (0, 1), skip=lambda i, j: i < 2 and j in (3, 4, 5, 6))


def under(g, box_=HAIR, top=None):
    """What headgear leaves visible: a close shell, at least .012 inside the helmet."""
    rows = [ellipse(*r) for r in ((.42, .05, .155, .165), (.46, .05, .188, .195), (.60, .06, .190, .205), (.675, .06, .145, .165),
                                  (.702, .06, .080, .090))]
    rows[2][4], rows[2][5] = (.08, .60, .266), (-.08, .60, .266)
    a, b = strands(8, 4, tile=box_), strands(8, 4, tile=top or box_)
    g.loft(rows, lambda i, j: (a if i < 2 else b)(i, j), (0, 1), skip=lambda i, j: i < 2 and j in (3, 4, 5))


def burns(g, x=.160, tip=.46, w=.030, z=.165, box_=HAIR):
    """A lock in front of each ear, closing the hair's front edge onto the cheek."""
    for q in (-1, 1):
        g.clump([(q*x, .59, z), (q*(x+.006), (.59+tip)/2, z-.002), (q*(x-.004), tip, z+.003)], [w, w*.95, .003], .55, box_, (q, 0, .5))


def hoop(g, k, y0, y1, box_=ACCENT):
    """A headband round the hair."""
    rows = [[(.1887*k*sin(tau*(j-.5)/10), y, .054-.198*k*cos(tau*(j-.5)/10)) for j in range(10)] for y in (y0, y1)]
    g.loft(rows, lambda i, j: wrap(box_, 1, 1)(0, 0))


def locks(g, rows, out=(0, .35, 1), thick=.55):
    for pts, widths in rows:
        g.clump(pts, widths, thick, HAIR, out)


def marco():
    g, u = Geo(50), Geo(50)
    cap(g, 1.06)
    for x0, x1, y1 in ((-.13, -.10, .575), (-.05, -.005, .555), (.05, .10, .575)):
        g.clump([(x0*.8, .70, .16), (x0, .665, .255), (x1, y1, .285)], [.06, .062, .002], .6, HAIR)
    for a, b in (((0, .72, .16), (.10, .84, .24)), ((-.07, .70, .06), (-.08, .83, .02)), ((.08, .70, .03), (.12, .80, -.10)),
                 ((0, .68, -.06), (-.02, .74, -.22)), ((-.10, .60, -.08), (-.14, .60, -.22)), ((.10, .58, -.08), (.12, .55, -.22))):
        g.clump([a, add(lerp(a, b, .5), (0, .02, 0)), b], [.075, .06, .002], .8, HAIR, (0, 1, .2) if a[1] > .69 else (0, .3, -1))
    burns(g, .165, .45, .034, .15)
    under(u)
    burns(u, .148, .455, .026)
    return g, u


def pepper():
    g, u = Geo(50), Geo(50)
    cap(g, 1.06)
    hoop(g, 1.09, .612, .668)
    puffs = [(-.20, .47, 0, .105), (.20, .47, 0, .105), (0, .46, -.13, .13), (0, .775, .05, .145), (.135, .735, .04, .115),
             (-.135, .735, .04, .115), (0, .70, -.09, .14), (.075, .735, .150, .100), (-.075, .74, .150, .105)]
    under(u)
    for geo, balls in ((g, puffs), (u, [(-.185, .40, -.01, .085), (.185, .40, -.01, .085), (0, .39, -.12, .11)])):
        for i, (x, y, z, r) in enumerate(balls):
            geo.ball((x, y, z), r, 7, 4, HAIR, (1, .92, 1), i)
    burns(g, .160, .46, .030, .168)
    burns(u, .148, .46, .026)
    return g, u


def roxy():
    g, u, s = Geo(50), Geo(50), Geo(50)
    cap(g, 1.07)
    top = (.03, .735, .12)
    locks(g, [([top, (-.06, .70, .25), (-.135, .60, .275), (-.165, .535, .225)], [.05, .075, .055, .002]),
              ([top, (.03, .695, .262), (-.01, .565, .300)], [.05, .062, .002]),
              ([top, (.11, .69, .235), (.155, .60, .25), (.170, .53, .215)], [.05, .065, .048, .002])])
    under(u)
    for geo, x in ((g, 0), (u, -.016)):
        for q in (-1, 1):
            geo.clump([(q*(.168+x), .59, .165), (q*(.182+x), .49, .165), (q*.178, .39, .175), (q*.150, .31, .19)],
                      [.034, .040, .030, .002], .6, HAIR, (q, 0, .4))
        geo.tube([((0, .45, -.115), .055, .055), ((0, .455, -.20), .062, .062)], 8, ACCENT)
    for tip, w in (((0, .60, -.46), .075), ((.14, .47, -.47), .075), ((-.14, .48, -.47), .075), ((.05, .30, -.45), .085),
                   ((-.06, .20, -.39), .075)):
        a = (0, .455, -.17)
        s.clump([a, add(lerp(a, tip, .5), (0, .055, -.02)), tip], [.045, w, .002], .6, HAIR, (0, .7, -.7))
    return g, u, (s, (0, .45, -.19))


def luna():
    g, u, s = Geo(50), Geo(50), Geo(50)
    cap(g, 1.06)
    for q in (-1, 1):  # parted in the middle
        locks(g, [([(q*.012, .745, .10), (q*.055, .705, .245), (q*.125, .625, .268), (q*.170, .515, .215)], [.045, .066, .056, .003]),
                  ([(q*.012, .73, .14), (q*.028, .70, .258), (q*.062, .60, .292)], [.03, .04, .002])])
    burns(g, .168, .40, .034, .155)
    under(u)
    burns(u, .150, .40, .026)
    for q in (-1, 1):
        path = [(.11, .40, -.095), (.165, .325, -.165), (.205, .225, -.225), (.22, .12, -.255), (.22, .015, -.268)]
        for i, (x, y, z) in enumerate(path):
            s.ball((q*x, y, z), .070-.004*i, 6, 3, HAIR, (1, 1.05, 1), i*.5)
        s.tube([((q*.22, -.040, -.27), .034, .034), ((q*.22, -.075, -.27), .034, .034)], 5, ACCENT)
        s.clump([(q*.22, -.07, -.27), (q*.225, -.13, -.275), (q*.22, -.21, -.27)], [.03, .048, .002], .9, HAIR, (0, 0, -1))
    return g, u, (s, (0, .41, -.09))


def bob(rows, g):
    """Hair down to the jaw, open at the face."""
    r = [ellipse(y, z, w, d, 10) for y, z, w, d in rows]
    g.loft(r, strands(10, len(r)-1, 16), skip=lambda i, j: j in (3, 4, 5, 6))


def bianca():
    g, u = Geo(50), Geo(50)
    cap(g, 1.08, .46)
    bob([(.285, .055, .175, .190), (.335, .045, .226, .226), (.44, .045, .222, .222), (.55, .05, .206, .214)], g)
    locks(g, [([(0, .74, .12), (x0, .69, .262), (x1, .572, .292)], [.045, .05, .012])
              for x0, x1 in ((-.115, -.125), (-.040, -.045), (.040, .042), (.115, .122))])
    under(u)
    bob([(.285, .055, .172, .188), (.335, .045, .220, .222), (.44, .05, .192, .205)], u)
    for geo in (g, u):
        for q in (-1, 1):
            geo.clump([(q*(.168 if geo is g else .152), .57, .165), (q*.186, .44, .160), (q*.178, .33, .175), (q*.125, .285, .20)],
                      [.036, .050, .046, .004], .55, HAIR, (q, 0, .5))
    return g, u


def rosa():
    g, u = Geo(50), Geo(50)
    cap(g, 1.06)
    for q in (-1, 1):
        locks(g, [([(q*.02, .745, .08), (q*.075, .705, .235), (q*.145, .615, .250), (q*.176, .53, .19)], [.05, .078, .062, .003])])
    g.ball((0, .775, .03), .135, 9, 5, HAIR, (1.1, .78, 1.05))
    g.ball((0, .885, -.01), .085, 8, 4, HAIR, (1.05, .8, 1))
    g.tube([((-.18, .90, -.02), .011, .011), ((.17, .775, .02), .011, .011)], 5, ACCENT)
    g.ball((-.188, .904, -.02), .028, 6, 4, ACCENT)
    under(u)
    for geo, x, y in ((g, .186, .49), (u, .172, .40)):
        for q in (-1, 1):
            geo.ball((q*x, y, .13), .046, 6, 4, HAIR, turn=q)
            geo.ball((q*(x-.004), y-.062, .125), .036, 6, 4, HAIR, turn=q*2)
    burns(u, .148, .44, .026)
    return g, u


def coco():
    g, u = Geo(50), Geo(50)
    cap(g, 1.06)
    for q in (-1, 1):
        g.ball((q*.165, .805, .02), .112, 8, 5, HAIR, (1, .95, 1), q)
        g.tube([((q*.118, .70, .04), .078, .078), ((q*.138, .735, .034), .070, .070)], 8, ACCENT)
    locks(g, [([(0, .74, .12), (x0, .695, .262), (x1, .568, .292)], [.045, w, .003])
              for x0, x1, w in ((-.108, -.135, .056), (-.02, -.055, .056), (.07, .045, .054), (.13, .140, .045))])
    under(u)
    for geo, x in ((g, .170), (u, .152)):
        for q in (-1, 1):
            geo.clump([(q*x, .575, .175), (q*.180, .46, .175), (q*.172, .34, .185), (q*.150, .24, .19)], [.030, .038, .030, .002], .6, HAIR, (q, 0, .5))
    return g, u


def otis():
    g, u = Geo(40), Geo(50)
    cap(g, 1.03, top=.735)
    hoop(g, 1.055, .612, .634)
    r = [[(x*.96, y, .055+(z-.055)*.96) for x, y, z in ellipse(y, .055, w, d, 12)] for y, w, d in
         ((.64, .188, .200), (.73, .200, .212), (.83, .206, .218), (.852, .190, .200))]
    g.loft(r, strands(12, 3), (0, 1))
    under(u)
    burns(g, .158, .48, .024, .155)
    burns(u, .148, .48, .022)
    return g, u


def kenji():
    g, u = Geo(50), Geo(50)
    cap(g, 1.05)
    hoop(g, 1.085, .585, .632)
    for k, (x, y, z, dx, dy, dz) in enumerate((
            (0, .67, .19, .02, .17, .15), (-.10, .67, .15, -.12, .15, .11), (.10, .67, .15, .14, .14, .09), (0, .72, .06, 0, .23, .0),
            (-.11, .69, .04, -.17, .14, -.01), (.11, .69, .04, .17, .14, -.03), (-.08, .67, -.05, -.10, .13, -.17),
            (.09, .66, -.05, .10, .12, -.17), (0, .60, -.09, .01, .06, -.21), (-.09, .53, -.08, -.08, -.02, -.15), (.09, .53, -.08, .08, -.02, -.15))):
        a, b = (x, y-.03, z), (x+dx, y+dy, z+dz)
        g.clump([a, add(lerp(a, b, .45), (0, .012, 0)), b], [.082, .064, .002], .9, HAIR, (0, .3, -1) if dy < .1 else (0, .3, 1))
    # The band's knot and tails.
    g.ball((0, .605, -.17), .026, 6, 4, ACCENT)
    for q in (-1, 1):
        g.both([(q*.006, .605, -.18), (q*.05, .52, -.225), (q*.085, .47, -.235), (q*.040, .585, -.185)], flat(ACCENT))
    under(u)
    burns(g, .160, .47, .028, .162)
    burns(u, .148, .47, .026)
    return g, u


def sal():
    g, u = Geo(75), Geo(50)
    rows = [[(1.05*k*.1806*sin(tau*(j-.5)/10), y, .045-.1995*k*cos(tau*(j-.5)/10)) for j in range(10)]
            for y, k in ((.42, .86), (.48, 1.0), (.56, 1.03), (.60, .98))]
    g.loft(rows, strands(10, 3), skip=lambda i, j: j in (3, 4, 5, 6))
    r = rings(RIDERS['sal']['jaw'])
    g.loft(crown(r), lambda i, j: flat(SKIN), (0, 1))
    c = Geo()
    c.loft(r, lambda i, j: flat(SKIN))
    g.ghosts = c.faces
    burns(g, .160, .43, .034, .155)
    under(u, top=SKIN)
    burns(u, .148, .43, .028)
    return g, u


def viggo():
    g, u = Geo(50), Geo(50)
    cap(g, 1.08, .46)
    for geo, k in ((g, 1), (u, .955)):
        bob([(.20, .0, .150, .175), (.27, .01, .205*k, .222), (.40, .03, .215*k, .218), (.50 if geo is g else .45, .045, .206*(k if geo is g else .92), .212*k)], geo)
        for q in (-1, 1):
            geo.clump([(q*(.166 if geo is g else .150), .57, .16), (q*.186, .43, .150), (q*.180, .30, .150), (q*.150, .19, .16)],
                      [.034, .046, .044, .004], .55, HAIR, (q, 0, .5))
    for q in (-1, 1):
        locks(g, [([(q*.014, .745, .10), (q*.060, .705, .245), (q*.140, .625, .255), (q*.182, .50, .19)], [.05, .072, .060, .004])])
    under(u)
    return g, u


def dex():
    g, u = Geo(60), Geo(60)
    cap(g, 1.0, box_=CREAM)
    for k, (z, y, h) in enumerate(((.205, .665, .17), (.14, .70, .22), (.07, .72, .25), (-.005, .71, .25), (-.07, .66, .23), (-.115, .57, .19))):
        a = (z-.075)*1.5
        g.clump([(0, y-.05, z), (0, y+h*.55, z+a*h*.55), (0, y+h, z+a*h)], [.056, .058, .004], .6, HAIR, (1, 0, 0))
    under(u, CREAM)
    return g, u


HAIRDOS = dict(marco=marco, pepper=pepper, roxy=roxy, sal=sal, luna=luna, bianca=bianca, rosa=rosa, coco=coco, otis=otis,
               kenji=kenji, viggo=viggo, dex=dex)


def moustache(g, y, reach, thick):
    z = .286
    for q in (-1, 1):
        g.clump([(0, y+.004, z+.012), (q*reach*.34, y+.004, z+.004), (q*reach*.69, y-.018, z-.035), (q*reach, y+.012, z-.07)],
                [thick*.78, thick, thick*.72, .002], .75, HAIR)


def beards():
    s, v = Geo(50), Geo(50)
    moustache(s, .425, .145, .036)
    moustache(v, .428, .115, .030)
    # Viggo's full beard hangs from the jaw. It leaves the mouth free, so his face can change.
    def section(y, z, w, d, lift):
        """Half an ellipse round the chin; its ends rise by `lift` toward the ears."""
        return [(w*sin(a), y + lift*abs(sin(a))**2.2, z + d*cos(a)) for a in (-1.45, -1.0, -.5, 0, .5, 1.0, 1.45)]
    rows = [section(.388, .06, .158, .205, .13), section(.365, .06, .172, .242, .10), section(.31, .07, .160, .232, .06),
            section(.245, .095, .115, .175, .02), section(.175, .15, .030, .070, 0)]
    for i in range(len(rows)-1):
        for j in range(6):
            uv = wrap(HAIR, 6, 4)(3-i, j)
            v.quad([rows[i+1][j], rows[i+1][j+1], rows[i][j+1], rows[i][j]], uv, (0, rows[i][3][1]+.02, .0))
    v.tube([((0, .182, .20), .030, .036), ((0, .155, .205), .027, .033)], 6, GOLD)
    v.clump([(0, .16, .205), (0, .12, .213), (0, .07, .208)], [.024, .034, .002], .8, HAIR)
    return {'sal': s, 'viggo': v}


def ninja():
    """Cloth over the brow and from the nose down. Between them the rider's own eyes show."""
    g = Geo(60)
    r = rings(1.16, .045)
    for ring in r[2:4]:  # over the nose
        ring[0] = (0, ring[0][1], .306)
    top = [(x, .505 if abs(x) < .1 else .512, z) for x, _, z in r[3]]
    lower = r[:4] + [top]
    g.loft(lower, wrap(SKIN, 10, 4), (1, 0))
    brow = [[(x*1.0, y, z) for x, _, z in r[5]] for y in (.578, .60)] + [r[6]]
    g.loft(brow, wrap(SKIN, 10, 2))
    n = len(lower)-1
    for j in range(10):  # a fold along each edge
        g.quad([lower[n][j], lower[n][(j+1) % 10], *(tuple((q[0]*.93, q[1]-.006, .07+(q[2]-.07)*.93)) for q in (lower[n][(j+1) % 10], lower[n][j]))],
               flat(ACCENT), (0, .3, .07))
    return g


# --- assembly ---------------------------------------------------------------------------------------
def main():
    sheet = texture()
    out = Glb('Heads', sheet, small=True)
    lift = lambda p: add(head(p), (0, BODY_Y, 0))
    counts = {}

    def node(name, geo, row, column=0, hinge=None):
        shift = lambda u: (u[0] + 64*column if u[0] < 64 else u[0], u[1] + H*ROWS.index(row))
        counts[name] = out.node(name, geo, lift(hinge) if hinge else (0, BODY_Y, 0), lift, shift)

    for who in [*RIDERS, 'bones', 'astro', 'robot']:
        geo = build_head(who, who in RIDERS, RIDERS.get(who, {}).get('jaw', .92 if who in RIDERS else 1.0))
        for k, mood in enumerate(MOODS):
            node(f'head.{who}' + (f'.{mood}' if k else ''), geo, who, k)
    for who in RIDERS:
        full, covered, *swing = HAIRDOS[who]()
        node(f'ears.{who}', build_ears(who), who)
        node(f'hair.{who}', full, who)
        node(f'hair.{who}.flat', covered, who)
        if swing:
            node(f'hair.{who}.swing', swing[0][0], who, hinge=swing[0][1])
    for who, geo in beards().items():
        node(f'face.{who}', geo, who)
    node('mask.ninja', ninja(), 'ninja')
    for who in RIDERS:
        parts = {k.removeprefix(who): v for k, v in counts.items() if k.split('.')[1] == who and 'grin' not in k and 'shock' not in k}
        bare = sum(v for k, v in parts.items() if not k.endswith('.flat'))
        print(f'{who}: {bare} bare-headed, {parts}')
        assert bare <= 900, who
    print('mask.ninja', counts['mask.ninja'], '|', out.save(GLB), 'bytes')
    if len(sys.argv) > 1:
        sheet.crop((0, 0, 192, H*15)).resize((192*4, H*15*4), Image.NEAREST).save(sys.argv[1])


if __name__ == '__main__':
    main()
