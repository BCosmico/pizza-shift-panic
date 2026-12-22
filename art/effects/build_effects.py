"""Procedural PSX-style effect atlas and lettering textures. Run: python art/effects/build_effects.py"""
import math, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

OUT = Path(__file__).parent
C = 32
COLS, ROWS = 8, 6
rnd = random.Random(7)

def cell():
    im = Image.new('RGBA', (C, C), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)

def blob(d, cx, cy, rx, ry, col, wob=0.18, seed=0):
    r = random.Random(seed); pts = []
    for i in range(14):
        a = i / 14 * math.tau; k = 1 + r.uniform(-wob, wob)
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    d.polygon(pts, fill=col)

def flame(f):
    im, d = cell(); s = 0.7 + 0.1 * (f % 3) + 0.05 * f / 5; flick = (-1) ** f
    layers = [((120, 20, 40, 255), 1.0, 14), ((240, 90, 30, 255), 0.82, 12), ((255, 170, 40, 255), 0.62, 9), ((255, 235, 120, 255), 0.4, 6), ((255, 255, 235, 255), 0.2, 3)]
    for col, k, w in layers:
        h = 28 * s * k; hw = w * (0.8 + 0.1 * s)
        tip = 31 - h; pts = [(16 - hw, 28), (16 - hw * .8, 22), (16 - hw * .35 + flick, tip + h * .3), (16 + flick * 1.5, tip), (16 + hw * .35 + flick, tip + h * .3), (16 + hw * .8, 22), (16 + hw, 28), (16, 31)]
        d.polygon(pts, fill=col)
    for i in range(3):
        ex, ey = 4 + rnd.randint(0, 22), 2 + rnd.randint(0, 10); d.rectangle([ex, ey, ex + 1, ey + 1], fill=(255, 200, 60, 255))
    return im

def smoke(f):
    im, d = cell(); t = f / 5; r = 5 + 10 * t; a = int(230 * (1 - t * 0.85))
    base = (int(120 - 30 * t), int(100 - 20 * t), int(140 - 20 * t))
    blob(d, 16, 16, r, r * .9, base + (a,), seed=f)
    blob(d, 14, 14, r * .6, r * .55, (base[0] + 45, base[1] + 40, base[2] + 45, a), seed=f + 9)
    return im

def spark(f):
    im, d = cell()
    if f == 0: d.rectangle([14, 14, 18, 18], fill=(255, 220, 90, 255)); d.rectangle([15, 15, 17, 17], fill=(255, 255, 230, 255))
    else: d.polygon([(16, 5), (19, 16), (16, 27), (13, 16)], fill=(255, 130, 40, 255)); d.polygon([(16, 9), (18, 16), (16, 23), (14, 16)], fill=(255, 235, 140, 255))
    return im

def dust(f):
    im, d = cell(); t = (f + 1) / 3; rx = 6 + 9 * t; a = int(240 * (1 - t * .7))
    for i in range(7):
        ang = i / 7 * math.tau
        blob(d, 16 + math.cos(ang) * rx * .7, 18 + math.sin(ang) * rx * .35, 3 + 2 * t, 3 + 2 * t, (190, 160, 120, a), seed=i + f * 7)
    return im

def star(f):
    im, d = cell(); t = (f + 1) / 3; n = 8; R = 6 + 9 * t
    pts = []
    for i in range(n * 2):
        a = i / (n * 2) * math.tau; rr = R if i % 2 == 0 else R * .38
        pts.append((16 + math.cos(a) * rr, 16 + math.sin(a) * rr))
    d.polygon(pts, fill=(255, 120, 40, 255)); d.polygon([(16 + (x - 16) * .6, 16 + (y - 16) * .6) for x, y in pts], fill=(255, 230, 90, 255))
    d.ellipse([12, 12, 20, 20], fill=(255, 255, 240, 255)); return im

def plank():
    im, d = cell(); d.polygon([(3, 10), (28, 4), (30, 10), (5, 17)], fill=(184, 120, 60, 255)); d.line([(4, 13), (29, 7)], fill=(120, 70, 36, 255)); d.polygon([(26, 5), (30, 10), (28, 11)], fill=(230, 190, 120, 255)); return im
def slice_():
    im, d = cell(); d.polygon([(5, 6), (27, 10), (14, 28)], fill=(240, 190, 90, 255)); d.polygon([(8, 9), (24, 12), (14, 24)], fill=(225, 80, 60, 255))
    for p in [(13, 13), (18, 15), (14, 19)]: d.rectangle([p[0], p[1], p[0] + 2, p[1] + 2], fill=(150, 30, 40, 255))
    return im
def boxbit():
    im, d = cell(); d.polygon([(6, 8), (26, 6), (24, 24), (8, 22)], fill=(250, 232, 190, 255)); d.line([(6, 8), (26, 6), (24, 24), (8, 22), (6, 8)], fill=(200, 60, 55, 255)); d.rectangle([14, 13, 18, 16], fill=(200, 60, 55, 255)); return im
def yellow_star():
    im, d = cell(); d.polygon([(16, 3), (19, 13), (29, 16), (19, 19), (16, 29), (13, 19), (3, 16), (13, 13)], fill=(255, 230, 80, 255)); return im
def rain():
    im, d = cell(); d.polygon([(16, 2), (18, 2), (14, 30), (12, 30)], fill=(190, 225, 255, 230)); return im
def splash(f):
    im, d = cell(); r = 4 + f * 5
    d.ellipse([16 - r, 16 - r * .45, 16 + r, 16 + r * .45], outline=(200, 230, 255, 230 - f * 70), width=2); return im
def flake():
    im, d = cell(); w = (245, 250, 255, 255)
    for a in range(0, 180, 45):
        x, y = math.cos(math.radians(a)) * 11, math.sin(math.radians(a)) * 11; d.line([(16 - x, 16 - y), (16 + x, 16 + y)], fill=w, width=2)
    d.rectangle([14, 14, 18, 18], fill=w); return im

def coin(f):
    """Pixel gold coin on a 16 px grid drawn at 2x. Frame 0 face, 1 turning, 2 edge-on (spin cycle 0,1,2,1)."""
    g = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    OUT_, RIM, GOLD, HI, SHADE = (122, 74, 26, 255), (201, 138, 27, 255), (255, 208, 92, 255), (255, 243, 176, 255), (230, 160, 40, 255)
    if f == 0:
        d.ellipse([2, 2, 13, 13], fill=OUT_); d.ellipse([3, 3, 12, 12], fill=RIM); d.ellipse([4, 4, 11, 11], fill=GOLD)
        d.rectangle([7, 5, 8, 10], fill=SHADE)  # embossed bar
        d.rectangle([5, 5, 6, 5], fill=HI); d.point((5, 6), fill=HI)
    elif f == 1:
        d.ellipse([4, 2, 11, 13], fill=OUT_); d.ellipse([5, 3, 10, 12], fill=RIM); d.rectangle([6, 4, 9, 11], fill=GOLD)
        d.rectangle([6, 4, 6, 6], fill=HI)
    else:
        d.rectangle([6, 2, 9, 13], fill=OUT_); d.rectangle([7, 3, 8, 12], fill=RIM); d.rectangle([7, 4, 7, 6], fill=HI)
    im, _ = cell(); im.paste(g.resize((32, 32), Image.NEAREST), (0, 0)); return im

def steam(f):
    """Neon Night Market food-cart and stall steam: a soft white plume that rises and thins over 6 frames."""
    im, d = cell(); t = f / 5; a = int(215 * (1 - t * .8))
    for i, (dx, dy, k) in enumerate([(0, 0, 1.0), (-3, -5, .8), (3, -9, .7), (-2, -13, .55)]):
        r = (3.5 + 5 * t) * k
        cy = 25 - 2.4 * f + dy * (.35 + .35 * t)
        blob(d, 16 + dx * (1 + t), cy, r, r * .9, (238, 242, 252, a), seed=f * 5 + i)
        blob(d, 15 + dx * (1 + t), cy - 1, r * .55, r * .5, (255, 255, 255, a), seed=f * 5 + i + 40)
    return im

def lantern_glow(f):
    """Warm lantern halo. Frames 0-3 flicker slightly in size and brightness (alpha blended, not additive)."""
    im, d = cell(); r = [13, 11.5, 14, 12.5][f]; k = [1.0, .85, .95, .75][f]
    for rad, a, col in [(r, 40, (255, 150, 60)), (r * .76, 70, (255, 170, 70)), (r * .52, 110, (255, 195, 100)), (r * .3, 170, (255, 230, 150))]:
        d.ellipse([16 - rad, 16 - rad, 16 + rad - 1, 16 + rad - 1], fill=col + (int(a * k),))
    return im


def sand_spray(f):
    """Beach Boulevard sand spray: a puff of warm grains that spreads and thins over 3 frames."""
    im, d = cell(); r = random.Random(900 + f); t = (f + 1) / 3
    spread = 5 + 9 * t
    for i in range(26):
        a = r.uniform(0, math.tau); dist = r.uniform(0, spread) * (.5 + .5 * r.random())
        x, y = 16 + math.cos(a) * dist, 20 + math.sin(a) * dist * .6 - 3 * t
        col = r.choice([(240, 214, 156), (222, 186, 124), (252, 238, 196), (200, 160, 100)])
        size = 2 if r.random() < .55 else 1
        d.rectangle([x, y, x + size - 1, y + size - 1], fill=col + (int(235 - 90 * t),))
    blob(d, 16, 21 - 2 * t, 4 + 4 * t, 2.5 + 2 * t, (236, 208, 152, int(120 - 50 * t)), seed=f + 70)
    return im

def sea_foam(f):
    """Beach Boulevard sea foam: a lacy white wash. Frame 0 is the fresh wash, frame 1 thinned and broken up."""
    im, d = cell(); r = random.Random(950 + f)
    for i in range(7):
        cx = 5 + i * 3.7; cy = 16 + math.sin(i * 1.9 + f) * 4; rad = (4.4 if f == 0 else 3.2) + r.uniform(-.8, .8)
        blob(d, cx, cy, rad, rad * .55, (240, 252, 250, 225 if f == 0 else 170), seed=i + f * 9)
    for i in range(9 if f == 0 else 5):
        x, y = r.randrange(3, 28), r.randrange(8, 25)
        d.rectangle([x, y, x + 1, y + 1], fill=(255, 255, 255, 255))
    return im

def ball_shadow():
    """Beach ball shadow on the road: a soft dark ellipse with a denser core. The game sizes and fades it by height."""
    im, d = cell()
    for rad, a in [(15, 70), (13, 110), (11, 150), (8.5, 190), (6, 225)]:
        d.ellipse([16 - rad, 16 - rad, 16 + rad - 1, 16 + rad - 1], fill=(28, 24, 44, a))
    return im

cells = [flame(i) for i in range(6)] + [spark(0), spark(1)]
cells += [smoke(i) for i in range(6)] + [dust(i) for i in range(3)] + [star(i) for i in range(3)]
cells += [plank(), slice_(), boxbit(), yellow_star(), rain(), splash(0), splash(1), splash(2), flake(), coin(0), coin(1), coin(2)]
# Cells 32-37 steam, 38-41 lantern flicker (FX.steam, FX.glow in src/effects.ts).
cells += [steam(i) for i in range(6)] + [lantern_glow(i) for i in range(4)]
# Cells 42-44 sand spray, 45-46 sea foam, 47 ball shadow (FX.sand, FX.foam, FX.shadow in src/effects.ts).
cells += [sand_spray(i) for i in range(3)] + [sea_foam(0), sea_foam(1), ball_shadow()]
atlas = Image.new('RGBA', (C * COLS, C * ROWS), (0, 0, 0, 0))
for i, im in enumerate(cells): atlas.paste(im, ((i % COLS) * C, (i // COLS) * C))
atlas.save(OUT / 'effects-atlas.png')

# Lettering ------------------------------------------------------------------
# Same font family as the HUD (Jersey 10, bundled as Pizza Pixel 10): capitals are exactly 10 pixel
# rows. Rendered at 3x and sampled back down so every glyph pixel lands on the texture grid.
from PIL import ImageFilter
FONT = ImageFont.truetype(str(OUT / 'fonts' / 'Jersey10-Regular.ttf'), 56)
def lettering(text, face, edge, shadow, scale=1):
    probe = Image.new('L', (1200, 120), 0); d = ImageDraw.Draw(probe); d.fontmode = '1'
    d.text((6, 6), text, font=FONT, fill=255)
    big = probe.crop(probe.getbbox())
    mask = big.resize((round(big.width / 3), round(big.height / 3)), Image.NEAREST).point(lambda v: 255 if v > 110 else 0)
    mask = mask.resize((mask.width * scale, mask.height * scale), Image.NEAREST)
    w, ht = mask.size; pad = scale * 3
    canvas = (w + pad * 2, ht + pad * 2)
    def layer(m, col, dx=0, dy=0):
        im = Image.new('RGBA', canvas, (0, 0, 0, 0)); im.paste(Image.new('RGBA', m.size, col), (pad + dx, pad + dy), m); return im
    outline = mask.filter(ImageFilter.MaxFilter(scale * 2 + 1))
    # MaxFilter grows the mask evenly, so centre the larger mask on the glyphs.
    grow = scale
    im = Image.new('RGBA', canvas, (0, 0, 0, 0))
    im.alpha_composite(layer(outline, shadow, scale * 2 - grow, scale * 2 - grow))
    im.alpha_composite(layer(outline, edge, -grow, -grow))
    g = Image.new('RGBA', mask.size); gd = ImageDraw.Draw(g)
    for y in range(ht):
        k = y / max(1, ht - 1); band = 0 if k < .4 else (1 if k < .75 else 2)
        gd.line([(0, y), (w, y)], fill=tuple(face[band]) + (255,))
    im.paste(g, (pad, pad), mask); return im

def arrow(col=(255, 235, 110, 255), edge=(120, 60, 20, 255)):
    # Right-pointing, exactly 20 rows tall and symmetric about the middle row pair, so it
    # centres on an even-height sign. The game mirrors it with scaling.x = -1 for a left bay.
    im = Image.new('RGBA', (20, 20), (0, 0, 0, 0)); px = im.load()
    def inside(x, y, grow):
        dy = abs(y - 9.5)
        if x <= 9: return x >= grow and dy <= 4 - grow * 0.5
        return dy <= 9.5 - (x - 10) * 0.95 - grow
    for y in range(20):
        for x in range(20):
            if inside(x, y, 0): px[x, y] = edge
    for y in range(20):
        for x in range(20):
            if inside(x, y, 2) and x >= 2 and x <= 17: px[x, y] = col
    for x in range(2, 10): px[x, 7] = (255, 255, 220, 255)
    return im

def gantry(text, face, edge, glow, w=96):
    h = 32
    im = Image.new('RGBA', (w, h), (60, 38, 63, 255)); d = ImageDraw.Draw(im)
    d.rectangle([1, 1, w - 2, h - 2], outline=(110, 70, 120, 255))
    for x in range(3, w - 3, 6):
        for y in (2, h - 3): d.rectangle([x, y, x + 1, y + 1], fill=glow)
    t = lettering(text, face, edge, (24, 12, 34, 255))
    t = t.crop(t.getbbox())  # centre on the visible pixels, including the drop shadow
    im.paste(t, ((w - t.width) // 2, (h - t.height) // 2), t)
    return im

def title_sign(w=63):
    """The title logo at gantry texel density: box downscale, 32 colours, hard alpha."""
    src = Image.open(Path(__file__).parents[1] / 'logo-concepts' / 'turbo-slice-logo.png').convert('RGBA')
    im = src.resize((w, round(src.height * w / src.width)), Image.Resampling.BOX)
    alpha = im.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    rgb = ImageEnhance.Sharpness(im.convert('RGB')).enhance(1.6).quantize(32, dither=Image.Dither.NONE).convert('RGBA')
    rgb.putalpha(alpha)
    return rgb

DEL = (((255, 250, 205), (255, 208, 92), (255, 154, 46)), (120, 60, 20, 255), (255, 220, 100, 255))
signs = {
 'sign-logo': title_sign(),
 'sign-alley': gantry('ALLEY', ((210, 255, 232), (130, 235, 185), (70, 200, 140)), (20, 90, 70, 255), (120, 255, 190, 255)),
 'sign-delivery': gantry('DELIVERY', *DEL, w=128),
}
arrow().save(OUT / 'sign-arrow.png')
for n, im in signs.items(): im.save(OUT / f'{n}.png')

# Neon Night Market hanging blade signs: four 32 x 32 pictograms (noodle bowl, skewer, lantern, tea cup), no lettering.
def pictogram(kind):
    im = Image.new('RGBA', (32, 32), (50, 28, 62, 255)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 31, 31], outline=(255, 201, 74, 255)); d.rectangle([2, 2, 29, 29], outline=(130, 60, 110, 255))
    for x in (4, 27):
        d.rectangle([x, 4, x + 1, 5], fill=(255, 201, 74, 255)); d.rectangle([x, 26, x + 1, 27], fill=(255, 201, 74, 255))
    if kind == 'noodle':
        d.polygon([(6, 17), (26, 17), (23, 26), (9, 26)], fill=(255, 120, 100, 255)); d.rectangle([6, 15, 25, 17], fill=(255, 235, 150, 255))
        for x in range(8, 25, 3): d.line([(x, 17), (x + 1, 11), (x - 1, 8)], fill=(255, 226, 120, 255))
        d.line([(23, 6), (16, 20)], fill=(110, 255, 225, 255)); d.line([(26, 7), (19, 20)], fill=(110, 255, 225, 255))
    elif kind == 'skewer':
        d.line([(7, 25), (25, 7)], fill=(210, 170, 110, 255), width=2)
        for cx, cy, col in [(11, 21, (255, 110, 90)), (15, 17, (255, 205, 80)), (19, 13, (110, 255, 200)), (23, 9, (255, 110, 90))]:
            d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=col + (255,))
    elif kind == 'lantern':
        d.rectangle([13, 4, 18, 6], fill=(255, 201, 74, 255)); d.ellipse([7, 6, 24, 26], fill=(255, 96, 80, 255))
        d.ellipse([11, 9, 20, 23], fill=(255, 150, 90, 255)); d.rectangle([13, 25, 18, 27], fill=(255, 201, 74, 255))
        d.line([(15, 27), (15, 30)], fill=(255, 201, 74, 255)); d.line([(17, 27), (17, 30)], fill=(255, 201, 74, 255))
    else:
        d.polygon([(8, 14), (24, 14), (22, 25), (10, 25)], fill=(110, 255, 225, 255)); d.arc([20, 15, 28, 22], 270, 90, fill=(110, 255, 225, 255), width=2)
        d.rectangle([8, 13, 24, 14], fill=(255, 245, 200, 255)); d.line([(14, 6), (16, 11)], fill=(235, 240, 255, 255)); d.line([(19, 5), (17, 11)], fill=(235, 240, 255, 255))
    return im
strip_ = Image.new('RGBA', (128, 32))
for i, kind in enumerate(['noodle', 'skewer', 'lantern', 'tea']): strip_.paste(pictogram(kind), (i * 32, 0))
strip_.save(OUT / 'sign-market.png')

# Preview sheet --------------------------------------------------------------
P = Image.new('RGB', (1100, 900), (28, 20, 44)); pd = ImageDraw.Draw(P)
lab = ImageFont.truetype('C:/Windows/Fonts/consolab.ttf', 16)
def put(im, x, y, s): P.paste(im.resize((im.width * s, im.height * s), Image.NEAREST), (x, y), im.resize((im.width * s, im.height * s), Image.NEAREST))
pd.text((20, 10), 'Boost flame (6 frames) + exhaust smoke (6 frames)', font=lab, fill=(255, 220, 140))
for i in range(6): put(cells[i], 20 + i * 100, 36, 3)
for i in range(6): put(cells[8 + i], 640 + (i % 3) * 140 - 0, 36 + (i // 3) * 100, 3) if False else None
for i in range(6): put(cells[8 + i], 20 + i * 100, 140, 3)
pd.text((20, 245), 'Skid spark, ember, landing dust, impact flash', font=lab, fill=(255, 220, 140))
for k, i in enumerate([6, 7, 14, 15, 16, 17, 18, 19]): put(cells[i], 20 + k * 100, 270, 3)
pd.text((20, 375), 'Crash debris, rain, splashes, snow', font=lab, fill=(255, 220, 140))
for k, i in enumerate(range(20, 29)): put(cells[i], 20 + k * 100, 400, 3)
pd.text((20, 505), 'Gantry signs and HUD callouts', font=lab, fill=(255, 220, 140))
x = 20
for n in ['sign-logo', 'sign-alley']:
    im = signs[n]; put(im, x, 535, 3); x += im.width * 3 + 20
ar = arrow(); ar_l = ar.transpose(Image.FLIP_LEFT_RIGHT)
dsign = signs['sign-delivery'].copy(); dr = dsign.copy(); dl = dsign.copy()
dr.paste(ar, (dr.width - 24, 6), ar); dl.paste(ar_l, (4, 6), ar_l)
put(dr, 20, 640, 3); put(dl, 440, 640, 3)


pd.text((20, 740), 'Night Market: steam (6), lantern flicker (4), pictogram signs', font=lab, fill=(255, 220, 140))
for k, i in enumerate(range(32, 42)): put(cells[i], 20 + k * 70, 766, 2)
put(strip_, 20, 836, 2)
pd.text((620, 740), 'Beach: sand spray (3), sea foam (2), ball shadow', font=lab, fill=(255, 220, 140))
for k, i in enumerate(range(42, 48)): put(cells[i], 620 + k * 70, 766, 2)

P.save(OUT / 'preview.png'); print('done', len(cells), 'sprites')
