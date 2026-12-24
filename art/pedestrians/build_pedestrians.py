"""Build the three crosswalk figures and export GLBs for approval."""

import argparse
from math import cos, sin, tau
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector


HERE = Path(__file__).resolve().parent
SIZE = 128
BODY_WIDTH = 1.15
BODY_DEPTH = 1.20
DESIGNS = {
    "market-shopper": {
        "height": 1.77, "shoulder": .183, "hip": .102, "hem": .83,
    },
    "commuter": {
        "height": 1.89, "shoulder": .203, "hip": .103, "hem": .89,
    },
    "record-shop-regular": {
        "height": 1.8, "shoulder": .183, "hip": .104, "hem": .91,
    },
}
# The 16 tiles at the bottom of each atlas, in the order art/ps1-look/people.py paints them.
COLORS = ("coat", "seam", "coat_light", "pants", "pants_light", "sole", "shoe",
          "skin", "face_light", "skin_shadow", "hair", "hair_light", "accessory",
          "accessory_dark", "accent", "lip")


def atlas_material(name):
    """Load the painted atlas (face, coat front and 16 tiles) made by art/ps1-look/people.py."""
    image = bpy.data.images.load(str(HERE / (name + ".png")))
    image.name = name + " 128"
    tiles = {color: (16 * (i % 8), 104 + 12 * (i // 8)) for i, color in enumerate(COLORS)}
    image.pack()
    material = bpy.data.materials.new(name + " painted atlas")
    material.use_nodes = True
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Closest"
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 1
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    return material, tiles


def uv(x, y):
    return x / SIZE, 1 - y / SIZE


def panel(i, j, rows):
    if j not in (3, 4, 5):
        return None
    left = 1 + (5 - j) * 31
    right = left + 31
    bottom, top = rows[i:i + 2]
    return [uv(right, bottom), uv(left, bottom), uv(left, top), uv(right, top)]


def xyz(x, height, forward):
    return Vector((x, -forward, height))


def fuller(rings):
    """Broaden clothing and shoes in the ground plane without changing height."""
    return [(x * BODY_WIDTH, height, z * BODY_DEPTH, width * BODY_WIDTH, depth * BODY_DEPTH)
            for x, height, z, width, depth in rings]


class MeshPart:
    def __init__(self, name, pivot, material, tiles):
        self.name = name
        self.pivot = xyz(*pivot)
        self.material = material
        self.tiles = tiles
        self.vertices = []
        self.faces = []
        self.uvs = []

    def face(self, indices, color, coords=None):
        self.faces.append(indices)
        x, y = self.tiles[color]
        if not coords and len(indices) == 4:  # a quad shows its whole tile, a cap only the middle
            coords = [uv(x + .5, y + 11.5), uv(x + 15.5, y + 11.5), uv(x + 15.5, y + .5), uv(x + .5, y + .5)]
        self.uvs.append(coords or [uv(x + 8, y + 6)] * len(indices))

    def loft(self, rings, sides, colors, paint=None, caps=(True, True)):
        """Join stepped elliptical sections defined by center and two radii."""
        start = len(self.vertices)
        for x, height, z, width, depth in rings:
            for j in range(sides):
                angle = tau * (j - .5) / sides
                self.vertices.append(xyz(x + width * sin(angle), height,
                                         z - depth * cos(angle)) - self.pivot)
        if caps[0]:
            self.face(list(reversed(range(start, start + sides))), colors[0])
        for i, color in enumerate(colors):
            for j in range(sides):
                a = start + i * sides + j
                b = start + i * sides + (j + 1) % sides
                self.face([a, b, b + sides, a + sides], color, paint(i, j) if paint else None)
        end = start + (len(rings) - 1) * sides
        if caps[1]:
            self.face(list(range(end, end + sides)), colors[-1])

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(self.material)
        layer = mesh.uv_layers.new()
        for face, coords in zip(mesh.polygons, self.uvs):
            for index, coord in zip(face.loop_indices, coords):
                layer.data[index].uv = coord
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = self.pivot
        mesh.calc_loop_triangles()
        return len(mesh.loop_triangles)


def build(name, design, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    material, tiles = atlas_material(name)
    height, shoulder, hip, hem = (design[key] for key in ("height", "shoulder", "hip", "hem"))
    tall = height / 1.8
    shopper = name == "market-shopper"
    commuter = name == "commuter"

    def part(label, x, y, z=0):
        return MeshPart(label, (x, y, z), material, tiles)

    body = part("Body", 0, 0)
    coat = [(0, hem, .006, shoulder * (.99 if shopper else .85), .129 if shopper else .113),
            (0, 1.02 * tall, 0, shoulder * .84, .104),
            (0, 1.405 * tall, .008, shoulder, .109)]
    body.loft(fuller(coat) + [(0, 1.489 * tall, .012, .073, .062)], 8,
              ["seam", "coat", "coat_light"], lambda i, j: panel(i, j, [98, 89, 61, 50]), caps=(True, False))
    body.loft([(0, 1.466 * tall, .019, .064, .059),
               (0, 1.573 * tall, .023, .056, .054)], 5, ["skin"], caps=(False, False))
    body.loft([(0, 1.525 * tall, .047, .057, .058),
               (0, 1.58 * tall, .033, .087, .083),
               (0, 1.691 * tall, .018, .10, .088),
               (0, 1.735 * tall, .002, .070, .058)], 8, ["skin", "skin", "skin"],
              lambda i, j: panel(i, j, [46, 36, 10, 2]))
    body.loft([(0, 1.616 * tall, .100, .014, .010),
               (0, 1.633 * tall, .104, .017, .017),
               (0, 1.665 * tall, .098, .011, .009)], 4, ["skin", "face_light"], caps=(False, True))
    # The head's own rings (height before scaling, forward, width, depth), so hair can follow the skull.
    skull = [(1.58, .033, .087, .083), (1.691, .018, .10, .088), (1.735, .002, .070, .058)]

    def on_skull(j, h, out):
        """A point on the head at height h, moved out from the skin, or into it if negative."""
        low, high = skull[:2] if h < skull[1][0] else skull[1:]
        k = (h - low[0]) / (high[0] - low[0])
        z, width, depth = (low[n] + (high[n] - low[n]) * k for n in (1, 2, 3))
        return ring(h, z, width + out, depth + out)(j)

    def ring(h, z, width, depth):
        return lambda j: (width * sin(tau * (j - .5) / 8), h * tall, z - depth * cos(tau * (j - .5) / 8))

    def hair(rows, colors, cap=True):
        """Hair around the head, open over the face. Its front edge sinks into the skin, so no gap shows."""
        start = len(body.vertices)
        for row in rows:
            body.vertices += [xyz(*row(j)) - body.pivot for j in range(8)]
        for i, color in enumerate(colors):
            for j in range(8):
                if i > 0 or j not in (3, 4, 5):
                    a, b = start + i * 8 + j, start + i * 8 + (j + 1) % 8
                    body.face([a, b, b + 8, a + 8], color)
        if cap:
            body.face(list(range(start + len(rows) * 8 - 8, start + len(rows) * 8)), colors[-1])

    front, temple = (4, 5), (3, 6)
    if shopper:
        # Hair pulled back into a ponytail. The swept fringe is painted on the forehead.
        hair([lambda j: on_skull(j, 1.60 if j in temple else 1.585, -.004 if j in temple else .005),
              lambda j: on_skull(j, 1.722 if j in front else 1.708 if j in temple else 1.70,
                                 -.002 if j in front + temple else .010),
              ring(1.766, -.004, .087, .078), ring(1.796, -.010, .046, .040)], ["hair", "hair", "hair_light"])
        body.loft([(0, 1.716 * tall, -.090, .027, .024), (0, 1.748 * tall, -.090, .027, .024)],
                  4, ["accent"], caps=(False, True))
        body.loft([(0, 1.500 * tall, -.140, .014, .012), (0, 1.640 * tall, -.150, .040, .032),
                   (0, 1.738 * tall, -.096, .022, .020)], 4, ["hair", "hair_light"])
        bag_x = -.218 * BODY_WIDTH
        body.loft([(bag_x, .805, .008, .053, .079),
                   (bag_x, 1.077, .012, .062, .087)], 4, ["accessory"])
        body.loft([(bag_x + .003, 1.048, .014, .021, .021),
                   (bag_x + .004, 1.117, .014, .03, .025)], 4, ["accent"], caps=(False, False))
    elif commuter:
        # Short curly hair, rounded on top and faded at the sides.
        hair([lambda j: on_skull(j, 1.655 if j in temple else 1.635, -.004 if j in temple else .003),
              lambda j: on_skull(j, 1.724 if j in front else 1.706 if j in temple else 1.70,
                                 -.002 if j in front + temple else .007),
              ring(1.778, -.002, .090, .080), ring(1.810, -.006, .060, .053)], ["hair_light", "hair", "hair"])
        pack_z = -.156 - .109 * (BODY_DEPTH - 1)
        body.loft([(0, 1.02, pack_z - .008, .108, .06),
                   (0, 1.09, pack_z, .143, .075),
                   (0, 1.43, pack_z, .143, .075),
                   (0, 1.48, pack_z + .002, .11, .049)], 4, ["accessory_dark", "accessory", "accessory_dark"])
        for side in (-1, 1):
            x = side * .11
            body.loft(fuller([(x, 1.17, .087, .025, .02),
                              (x, 1.41, .052, .029, .043),
                              (x, 1.47, -.026, .035, .12)]), 4, ["accessory", "accessory_dark"],
                      caps=(False, False))
    else:
        # Hair at the back and sides, under a knitted beanie with a folded cuff and a pom-pom.
        hair([lambda j: on_skull(j, 1.61 if j in temple else 1.595, -.004 if j in temple else .005),
              lambda j: on_skull(j, 1.70, -.002 if j in temple else .007)], ["hair"], cap=False)
        body.loft([(0, 1.690, .010, .111, .102), (0, 1.730, .006, .111, .102)], 8, ["accessory_dark"])
        body.loft([(0, 1.730, .006, .102, .094), (0, 1.798, -.004, .084, .078), (0, 1.836, -.012, .036, .034)],
                  8, ["accessory", "accessory"], caps=(False, True))
        body.loft([(0, 1.826, -.012, .018, .018), (0, 1.856, -.012, .038, .036), (0, 1.886, -.012, .018, .018)],
                  5, ["accent", "accent"], caps=(False, True))
    triangles = body.finish()

    for side, label in ((-1, "L"), (1, "R")):
        x = side * (shoulder + .012)
        arm = part("Arm." + label, x * BODY_WIDTH, 1.394 * tall, .013 * BODY_DEPTH)
        arm.loft(fuller([(x, .976 * tall, .045, .045, .052),
                         (x, 1.19 * tall, -.008, .054, .063),
                         (x, 1.369 * tall, .01, .068, .075),
                         (x - side * .017, 1.446 * tall, .013, .048, .054)]),
                 5, ["coat", "coat", "accent" if commuter else "coat_light"], caps=(False, True))
        arm.loft([(x * BODY_WIDTH, .889 * tall, .054 * BODY_DEPTH, .033, .037),
                  (x * BODY_WIDTH, .993 * tall, .045 * BODY_DEPTH, .038, .041)],
                 4, ["skin"], caps=(True, False))
        triangles += arm.finish()
        x = side * hip
        leg = part("Leg." + label, x * BODY_WIDTH, .908 * tall)
        leg.loft(fuller([(x, .102, -.007, .057, .061),
                         (x, .478 * tall, .012, .072, .076),
                         (x - side * .025, 1.004 * tall, 0, .075, .084)]), 5,
                 ["pants_light", "pants"], caps=(False, False))
        leg.loft(fuller([(x, 0, .036, .064, .118), (x, .035, .036, .066, .118),
                         (x, .109, .022, .063, .095), (x, .143, -.009, .057, .06)]),
                 5, ["sole", "shoe", "shoe"])
        triangles += leg.finish()

    assert triangles <= 450, (name, triangles)
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE / (name + ".blend")), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(output / (name + ".glb")),
                              export_format="GLB", export_yup=True)
    print(f"{name}: {triangles} triangles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True, help="Directory for GLB exports")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    args.out.mkdir(parents=True, exist_ok=True)
    for name, design in DESIGNS.items():
        build(name, design, args.out.resolve())
