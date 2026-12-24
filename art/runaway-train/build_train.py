"""Build and export the Runaway Train models (concepts: locomotive A, boxcar B, flatbed C, tunnel mouth B).

Run with Blender's Python:  blender -b --python-exit-code 1 --python art/runaway-train/build_train.py
Points are given in game axes (x across, y up, z direction of travel); y = 0 is the road, rail tops are at 0.13.
Car lengths, widths and roof heights must match TRAIN_CARS in src/stage.ts.
"""

from math import cos, pi, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "src" / "assets"
sys.path.insert(0, str(HERE.parent / "vehicles"))
from skin import Skin  # noqa: E402  paints each model's own atlas, as for the traffic

COLORS = {
    "body": "e4302a", "body_dark": "b3242b", "body_light": "f4483a", "frame": "70727e", "frame_dark": "4a4b58",
    "black": "1d1a24", "dark": "2b2937", "steel": "9a9ca8", "bright": "c4c6cf", "yellow": "ffc21e",
    "orange": "ff7a14", "orange_dark": "cc5a0c", "teal": "19c2b4", "teal_dark": "0f918c", "deck": "ffb51c",
    "deck_dark": "d68a12", "concrete": "9b98a3", "concrete_light": "bcb8c2", "concrete_dark": "6f6b7a",
    "void": "0b0a10", "lamp": "fff2c0", "glass": "3a4660", "tyre": "33313e", "hub": "8d8f9b", "cream": "fff0ca",
    # Used by skin.py's shared tiles.
    "rubber": "282634", "rim": "c4c6cf", "gold": "ffc21e", "paint": "e4302a",
}
CAR_WIDTH = {"engine": 3.2, "box": 3.0, "flat": 3.0}


class Part:
    """The faces of one material, in the shape skin.py reads."""

    def __init__(self):
        self.points, self.faces, self.finishes = [], [], []


class Model:
    """Collects convex solids into one mesh per material: paint (its own atlas), lamp (glows) and window (lit at night)."""

    def __init__(self):
        self.parts = {}

    def solid(self, points, faces, color, material="paint"):
        points = [Vector(p) for p in points]
        middle = sum(points, Vector()) / len(points)
        part = self.parts.setdefault(material, Part())
        for face in faces:
            corners = [points[i] for i in face]
            normal = Vector()
            for a, b in zip(corners, corners[1:] + corners[:1]):
                normal += a.cross(b)
            if normal.dot(sum(corners, Vector()) / len(corners) - middle) < 0:
                corners.reverse()
            start = len(part.points)
            part.points.extend(corners)
            part.faces.append(tuple(range(start, start + len(corners))))
            part.finishes.append(color)

    def prism(self, outline, start, end, color, axis="z", material="paint"):
        """Extrude a convex outline of (a, b) pairs: axis z takes (x, y), axis x takes (z, y)."""
        n = len(outline)
        place = (lambda a, b, c: (a, b, c)) if axis == "z" else (lambda a, b, c: (c, b, a))
        points = [place(a, b, c) for c in (start, end) for a, b in outline]
        faces = [tuple(range(n)), tuple(range(n, 2 * n))]
        faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
        self.solid(points, faces, color, material)

    def box(self, x, y, z, width, height, depth, color, material="paint"):
        w, h = width / 2, height / 2
        self.prism([(x - w, y - h), (x + w, y - h), (x + w, y + h), (x - w, y + h)],
                   z - depth / 2, z + depth / 2, color, material=material)

    def export(self, name, paint=None, layout="car", chip_area=.1):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        skin = Skin("train " + name, COLORS, self.parts["paint"], layout, chip_area)
        if paint:
            paint(skin)
        base = skin.material()
        triangles = 0
        for material, part in self.parts.items():
            mat = base if material == "paint" else base.copy()
            mat.name = "train " + material
            shader = mat.node_tree.nodes.get("Principled BSDF")
            if material == "lamp":
                shader.inputs["Emission Color"].default_value = (1, .86, .5, 1)
                shader.inputs["Emission Strength"].default_value = .9
            mesh = bpy.data.meshes.new(f"{name} {material}")
            mesh.from_pydata([(p.x, -p.z, p.y) for p in part.points], [], part.faces)
            layer = mesh.uv_layers.new()
            for polygon in mesh.polygons:
                for loop, corner in zip(polygon.loop_indices, skin.coords(part, polygon.index), strict=True):
                    layer.data[loop].uv = corner
                triangles += polygon.loop_total - 2
            mesh.materials.append(mat)
            obj = bpy.data.objects.new(f"{name} {material}", mesh)
            bpy.context.collection.objects.link(obj)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / f"train-{name}.blend"), compress=True)
        bpy.ops.export_scene.gltf(filepath=str(ASSETS / f"train-{name}.glb"), export_format="GLB",
                                  export_apply=True, export_animations=False)
        print(f"TRIANGLES train-{name}: {triangles} in {len(self.parts)} material(s)")


def bogie(m, z, half=1.25):
    """Side frames around two axles; the spinning wheelsets are placed by the game (src/train.ts, AXLES)."""
    for side in (-1, 1):
        x = side * half
        m.prism([(z - 1.3, .55), (z - 1.0, .4), (z + 1.0, .4), (z + 1.3, .55), (z + 1.3, .72), (z - 1.3, .72)],
                x - .08, x + .08, "frame_dark", axis="x")
        for dz in (-.7, .7):
            m.box(x + side * .09, .55, z + dz, .06, .18, .22, "steel")
        m.box(x + side * .07, .5, z, .12, .16, .36, "black")
    m.box(0, .72, z, 2.3, .2, .6, "dark")


def chevrons(m, z, facing, width, bottom, top):
    """Yellow and black V stripes on a buffer beam."""
    m.box(0, (bottom + top) / 2, z, width, top - bottom, .14, "black")
    front = z + facing * .08
    rise = (top - bottom) * .8
    for side in (-1, 1):
        x = .0
        while x + .26 <= width / 2:
            lean = min(rise, width / 2 - x - .26)
            m.prism([(side * x, bottom), (side * (x + .26), bottom), (side * (x + .26 + lean), bottom + lean * (top - bottom) / rise),
                     (side * (x + lean), bottom + lean * (top - bottom) / rise)], front - .02, front + .02, "yellow")
            x += .55


def engine():
    m = Model()
    # Deck, tank and bogies.
    m.box(0, .98, 0, 3.2, .26, 9.3, "frame")
    m.prism([(-.95, .42), (.95, .42), (1.15, .6), (1.15, .86), (-1.15, .86), (-1.15, .6)], -1.6, 1.6, "frame_dark")
    for z in (-2.9, 2.9):
        bogie(m, z)
    # Rear body with a shallow hipped roof.
    m.box(0, 2.18, -3.0, 2.7, 2.14, 3.6, "body")
    m.prism([(-1.4, 3.25), (1.4, 3.25), (1.4, 3.33), (.85, 3.55), (-.85, 3.55), (-1.4, 3.33)], -4.85, -1.2, "body_light")
    for side in (-1, 1):
        for z in (-4.2, -3.45, -2.7, -1.95):
            m.box(side * 1.36, 2.1, z, .03, 1.8, .05, "body_dark")
        for z in (-3.8, -3.1):
            m.box(side * 1.37, 2.75, z, .04, .38, .4, "black")
    # Cab: full width, gabled roof up to the 3.8 collision roof.
    m.box(0, 2.3, .1, 3.0, 2.38, 2.6, "body")
    m.prism([(-1.6, 3.4), (1.6, 3.4), (1.6, 3.5), (.55, 3.8), (-.55, 3.8), (-1.6, 3.5)], -1.32, 1.55, "body_light")
    for z, face in ((1.41, 1), (-1.21, -1)):
        for x in (-.68, .68):
            m.box(x, 3.02, z, .98, .58, .03, "black")
            m.box(x, 3.02, z + face * .02, .84, .44, .03, "glass", "window")
    for side in (-1, 1):
        m.box(side * 1.51, 2.82, .62, .03, .82, .72, "black")
        m.box(side * 1.53, 2.82, .62, .03, .68, .58, "glass", "window")
        m.box(side * 1.51, 2.15, -.45, .03, 1.95, .8, "body_dark")
        m.box(side * 1.53, 2.82, -.45, .03, .5, .5, "glass", "window")
    # Front hood with grilles and the chimney, whose lip is level with the collision roof.
    m.prism([(-1.2, 1.1), (1.2, 1.1), (1.2, 2.72), (.85, 3.02), (-.85, 3.02), (-1.2, 2.72)], 1.4, 4.45, "body")
    for side in (-1, 1):
        for z in (2.05, 2.95):
            m.box(side * 1.21, 2.0, z, .03, 1.1, .72, "body_dark")
            for y in (1.65, 1.89, 2.13, 2.37):
                m.box(side * 1.23, y, z, .03, .07, .64, "black")
        for y in (2.55, 2.72):
            m.box(side * .55, y, 4.47, .6, .07, .03, "body_dark")
    for radius, low, high, color in ((.23, 2.95, 3.6, "frame"), (.34, 3.6, 3.8, "steel")):
        ring = [(cos(i / 8 * tau) * radius, sin(i / 8 * tau) * radius) for i in range(8)]
        points = [(x, y, 3.45 + z) for y in (low, high) for x, z in ring]
        m.solid(points, [tuple(range(8)), tuple(range(8, 16))] +
                [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)], color)
    # Headlights at the nose, tail lamps at the rear.
    for x in (-.78, .78):
        ring = [(x + cos(i / 8 * tau) * .23, 2.18 + sin(i / 8 * tau) * .23) for i in range(8)]
        m.prism(ring, 4.45, 4.53, "bright")
        m.prism([(x + (a - x) * .74, 2.18 + (b - 2.18) * .74) for a, b in ring], 4.53, 4.56, "lamp", material="lamp")
        m.box(x, 1.75, -4.83, .26, .18, .06, "lamp", "lamp")
    m.box(0, 1.7, 4.5, .28, .22, .08, "body_dark")
    # Buffer beams, plow and couplers.
    chevrons(m, 4.66, 1, 3.2, .55, 1.32)
    chevrons(m, -4.72, -1, 3.2, .6, 1.3)
    m.prism([(4.6, .2), (4.98, .2), (4.72, .56), (4.6, .56)], -1.5, 1.5, "body", axis="x")
    m.box(0, .82, 4.87, .42, .3, .26, "body_dark")
    m.box(0, .82, -4.88, .42, .3, .24, "black")
    # Handrails along the walkway and the nose.
    for side in (-1, 1):
        x = side * 1.53
        for z0, z1 in ((-4.55, -1.45), (1.6, 4.5)):
            m.box(x, 2.02, (z0 + z1) / 2, .06, .06, z1 - z0, "black")
            for z in (z0, (z0 + z1) / 2, z1):
                m.box(x, 1.55, z, .06, .94, .06, "black")
    return m


def container(m, bottom, top, color, shade):
    height = top - bottom
    middle = bottom + height / 2
    m.box(0, middle, 0, 2.86, height - .02, 7.76, color)
    for side in (-1, 1):
        for y in (bottom + .06, top - .06):
            m.box(side * 1.45, y, 0, .1, .12, 7.8, shade)
        for z in (-3.84, 3.84):
            m.box(side * 1.42, middle, z, .16, height, .16, shade)
    for face in (-1, 1):
        z = face * 3.89
        m.box(0, top - .07, z, 2.8, .1, .04, shade)
        m.box(0, bottom + .07, z, 2.8, .1, .04, shade)
        m.box(0, middle, z, .06, height - .2, .03, shade)
        for x in (-.95, -.55, .55, .95):
            m.box(x, middle, z + face * .03, .07, height - .16, .04, "bright")
            m.box(x, middle - .12, z + face * .06, .22, .09, .04, "steel")


def boxcar(lower, upper):
    m = Model()
    m.box(0, .84, 0, 2.7, .22, 8.0, "dark")
    for z in (-2.45, 2.45):
        bogie(m, z, 1.22)
    m.box(0, .6, 0, 1.3, .26, 1.3, "black")
    for face in (-1, 1):
        m.box(0, .8, face * 3.95, 3.0, .18, .1, "black")
    container(m, .95, 2.07, *lower)
    container(m, 2.08, 3.2, *upper)
    return m


def flatbed():
    m = Model()
    # The deck top is the 1.2 collision height.
    m.box(0, 1.075, 0, 3.0, .25, 13.0, "deck")
    for side in (-1, 1):
        m.box(side * 1.49, 1.0, 0, .06, .1, 13.0, "deck_dark")
    for z in (-4.3, -2.15, 0, 2.15, 4.3):
        m.box(0, 1.193, z, 2.8, .02, .07, "deck_dark")
    m.box(0, .86, 0, 2.0, .18, 12.4, "dark")
    for z in (-4.5, 4.5):
        bogie(m, z)
    m.box(0, .62, 0, 2.5, .36, 3.8, "black")
    m.box(0, .62, 0, 2.54, .06, 3.84, "frame_dark")
    return m


def wheelset():
    """Origin on the axle. A hub bar on each wheel makes the spin read."""
    m = Model()
    m.box(0, 0, 0, 2.0, .11, .11, "frame_dark")
    for side in (-1, 1):
        for radius, x0, x1, color in ((.4, .93, 1.13, "tyre"), (.3, 1.13, 1.16, "frame_dark"), (.11, 1.16, 1.2, "hub")):
            ring = [(cos(i / 12 * tau) * radius, sin(i / 12 * tau) * radius) for i in range(12)]
            m.prism(ring, side * x0, side * x1, color, axis="x")
        m.box(side * 1.17, 0, 0, .02, .5, .08, "steel")
    return m


def portal():
    """Tunnel mouth facing -z: origin on the track centre at road height. The opening clears the 3.2 x 3.8 engine."""
    m = Model()
    half, spring, radius, top, outer = 2.35, 2.4, 2.35, 5.35, 3.0
    for side in (-1, 1):
        m.box(side * (half + outer) / 2, top / 2 - .4, 0, outer - half, top + .8, .8, "concrete")
    steps = 10
    arc = [(cos(pi - i / steps * pi) * radius, spring + sin(pi - i / steps * pi) * radius) for i in range(steps + 1)]
    for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
        m.prism([(x0, y0), (x1, y1), (x1, top), (x0, top)], -.4, .4, "concrete")
        # Light ring around the arch.
        grow = 1.09
        m.prism([(x0, y0), (x1, y1), (x1 * grow, spring + (y1 - spring) * grow), (x0 * grow, spring + (y0 - spring) * grow)],
                -.47, -.4, "concrete_light")
    for side in (-1, 1):
        m.box(side * (half + .1), spring / 2, -.435, .2, spring, .07, "concrete_light")
    m.box(0, top + .14, 0, outer * 2 + .25, .28, .95, "concrete_dark")
    # Yellow and black checkers around the frame.
    cell = .4
    count = int(outer * 2 / cell)
    for i in range(count):
        m.box(-outer + (i + .5) * outer * 2 / count, top - .2, -.45, outer * 2 / count, .38, .1,
              "yellow" if i % 2 == 0 else "black")
    rows = 12
    height = (top - .39) / rows
    for side in (-1, 1):
        for i in range(rows):
            m.box(side * (outer - .18), (i + .5) * height, -.45, .36, height, .1,
                  "yellow" if (rows - i) % 2 == 0 else "black")
    # Lamp on a bent arm.
    m.box(-2.2, 6.15, 0, .11, 1.35, .11, "dark")
    m.box(-1.75, 6.8, -.05, .95, .1, .1, "dark")
    m.box(-1.0, 6.78, -.1, .7, .26, .36, "bright")
    m.box(-1.0, 6.63, -.1, .56, .06, .28, "lamp", "lamp")
    return m


# --- paint ------------------------------------------------------------------------------------------------------------
# In metres, over the shading that skin.py gives every face.

def paint_boxcar(skin):
    colors = ("orange", "teal")
    for low, high in ((.95, 2.07), (2.08, 3.2)):
        middle = (low + high) / 2
        # A cream stripe along each container, then the pressed ribs over it.
        skin.fill("side", -3.7, 3.7, middle - .13, middle + .13, "fff0ca", only=colors)
        for i in range(22):
            z = -3.74 + i * .34
            skin.tone("side", z, z + .11, low, high, 1.24, only=colors)
            skin.tone("side", z + .2, z + .31, low, high, .72, only=colors)
        # The loading door: two smooth leaves with locking bars.
        for leaf in (-.72, .72):
            skin.fill("side", leaf - .68, leaf + .68, low + .16, high - .14, door_color(skin, middle), only=colors)
            skin.door("side", leaf - .7, leaf + .7, low + .14, high - .12)
            skin.fill("side", leaf - .08, leaf, low + .16, high - .14, "f0f0f0", only=colors)
            skin.fill("side", leaf, leaf + .08, low + .16, high - .14, "787c8c", only=colors)
            skin.handle("side", leaf + .22, middle, .36)
        for face in ("front", "rear"):
            for i in range(4):
                skin.seam(face, -1.2, 1.2, low + .2 + i * .24, low + .2 + i * .24, only=colors)
    for i in range(16):
        z = -3.8 + i * .5
        skin.tone("top", z, z + .14, -1.35, 1.35, 1.2, only=colors)
        skin.tone("top", z + .3, z + .44, -1.35, 1.35, .8, only=colors)


def door_color(skin, height):
    """The paint of the container at this height."""
    area, _ = skin._area("side", 2.9, 2.95, height + .3, height + .35, ("orange", "teal"))
    name = skin.names[int(skin.finish[area].max())]
    return "ff8c30" if name == "orange" else "30d0c0"


def paint_engine(skin):
    red = ("body", "body_light", "body_dark")
    # A cream band with a gold line runs from the nose to the tail.
    skin.fill("side", -4.8, 4.45, 1.32, 1.56, "fff0ca", only=("body",))
    skin.fill("side", -4.8, 4.45, 1.24, 1.32, "ffc21e", only=("body",))
    for z in (-3.9, -3.0, -2.1, 1.75, 2.5, 3.4, 4.1):
        skin.seam("side", z, z, 1.2, 3.2, only=("body",))
    skin.door("side", -.82, -.08, 1.22, 3.12, handle=(-.2, 2.2))
    skin.tone("side", -4.8, 4.45, 3.02, 3.12, 1.25, only=red)
    skin.fill("front", -1.2, 1.2, 1.32, 1.56, "fff0ca", only=("body",))
    skin.fill("front", -1.2, 1.2, 1.24, 1.32, "ffc21e", only=("body",))
    skin.seam("front", -1.1, 1.1, 2.62, 2.62, only=("body",))
    skin.fill("rear", -1.35, 1.35, 1.32, 1.56, "fff0ca", only=("body",))
    skin.door("rear", -.4, .4, 1.22, 3.0, handle=(.25, 2.1))
    for i in range(19):
        skin.seam("top", -4.7 + i * .5, -4.7 + i * .5, -1.6, 1.6, only=red)


def paint_flatbed(skin):
    deck = ("deck",)
    for i in range(26):
        z = -6.5 + i * .5
        skin.tone("top", z, z + .5, -1.4, 1.4, (1.08, .97, 1.14, .92)[i % 4], only=deck)
        skin.seam("top", z, z, -1.4, 1.4, only=deck)
        for x in (-1.2, 1.2):
            skin.fill("top", z + .2, z + .3, x - .06, x + .06, "70604c", only=deck)
    for low, high in ((-1.5, -1.38), (1.38, 1.5)):
        skin.fill("top", -6.5, 6.5, low, high, "fff0ca", only=deck)


def paint_portal(skin):
    # Smooth cast panels with a bevelled joint, like the piers.
    for y in (1.2, 2.4, 3.6):
        skin.seam("rear", -3, 3, y, y, only=("concrete",))
        skin.seam("side", -.4, .4, y, y, only=("concrete",))


def flat(skin):
    """Wheels spin, so they keep plain chips."""


if __name__ == "__main__":
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ()
    orange, teal = ("orange", "orange_dark"), ("teal", "teal_dark")
    for name, model, *look in (("engine", engine(), paint_engine, "long"), ("boxcar", boxcar(teal, orange), paint_boxcar),
                               ("boxcar-alt", boxcar(orange, teal), paint_boxcar), ("flatbed", flatbed(), paint_flatbed),
                               ("wheelset", wheelset(), flat, "car", 99), ("portal", portal(), paint_portal, "portal")):
        if not only or name in only:
            model.export(name, *look)
