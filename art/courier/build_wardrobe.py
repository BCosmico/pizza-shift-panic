"""Build the riders' hair, faces and hats with Blender.

    blender --background --python art/courier/build_wardrobe.py

Writes src/assets/wardrobe.glb, src/wardrobe-colors.ts, wardrobe.blend and wardrobe-preview.png.

Coordinates here are those of the courier's body mesh: x across, y = builder height - 1.35, z forward,
the same numbers as in the GLB. Every still node sits at (0, 1.35, 0) like the body; a swing node's
origin is its hinge. Nodes: hair.ID (bare-headed, without the swinging part), hair.ID.flat (under
headgear), hair.ID.swing, face.ID, hat.ID, hat.ID.swing and back.dino. Colors are 8 x 8 cells in atlas
row 64: cells 0-3 hair and face, 6-7 back.dino, 8-15 hat. Flat shading, one material, no texture.
"""
from pathlib import Path
import json
import struct
from math import cos, sin, tau, pi, hypot, radians
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
GLB = ROOT / "src/assets/wardrobe.glb"
BODY_Y = 1.35
MARCO = ["#4a2a1c", "#643a26", "#7a4a30"]


def add(a, b): return tuple(x + y for x, y in zip(a, b))
def sub(a, b): return tuple(x - y for x, y in zip(a, b))
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dot(a, b): return sum(x*y for x, y in zip(a, b))
def mean(pts): return tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))
def unit(a):
    n = hypot(*a) or 1
    return tuple(x / n for x in a)


def normal(pts):
    """Unit normal of a face, counter-clockwise from outside."""
    total = (0, 0, 0)
    for k in range(1, len(pts) - 1):
        total = add(total, cross(sub(pts[k], pts[0]), sub(pts[k+1], pts[0])))
    return unit(total)


def ring(y, cz, w, d, n=8, cx=0.0):
    """A level ellipse. Index 0 and 1 straddle the back of the head."""
    return [(cx + w*sin(tau*(j-.5)/n), y, cz - d*cos(tau*(j-.5)/n)) for j in range(n)]


def stripes(a, b, every=3):
    """Mostly tone a, one facet column in `every` in tone b."""
    return lambda i, j: b if j % every == 1 else a


class Geo:
    def __init__(self):
        self.faces = []  # (corners, cell)

    def tri(self, a, b, c, cell, inside):
        """Add a triangle facing away from `inside`."""
        n = cross(sub(b, a), sub(c, a))
        if hypot(*n) < 1e-8:
            return
        if dot(n, sub(mean((a, b, c)), inside)) < 0:
            b, c = c, b
        self.faces.append(((a, b, c), cell))

    def quad(self, a, b, c, d, cell, inside):
        """One face with one normal, so its corners are shared."""
        if min(hypot(*cross(sub(b, a), sub(c, a))), hypot(*cross(sub(c, a), sub(d, a)))) < 1e-8:
            self.tri(a, b, c, cell, inside)
            self.tri(a, c, d, cell, inside)
            return
        pts = (a, b, c, d)
        if dot(normal(pts), sub(mean(pts), inside)) < 0:
            pts = (a, d, c, b)
        self.faces.append((pts, cell))

    def sheet(self, pts, front, back, toward):
        """A two-sided polygon: `front` faces the point `toward`."""
        away = sub(mean(pts), sub(toward, mean(pts)))
        for k in range(1, len(pts) - 1):
            self.tri(pts[0], pts[k], pts[k+1], front, away)
            self.tri(pts[0], pts[k], pts[k+1], back, toward)

    def loft(self, rings, color, caps=(False, False), skip=None):
        """Join rings of equal length. color(band, column) gives the cell."""
        n = len(rings[0])
        for i in range(len(rings) - 1):
            lo, hi = rings[i], rings[i+1]
            mid = mean(lo + hi)
            for j in range(n):
                k = (j+1) % n
                if not (skip and skip(i, j)):
                    self.quad(lo[j], lo[k], hi[k], hi[j], color(i, j), mid)
        centre = mean([p for r in rings for p in r])
        for on, r, i in ((caps[0], rings[0], 0), (caps[1], rings[-1], len(rings) - 2)):
            if on:
                for j in range(1, n-1):
                    self.tri(r[0], r[j], r[j+1], color(i, j), centre)

    def up(self, rows, color, n=8, caps=(False, True)):
        """Level sections (y, cz, w, d), bottom to top."""
        self.loft([ring(y, z, w, d, n) for y, z, w, d in rows], color, caps)

    def tube(self, path, sides, cells, caps=(True, True)):
        """(centre, radius, radius) along any path; cells run band by band."""
        rings = []
        for i, (c, r1, r2) in enumerate(path):
            t = unit(sub(path[min(len(path)-1, i+1)][0], path[max(0, i-1)][0]))
            side = (1-t[0]*t[0], -t[0]*t[1], -t[0]*t[2])
            side = unit(side) if hypot(*side) > .2 else (0, 0, 1)
            other = cross(t, side)
            rings.append([add(c, tuple(cos(q*tau/sides+.3)*r1*side[k] + sin(q*tau/sides+.3)*r2*other[k]
                                       for k in range(3))) for q in range(sides)])
        self.loft(rings, lambda i, j: cells[i % len(cells)], caps)

    def gem(self, c, r, cells, n=5, rows=2, sy=1.0, turn=0.0):
        """A faceted ball: 2n triangles with one row, 4n with two."""
        x, y, z = c
        lats = [0] if rows == 1 else [-.5, .5]
        belts = [[(x + r*cos(a)*sin(tau*j/n + turn), y + r*sy*sin(a), z - r*cos(a)*cos(tau*j/n + turn))
                  for j in range(n)] for a in lats]
        low, high = (x, y - r*sy, z), (x, y + r*sy, z)
        for j in range(n):
            k = (j+1) % n
            self.tri(low, belts[0][j], belts[0][k], cells[0], c)
            self.tri(high, belts[-1][j], belts[-1][k], cells[-1], c)
            if rows == 2:
                self.quad(belts[0][j], belts[0][k], belts[1][k], belts[1][j], cells[(j % 2) % len(cells)], c)

    def spike(self, base, tip, rx, rz, cells, n=4, bend=.55):
        mid = tuple(base[k] + (tip[k]-base[k]) * (.5, .55, .5)[k] for k in range(3))
        self.tube([(base, rx, rz), (mid, rx*bend, rz*bend), (tip, 0, 0)], n, cells, (False, False))


# --- hair -------------------------------------------------------------------------------------------
# The courier's head is open at y .60; its rim corners at the front are (+-.08, .266).
FRONT = (3, 4, 5)


def dome(g, rows, color, rim=.60, burns=True, fringe=.266):
    """Hair over the head, open at the face below the `rim` section."""
    rings = [ring(*row) for row in rows]
    at = [row[0] for row in rows].index(rim)
    rings[at][4] = (.08, rim, fringe)
    rings[at][5] = (-.08, rim, fringe)
    g.loft(rings, color, (False, True), skip=lambda i, j: i < at and j in FRONT)
    if burns:
        # Close the front edge of each side onto the cheek, so nothing is hollow from the front.
        low = next((i for i in range(at) if rows[i][0] >= .44), 0)
        for s, c in ((1, 3), (-1, 6)):
            edge = [rings[i][c] for i in range(low, at+1)]
            cheek = [(s*.112, edge[0][1], .20), (s*.118, rim, .19)]
            for k in range(1, len(edge)-1):
                g.tri(edge[k-1], edge[k], cheek[0], color(low+k-1, c), (0, .5, 0))
            g.quad(edge[-2], edge[-1], cheek[1], cheek[0], color(at-1, c), (0, .5, 0))


# Under headgear: one shell for everyone, at least .012 inside the painted helmet.
SKULL = [(.41, .05, .150, .160), (.46, .05, .188, .195), (.60, .06, .190, .205),
         (.675, .06, .145, .165), (.702, .06, .080, .090)]
# A rounder shell for bare heads.
FULL = [(.42, .07, .168, .165), (.49, .07, .192, .195), (.60, .07, .198, .212),
        (.69, .075, .158, .170), (.745, .08, .080, .090)]
BALD = [(.42, .08, .165, .170), (.50, .075, .180, .190), (.60, .085, .180, .192),
        (.69, .09, .146, .156), (.74, .095, .072, .080)]


def flat(color):
    g = Geo()
    dome(g, SKULL, color)
    return g


def two(a, b):
    """Alternating columns, with a lighter top."""
    return lambda i, j: b if (i >= 3 or j % 3 == 1) else a


def fringe(g, pts, cell):
    for a, b, c in pts:
        g.tri(a, b, c, cell, (0, .5, 0))


def hairdos():
    out = {}

    def rider(name, colors, full, under, swing=None, face=None):
        out[name] = dict(colors=colors, full=full, flat=under, swing=swing, face=face)

    # Marco: short brown hair with a swept fringe.
    g = Geo()
    dome(g, FULL, two(0, 1))
    fringe(g, [((-.12, .645, .235), (.02, .665, .262), (-.075, .575, .285)),
               ((-.02, .66, .258), (.11, .645, .24), (.055, .585, .283))], 1)
    g.spike((0, .72, .14), (.05, .80, .21), .07, .05, [1, 2])
    g.spike((-.04, .71, .02), (-.02, .785, -.04), .06, .05, [0, 1])
    rider("marco", MARCO, g, flat(two(0, 1)))

    # Pepper: big curls over a red headband, gold-white earrings.
    def pepper_side(g, y, r):
        for s in (-1, 1):
            g.gem((s*.19, y, -.005), r, [0, 1], 5, 2)

    g = Geo()
    dome(g, [FULL[0], FULL[2], FULL[4]], lambda i, j: 0, burns=False)
    g.up([(.578, .075, .203, .222), (.645, .078, .192, .208)], lambda i, j: 2, 8, (False, False))
    g.gem((0, .80, .05), .13, [0, 1], 6, 2, .9)
    for x, z, y, c in ((.125, .14, .715, 1), (-.125, .14, .715, 0), (.12, -.04, .71, 0), (-.12, -.04, .71, 1)):
        g.gem((x, y, z), .10, [c, 1 - c], 5, 2)
    pepper_side(g, .48, .095)
    g.gem((0, .49, -.11), .12, [1, 0], 5, 2)
    for s in (-1, 1):
        g.gem((s*.19, .385, .15), .028, [3], 4, 1)
    u = flat(lambda i, j: 1 if j % 3 == 1 else 0)
    for s in (-1, 1):
        u.gem((s*.165, .385, -.01), .065, [0, 1], 5, 2)
    u.gem((0, .37, -.12), .08, [1, 0], 5, 2)
    rider("pepper", ["#2e1a18", "#4c2c26", "#ff5a3c", "#ffe9c4"], g, u)

    # Roxy: copper hair swept back into a ponytail with a teal tie.
    def roxy_front(g):
        for s in (-1, 1):
            g.tube([((s*.155, .50, .185), .03, .045), ((s*.17, .38, .195), .032, .045),
                    ((s*.148, .28, .175), .006, .006)], 4, [1, 0], (False, False))

    def tie(g):
        g.tube([((0, .43, -.11), .055, .055), ((0, .433, -.20), .06, .06)], 6, [3], (False, True))

    g = Geo()
    dome(g, FULL, lambda i, j: 2 if i == 3 else 1 if j % 2 else 0)
    fringe(g, [((-.13, .655, .235), (.06, .69, .24), (-.02, .59, .286)),
               ((.02, .68, .245), (.13, .65, .23), (.10, .575, .262))], 1)
    tie(g)
    roxy_front(g)
    u = flat(two(0, 1))
    tie(u)
    roxy_front(u)
    s = Geo()
    s.tube([((0, .45, -.19), .05, .045), ((0, .455, -.27), .088, .072), ((.01, .37, -.35), .10, .08),
            ((.03, .23, -.385), .095, .075), ((.065, .09, -.38), .072, .058), ((.12, -.02, -.355), .045, .036),
            ((.17, -.09, -.325), .005, .005)], 6, [1, 2, 1, 2, 1, 0], (False, False))
    rider("roxy", ["#c8421c", "#f06a28", "#ff9a48", "#18a09a"], g, u, swing=((0, .45, -.19), s))

    # Luna: dark indigo hair parted down the middle into two braids.
    g = Geo()
    dome(g, FULL, lambda i, j: 1 if j in (0, 4) else 0)
    g.tube([((0, .752, .17), .012, .012), ((0, .752, .02), .012, .012), ((0, .70, -.092), .012, .012),
            ((0, .60, -.135), .012, .012)], 3, [3], (False, False))
    for s in (-1, 1):
        fringe(g, [((s*.01, .70, .25), (s*.15, .645, .225), (s*.13, .565, .262))], 1)
    u = flat(lambda i, j: 1 if j % 3 == 1 else 0)
    s = Geo()
    for side in (-1, 1):
        for i, p in enumerate([(.11, .40, -.095), (.165, .325, -.165), (.205, .225, -.225),
                               (.22, .12, -.255), (.22, .015, -.268)]):
            s.gem((side*p[0], p[1], p[2]), .068 - .004*i, [1, 0] if i % 2 else [0, 1], 6, 1, 1.15)
        s.gem((side*.22, -.07, -.27), .042, [2], 4, 1)
        s.tube([((side*.22, -.095, -.27), .026, .026), ((side*.22, -.145, -.27), .055, .048),
                ((side*.22, -.215, -.27), .006, .006)], 4, [1, 0], (False, False))
    rider("luna", ["#241c3c", "#43346e", "#ff5fa2", "#8a70c8"], g, u, swing=((0, .41, -.09), s))

    # Big Sal: bald, a rim of hair and a large moustache.
    def sal_color(i, j):
        if i < 2 and j not in FRONT:
            return 0 if j % 3 else 1
        return 3 if (i >= 3 or j % 3 == 0 and i == 2) else 2

    g = Geo()
    dome(g, BALD, sal_color)
    u = flat(lambda i, j: (0 if j % 3 else 1) if i < 2 and j not in FRONT else (3 if i >= 3 else 2))
    f = Geo()
    f.tube([((-.165, .43, .265), .006, .006), ((-.095, .462, .312), .033, .028), ((0, .472, .335), .024, .024),
            ((.095, .462, .312), .033, .028), ((.165, .43, .265), .006, .006)], 5, [0], (False, False))
    rider("sal", ["#2c1c18", "#4a3026", "#eab48e", "#f6caa8"], g, u, face=f)

    # Otis: flat-top with a yellow line cut into it.
    g = Geo()
    dome(g, FULL, lambda i, j: 0)
    g.up([(.605, .085, .203, .218), (.635, .085, .205, .220)], lambda i, j: 2, 8, (False, False))
    g.up([(.62, .085, .192, .202), (.71, .082, .198, .205), (.80, .078, .198, .205), (.825, .078, .172, .178)],
         lambda i, j: 1 if (i == 2 or j % 3 == 1) else 0)
    rider("otis", ["#1e1614", "#3c2c28", "#ffd23a"], g, flat(lambda i, j: 1 if j % 3 == 1 else 0))

    # Kenji: spikes over a red headband.
    g = Geo()
    dome(g, FULL, lambda i, j: 0)
    g.up([(.58, .075, .204, .222), (.64, .078, .194, .210)], lambda i, j: 3, 8, (False, False))
    for k, (x, y, z, dx, dy, dz) in enumerate((
            (0, .68, .20, .02, .16, .11), (-.11, .68, .16, -.11, .13, .08), (.11, .68, .16, .13, .13, .06),
            (0, .72, .06, 0, .20, -.02), (-.12, .68, .03, -.16, .12, -.03), (.12, .68, .03, .16, .12, -.05),
            (-.08, .67, -.05, -.09, .12, -.15), (.09, .66, -.05, .09, .11, -.15), (0, .56, -.09, 0, .03, -.18))):
        g.spike((x, y - .03, z), (x+dx, y+dy, z+dz), .082, .082, [0, 1 if k % 2 else 2], 5)
    rider("kenji", ["#17151f", "#2e2c40", "#4a4866", "#e0463a"], g, flat(two(0, 1)))

    # Bianca: blonde bob with a fringe.
    bob = [(.28, .07, .175, .200), (.34, .065, .220, .235), (.45, .065, .228, .235), (.60, .075, .202, .220),
           (.69, .08, .165, .178), (.75, .08, .080, .090)]
    g = Geo()
    dome(g, bob, lambda i, j: 2 if i >= 3 and j % 3 == 1 else 1 if (j % 2 or i >= 4) else 0)
    for x0, x1, x2 in ((-.14, -.02, -.085), (-.045, .075, .02), (.055, .15, .11)):
        fringe(g, [((x0, .655, .255), (x1, .66, .262), (x2, .565, .29))], 2 if x2 == .02 else 1)
    u = flat(two(0, 1))
    # The bob shows below the helmet rim.
    hem = [ring(.29, .07, .175, .200), ring(.345, .065, .215, .232), ring(.445, .06, .195, .215)]
    u.loft(hem, lambda i, j: 1 if j % 2 else 0, skip=lambda i, j: j in FRONT)
    for s, c in ((1, 3), (-1, 6)):
        u.quad(hem[0][c], hem[1][c], (s*.118, .345, .18), (s*.11, .29, .18), 0, (0, .4, 0))
        u.quad(hem[1][c], hem[2][c], (s*.115, .445, .19), (s*.118, .345, .18), 0, (0, .4, 0))
    rider("bianca", ["#e0a030", "#ffd45a", "#fff0a0"], g, u)

    # Coco: pink buns with cyan ties, side strands.
    def strands(g, top):
        for s in (-1, 1):
            path = [((s*.163, .575, .185), .03, .042), ((s*.174, .47, .196), .028, .040),
                    ((s*.16, .34, .19), .006, .006)]
            if not top:
                path[0] = ((s*.158, .50, .175), .022, .028)
            g.tube(path, 4, [1, 2], (False, False))

    g = Geo()
    dome(g, FULL, lambda i, j: 0 if j % 3 else 1)
    for s in (-1, 1):
        g.gem((s*.17, .80, .03), .118, [0, 1, 2], 6, 2, .95)
        g.tube([((s*.13, .69, .04), .085, .085), ((s*.148, .725, .038), .075, .075)], 6, [3], (False, False))
        fringe(g, [((s*.002, .70, .255), (s*.15, .645, .23), (s*.10, .565, .278))], 1)
    strands(g, True)
    u = flat(two(0, 1))
    strands(u, False)
    rider("coco", ["#d83f92", "#ff74bc", "#ffa8d8", "#46e0e8"], g, u)

    # Dex: shaved, with a tall green mohawk.
    def stubble(g_i, j):
        return 3 if (g_i >= 3 or j % 3 == 1) else 4

    g = Geo()
    dome(g, BALD, lambda i, j: 3 if j % 3 == 1 else 4)
    for k, (z, y, h) in enumerate(((.20, .665, .19), (.12, .72, .23), (.03, .72, .24), (-.05, .665, .22),
                                   (-.085, .56, .19))):
        a = (z - .075) * 1.6
        g.tube([((0, y-.05, z), .05, .072), ((0, y+h*.5, z + a*h*.5), .044, .058), ((0, y+h, z + a*h), .009, .012)],
               4, [0, 1 if k % 2 else 2], (False, False))
    rider("dex", ["#38a81e", "#7dff3a", "#c8ff70", "#cfa184", "#e8b898"], g,
          flat(lambda i, j: 4 if j % 3 == 1 and i < 3 else 3))

    # Viggo: long blond hair, full beard and moustache.
    long = [(.15, .02, .200, .262), (.30, .035, .228, .235), (.45, .06, .215, .222), (.60, .075, .198, .215),
            (.69, .08, .160, .172), (.75, .08, .080, .090)]
    g = Geo()
    dome(g, long, lambda i, j: 2 if (i >= 4 or j % 3 == 1) else 1 if j % 2 else 0)
    for s in (-1, 1):
        fringe(g, [((s*.004, .71, .255), (s*.155, .645, .23), (s*.145, .545, .262))], 2)
    u = flat(two(0, 1))
    mane = [ring(.15, .02, .195, .258), ring(.30, .035, .222, .232), ring(.445, .06, .195, .212)]
    u.loft(mane, lambda i, j: 2 if j % 3 == 1 else 1 if j % 2 else 0, skip=lambda i, j: j in FRONT)
    for s, c in ((1, 3), (-1, 6)):
        u.quad(mane[0][c], mane[1][c], (s*.13, .30, .17), (s*.12, .17, .15), 0, (0, .3, 0))
        u.quad(mane[1][c], mane[2][c], (s*.115, .445, .19), (s*.13, .30, .17), 0, (0, .3, 0))
    f = Geo()
    f.up([(.16, .175, .012, .012), (.265, .18, .105, .112), (.37, .158, .158, .158), (.462, .14, .174, .172)],
         lambda i, j: 0 if i == 1 or j % 3 == 2 else 1, 8, (False, True))
    f.tube([((-.14, .425, .268), .006, .006), ((-.07, .462, .322), .032, .027), ((0, .47, .34), .023, .023),
            ((.07, .462, .322), .032, .027), ((.14, .425, .268), .006, .006)], 4, [2], (False, False))
    f.gem((0, .195, .235), .034, [3], 4, 1)
    rider("viggo", ["#b8741e", "#e0a03a", "#f6c860", "#5a4636"], g, u, face=f)

    # Nonna Rosa: grey double bun with a red needle and side curls.
    g = Geo()
    dome(g, FULL, lambda i, j: 2 if i >= 3 else 1 if j % 3 == 1 else 0)
    g.gem((0, .755, .055), .15, [0, 1, 2], 7, 2, .7)
    g.gem((0, .855, -.04), .11, [1, 2, 2], 6, 2, .85)
    g.tube([((-.16, .91, -.06), .012, .012), ((.155, .80, -.035), .012, .012)], 4, [3])
    g.gem((.17, .795, -.033), .032, [3], 4, 1)
    for s in (-1, 1):
        g.gem((s*.19, .53, .11), .056, [1, 2], 5, 2)
    u = flat(two(0, 1))
    for s in (-1, 1):
        u.gem((s*.172, .392, .13), .05, [1, 2], 5, 2)
    rider("rosa", ["#a8a4b8", "#d4d0de", "#f0eef6", "#e0384a"], g, u)
    return out


# --- hats -------------------------------------------------------------------------------------------
def band(g, rows, cell, n=8):
    g.up(rows, lambda i, j: cell, n, (False, False))


def brim(g, y, cz, r0, r1, top, under, n=10):
    inner, outer = ring(y, cz, r0, r0, n), ring(y, cz, r1, r1, n)
    for j in range(n):
        k = (j+1) % n
        pts = [inner[j], inner[k], outer[k], outer[j]]
        g.sheet(pts, top, under, (0, y+2, cz))


def hats():
    out = {}

    def hat(name, colors, g, swing=None):
        out[name] = dict(colors=colors, hat=g, swing=swing)

    g = Geo()  # chef: red band, pleated column, big puff
    band(g, [(.59, .07, .200, .220), (.64, .07, .202, .222)], 3)
    g.up([(.64, .07, .196, .214), (.80, .07, .200, .212)], lambda i, j: j % 2, 10)
    g.gem((0, .91, .065), .17, [1, 2, 2], 7, 2, .85)
    for k in range(6):
        a = k*tau/6 + .3
        g.gem((cos(a)*.15, .865 + .02*(k % 2), .07 + sin(a)*.15), .11, [1, 2, 0 if k % 2 else 2], 5, 2, .9)
    hat("chef", ["#ffffff", "#ddd8e4", "#f4f0f4", "#d8372c"], g)

    g = Geo()  # antennae: striped bee cap, open at the face
    rows = [ring(.455, .055, .210, .212), ring(.535, .06, .216, .224), ring(.60, .065, .214, .226),
            ring(.665, .065, .188, .200), ring(.73, .065, .110, .120)]
    rows[2][4], rows[2][5] = (.085, .60, .272), (-.085, .60, .272)
    g.loft(rows, lambda i, j: (1 if i % 2 else 0) if j % 3 != 1 else (3 if i % 2 else 2), (False, True),
           skip=lambda i, j: i < 2 and j in FRONT)
    s = Geo()
    for side in (-1, 1):
        s.tube([((side*.08, .69, .10), .016, .016), ((side*.12, .83, .10), .014, .014),
                ((side*.19, .92, .14), .013, .013)], 4, [1], (False, False))
        s.gem((side*.20, .95, .15), .058, [5, 0, 4], 6, 2)
    hat("antennae", ["#ffc51c", "#2a1d1a", "#e8a810", "#44302a", "#ff8a2a", "#ffe27a"], g, ((0, .71, .10), s))

    g = Geo()  # viking
    g.up([(.585, .07, .204, .224), (.645, .07, .206, .226)], lambda i, j: 2 if j % 2 else 6, 8, (False, False))
    g.up([(.645, .07, .198, .215), (.725, .07, .165, .178), (.79, .07, .085, .09), (.835, .07, .008, .008)],
         lambda i, j: 0 if (j + i) % 3 else 1)
    g.tube([((0, .65, .268), .012, .03), ((0, .73, .245), .012, .028), ((0, .80, .16), .012, .02)], 4, [2])
    for side in (-1, 1):
        g.tube([((side*.17, .66, .08), .062, .062), ((side*.29, .70, .08), .052, .052),
                ((side*.37, .81, .08), .036, .036), ((side*.355, .94, .08), .004, .004)], 6, [3, 4, 3],
               (False, False))
    hat("viking", ["#a8b4c4", "#8894a8", "#d89a28", "#f6ecd0", "#d8c8a0", "", "#f0bc40"], g)

    g = Geo()  # santa: fur band, red cone; the tail and pom-pom swing
    g.up([(.575, .07, .200, .220), (.60, .07, .232, .246), (.66, .07, .232, .246), (.69, .07, .188, .204)],
         lambda i, j: 1 if i == 0 or j % 3 == 1 else 0, 8, (False, False))
    g.tube([((0, .67, .07), .198, .198), ((0, .78, .05), .175, .172), ((.035, .87, -.008), .138, .135),
            ((.075, .915, -.07), .095, .09)], 8, [3, 2, 3], (False, True))
    s = Geo()
    s.tube([((.065, .91, -.055), .09, .09), ((.14, .915, -.14), .072, .07), ((.21, .855, -.215), .052, .05),
            ((.235, .77, -.25), .036, .036)], 6, [2, 3, 2], (False, False))
    s.gem((.242, .715, -.26), .08, [1, 0, 0], 6, 2)
    hat("santa", ["#ffffff", "#e6e2f0", "#d3202c", "#ee4550"], g, ((.07, .91, -.065), s))

    g = Geo()  # party: striped cone with pom-poms
    g.up([(.615, .065, .200, .218), (.73, .065, .148, .160), (.84, .065, .095, .100), (.955, .065, .045, .045),
          (1.01, .065, .006, .006)], lambda i, j: (0, 1, 2, 0)[i])
    g.gem((0, 1.025, .065), .06, [3, 1, 3], 5, 2)
    for k in range(8):
        a = k*tau/8
        g.gem((sin(a)*.195, .62, .065 - cos(a)*.21), .038, [3], 4, 1)
    hat("party", ["#ff4a9a", "#46d0ff", "#ffd23a", "#ffffff"], g)

    g = Geo()  # prop: four-color cap; the rotor swings on its axle
    g.up([(.595, .07, .204, .224), (.66, .07, .198, .212), (.725, .07, .145, .152), (.765, .07, .035, .035)],
         lambda i, j: (j // 2) % 4 if i < 2 else (j // 2) % 4 + 0)
    g.sheet([(-.12, .62, .26), (-.07, .60, .37), (.07, .60, .37), (.12, .62, .26)], 4, 7, (0, 2, .3))
    g.up([(.755, .07, .016, .016), (.85, .07, .016, .016)], lambda i, j: 5, 5)
    s = Geo()
    s.gem((0, .862, .07), .032, [1], 5, 2)
    for side, c, c2 in ((-1, 0, 6), (1, 2, 7)):
        s.tube([((side*.02, .862, .07), .012, .02), ((side*.13, .872, .07), .014, .062),
                ((side*.25, .862, .07), .01, .042)], 4, [c, c2])
    hat("prop", ["#e8332f", "#ffcb2e", "#2f7fe8", "#34b858", "#2670d0", "#ffffff", "#c02420", "#1c5cb0"], g,
        ((0, .862, .07), s))

    g = Geo()  # cowboy: creased crown, curled brim
    g.up([(.61, .065, .202, .222), (.72, .068, .188, .205), (.805, .07, .155, .178)],
         lambda i, j: (2 if j % 3 else 1) if i == 0 else (0 if j % 3 else 1), 8, (False, False))
    rim, dent = ring(.805, .07, .155, .178), ring(.785, .07, .07, .11)
    for j in range(8):
        g.quad(rim[j], rim[(j+1) % 8], dent[(j+1) % 8], dent[j], 0, (0, .5, .07))
        g.tri((0, .785, .07), dent[j], dent[(j+1) % 8], 1, (0, .5, .07))
    def lip(r, k):
        t = k*tau/12
        x, z = cos(t)*r, .07 + sin(t)*r*.98
        return (x, .625 + x*x*1.1 - .02*(abs(sin(t)) if r > .3 else 0), z)
    for k in range(12):
        for r0, r1, c in ((.19, .28, 0), (.28, .37, 1)):
            g.sheet([lip(r0, k), lip(r0, k+1), lip(r1, k+1), lip(r1, k)], c, 3, (0, 3, .07))
    hat("cowboy", ["#b87838", "#a46a30", "#e0382e", "#7a481c"], g)

    g = Geo()  # slice: a thick foam slice standing on a red band, leaning forward, crust on top
    g.up([(.595, .07, .202, .222), (.66, .07, .196, .212), (.725, .07, .145, .158), (.745, .07, .07, .08)],
         lambda i, j: 6 if j % 3 == 1 or i == 0 else 5)
    lean = .36
    def at(x, v, side):
        """A point on the slice: x across, v up from the tip, side -1 back face, +1 front."""
        t = .052 + .028*v/.34
        y = .68 + v*cos(lean)
        z = .03 + v*sin(lean)
        return (x, y - side*t*sin(lean), z + side*t*cos(lean))
    outline = [(-.035, 0), (.035, 0), (.235, .325), (0, .365), (-.235, .325)]
    mid = at(0, .2, 0)
    for side, c in ((-1, 0), (1, 0)):
        pts = [at(x, v, side) for x, v in outline]
        for k in range(1, len(pts)-1):
            g.tri(pts[0], pts[k], pts[k+1], c, mid)
        for x, v, r in ((-.085, .25, .058), (.08, .22, .052), (-.005, .11, .045)):
            disc = [at(x + r*cos(k*tau/6), v + r*sin(k*tau/6), side*1.08) for k in range(6)]
            for k in range(1, 5):
                g.tri(disc[0], disc[k], disc[k+1], 4 if k % 2 else 7, mid)
    for k in range(len(outline)):
        (x0, v0), (x1, v1) = outline[k], outline[(k+1) % len(outline)]
        g.quad(at(x0, v0, -1), at(x1, v1, -1), at(x1, v1, 1), at(x0, v0, 1), 1, mid)
    g.tube([(at(-.265, .315, 0), .04, .04), (at(-.13, .37, 0), .075, .075), (at(0, .39, 0), .082, .082),
            (at(.13, .37, 0), .075, .075), (at(.265, .315, 0), .04, .04)], 6, [2, 3, 3, 2])
    hat("slice", ["#ffd24a", "#eaa628", "#c8742a", "#e89c40", "#d02a20", "#e0382e", "#b81e24", "#a81c18"], g)

    g = Geo()  # wizard
    brim(g, .618, .07, .18, .34, 2, 6, 10)
    band(g, [(.605, .07, .202, .222), (.675, .07, .196, .212)], 3)
    g.up([(.675, .07, .196, .212), (.835, .048, .132, .134)], lambda i, j: 0 if j % 3 else 1, 8, (False, False))
    g.tube([((0, .815, .052), .14, .14), ((.03, .97, -.005), .082, .082),
            ((.10, 1.065, -.08), .042, .042), ((.175, 1.055, -.145), .005, .005)], 8, [1, 0, 1], (False, False))
    for c in ((.05, .77, .235), (-.11, .73, -.08), (.075, .83, -.08)):
        g.gem(c, .032, [5], 4, 1)
    hat("wizard", ["#5a3ac8", "#46289e", "#5034b0", "#ffd23a", "", "#ffe878", "#34207a"], g)

    g = Geo()  # king: gold band, red velvet, five points with jewels
    g.up([(.59, .07, .204, .224), (.65, .07, .210, .230)], lambda i, j: 1 if j % 2 else 6, 10, (False, False))
    g.up([(.65, .07, .202, .220), (.735, .07, .212, .228)], lambda i, j: 0 if j % 2 else 5, 10, (False, False))
    g.up([(.66, .07, .172, .190), (.80, .07, .125, .130), (.825, .07, .03, .03)], lambda i, j: 2 if j % 3 else 7)
    for k in range(5):
        a = k*tau/5 + .63
        x, z = sin(a)*.20, -cos(a)*.215
        tip = (x*1.08, .885, .07 + z*1.08)
        g.tube([((x, .715, .07 + z), .062, .062), (tip, .005, .005)], 4, [0, 5], (False, False))
        g.gem((tip[0], .895, tip[2]), .032, [3 if k % 2 else 4], 4, 1)
        g.gem((sin(a+.63)*.216, .655, .07 - cos(a+.63)*.236), .028, [3 if k % 2 else 4], 4, 1)
    hat("king", ["#ffc62e", "#e89a18", "#b0203a", "#ff4a6a", "#46d0ff", "#ffd860", "#c87c10", "#8c1830"], g)

    g = Geo()  # cone: traffic cone on its square foot
    lo = [(x, .605, z) for x, z in ((-.25, -.18), (.25, -.18), (.25, .32), (-.25, .32))]
    hi = [(x, .642, z) for x, _, z in lo]
    g.loft([lo, hi], lambda i, j: 2, (True, True))
    g.up([(.642, .07, .200, .216), (.745, .07, .152, .160), (.855, .07, .103, .105), (.985, .07, .052, .052),
          (1.045, .07, .034, .034)], lambda i, j: (i % 2) if j % 3 != 1 else 3 + (i % 2))
    hat("cone", ["#ff6a1c", "#ffffff", "#e0560e", "#ff8a3c", "#e4e2ee"], g)

    g = Geo()  # duck: rubber duck on a pool-blue band
    g.up([(.59, .07, .204, .224), (.665, .07, .190, .204), (.715, .07, .125, .135)],
         lambda i, j: 4 if j % 3 != 1 else 7)
    g.gem((0, .785, .045), .18, [1, 0, 2], 8, 2, .72)
    g.gem((0, .955, .13), .12, [0, 2, 2], 7, 2)
    g.tube([((0, .935, .225), .058, .034), ((0, .925, .325), .05, .012)], 5, [3])
    g.spike((0, .80, -.09), (0, .91, -.215), .075, .055, [0, 2], 5)
    for side in (-1, 1):
        g.gem((side*.068, .985, .225), .025, [5], 4, 1)
        g.gem((side*.165, .79, .03), .08, [1, 0], 5, 1, .7)
    hat("duck", ["#ffd42a", "#f0b018", "#ffe660", "#ff7a1c", "#46c8f0", "#17151f", "", "#2aa4d4"], g)

    g = Geo()  # tophat: black silk with a red band
    brim(g, .625, .07, .185, .295, 0, 1, 10)
    g.up([(.615, .07, .204, .224), (.70, .07, .196, .212)], lambda i, j: 2 if j % 3 else 3, 8, (False, False))
    g.up([(.69, .07, .206, .224), (.95, .07, .215, .228)], lambda i, j: 1 if j % 3 == 1 else 0, 10, (False, True))
    hat("tophat", ["#20202c", "#40405a", "#e0243a", "#b01830"], g)

    # dino and shark ride on the painted helmet.
    def helmet_spike(g, y, z, ny, nz, h, w, cell):
        n, along = unit((0, ny, nz)), unit((0, nz, -ny))
        base = [(0, y - .012*n[1] + along[1]*s*w, z - .012*n[2] + along[2]*s*w) for s in (1, -1)]
        sides = [(x, y - .012*n[1], z - .012*n[2]) for x in (.048, -.048)]
        tip = (0, y + n[1]*h - along[1]*h*.3, z + n[2]*h - along[2]*h*.3)
        mid = (0, y - .03*n[1], z - .03*n[2])
        order = [base[0], sides[0], base[1], sides[1]]
        for k in range(4):
            g.tri(order[k], order[(k+1) % 4], tip, cell if k % 2 else 1 - cell, mid)

    g = Geo()
    for y, z, ny, nz, h in ((.722, .10, 1, 0, .11), (.722, -.012, 1, -.15, .13), (.665, -.122, .6, -.8, .13),
                            (.55, -.153, .1, -1, .12), (.455, -.150, -.05, -1, .09)):
        helmet_spike(g, y, z, ny, nz, h, .062, 0)
    hat("dino", ["#ff8a2a", "#ffc04a"], g)

    g = Geo()  # shark fin on the crown
    front = [(0, .715, .21), (0, .87, .09), (0, .98, -.04), (0, 1.02, -.19)]
    back = [(0, .69, -.10), (0, .80, -.11), (0, .90, -.125)]
    for side in (-1, 1):
        q = [(side*.065, .712, .06), (side*.042, .82, -.01), (side*.024, .925, -.08)]
        c = 0 if side < 0 else 1
        inside = (-side*.05, .80, 0)
        for i in range(3):
            upper = q[i+1] if i < 2 else front[3]
            g.tri(front[i], q[i], upper, c, inside)
            g.tri(front[i], upper, front[i+1], c, inside)
            g.tri(q[i], back[i], upper, 1 - c, inside)
            if i < 2:
                g.tri(back[i], back[i+1], upper, 1 - c, inside)
            else:
                g.tri(back[i], front[3], upper, 1 - c, inside)
    hat("shark", ["#3a6a90", "#5a9ac8"], g)

    g = Geo()  # cap: Bianca's, worn backwards
    g.up([(.59, .07, .206, .224), (.63, .07, .208, .224), (.715, .07, .172, .184), (.77, .07, .075, .08)],
         lambda i, j: 4 if i == 0 else (1 if j % 2 else 0))
    bill = [(-.13, .605, -.11), (-.11, .565, -.265), (0, .55, -.305), (.11, .565, -.265), (.13, .605, -.11)]
    g.sheet(bill, 2, 1, (0, 2, -.2))
    g.gem((0, .775, .07), .028, [3], 5, 1)
    hat("cap", ["#46c8f0", "#2a8ec0", "#62d8ff", "#ffffff", "#38b0dc"], g)
    return out


def santa_face():
    g = Geo()
    g.up([(.235, .175, .022, .02), (.31, .17, .10, .10), (.385, .155, .165, .165), (.462, .14, .180, .178)],
         lambda i, j: 1 if j % 3 == 2 or i == 0 else 0, 8, (False, True))
    g.tube([((-.13, .425, .272), .006, .006), ((-.068, .462, .325), .033, .028), ((0, .47, .34), .023, .023),
            ((.068, .462, .325), .033, .028), ((.13, .425, .272), .006, .006)], 4, [0], (False, False))
    return g


def back_dino():
    """Three spikes down the jacket's back."""
    g = Geo()
    for y, z, h in ((.155, -.205, .14), (.0, -.232, .13), (-.155, -.26, .11)):
        base = [(0, y + .06, z + .015), (.034, y - .01, z + .01), (0, y - .065, z + .012), (-.034, y - .01, z + .01)]
        tip = (0, y + .035, z - h)
        for k in range(4):
            g.tri(base[k], base[(k+1) % 4], tip, 0 if k % 2 else 1, (0, y, z + .03))
    return g


# --- assembly ---------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
mat = bpy.data.materials.new("Wardrobe")


def blender(p):
    return Vector((p[0], -p[2], p[1]))


nodes = []  # (name, faces relative to the node's origin, translation)


def node(name, g, offset=0, hinge=(0, 0, 0)):
    faces = [([sub(p, hinge) for p in pts], cell + offset) for pts, cell in g.faces]
    nodes.append((name, faces, add((0, BODY_Y, 0), hinge)))
    verts, loops = [], []
    for pts, _ in faces:
        loops.append(range(len(verts), len(verts) + len(pts)))
        verts += [blender(p) for p in pts]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], [list(r) for r in loops])
    mesh.materials.append(mat)
    uv = mesh.uv_layers.new(name="UVMap")
    for poly, (_, cell) in zip(mesh.polygons, faces):
        for i in poly.loop_indices:
            uv.data[i].uv = ((8*cell + 4) / 128, 1 - 68/128)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector((0, 0, BODY_Y)) + blender(hinge)
    return sum(len(pts) - 2 for pts, _ in faces)


def write_glb(path):
    """Positions, byte normals, short uvs and indices. Identical data is stored once."""
    views, accessors, meshes, chunks, seen = [], [], [], [], {}
    at = 0

    def accessor(data, count, target, kind, ctype, stride=None, **extra):
        nonlocal at
        key = (data, kind, ctype)
        if key not in seen:
            view = {"buffer": 0, "byteOffset": at, "byteLength": len(data), "target": target}
            if stride:
                view["byteStride"] = stride
            chunk = data + b"\0" * (-len(data) % 4)
            views.append(view)
            chunks.append(chunk)
            at += len(chunk)
            seen[key] = len(accessors)
            accessors.append({"bufferView": len(views)-1, "componentType": ctype, "count": count, "type": kind,
                              **extra})
        return seen[key]

    for name, faces, _ in nodes:
        verts, indices = {}, []
        for pts, cell in faces:
            n = tuple(round(x*127) for x in normal(pts))
            uv = (round((8*cell + 4) / 128 * 65535), round(68/128 * 65535))
            ids = [verts.setdefault((struct.pack("<3f", *p), n, uv), len(verts)) for p in pts]
            for k in range(1, len(ids) - 1):
                indices += [ids[0], ids[k], ids[k+1]]
        points = [struct.unpack("<3f", v[0]) for v in verts]
        meshes.append({"name": name, "primitives": [{"material": 0, "attributes": {
            "POSITION": accessor(b"".join(v[0] for v in verts), len(verts), 34962, "VEC3", 5126,
                                 min=[min(p[i] for p in points) for i in range(3)],
                                 max=[max(p[i] for p in points) for i in range(3)]),
            "NORMAL": accessor(b"".join(struct.pack("<3bx", *v[1]) for v in verts), len(verts), 34962, "VEC3",
                               5120, 4, normalized=True),
            "TEXCOORD_0": accessor(b"".join(struct.pack("<2H", *v[2]) for v in verts), len(verts), 34962, "VEC2",
                                   5123, normalized=True)},
            "indices": accessor(struct.pack(f"<{len(indices)}H", *indices), len(indices), 34963, "SCALAR", 5123)}]})
    doc = {"asset": {"version": "2.0", "generator": "build_wardrobe.py"},
           # The byte normals need no loader extension in Babylon, so it is not listed as required.
           "extensionsUsed": ["KHR_mesh_quantization"],
           "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
           "nodes": [{"name": name, "mesh": i, "translation": [round(v, 5) for v in t]}
                     for i, (name, _, t) in enumerate(nodes)],
           "materials": [{"name": "Wardrobe", "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 1}}],
           "meshes": meshes, "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": at}]}
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    body = b"".join(chunks)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(body))
                     + struct.pack("<I4s", len(text), b"JSON") + text
                     + struct.pack("<I4s", len(body), b"BIN\0") + body)


hair_colors, hat_colors = {}, {}
for name, h in hairdos().items():
    hair_colors[name] = h["colors"]
    full = node(f"hair.{name}", h["full"])
    under = node(f"hair.{name}.flat", h["flat"])
    extra = 0
    if h["swing"]:
        extra += node(f"hair.{name}.swing", h["swing"][1], 0, h["swing"][0])
    if h["face"]:
        extra += node(f"face.{name}", h["face"])
    print(f"hair {name}: full {full+extra} flat {under+extra} (full {full}, flat {under}, swing+face {extra})")
    assert max(full, under) + extra <= 250, name
for name, h in hats().items():
    hat_colors[name] = h["colors"]
    count = node(f"hat.{name}", h["hat"], 8)
    if h["swing"]:
        count += node(f"hat.{name}.swing", h["swing"][1], 8, h["swing"][0])
    if name == "santa":
        print("face santa:", node("face.santa", santa_face(), 8))
    if name == "dino":
        print("back dino:", node("back.dino", back_dino(), 6))
    print(f"hat {name}: {count}")
    assert count <= 250, (name, count)


def record(name, table):
    rows = []
    for key, colors in table.items():
        # An unused cell keeps the first color, so the index stays the cell.
        rows.append(f"  {key}: [{', '.join(repr(c or colors[0]) for c in colors)}],")
    return f"export const {name}: Record<string, string[]> = {{\n" + "\n".join(rows) + "\n};\n"


(ROOT / "src/wardrobe-colors.ts").write_text(
    "// GENERATED by art/courier/build_wardrobe.py. Do not edit.\n"
    "// Atlas cells in row 64: hairColors[rider][k] is cell k, hatColors[hat][k] is cell 8 + k.\n\n"
    + record("hairColors", hair_colors) + "\n" + record("hatColors", hat_colors), encoding="utf-8", newline="\n")

write_glb(GLB)


# --- preview: every node in its own colors, seen from behind and above --------------------------------
def material(name, colors, offset):
    image = bpy.data.images.new(name, 128, 128)
    pixels = [.5] * (128*128*4)
    for k, c in enumerate(colors):
        if not c:
            continue
        rgb = [int(c[i:i+2], 16)/255 for i in (1, 3, 5)] + [1]
        for y in range(128-72, 128-64):
            for x in range(8*(k+offset), 8*(k+offset) + 8):
                pixels[(y*128 + x)*4:(y*128 + x)*4 + 4] = rgb
    image.pixels.foreach_set(pixels)
    image.pack()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image, tex.interpolation = image, "Closest"
    m.node_tree.links.new(tex.outputs["Color"], m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
    m.node_tree.nodes.active = tex
    return m


mats = {("hair", k): material(f"hair {k}", v, 0) for k, v in hair_colors.items()}
mats.update({("hat", k): material(f"hat {k}", v, 8) for k, v in hat_colors.items()})
mats[("back", "dino")] = material("back dino", hat_colors["dino"], 6)
for o in bpy.context.scene.objects:
    kind, key = o.name.split(".")[:2]
    part = "hat" if key == "santa" or kind == "hat" else kind if kind == "back" else "hair"
    o.data.materials[0] = mats[(part, key)]
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "wardrobe.blend"), compress=True)

objects = list(bpy.context.scene.objects)
groups = [[f"hair.{k}", f"hair.{k}.swing", f"face.{k}"] for k in hair_colors]
groups += [[f"hair.{k}.flat", f"hair.{k}.swing", f"face.{k}"] for k in hair_colors]
groups += [[f"hat.{k}", f"hat.{k}.swing"] + (["face.santa"] if k == "santa" else []) for k in hat_colors]
pitch = radians(24)
right, upward = Vector((-1, 0, 0)), Vector((0, -sin(pitch), cos(pitch)))
toward = Vector((0, -cos(pitch), -sin(pitch)))
COLS, W, H = 8, .95, .95
rows = (len(groups) + COLS - 1) // COLS
for i, names in enumerate(groups):
    shift = right * ((i % COLS - (COLS-1)/2) * W) + upward * (((rows-1)/2 - i//COLS) * H)
    for name in names:
        source = bpy.data.objects.get(name)
        if source:
            copy = source.copy()
            copy.location += shift
            bpy.context.collection.objects.link(copy)
for o in objects:
    o.hide_render = True
scene = bpy.context.scene
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
scene.collection.objects.link(camera)
camera.data.type = "ORTHO"
camera.data.ortho_scale = max(COLS*W, rows*H)
camera.location = Vector((0, 0, 1.95)) - toward*10
camera.rotation_euler = toward.to_track_quat("-Z", "Y").to_euler()
scene.camera = camera
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "TEXTURE"
scene.display.shading.show_backface_culling = True
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("world")
scene.world.color = (.09, .11, .16)
scene.render.resolution_x, scene.render.resolution_y = 1600, round(1600*rows*H/(COLS*W))
scene.render.filepath = str(HERE / "wardrobe-preview.png")
bpy.ops.render.render(write_still=True)
print("Wardrobe exported:", GLB.stat().st_size, "bytes")
