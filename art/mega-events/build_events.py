"""Build and export the Flash Flood and Helicopter Disaster props with Blender's bundled Python.

Coordinates are the game's: x right, y up, z forward (the nose and the road direction).
Run from the repository root:
    blender -b --python-exit-code 1 --python art/mega-events/build_events.py
"""

from math import cos, radians, sin, tau
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Quaternion, Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "src" / "assets"
SIZE = 64
SHEET = 128  # the container adds the port's ribs and doors (src/assets/ribs.png) above the 64 x 64 palette

COLORS = {
    "rust": "b8402f", "rust_light": "d85a3f", "rust_dark": "7d2a28",
    "steel": "6e7280", "steel_dark": "3d3f4d", "black": "211e28", "steel_light": "a7a9b4",
    "yellow": "ffc548", "yellow_dark": "c1812c", "white": "efe8d6", "cream": "fff0ca",
    "orange": "f2762e", "orange_dark": "b4501f", "glass": "3b5a7a", "glass_hi": "7fb0cf",
    "lamp_red": "ff3b30", "amber": "ffae38", "green": "2f8f5b", "green_dark": "1f5e44",
    "green_light": "56b878", "blue": "3d68a8", "blue_dark": "2a477a", "awning": "d9473f",
    "crate": "a17143", "crate_dark": "73502f", "fruit_a": "e84a3c", "fruit_b": "f2c230",
    "fruit_c": "6bbd4a", "pole": "8a8f99", "cable": "2a2733",
}

# Pattern rectangles (x0, y0, x1, y1) in pixels, bottom-up. They sit above the 32-pixel palette.
PATTERNS = {
    "corr": (0, 32, 24, 48), "door": (0, 48, 16, 64), "awning_stripes": (24, 32, 40, 36),
    "hazard": (24, 40, 40, 48), "canopy": (24, 48, 32, 56), "dumpster_side": (40, 32, 56, 40),
    "orange_band": (40, 40, 48, 48),
}


def xyz(point):
    x, y, z = point
    return Vector((x, -z, y))


def paint_atlas(name, ribs=False):
    pixels = [COLORS["steel_dark"]] * (SIZE * SIZE)
    uv = {}

    def rect(x0, y0, x1, y1, color):
        for y in range(y0, y1):
            for x in range(x0, x1):
                pixels[y * SIZE + x] = COLORS[color]

    for i, color in enumerate(COLORS):
        x, y = 8 * (i % 8), 8 * (i // 8)
        rect(x, y, x + 8, y + 8, color)
        uv[color] = ((x + 4) / SIZE, (y + 4) / SIZE)
    for pattern, (x0, y0, x1, y1) in PATTERNS.items():
        uv[pattern] = ((x0 + .5) / SIZE, (y0 + .5) / SIZE, (x1 - .5) / SIZE, (y1 - .5) / SIZE)

    x0, y0, x1, y1 = PATTERNS["corr"]
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = COLORS["rust_light" if (x - x0) // 2 % 2 else "rust"]
    for y in range(y0 + 6, y0 + 9):
        rect(x0, y, x1, y + 1, "cream")
    rect(x0, y0, x1, y0 + 1, "rust_dark")
    rect(x0, y1 - 1, x1, y1, "rust_dark")
    x0, y0, x1, y1 = PATTERNS["door"]
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = COLORS["rust_light" if (x - x0) // 2 % 2 else "rust"]
    for rod in (4, 11):
        rect(x0 + rod, y0 + 1, x0 + rod + 2, y1 - 1, "steel_light")
        for y in (y0 + 5, y0 + 9):
            rect(x0 + rod - 1, y, x0 + rod + 3, y + 2, "steel_dark")
    rect(x0 + 7, y0, x0 + 9, y1, "rust_dark")
    x0, y0, x1, y1 = PATTERNS["awning_stripes"]
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = COLORS["awning" if (x - x0) // 2 % 2 else "white"]
    x0, y0, x1, y1 = PATTERNS["hazard"]
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = COLORS["yellow" if (x - x0 + y - y0) % 8 < 4 else "black"]
    x0, y0, x1, y1 = PATTERNS["canopy"]
    for y in range(y0, y1):
        rect(x0, y, x1, y + 1, "glass_hi" if y - y0 >= 5 else "glass")
    rect(x0 + 3, y0 + 1, x0 + 4, y1 - 1, "steel_dark")
    x0, y0, x1, y1 = PATTERNS["dumpster_side"]
    rect(x0, y0, x1, y1, "green")
    for x in range(x0 + 3, x1, 6):
        rect(x, y0, x + 1, y1, "green_dark")
    rect(x0, y1 - 2, x1, y1, "green_light")
    x0, y0, x1, y1 = PATTERNS["orange_band"]
    rect(x0, y0, x1, y1, "orange")
    rect(x0, y0 + 3, x1, y0 + 5, "white")

    rgba = {c: [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [1] for c in COLORS.values()}
    if ribs:
        art = bpy.data.images.load(str(ASSETS / "ribs.png"))
        paint, band = (.98, .42, .30), (1, .96, .84)
        picture = []
        for i, value in enumerate(art.pixels[:]):
            x, y = i // 4 % SHEET, i // 4 // SHEET
            # A pale band across the ribbed sides, so the hazard is recognized from far away.
            striped = 4 <= x < 60 and 25 <= y < 38
            color, value = (band, .5 + value / 2) if striped else (paint, value)
            picture.append(value * color[i % 4] if i % 4 < 3 else 1)
        bpy.data.images.remove(art)
        rows = [pixels[y * SIZE:(y + 1) * SIZE] + [COLORS["steel_dark"]] * (SHEET - SIZE) for y in range(SIZE)]
        channels = [channel for row in rows for pixel in row for channel in rgba[pixel]] + picture
        uv = {key: tuple(value / 2 for value in values) for key, values in uv.items()}
        for key, left in (("corr", 0), ("door", 64)):
            uv[key] = ((left + .5) / SHEET, 64.5 / SHEET, (left + 63.5) / SHEET, 127.5 / SHEET)
        side = SHEET
    else:
        channels, side = [channel for pixel in pixels for channel in rgba[pixel]], SIZE
    image = bpy.data.images.new(name + " paint", width=side, height=side, alpha=False)
    image.pixels.foreach_set(channels)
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


FACES = {  # corner bits (x, y, z) in bottom-left, bottom-right, top-right, top-left order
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

    def box(self, x, y, z, w, h, d, finish, faces=None, rot=(0, 0, 0)):
        corners = {}
        points = []
        for bits in [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]:
            corners[bits] = len(points)
            points.append(((bits[0] - .5) * w, (bits[1] - .5) * h, (bits[2] - .5) * d))
        points = [(px + x, py + y, pz + z) for px, py, pz in rotate(points, rot)]
        quads = [(tuple(corners[c] for c in FACES[name]), (faces or {}).get(name, finish)) for name in FACES]
        self._add(points, quads)

    def beam(self, a, b, thick, finish):
        a, b = Vector(a), Vector(b)
        length = (b - a).length
        turn = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
        corners, points = {}, []
        for bits in [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]:
            corners[bits] = len(points)
            local = Vector(((bits[0] - .5) * thick, (bits[1] - .5) * thick, (bits[2] - .5) * length))
            points.append(tuple((turn @ local) + (a + b) / 2))
        self._add(points, [(tuple(corners[c] for c in FACES[n]), finish) for n in FACES])

    def prism(self, x, y, z, radius, height, finish, sides=8):
        """Vertical eight-sided column."""
        ring = [(x + radius * cos(tau * i / sides), z + radius * sin(tau * i / sides)) for i in range(sides)]
        points = [(px, y - height / 2, pz) for px, pz in ring] + [(px, y + height / 2, pz) for px, pz in ring]
        quads = [(tuple(range(sides - 1, -1, -1)), finish), (tuple(range(sides, 2 * sides)), finish)]
        for i in range(sides):
            quads.append(((i, (i + 1) % sides, sides + (i + 1) % sides, sides + i), finish))
        self._add(points, quads)

    def finish(self, name, pivot=(0, 0, 0), relative=False):
        """With relative=True the points are already modelled around the pivot."""
        origin = xyz(pivot)
        data = bpy.data.meshes.new(name)
        data.from_pydata([xyz(p) - (Vector() if relative else origin) for p in self.points], [], self.faces)
        data.materials.append(self.material)
        layer = data.uv_layers.new()
        for polygon, finish in zip(data.polygons, self.finishes, strict=True):
            coords = self.uv[finish]
            if len(coords) == 2:
                coords = [coords] * len(polygon.vertices)
            else:
                u0, v0, u1, v1 = coords
                coords = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                if len(polygon.vertices) != 4:
                    coords = coords[:len(polygon.vertices)]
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


def helicopter(make):
    """Origin at the cargo hook under the belly. Nose is +Z, main rotor mast at x = z = 0."""
    body = make()
    body.box(0, 2.15, .3, 2.3, 1.9, 4.2, "orange", {"+x": "orange_band", "-x": "orange_band", "-y": "white"})
    body.box(0, 1.35, .2, 2.0, .35, 3.8, "white")
    body.box(0, 2.05, 2.75, 1.9, 1.6, 1.4, "orange", {"+z": "orange"})
    body.box(0, 2.35, 3.3, 1.5, 1.05, .35, "glass_hi", {"+z": "canopy"})
    for side in (-1, 1):
        body.box(side * 1.0, 2.45, 2.7, .06, .95, 1.3, "glass", {"+x": "canopy", "-x": "canopy"})
        body.box(side * .55, 2.35, 3.36, .06, 1.0, .06, "steel_dark")
    body.box(0, 3.45, -.4, 1.7, .9, 2.8, "white", {"+y": "steel_light"})
    body.box(0, 4.0, -.4, 1.2, .25, 1.6, "steel_dark")
    body.prism(0, 4.3, 0, .2, .6, "steel", 6)
    body.box(0, 2.85, -4.4, .85, .85, 5.4, "orange", {"-y": "white"})
    body.box(0, 2.9, -2.6, 1.3, 1.15, 1.2, "orange")
    body.box(0, 3.8, -7.0, .2, 2.0, 1.4, "orange_dark", rot=(-.28, 0, 0))
    body.box(0, 2.95, -6.6, 2.7, .14, .8, "white")
    body.box(0, 3.1, -7.3, .22, .6, .3, "lamp_red")
    for side in (-1, 1):
        body.box(side * 1.05, .5, .2, .16, .16, 5.2, "steel_dark")
        body.box(side * 1.05, .62, 2.85, .16, .24, .5, "steel_dark", rot=(.5, 0, 0))
        for z in (-1.3, 1.5):
            body.beam((side * 1.0, 1.0, z), (side * 1.15, .55, z), .14, "steel_dark")
    body.box(0, .85, 0, .8, .5, .8, "black")
    body.box(0, .42, 0, .22, .85, .22, "steel")
    body.box(0, 0.05, 0, .45, .14, .3, "yellow")
    body.box(0, 1.35, 2.0, 2.2, .1, .5, "hazard", {"+y": "hazard", "-y": "hazard"})
    body_obj = body.finish("Helicopter body")

    rotor = make()
    rotor.prism(0, 0, 0, .55, .22, "steel_dark")
    for yaw in (0, tau / 4):
        rotor.box(0, 0, 0, 10.6, .07, .5, "black", rot=(0, yaw, 0))
        for end in (-1, 1):
            tip = [(end * 5.0, 0, 0), (0, 0, end * 5.0)][0 if yaw == 0 else 1]
            rotor.box(tip[0], .01, tip[2], .8 if yaw == 0 else .5, .075, .5 if yaw == 0 else .8, "yellow")
    rotor.finish("Main rotor", (0, 4.65, 0), relative=True)

    tail = make()
    tail.prism(0, 0, 0, .18, .35, "steel_dark", 6)
    for turn in (0, tau / 4):
        tail.box(.2, 0, 0, .06, 2.3, .26, "black", rot=(turn, 0, 0))
    tail.finish("Tail rotor", (.55, 3.1, -7.1), relative=True)
    return [body_obj]


def container(make):
    """Twenty-foot box: origin at the base centre, long axis along X, apex of the slings 5.6 up."""
    body = make()
    W, H, D = 6.0, 2.9, 2.6
    body.box(0, H / 2, 0, W, H, D, "rust", {"+z": "corr", "-z": "corr", "+x": "door", "-x": "door", "+y": "rust", "-y": "steel_dark"})
    for sx in (-1, 1):
        for sz in (-1, 1):
            body.box(sx * (W / 2 - .09), H / 2, sz * (D / 2 - .09), .22, H + .02, .22, "steel_dark")
    for sz in (-1, 1):
        body.box(0, H - .08, sz * (D / 2 + .01), W, .16, .1, "steel_dark")
        body.box(0, .08, sz * (D / 2 + .01), W, .16, .1, "steel_dark")
    for sx in (-1, 1):
        body.box(sx * (W / 2 + .01), H - .08, 0, .1, .16, D, "steel_dark")
        body.box(sx * (W / 2 + .01), .08, 0, .1, .16, D, "steel_dark")
        for sz in (-1, 1):
            body.box(sx * (W / 2 - .14), H + .04, sz * (D / 2 - .14), .3, .1, .3, "yellow_dark")
    # Lifting slings from the top corners to the apex ring.
    apex = (0, 5.6, 0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            body.beam((sx * (W / 2 - .14), H + .08, sz * (D / 2 - .14)), apex, .09, "cable")
    body.box(0, 5.62, 0, .5, .36, .5, "yellow")
    body.box(0, H + .03, 0, 1.6, .06, .9, "hazard", {"+y": "hazard", "-y": "hazard"})
    box = body.finish("Container")

    lamp = make()
    lamp.box(0, 0, 0, .46, .22, .46, "black")
    lamp.prism(0, .2, 0, .17, .26, "lamp_red", 6)
    lamp.finish("Warning light", (1.9, H + .2, .55), relative=True)
    return [box]


def dumpster(make):
    """Origin at the base centre. Lid hinged at the back (-Z), wheels at the corners."""
    body = make()
    body.box(0, .62, 0, 2.0, 1.0, 1.1, "green", {"+z": "dumpster_side", "-z": "dumpster_side", "+x": "green_dark", "-x": "green_dark", "+y": "black"})
    body.box(0, .12, 0, 2.0, .16, 1.1, "steel_dark")
    body.box(0, 1.2, .1, 2.05, .12, 1.0, "green_dark", rot=(-.14, 0, 0))
    body.box(0, 1.14, .62, 2.05, .1, .12, "black")
    for sx in (-1, 1):
        body.box(sx * .8, 1.02, -.56, .2, .1, .1, "steel")
        for sz in (-1, 1):
            body.box(sx * .86, .15, sz * .38, .12, .3, .3, "black")
    body.box(0, .55, -.57, 2.1, .08, .06, "steel_dark")
    body.box(.3, 1.28, .32, .5, .2, .32, "fruit_c")
    body.finish("Dumpster")
    return []


def stall(make):
    """Origin at the base centre; the awning faces the street (+Z)."""
    body = make()
    for sx in (-1, 1):
        body.box(sx * 1.2, 1.2, .62, .1, 2.4, .1, "pole")
        body.box(sx * 1.2, 1.35, -.62, .1, 2.7, .1, "pole")
    body.box(0, .75, .15, 2.5, .7, 1.0, "crate", {"+z": "crate_dark", "+y": "crate_dark"})
    body.box(0, .12, .15, 2.6, .12, 1.1, "crate_dark")
    for i, color in enumerate(("fruit_a", "fruit_b", "fruit_c", "fruit_a", "fruit_b")):
        body.box(-1.0 + i * .5, 1.2, .32, .36, .18, .3, color)
        body.box(-1.0 + i * .5, 1.2, -.1, .36, .18, .3, color)
    body.box(0, 1.7, -.62, 2.5, 1.7, .08, "crate_dark")
    body.box(0, 2.62, 0, 2.9, .1, 1.7, "awning", {"+y": "awning_stripes", "-y": "awning", "+z": "awning_stripes", "-z": "awning_stripes"}, rot=(.22, 0, 0))
    body.box(0, 2.35, .83, 2.9, .22, .06, "awning_stripes", {"+z": "awning_stripes", "-z": "awning_stripes"}, rot=(.22, 0, 0))
    body.box(.85, 1.9, .4, .24, .24, .24, "lamp_red")
    body.finish("Market stall")
    return []


ASSET_BUILDS = [
    ("cargo-helicopter", "Cargo Helicopter", helicopter, 950),
    ("shipping-container", "Shipping Container", container, 560),
    ("dumpster", "Dumpster", dumpster, 260),
    ("market-stall", "Market Stall", stall, 420),
]


def build(only=()):
    for filename, name, builder, budget in ASSET_BUILDS:
        if only and filename not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        material, uv = paint_atlas(name, filename == "shipping-container")
        builder(lambda: Part(material, uv))
        triangles = sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects if o.type == "MESH")
        assert triangles <= budget, (filename, triangles, budget)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / (filename + ".blend")), compress=True)
        bpy.ops.export_scene.gltf(filepath=str(ASSETS / (filename + ".glb")), export_format="GLB", export_yup=True)
        print(f"{filename}: {triangles} triangles", flush=True)


if __name__ == "__main__":
    build(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ())
