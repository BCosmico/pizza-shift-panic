"""Build the Beach Boulevard beach ball and palm tree with Blender's bundled Python.

    blender -b --python-exit-code 1 --python art/beach/build_beach.py

Reuses the traffic builder's palette atlas and MeshBuilder (art/vehicles/build_vehicles.py), so the models share the
project's 64 x 64 nearest-filtered atlas look. Exports beach-ball.glb and palm.glb to src/assets/ and writes the
editable scenes beside this script. The tour bus lives in art/vehicles/build_vehicles.py.

Coordinates are the game's: X across, Y up, Z along the model's travel (+Z is the front).
"""

import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "src" / "assets"
sys.path.insert(0, str(HERE.parent / "vehicles"))
import build_vehicles as bv  # noqa: E402  (needs the path above; building only runs under __main__)

# Sand, coral, turquoise, white and sunset orange; the palm adds two greens and two trunk browns.
BALL = {"paint": "f4604f", "cargo": "fbfaf4", "blue": "27b9b4", "amber": "ff9d2e", "gold": "ffd27a"}
PALM = {"paint": "2f9e4f", "light": "63c466", "dark": "1c6a3a", "bronze": "9a6a3c", "roof": "7b4f2c", "gold": "5a3a1e"}

# BALL_RADIUS in src/stage.ts: the drawn ball matches its collision half extent.
BALL_RADIUS = .45
BALL_SEGMENTS, BALL_RINGS = 8, 6
PALM_HEIGHT = 6.0


def empty(name, point):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.location = bv.xyz(point)
    bpy.context.collection.objects.link(obj)
    return obj


def beach_ball():
    """A striped sphere (8 segments, 6 rings, 80 triangles). Origin at its centre so the game can spin it."""
    material, uv = bv.atlas("Beach Ball", bv.COMMON | BALL)
    ball = bv.MeshBuilder(material, uv)
    r = BALL_RADIUS
    points = [(0, r, 0)]
    for ring in range(1, BALL_RINGS):
        lat = pi * ring / BALL_RINGS
        points += [(r * sin(lat) * cos(tau * i / BALL_SEGMENTS), r * cos(lat), r * sin(lat) * sin(tau * i / BALL_SEGMENTS))
                   for i in range(BALL_SEGMENTS)]
    points.append((0, -r, 0))
    stripes = ["paint", "cargo", "blue", "cargo", "amber", "cargo", "gold", "cargo"]
    faces, finishes = [], []
    ring_start = lambda ring: 1 + (ring - 1) * BALL_SEGMENTS  # noqa: E731
    last = len(points) - 1
    for i in range(BALL_SEGMENTS):
        j = (i + 1) % BALL_SEGMENTS
        faces.append((0, ring_start(1) + j, ring_start(1) + i)); finishes.append(stripes[i])
        for ring in range(1, BALL_RINGS - 1):
            a, b = ring_start(ring), ring_start(ring + 1)
            faces.append((a + i, a + j, b + j, b + i)); finishes.append(stripes[i])
        faces.append((last, ring_start(BALL_RINGS - 1) + i, ring_start(BALL_RINGS - 1) + j)); finishes.append(stripes[i])
    ball.add(points, faces, finishes)
    ball.finish("Beach ball")
    return 100


def palm():
    """Trunk and eight fronds. Origin at the trunk base, which is the sway pivot (rotate the node about X and Z)."""
    material, uv = bv.atlas("Palm", bv.COMMON | PALM)
    tree = bv.MeshBuilder(material, uv)
    sides = 6
    # Trunk: five rings, leaning gently toward +X. Alternating bark bands read at 10 px.
    heights = [0, 1.5, 3.0, 4.5, PALM_HEIGHT]
    rings = []
    for k, y in enumerate(heights):
        t = y / PALM_HEIGHT
        radius = .26 - .12 * t
        cx = .55 * t * t
        rings.append([(cx + radius * cos(tau * i / sides), y, radius * sin(tau * i / sides)) for i in range(sides)])
    tree.loft(rings, sides, "gold", ["bronze" if i % 2 else "roof" for i in range(sides)])
    top = (.55, PALM_HEIGHT, 0)
    # Coconuts under the crown.
    for dx, dz in ((.22, .12), (-.12, .2), (.05, -.22)):
        tree.box(top[0] + dx, PALM_HEIGHT - .22, dz, .2, .2, .2, "gold")
    # Fronds: a folded leaf of three stations, drooping outward. Each station is (reach, rise, half width).
    stations = [(.25, .22, .12), (1.3, .75, .5), (2.45, .5, .42), (3.2, -.25, .2)]
    leaves = 8
    for n in range(leaves):
        angle = tau * n / leaves + .2
        dx, dz = cos(angle), sin(angle)
        sx, sz = -dz, dx
        points, faces = [], []
        for reach, rise, half in stations:
            fold = .09
            cx, cy, cz = top[0] + dx * reach, top[1] + rise + .05, top[2] + dz * reach
            points += [(cx - sx * half, cy - fold, cz - sz * half), (cx, cy + fold, cz), (cx + sx * half, cy - fold, cz + sz * half)]
        tip = (top[0] + dx * 3.55, top[1] - .55, top[2] + dz * 3.55)
        points.append(tip)
        for s in range(len(stations) - 1):
            a, b = 3 * s, 3 * (s + 1)
            faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]
        last = 3 * (len(stations) - 1)
        faces += [(last, last + 1, len(points) - 1), (last + 1, last + 2, len(points) - 1)]
        tree.add(points, faces, [("light" if n % 2 else "paint") if s % 2 else "dark" for s in range(len(faces))])
    tree.finish("Palm")
    empty("Sway", (0, 0, 0))
    return 260


def build():
    for filename, shape in (("beach-ball", beach_ball), ("palm", palm)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        budget = shape()
        triangles = sum(len(obj.data.loop_triangles) for obj in bpy.context.scene.objects if obj.type == "MESH")
        assert triangles <= budget, (filename, triangles, budget)
        bpy.ops.wm.save_as_mainfile(filepath=str(HERE / (filename + ".blend")), compress=True)
        bpy.ops.export_scene.gltf(filepath=str(ASSETS / (filename + ".glb")), export_format="GLB", export_yup=True)
        print(f"{filename}: {triangles} triangles", flush=True)


if __name__ == "__main__":
    build()
