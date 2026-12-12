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
        "swatches": ("cc6c6d", "a24d5a", "e59187", "49334d", "644058",
                     "38313d", "594449", "a97456", "d29871", "80523f",
                     "32262c", "50363a", "e5cda0", "bba37d", "f9e3b5", "93554d"),
        "height": 1.77, "shoulder": .183, "hip": .102, "hem": .83,
    },
    "commuter": {
        "swatches": ("448e88", "286865", "65a9a0", "a18b68", "bcaa80",
                     "30353d", "464851", "85523c", "aa7052", "643d33",
                     "27262b", "42363a", "3e526d", "2e3c56", "e6dcb1", "643b36"),
        "height": 1.89, "shoulder": .203, "hip": .103, "hem": .89,
    },
    "record-shop-regular": {
        "swatches": ("c39044", "9e6933", "e2ae58", "354565", "506384",
                     "6b5549", "ece0c8", "b77c60", "d89b77", "8f594e",
                     "53333a", "764842", "c79a54", "947043", "efc875", "a36960"),
        "height": 1.8, "shoulder": .183, "hip": .104, "hem": .91,
    },
}
COLORS = ("coat", "seam", "coat_light", "pants", "pants_light", "sole", "shoe",
          "skin", "face_light", "skin_shadow", "hair", "hair_light", "accessory",
          "accessory_dark", "accent", "lip")


def atlas_material(name, colors):
    """Paint the face, sideburns, jacket and flat palette into one color atlas."""
    pixels = ["coat"] * (SIZE * SIZE)

    def rect(x, y, width, height, color):
        for row in range(y, y + height):
            start = row * SIZE + x
            pixels[start:start + width] = [color] * width

    # Face spans three consecutive facets. The outer facets carry the eyes
    # so they stay visible from the side as a pedestrian crosses.
    rect(0, 0, 96, 48, "skin")
    rect(19, 3, 58, 38, "face_light")
    rect(0, 0, 8, 11, "hair")
    rect(88, 0, 8, 11, "hair")
    for x in (24, 58):
        brow_y = 13 if name == "record-shop-regular" else 12
        rect(x, brow_y, 12 if name == "market-shopper" else 14, 2, "hair_light")
        rect(x + 2, 20, 10, 3, "skin_shadow")
        rect(x + (5 if x == 24 else 2), 20, 3, 3, "hair")
    rect(45, 20, 4, 10, "face_light")
    rect(51, 26, 3, 6, "skin")
    rect(44, 31, 7, 1, "skin_shadow")
    rect(41, 37, 15, 2, "lip")
    rect(44, 40, 9, 2, "face_light")
    # Three front jacket panels share a collar, closure and pockets.
    rect(0, 48, 96, 52, "coat")
    rect(0, 48, 96, 5, "coat_light")
    for row in range(10):
        inset = row * 2
        rect(26 + inset, 50 + row, 44 - 2 * inset, 1, "accent")
    rect(46, 59, 3, 37, "seam")
    for y in (63, 72, 81, 90):
        rect(46, y, 4, 2, "sole")
    for x in (15, 66):
        rect(x, 79, 14, 2, "seam")
        rect(x + 1, 81, 12, 1, "coat_light")
    rect(0, 94, 96, 6, "seam")
    for x, y in ((12, 60), (20, 74), (31, 91), (62, 66), (80, 61), (78, 89), (12, 87)):
        rect(x, y, 2, 1, "coat_light")
    swatches = {}
    for i, color in enumerate(COLORS):
        x, y = 16 * (i % 8), 104 + 12 * (i // 8)
        rect(x, y, 16, 12, color)
        swatches[color] = uv(x + 8, y + 6)

    rgba = {k: [int(v[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [1]
            for k, v in zip(COLORS, colors)}
    image = bpy.data.images.new(name + " 128", width=SIZE, height=SIZE, alpha=False)
    image.pixels.foreach_set([component for y in reversed(range(SIZE))
                              for color in pixels[y * SIZE:(y + 1) * SIZE]
                              for component in rgba[color]])
    image.pack()
    material = bpy.data.materials.new(name + " painted atlas")
    material.use_nodes = True
    texture = material.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Closest"
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 1
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    return material, swatches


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
    def __init__(self, name, pivot, material, swatches):
        self.name = name
        self.pivot = xyz(*pivot)
        self.material = material
        self.swatches = swatches
        self.vertices = []
        self.faces = []
        self.uvs = []

    def face(self, indices, color, coords=None):
        self.faces.append(indices)
        self.uvs.append(coords or [self.swatches[color]] * len(indices))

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
    material, swatches = atlas_material(name, design["swatches"])
    height, shoulder, hip, hem = (design[key] for key in ("height", "shoulder", "hip", "hem"))
    tall = height / 1.8
    shopper = name == "market-shopper"
    commuter = name == "commuter"

    def part(label, x, y, z=0):
        return MeshPart(label, (x, y, z), material, swatches)

    body = part("Body", 0, 0)
    coat = [(0, hem, .006, shoulder * (.99 if shopper else .85), .129 if shopper else .113),
            (0, 1.02 * tall, 0, shoulder * .84, .104),
            (0, 1.405 * tall, .008, shoulder, .109)]
    body.loft(fuller(coat) + [(0, 1.489 * tall, .012, .073, .062)], 8,
              ["seam", "coat", "coat_light"], lambda i, j: panel(i, j, [98, 89, 61, 50]))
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
    if shopper:
        body.loft([(0, 1.56 * tall, -.049, .103, .058),
                   (0, 1.69 * tall, -.047, .105, .062),
                   (0, 1.779 * tall, -.013, .089, .085)], 6, ["hair", "hair_light"])
        body.loft([(0, 1.704 * tall, .011, .108, .099),
                   (0, height, -.012, .078, .077)], 8, ["hair"])
        bag_x = -.218 * BODY_WIDTH
        body.loft([(bag_x, .805, .008, .053, .079),
                   (bag_x, 1.077, .012, .062, .087)], 4, ["accessory"])
        body.loft([(bag_x + .003, 1.048, .014, .021, .021),
                   (bag_x + .004, 1.117, .014, .03, .025)], 4, ["accent"], caps=(False, False))
    elif commuter:
        body.loft([(0, 1.724 * tall, -.004, .095, .081),
                   (0, 1.778 * tall, -.010, .092, .081),
                   (0, height, -.010, .077, .073)], 7, ["hair", "hair_light"])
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
        body.loft([(0, 1.58, -.05, .085, .06), (0, 1.72, -.05, .09, .065)],
                  6, ["hair_light"])
        body.loft([(0, 1.690, .010, .109, .110), (0, 1.718, .008, .111, .109),
                   (0, 1.768, -.006, .089, .079), (0, height, -.027, .035, .042)],
                  8, ["accessory_dark", "accessory", "accent"])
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
