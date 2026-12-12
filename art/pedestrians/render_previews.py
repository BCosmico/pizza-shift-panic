"""Render approval views of the exported meshes with the existing courier for scale."""

import argparse
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "vehicles"))
from render_previews import aim, courier, place, road, setup, slab, swatch


DESIGNS = ("market-shopper", "commuter", "record-shop-regular")


def line_up(path, spacing, angle):
    return [place(path / (name + ".glb"), (index - 1) * spacing, turn=angle)
            for index, name in enumerate(DESIGNS)]


def stride(stand, amount):
    swing = {"Arm.L": -amount, "Arm.R": amount, "Leg.L": amount, "Leg.R": -amount}
    for limb in stand.children_recursive:
        # Blender adds a numeric suffix to names shared with the courier.
        joint = ".".join(limb.name.split(".")[:2])
        if joint in swing:
            limb.rotation_mode = "XYZ"
            limb.rotation_euler.x = swing[joint]
    bpy.context.view_layer.update()
    lowest = min((obj.matrix_world @ vertex.co).z
                 for obj in stand.children_recursive if obj.type == "MESH"
                 for vertex in obj.data.vertices)
    stand.location.z -= lowest


def save(scene, filename):
    scene.render.filepath = str(HERE / filename)
    bpy.ops.render.render(write_still=True)


def orthographic(scene, position, target, span):
    camera = scene.camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = span
    camera.location = position
    aim(camera, target)


def models(path):
    scene = setup(1, 1200, 640)
    stands = line_up(path, 1.03, -42)
    for index, stand in enumerate(stands):
        stride(stand, .32 if index != 1 else -.32)
    slab("Studio floor", 0, 0, 200, 200, .15, swatch("Slate", (.16, .19, .23)))
    orthographic(scene, (0, -6.4, 2.40), (0, 0, .94), 3.95)
    save(scene, "lineup.png")


def faces(path):
    scene = setup(1, 1200, 450)
    line_up(path, .415, 10)
    orthographic(scene, (0, -6.4, 1.91), (0, 0, 1.65), 1.40)
    save(scene, "faces.png")


def chase(path):
    scene = setup(6, 1050, 590)
    road()
    courier()
    paint = swatch("Crosswalk ivory", (.49, .47, .40))
    for x in range(-7, 8):
        slab("Crosswalk bar", x * .95, -10, .48, 2.1, .001, paint).location.z = .006
    for name, x, turn in zip(DESIGNS, (-3.75, -.05, 3.7), (90, -90, 90)):
        stand = place(path / (name + ".glb"), x, 10, turn)
        stride(stand, .36)
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .88
    camera.location = (.2, 9.4, 4.35)
    aim(camera, (0, -17, .50))
    save(scene, "chase.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--assets", required=True, type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    models(args.assets)
    faces(args.assets)
    chase(args.assets)
