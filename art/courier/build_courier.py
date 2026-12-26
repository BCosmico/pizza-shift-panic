"""Build the courier's body, limbs and helmet. See art/courier/README.md. Needs Python with Pillow, not Blender.

    python art/courier/build_courier.py

Coordinates are x across, height above the ground and z forward. The heads are in build_heads.py.
"""
from math import cos, sin, tau
from pathlib import Path

from PIL import Image

from mesh import BODY_Y, Geo, Glb, add, ellipse, flat, head, lerp, mean, mix, mul, rgb, sub, wrap

HERE = Path(__file__).resolve().parent
GLB = HERE.parents[1]/'src/assets/courier.glb'
SIZE = 128
PALETTE = {
    'rust': 'ae5439', 'clay': 'cf6841', 'orange': 'e6864b', 'sand': 'ffbf79', 'ink': '25303c', 'denim': '374e65',
    'fade': '607589', 'cuff': '899499', 'sole': '393035', 'boot': 'a36a41', 'skin': 'bd8062', 'cheek': 'dfa47c',
    'teal': '218888', 'light': '36aaa3', 'deep': '205559', 'ivory': 'ffe5ac',
}
LIT = (255, 235, 200)
DUSK = (50, 14, 40)


def atlas():
    """The 128 x 128 atlas. src/courier-atlas.ts repaints it for every rider, outfit, print and helmet."""
    im = Image.new('RGB', (SIZE, SIZE), rgb(PALETTE['cheek']))

    def paint(points, color):
        """Even-odd rule at pixel centers."""
        for y in range(min(p[1] for p in points), max(p[1] for p in points)):
            for x in range(min(p[0] for p in points), max(p[0] for p in points)):
                inside = False
                for (a, b), (c, d) in zip(points, points[1:] + points[:1]):
                    if (b > y+.5) != (d > y+.5):
                        inside ^= x+.5 < (c-a)*(y+.5-b)/(d-b) + a
                if inside:
                    im.putpixel((x, y), rgb(PALETTE[color]))

    def rect(x, y, w, h, color):
        im.paste(rgb(PALETTE[color]), (x, y, x+w, y+h))

    def fade(box, color):
        """Smooth light to shade, so that round shapes read without dither."""
        for y in range(box[1], box[3]):
            t = (y - box[1])/(box[3] - box[1] - 1)
            im.paste(mix(mix(color, LIT, .14), mix(color, DUSK, .20), t), (box[0], y, box[2], y+1))

    def picture(file, left, top):
        art = Image.open(HERE/file).convert('RGBA')
        im.paste(art, (left, top), art.getchannel('A').point(lambda a: 255 if a > 127 else 0))

    # The jacket's back: a lighter yoke, the hem and the game's one pizza slice (art/ps1-look/build.py).
    rect(0, 0, 64, 64, 'clay')
    paint([(0, 0), (64, 0), (64, 12), (34, 17), (0, 12)], 'orange')
    rect(0, 54, 64, 5, 'rust')
    rect(0, 55, 64, 1, 'sand')
    picture('jacket-slice.png', 8, 12)
    picture('helmet.png', 64, 0)
    rect(0, 64, 128, 8, 'rust')  # the hats' color cells
    for i, color in enumerate(PALETTE):
        rect(i % 8*16, 72 + i//8*16, 16, 16, color)
    picture('clothes.png', 0, 72)
    fade((16, 72, 32, 88), rgb('d8683c'))
    fade((32, 72, 48, 88), rgb('ec8a4c'))
    rect(0, 104, 32, 24, 'rust')
    # The front: a straight brass zip between dark seams.
    fade((76, 104, 128, 128), rgb('d8683c'))
    for x, color in ((99, '9c4430'), (100, 'ffbf79'), (101, 'ffbf79'), (102, '9c4430')):
        for y in range(104, 128):
            c = rgb(color)
            im.putpixel((x, y), mix(c, (255, 255, 255), .35) if x == 101 and y % 2 else c)
    return im


def tile(i):
    x, y = i % 8*16, 72 + i//8*16
    return x+.5, y+.5, x+15.5, y+15.5


TILE = {name: tile(i) for i, name in enumerate(PALETTE)}

# --- body --------------------------------------------------------------------------------------------
# height, forward, half width, half depth, from the hem to the neck
TORSO = [(.99, -.10, .20, .165), (1.09, -.085, .205, .165), (1.30, -.03, .245, .185), (1.47, .01, .290, .195),
         (1.575, .025, .255, .165), (1.655, .035, .13, .115)]
# Texture rows at those heights. The back panel is where outfits, prints and the slice are painted.
FRONT = [(.99, 127), (1.09, 124.5), (1.54, 109), (1.665, 104.6)]
BACK = [(.99, 63), (1.09, 55), (1.54, 18), (1.665, 2)]


def row(y, table):
    for (y0, v0), (y1, v1) in zip(table, table[1:]):
        if y <= y1:
            return v0 + (v1-v0)*(max(y, y0)-y0)/(y1-y0)
    return table[-1][1]


def body():
    g = Geo(60)
    rings = [ellipse(*r) for r in TORSO]

    def uv(i, j):
        if j in (3, 4, 5):
            a = 77 + (j-3)*16
            b, table = a+16, FRONT
        elif j in (7, 0, 1):
            a = 1 + (j+1) % 8*20
            b, table = a+20, BACK
        else:
            (a, b), lo, hi = (17, 31), 87 - 15*i/5, 87 - 15*(i+1)/5
            return [(a, lo), (b, lo), (b, hi), (a, hi)]
        lo, hi = row(TORSO[i][0], table), row(TORSO[i+1][0], table)
        return [(a, lo), (b, lo), (b, hi), (a, hi)]

    g.loft(rings, uv, (1, 0), skip=lambda i, j: j == 4)
    for j in range(8):  # the shoulders close round the neck in the collar's color
        g.tri([mean(rings[-1]), rings[-1][j], rings[-1][(j+1) % 8]], flat(TILE['orange'])[:3], (0, 1.5, 0))
    # The zip's column is split at its centre line, so the zip runs straight over the bent chest.
    for i in range(len(rings)-1):
        a, b, u, m = rings[i], rings[i+1], uv(i, 4), mean(rings[i] + rings[i+1])
        ma, mb, ua, ub = lerp(a[4], a[5], .5), lerp(b[4], b[5], .5), lerp(u[0], u[1], .5), lerp(u[3], u[2], .5)
        g.quad([a[4], ma, mb, b[4]], [u[0], ua, ub, u[3]], m)
        g.quad([ma, a[5], b[5], mb], [ua, u[1], u[2], ub], m)
    y, z, w, d = TORSO[0]
    g.loft([ellipse(y-.012, z, w*1.05, d*1.05), ellipse(y+.055, z+.005, w*1.08, d*1.08)],
           lambda i, j: wrap(TILE['rust'], 1, 1)(0, 0), (1, 1))
    # A standing collar, open at the throat, with folded points.
    y, z, w, d = TORSO[-1]
    lo, hi = ellipse(y-.03, z, w*1.08, d*1.12), ellipse(y+.062, z-.012, w*1.16, d*1.22)
    cloth = wrap(TILE['orange'], 1, 1)(0, 0)
    for j in range(8):
        if j != 4:
            g.both([lo[j], lo[(j+1) % 8], hi[(j+1) % 8], hi[j]], cloth)
    for s in (-1, 1):
        a, b = (hi[5], lo[5]) if s < 0 else (hi[4], lo[4])
        g.both([a, (s*abs(b[0])*2.5, y-.035, z+d*.95), (s*.035, y-.115, z+d*1.42)], cloth[:3])
    g.shade = lambda p: .72 if p[1] < 1.02 else 1
    return g


def helmet():
    """The open-face shell and its short peak, in head-piece coordinates."""
    g = Geo(50)
    g.loft([ellipse(y, z, w, d, 4) for y, z, w, d in ((.588, .205, .152, .096), (.616, .208, .161, .108))],
           lambda i, j: wrap(TILE['ink'], 1, 1)(0, 0), (1, 1))

    def uv(i, j):
        if i in (1, 2) and j in (7, 0, 1, 2, 6):
            a, b = (65 + (j+1) % 8*20, 85 + (j+1) % 8*20) if j in (7, 0, 1) else (65, 126)
            lo, hi = (61, 23) if i == 1 else (23, 2)
            return [(a, lo), (b, lo), (b, hi), (a, hi)]
        return flat(TILE['ink' if i == 0 else 'light' if i == 3 else 'teal'])

    g.loft([ellipse(*r) for r in ((.41, .05, .17, .18), (.45, .05, .205, .215), (.60, .06, .21, .23), (.685, .06, .16, .18),
                                  (.72, .06, .09, .10))], uv, (1, 1), skip=lambda i, j: i < 2 and j in (3, 4, 5))
    return g


def arm(s):
    g = Geo(60)
    x0 = TORSO[3][2] - .035
    g.tube([((s*(x0-.07), 1.555, .02), .063, .076), ((s*(x0+.018), 1.520, .035), .095, .1045),
            ((s*.385, 1.38, .13), .090, .0925), ((s*.402, 1.295, .215), .088, .090), ((s*.392, 1.312, .33), .084, .084),
            ((s*.383, 1.335, .445), .082, .082)], 7, TILE['clay'], (1, 0))
    g.tube([((s*.384, 1.332, .425), .092, .092), ((s*.381, 1.339, .478), .090, .090)], 7, TILE['sand'], (1, 1))
    # A fist on the grip and a thumb.
    g.tube([((s*.38, 1.34, .468), .055, .049), ((s*.38, 1.347, .505), .0805, .061), ((s*.38, 1.350, .565), .083, .066),
            ((s*.38, 1.335, .600), .0635, .049)], 6, TILE['cheek'], (0, 1))
    g.tube([((s*.319, 1.345, .500), .0245, .0245), ((s*.2995, 1.336, .545), .027, .027), ((s*.325, 1.318, .585), .017, .017)],
           5, TILE['cheek'], (1, 1))
    return g


def leg(s):
    g = Geo(60)
    g.tube([((s*.13, 1.04, -.15), .114, .120), ((s*.22, 1.03, -.02), .130, .130), ((s*.345, .965, .20), .106, .108),
            ((s*.392, .90, .285), .103, .103), ((s*.412, .78, .275), .096, .098), ((s*.428, .54, .215), .080, .084)],
           7, TILE['denim'], (1, 0))
    g.tube([((s*.427, .575, .218), .088, .091), ((s*.43, .50, .212), .090, .093)], 7, TILE['cuff'], (1, 1))
    # A sneaker: sole, rounded toe and high ankle.
    x, k = s*.43, 1.18
    z0, z1, w = .225 - .125*k, .225 + .225*k, .078*(.75+.25*k)*1.12

    def section(y, i, z0, z1):
        return [(x-w*.75*i, y, z0), (x+w*.75*i, y, z0), (x+w*i, y, z0+.09), (x+w*1.08*i, y, z1-.09), (x+w*.6*i, y, z1),
                (x-w*.6*i, y, z1), (x-w*1.08*i, y, z1-.09), (x-w*i, y, z0+.09)]
    g.loft([section(.39, 1.0, z0, z1), section(.425, 1.04, z0-.005, z1+.008)], wrap(TILE['cuff'], 8, 1), (1, 1))
    g.loft([section(.425, .97, z0, z1-.005), section(.425+.055*k, .92, z0+.005, z1-.03),
            section(.49+.03*k, .70, z0+.015, .30), section(.56, .62, z0+.03, .28)], wrap(TILE['boot'], 8, 3), (0, 1))
    return g


if __name__ == '__main__':
    out = Glb('Courier', atlas())
    counts = {'Body': out.node('Body', body()),
              'Helmet': out.node('Helmet', helmet(), place=lambda p: add(head(p), (0, BODY_Y, 0)))}
    # The wipeout and the win poses turn the limbs about these shoulders and hips. Keep the names.
    for s, side in ((-1, 'L'), (1, 'R')):
        counts['Arm.'+side] = out.node('Arm.'+side, arm(s), (s*.29, 1.55, .02))
        counts['Leg.'+side] = out.node('Leg.'+side, leg(s), (s*.20, 1.01, -.09))
    total = sum(counts.values())
    assert total <= 1000, total
    print(f'courier.glb: {total} triangles {counts}, {out.save(GLB)} bytes')
