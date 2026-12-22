"""Build and export the Wrecking Ball mega-event models with Blender's bundled Python.

Coordinates are the game's: x right, y up, z forward. Run from the repository root:
    blender -b --python-exit-code 1 --python art/wrecking-ball/build_models.py
"""

from math import atan2, cos, pi, sin, sqrt, tau
from pathlib import Path
import random

import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "src" / "assets"
SIZE = 64

COLORS = {
    "yellow": "f2b92f", "yellow_light": "ffd35a", "yellow_dark": "b98420",
    "orange": "e8832a", "orange_dark": "b0541d", "steel": "6e7280", "steel_dark": "3d3f4d",
    "steel_light": "a7a9b4", "black": "211e28", "grey": "8d929c", "grey_dark": "5a5e6a",
    "cable": "2a2733", "glass": "4a6a86", "glass_hi": "8fbad4", "white": "efe8d6",
    "iron": "7a3d2c", "iron_light": "a0553a", "iron_dark": "4d2820", "hazard_y": "f4e21f",
    "wall_cream": "f2eac0", "wall_cream_dark": "d6cc98", "wall_mint": "9fddb8", "wall_salmon": "f09a84",
    "wall_salmon_dark": "c9755f", "wall_blue": "a9c3e0", "roof": "8a8f99", "door": "6b4a3a",
    "rail": "8bb99a", "rail_dark": "5f8a70", "room_a": "e9c9a0", "room_b": "b9d6c8", "floor": "7d6a58",
    "brick": "b5442f", "brick_dark": "86301f", "plank": "d9a44a", "plank_dark": "9c6d2c",
    "pipe": "55585f", "pipe_light": "9aa0aa", "concrete": "c8c3b4", "taxi": "ffc548",
    "taxi_dark": "c1812c", "taxi_light": "ffdb6a", "rubber": "211e28", "red": "f74f44",
    "lamp": "fff0ba", "rim": "a9a7a3", "scrap": "b0b3bb", "rust": "b8402f",
}

# Pattern rectangles (x0, y0, x1, y1) in pixels, bottom-up. They sit above the 16-pixel palette (4 px chips, 16 per row).
PATTERNS = {
    "lattice": (0, 16, 16, 32), "hazard": (16, 16, 40, 24), "tread": (16, 24, 32, 32),
    "window": (40, 16, 56, 32), "door_pat": (0, 32, 16, 40), "balcony": (16, 32, 40, 40),
    "taxi_sign": (40, 32, 64, 40),
}


def xyz(point):
    x, y, z = point
    return Vector((x, -z, y))


def paint_atlas(name):
    pixels = [COLORS["steel_dark"]] * (SIZE * SIZE)
    uv = {}

    def rect(x0, y0, x1, y1, color):
        for y in range(y0, y1):
            for x in range(x0, x1):
                pixels[y * SIZE + x] = COLORS[color]

    for i, color in enumerate(COLORS):
        x, y = 4 * (i % 16), 4 * (i // 16)
        rect(x, y, x + 4, y + 4, color)
        uv[color] = ((x + 2) / SIZE, (y + 2) / SIZE)
    assert len(COLORS) <= 64
    for pattern, (x0, y0, x1, y1) in PATTERNS.items():
        uv[pattern] = ((x0 + .5) / SIZE, (y0 + .5) / SIZE, (x1 - .5) / SIZE, (y1 - .5) / SIZE)

    # Lattice: grey frame with yellow diagonals, survives stretching along y of the face.
    x0, y0, x1, y1 = PATTERNS["lattice"]
    rect(x0, y0, x1, y1, "yellow")
    rect(x0, y0, x0 + 2, y1, "yellow_dark")
    rect(x1 - 2, y0, x1, y1, "yellow_dark")
    for y in range(y0, y1):
        for k in (0, 1):
            a = x0 + 2 + ((y - y0) % 16) * (12 / 16) if k == 0 else x1 - 3 - ((y - y0) % 16) * (12 / 16)
            xa = int(a)
            rect(xa, y, min(xa + 3, x1 - 2), y + 1, "steel_dark")
    rect(x0, y0, x1, y0 + 1, "steel_dark")
    rect(x0, y1 - 1, x1, y1, "steel_dark")
    # Hazard band (diagonal yellow/black).
    x0, y0, x1, y1 = PATTERNS["hazard"]
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = COLORS["hazard_y" if (x - x0 + y - y0) % 8 < 4 else "black"]
    # Track tread: dark with lighter cleats.
    x0, y0, x1, y1 = PATTERNS["tread"]
    rect(x0, y0, x1, y1, "rubber")
    for x in range(x0, x1, 4):
        rect(x, y0, x + 2, y1, "steel_dark")
    # Window: dark glass with light frame and reflection.
    x0, y0, x1, y1 = PATTERNS["window"]
    rect(x0, y0, x1, y1, "white")
    rect(x0 + 2, y0 + 2, x1 - 2, y1 - 2, "glass")
    rect(x0 + 2, y0 + 8, x0 + 7, y1 - 2, "glass_hi")
    rect(x0 + 7, y0 + 2, x0 + 9, y1 - 2, "white")
    rect(x0 + 2, y0 + 7, x1 - 2, y0 + 9, "white")
    # Door: brown with panels and a handle.
    x0, y0, x1, y1 = PATTERNS["door_pat"]
    rect(x0, y0, x1, y1, "door")
    rect(x0 + 2, y0 + 2, x0 + 7, y1 - 2, "iron_dark")
    rect(x0 + 9, y0 + 2, x1 - 2, y1 - 2, "iron_dark")
    rect(x0 + 7, y0 + 4, x0 + 8, y0 + 6, "yellow_light")
    # Balcony rail: cream floor strip + mint balusters.
    x0, y0, x1, y1 = PATTERNS["balcony"]
    rect(x0, y0, x1, y1, "rail")
    rect(x0, y0, x1, y0 + 2, "rail_dark")
    rect(x0, y1 - 2, x1, y1, "white")
    for x in range(x0 + 1, x1, 3):
        rect(x, y0 + 2, x + 1, y1 - 2, "rail_dark")
    # Taxi roof sign / checker.
    x0, y0, x1, y1 = PATTERNS["taxi_sign"]
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = COLORS["black" if ((x - x0) // 4 + (y - y0) // 4) % 2 else "taxi_light"]

    image = bpy.data.images.new(name + " paint", width=SIZE, height=SIZE, alpha=False)
    rgba = {c: [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [1] for c in COLORS.values()}
    image.pixels.foreach_set([channel for pixel in pixels for channel in rgba[pixel]])
    image.pack()
    material = bpy.data.materials.new(name + " atlas")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .86
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Closest"
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    return material, uv


def rotate(points, euler):
    rx, ry, rz = euler
    out = []
    for x, y, z in points:
        y, z = y * cos(rx) - z * sin(rx), y * sin(rx) + z * cos(rx)
        x, z = x * cos(ry) + z * sin(ry), -x * sin(ry) + z * cos(ry)
        x, y = x * cos(rz) - y * sin(rz), x * sin(rz) + y * cos(rz)
        out.append((x, y, z))
    return out


FACES = {
    "+z": ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)),
    "-z": ((1, 0, 0), (0, 0, 0), (0, 1, 0), (1, 1, 0)),
    "+x": ((1, 0, 1), (1, 0, 0), (1, 1, 0), (1, 1, 1)),
    "-x": ((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)),
    "+y": ((0, 1, 1), (1, 1, 1), (1, 1, 0), (0, 1, 0)),
    "-y": ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)),
}


class Part:
    """One named mesh with its own pivot. Faces carry a palette colour or a pattern name."""

    def __init__(self, material, uv):
        self.material, self.uv = material, uv
        self.points, self.faces, self.finishes = [], [], []

    def _add(self, points, quads):
        start = len(self.points)
        self.points.extend(points)
        for corners, finish in quads:
            self.faces.append(tuple(start + i for i in corners))
            self.finishes.append(finish)

    def box(self, x, y, z, w, h, d, finish, faces=None, rot=(0, 0, 0), skip=()):
        corners, points = {}, []
        for bits in [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]:
            corners[bits] = len(points)
            points.append(((bits[0] - .5) * w, (bits[1] - .5) * h, (bits[2] - .5) * d))
        points = [(px + x, py + y, pz + z) for px, py, pz in rotate(points, rot)]
        quads = [(tuple(corners[c] for c in FACES[n]), (faces or {}).get(n, finish))
                 for n in FACES if n not in skip]
        self._add(points, quads)

    def beam(self, a, b, thick, finish, thick2=None):
        a, b = Vector(a), Vector(b)
        length = (b - a).length
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
        t2 = thick2 or thick
        corners, points = {}, []
        for bits in [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]:
            corners[bits] = len(points)
            t = thick if bits[2] == 0 else t2
            local = Vector(((bits[0] - .5) * t, (bits[1] - .5) * t, (bits[2] - .5) * length))
            points.append(tuple((turn @ local) + (a + b) / 2))
        self._add(points, [(tuple(corners[c] for c in FACES[n]), finish) for n in FACES])

    def prism(self, x, y, z, radius, height, finish, sides=8, axis="y", faces=None, rot=None):
        """Faceted cylinder (caps + sides) along y (default), x or z."""
        ring = [(radius * cos(tau * i / sides), radius * sin(tau * i / sides)) for i in range(sides)]
        h = height / 2

        def to3(a, b, c):
            if axis == "y":
                return (x + a, y + c, z + b)
            if axis == "x":
                return (x + c, y + a, z + b)
            return (x + a, y + b, z + c)
        points = [to3(a, b, -h) for a, b in ring] + [to3(a, b, h) for a, b in ring]
        if rot:
            local = rotate([(px - x, py - y, pz - z) for px, py, pz in points], rot)
            points = [(px + x, py + y, pz + z) for px, py, pz in local]
        quads = [(tuple(range(sides - 1, -1, -1)), (faces or {}).get("cap", finish)),
                 (tuple(range(sides, 2 * sides)), (faces or {}).get("cap", finish))]
        for i in range(sides):
            quads.append(((i, (i + 1) % sides, sides + (i + 1) % sides, sides + i), finish))
        self._add(points, quads)

    def poly(self, pts, finish):
        self._add(pts, [(tuple(range(len(pts))), finish)])

    def finish(self, name, pivot=(0, 0, 0), relative=False):
        origin = xyz(pivot)
        data = bpy.data.meshes.new(name)
        data.from_pydata([xyz(p) - (Vector() if relative else origin) for p in self.points], [], self.faces)
        data.materials.append(self.material)
        layer = data.uv_layers.new()
        for polygon, finish in zip(data.polygons, self.finishes, strict=True):
            coords = self.uv[finish]
            n = len(polygon.vertices)
            if len(coords) == 2:
                coords = [coords] * n
            else:
                u0, v0, u1, v1 = coords
                coords = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)][:n]
                if n > 4:
                    coords = [coords[i % 4] for i in range(n)]
            for loop, coordinate in zip(polygon.loop_indices, coords, strict=True):
                layer.data[loop].uv = coordinate
        mesh = bmesh.new()
        mesh.from_mesh(data)
        bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
        mesh.to_mesh(data)
        mesh.free()
        data.calc_loop_triangles()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = origin
        return obj


# ---------------------------------------------------------------- crane

def crane(make):
    # --- Crawler base: origin ground level, centre of tracks. 3.2 wide x 5 long, cab faces +Z.
    b = make()
    for s in (-1, 1):
        x = s * 1.25
        b.box(x, .45, 0, .7, .9, 4.6, "steel_dark",
              {"+x": "tread", "-x": "tread", "+y": "tread", "-y": "black", "+z": "steel_dark", "-z": "steel_dark"})
        b.box(x, .45, 2.25, .7, .6, .5, "steel_dark", {"+x": "tread", "-x": "tread"})
        b.box(x, .45, -2.25, .7, .6, .5, "steel_dark", {"+x": "tread", "-x": "tread"})
        for z in (-2.0, 0, 2.0):
            b.prism(x + s * .33, .45, z, .32, .06, "steel", 6, axis="x")
        b.box(x + s * .02, .94, 0, .74, .06, 4.2, "steel")
    # Carbody
    b.box(0, 1.25, -.1, 2.6, .8, 3.6, "yellow", {"+y": "yellow_light", "-y": "steel_dark"})
    b.box(0, 1.1, -1.95, 2.6, .5, .6, "steel_dark")  # counterweight
    b.box(0, 1.75, -1.35, 2.3, .8, 1.7, "steel_dark", {"+y": "steel", "+x": "steel", "-x": "steel"})
    for s in (-1, 1):
        b.box(s * 1.3, 1.3, -.1, .06, .35, 1.8, "steel_dark")
        b.box(s * 1.3, 1.52, 1.3, .06, .25, .8, "yellow_dark")
    b.box(0, 1.0, 1.75, 2.7, .55, .15, "yellow_dark")
    b.box(0, .86, 1.84, 2.7, .16, .04, "hazard", {"+z": "hazard"})
    # Cab at the front (+Z), left side
    b.box(-.6, 2.15, 1.35, 1.2, 1.1, 1.4, "orange", {"+z": "window", "-x": "window", "+x": "window", "+y": "orange_dark"})
    b.box(-.6, 2.74, 1.4, 1.3, .1, 1.5, "orange_dark")
    # Boom foot housing + mast mount on rotating deck
    b.box(.55, 1.95, -.05, .5, .5, 1.0, "yellow_dark")
    b.prism(0, 1.7, -.7, .5, .3, "steel_dark", 8)
    base = b.finish("Crawler base")

    # --- Mast: unit height, origin bottom centre, 0.8 wide. Lattice painted on four sides.
    m = make()
    # Eight stacked lattice cells per side: after the game stretches Y to 8-20 m a cell is 1-2.5 m.
    n = 8
    for i in range(n):
        m.box(0, (i + .5) / n, 0, .8, 1 / n, .8, "yellow",
              {"+x": "lattice", "-x": "lattice", "+z": "lattice", "-z": "lattice"}, skip=("+y", "-y"))
    m.box(0, 0, 0, .8, 0, .8, "steel_dark", skip=("+x", "-x", "+z", "-z", "+y"))
    m.box(0, 1, 0, .8, 0, .8, "steel_dark", skip=("+x", "-x", "+z", "-z", "-y"))
    mast = m.finish("Mast", (0, 0, 0))

    # --- Boom: unit length along +Z from origin, 0.6 square.
    bo = make()
    n = 6
    for i in range(n):
        bo.box(0, 0, (i + .5) / n, .6, .6, 1 / n, "yellow",
               {"+x": "lattice", "-x": "lattice", "+y": "lattice", "-y": "lattice"}, skip=("+z", "-z"))
    bo.box(0, 0, 0, .6, .6, 0, "steel_dark", skip=("+x", "-x", "+y", "-y", "+z"))
    bo.box(0, 0, 1, .6, .6, 0, "steel_dark", skip=("+x", "-x", "+y", "-y", "-z"))
    boom = bo.finish("Boom", (0, 0, 0))

    # --- Cable: unit length +Z, 0.16 thin, dark.
    c = make()
    c.box(0, 0, .5, .16, .16, 1.0, "cable")
    cable = c.finish("Cable", (0, 0, 0))

    # --- Wrecking ball: radius 2 icosphere, hazard band at equator, shackle on top to y=+2.6
    ball = make()
    sphere_ball(ball, 2.0)
    # shackle: ring eye + clevis
    ball.box(0, 2.06, 0, .5, .2, .5, "iron_dark")
    ball.box(0, 2.28, 0, .24, .3, .24, "iron_dark")
    ball.box(0, 2.5, 0, .5, .2, .22, "steel_dark")
    ball.box(0, 2.6 - .02, 0, .28, .06, .5, "steel_dark")
    ball.box(-.2, 2.4, 0, .08, .4, .2, "iron_dark")
    ball.box(.2, 2.4, 0, .08, .4, .2, "iron_dark")
    wball = ball.finish("Wrecking ball")
    return [base, mast, boom, cable, wball]


def sphere_ball(part, radius):
    """UV sphere with 10 sides x 6 rings (faceted). Equatorial ring of faces gets hazard band."""
    sides, rings = 10, 6
    pts, quads = [], []
    for r in range(rings + 1):
        phi = pi * r / rings  # 0 top -> pi bottom
        ring_r = radius * sin(phi)
        y = radius * cos(phi)
        if r in (0, rings):
            pts.append((0, y, 0))
        else:
            for i in range(sides):
                a = tau * i / sides + (pi / sides if r % 2 else 0)
                pts.append((ring_r * cos(a), y, ring_r * sin(a)))
    # build index map
    def idx(r, i):
        if r == 0:
            return 0
        if r == rings:
            return len(pts) - 1
        return 1 + (r - 1) * sides + i % sides
    for r in range(rings):
        for i in range(sides):
            if r == 0:
                f = (idx(0, 0), idx(1, i + 1), idx(1, i))
            elif r == rings - 1:
                f = (idx(r, i), idx(r, i + 1), idx(rings, 0))
            else:
                f = (idx(r, i), idx(r, i + 1), idx(r + 1, i + 1), idx(r + 1, i))
            # band on the two middle rings 2 and 3 -> rings r==2 (between ring2 and 3) is equator at y=0
            band = r in (2, 3)
            col = "hazard" if band else ("iron_light" if (r + i) % 3 == 0 else "iron" if (r + i) % 3 else "iron_dark")
            quads.append((f, col))
    part._add(pts, quads)


# ---------------------------------------------------------------- facade

def facade(make):
    """Front looks to +Z. Origin: ground, centre of the front face. 10 x 8 x 4, front face at z = 0."""
    W, H, D = 10.0, 8.0, 4.0
    cols, rows = 4, 3
    cw, ch = W / cols, H / rows  # 2.5 x 2.667
    palette = [["wall_cream", "wall_mint", "wall_cream", "wall_cream"],
               ["wall_cream", "wall_mint", "wall_cream", "wall_salmon"],
               ["wall_salmon", "wall_salmon", "wall_cream", "wall_cream"]]  # row 0 = bottom
    objs = []
    n = 1
    for row in range(rows):
        for col in range(cols):
            cx = -W / 2 + cw * (col + .5)
            cy = ch * (row + .5)
            p = make()
            wall = palette[row][col]
            p.box(0, 0, -.2, cw, ch, .4, wall, {"+z": wall, "-z": "wall_cream_dark"})
            # Window (all pieces except the door position col 1 row 0)
            if row == 0 and col == 1:
                p.box(0, -.15, .02, 1.1, 2.0, .06, "door_pat", {"+z": "door_pat"})
                p.box(0, .95, .06, 1.5, .1, .14, "white")
            elif row == 0 and col == 2:
                p.box(0, .1, .02, 1.2, 1.3, .06, "window", {"+z": "window"})
            else:
                p.box(-.35 if col in (1, 2) else 0, .15, .02, 1.0, 1.25, .06, "window", {"+z": "window"})
            # Balcony slab + rail on columns 1,2 rows 1,2 (bays beside the windows)
            if col == 1 and row in (1, 2):
                p.box(.55, -ch / 2 + .12, .55, 1.0, .14, 1.1, "concrete")
                p.box(.55, -ch / 2 + .55, 1.05, 1.0, .72, .05, "balcony", {"+z": "balcony", "-z": "balcony"})
                p.box(.05, -ch / 2 + .55, .55, .05, .72, 1.1, "rail_dark")
                p.box(1.05, -ch / 2 + .55, .55, .05, .72, 1.1, "rail_dark")
            objs.append(p.finish(f"Piece {n:02d}", (cx, cy, 0), relative=True))
            n += 1
    return objs, (W, H, D, cw, ch, cols, rows)


def shell(make, W, H, D):
    s = make()
    # back wall, side walls, roof, floor slabs, exposed interiors
    s.box(0, H / 2, -D + .15, W, H, .3, "room_a", {"+z": "room_a", "-z": "wall_cream_dark"})
    for sx in (-1, 1):
        s.box(sx * (W / 2 - .15), H / 2, -D / 2, .3, H, D, "wall_cream", {"-x" if sx > 0 else "+x": "room_a"} | {"+x" if sx > 0 else "-x": "wall_cream_dark"})
    s.box(0, H + .15, -D / 2 + .2, W + .6, .3, D + .4, "roof", {"+y": "steel_dark", "-y": "wall_cream_dark"})
    s.box(0, H + .45, -D / 2 + .2, W + .3, .3, D + .1, "wall_cream_dark", {"+y": "roof"})
    s.box(0, .08, -D / 2, W, .16, D, "floor")
    for i, y in enumerate((8 / 3, 16 / 3)):
        s.box(0, y, -D / 2 + .2, W - .6, .2, D - .4, "concrete", {"+y": "floor"})
    # room dividers (colour blocks) so the interior reads once the front is gone
    for i, y in enumerate((1.33, 4.0, 6.67)):
        s.box(-2.5, y, -D + .35, 2.5, 2.2, .06, "room_b")
        s.box(2.5, y, -D + .35, 2.5, 2.2, .06, "room_a")
        s.box(0, y - .5, -D + .4, .8, 1.0, .08, "door")
    s.box(-W / 2 - .06, 4, -D / 2, .1, H, D, "wall_cream_dark", {"-x": "wall_cream_dark"})
    return s.finish("Shell")


def debris_top(make, W, H):
    d = make()
    for i in range(5):
        d.box(-4 + i * 2, H + .8 + (i % 2) * .15, -1.5 + (i % 3) * .5, .9, .7, .6, "wall_cream_dark" if i % 2 else "wall_salmon")
    d.box(-1.4, H + 1.1, -1.8, 1.2, .5, .5, "roof")
    d.box(2.6, H + 1.0, -1.2, .6, .8, .6, "brick")
    return d.finish("Debris top")


def build_facade(make):
    objs, (W, H, D, cw, ch, cols, rows) = facade(make)
    objs.append(shell(make, W, H, D))
    objs.append(debris_top(make, W, H))
    return objs


# ---------------------------------------------------------------- rubble

def rubble(make):
    rng = random.Random(7)
    p = make()
    # base mound of tilted rubble bricks and concrete chunks
    for i in range(7):
        x, z = rng.uniform(-1.6, 1.6), rng.uniform(-1.1, 1.1)
        h = max(.2, .75 * (1 - (x / 2.1) ** 2 - (z / 1.6) ** 2))
        p.box(x, h * .5, z, rng.uniform(.4, .9), h, rng.uniform(.3, .7), ["concrete", "wall_cream_dark", "brick_dark"][i % 3],
              rot=(rng.uniform(-.2, .2), rng.uniform(0, 3), rng.uniform(-.2, .2)))
    # bricks scattered
    for i in range(10):
        x, z = rng.uniform(-1.9, 1.9), rng.uniform(-1.3, 1.3)
        y = max(.1, .65 * (1 - (x / 2.1) ** 2 - (z / 1.6) ** 2)) + rng.uniform(0, .25)
        p.box(x, y, z, .38, .2, .2, "brick" if i % 3 else "brick_dark",
              rot=(rng.uniform(-.5, .5), rng.uniform(0, 3), rng.uniform(-.5, .5)))
    # planks poking out
    for i, (a, b) in enumerate([((-1.9, .1, .3), (.6, .9, -.4)), ((-.8, .15, 1.1), (1.9, .55, .5)),
                                ((1.9, .12, -.9), (-.4, .75, .1)), ((-1.5, .1, -1.0), (1.1, .7, .6)),
                                ((.3, .2, -1.3), (1.5, .45, 1.0))]):
        p.beam(a, b, .16, "plank" if i % 2 else "plank_dark", .16)
    # pipes
    for a, b in [((-.5, .8, .4), (1.9, .25, -.9)), ((-1.8, .2, 1.2), (.4, .85, -.3)), ((1.5, .3, 1.2), (-.2, .9, .2))]:
        a, b = Vector(a), Vector(b)
        mid = (a + b) / 2
        length = (b - a).length
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
        sides = 6
        ring = [(.14 * cos(tau * i / sides), .14 * sin(tau * i / sides)) for i in range(sides)]
        pts = [tuple(turn @ Vector((rx, ry, -length / 2)) + mid) for rx, ry in ring] + \
              [tuple(turn @ Vector((rx, ry, length / 2)) + mid) for rx, ry in ring]
        quads = [(tuple(range(sides - 1, -1, -1)), "pipe_light"), (tuple(range(sides, 2 * sides)), "pipe_light")]
        for i in range(sides):
            quads.append(((i, (i + 1) % sides, sides + (i + 1) % sides, sides + i), "pipe" if i % 2 else "pipe_light"))
        p._add(pts, quads)
    # light slab chunks
    p.box(-.4, .35, -.2, .9, .12, .55, "white", rot=(.2, .5, .15))
    p.box(1.0, .3, .5, .6, .1, .45, "white", rot=(-.1, 1.2, .3))
    return [p.finish("Rubble pile")]


# ---------------------------------------------------------------- crushed taxi

def crushed_taxi(make):
    """Squashed City Taxi: nose +Z, matches the live taxi proportions (5.4 x 2.9 x ~0.7 squashed)."""
    t = make()
    # chassis
    t.box(0, .2, 0, 2.7, .26, 5.2, "taxi_dark", {"-y": "rubber"})
    # flattened lower body, slight twist and dent
    t.box(0, .42, -.15, 2.9, .3, 5.3, "taxi", {"+y": "taxi_light", "+x": "taxi", "-x": "taxi", "+z": "taxi_dark", "-z": "taxi_dark"}, rot=(0, 0, .03))
    # hood crumpled (bent up on the nose)
    t.box(0, .56, 1.75, 2.7, .12, 1.5, "taxi_light", rot=(-.12, 0, -.04))
    t.box(0, .72, 2.55, 2.7, .3, .18, "taxi_dark", rot=(.25, 0, 0))
    # trunk bent
    t.box(0, .6, -1.9, 2.7, .14, 1.2, "taxi", rot=(.1, 0, .05))
    # roof pressed down to ~0.5 m over the cabin
    t.box(0, .66, -.2, 2.55, .12, 2.2, "taxi_light", {"+y": "taxi_light"}, rot=(0, 0, -.04))
    # crushed windows as a dark slit
    for s in (-1, 1):
        t.box(s * 1.38, .54, -.2, .05, .13, 2.0, "glass", rot=(0, 0, s * .05))
        t.box(s * 1.2, .66, -.2, .05, .15, 2.1, "taxi_dark")
    # roof sign mashed flat
    t.box(.3, .76, -.2, .9, .1, .4, "taxi_sign", {"+y": "taxi_sign"}, rot=(0, .3, .15))
    # bumpers + lamps
    t.box(0, .3, 2.62, 2.7, .22, .2, "taxi_dark")
    t.box(0, .3, -2.62, 2.6, .22, .2, "taxi_dark")
    for s in (-1, 1):
        t.box(s * .9, .5, 2.62, .5, .14, .06, "lamp")
        t.box(s * .9, .5, -2.66, .5, .14, .06, "red")
    # splayed wheels
    for sx, sz, rz in ((-1, 1.6, .5), (1, 1.6, -.3), (-1, -1.6, .25), (1, -1.6, -.55)):
        w = sx * 1.5
        t.prism(w, .36, sz, .42, .3, "rubber", 6, axis="x", faces={"cap": "rim"}, rot=(.1 * sx, 0, rz))
    return [t.finish("Crushed taxi")]


# ---------------------------------------------------------------- driver

ASSET_BUILDS = [
    ("wrecking-crane", "Wrecking Crane", crane, 900),
    ("breakaway-facade", "Breakaway Facade", build_facade, 1100),
    ("rubble-pile", "Rubble Pile", rubble, 350),
    ("crushed-taxi", "Crushed Taxi", crushed_taxi, 300),
]


def build(only=None):
    for filename, name, builder, budget in ASSET_BUILDS:
        if only and filename not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        material, uv = paint_atlas(name)
        builder(lambda: Part(material, uv))
        triangles = sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects if o.type == "MESH")
        assert triangles <= budget, (filename, triangles, budget)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / (filename + ".blend")), compress=True)
        bpy.ops.export_scene.gltf(filepath=str(ASSETS / (filename + ".glb")), export_format="GLB", export_yup=True)
        print(f"{filename}: {triangles} triangles", flush=True)


if __name__ == "__main__":
    build()
