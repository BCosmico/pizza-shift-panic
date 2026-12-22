"""Render approval views of the Wrecking Ball models beside the City Taxi for scale.

Run from the repository root:
    blender -b --python-exit-code 1 --python art/wrecking-ball/render_models.py
"""

import sys
from math import radians
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[0] / "vehicles"))
import render_previews as rp  # noqa: E402

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

ASSETS = rp.ASSETS
OUT = HERE / "models"
OUT.mkdir(exist_ok=True)
rp.HERE = OUT  # previews are written to art/wrecking-ball/models/


def find(stand, name):
    return next(o for o in stand.children_recursive if o.name.split(".")[0] == name)


def shot(name, items, focus, ortho, cam=(0, 14, 9), size=(1040, 560), scale=1.5):
    """items: (asset, x, z, turn). Camera behind and above (game faces +z = -y in Blender)."""
    scene = rp.setup(scale, *size)
    rp.slab("Studio floor", 0, 0, 200, 200, .15, rp.swatch("Slate", (.105, .145, .19)))
    stands = [rp.place(ASSETS / (a + ".glb"), x, z, t) for a, x, z, t in items]
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = ortho
    camera.location = cam
    rp.aim(camera, focus)
    rp.render(scene, name + "-preview.png")
    return stands


def game(x, y, z):
    return Vector((x, -z, y))


def assemble_crane(stand, mast_h=12.0, boom_len=11.0, cable_len=13.0):
    """Pose the five crane nodes the way the game does (stretch mast/boom/cable, aim, hang the ball)."""
    base_pos = game(0, 0, 0)
    mast_pos = game(0, 1.9, -.7)
    tip_from = mast_pos + game(0, mast_h, 0) - game(0, 0, 0)
    mast_top = game(0, 1.9 + mast_h, -.7)
    boom_tip = mast_top + (game(0, -1.6, 0) + game(0, 0, boom_len)).normalized() * boom_len
    hook = game(0, 5.6, 21.5)
    # shorten/lengthen so the cable really is cable_len long
    cable_dir = (hook - boom_tip).normalized()
    hook = boom_tip + cable_dir * cable_len
    ball_pos = hook - game(0, 2.6, 0)

    def put(name, pos, along, scale_axis_len=None, vertical=False):
        obj = find(stand, name)
        obj.rotation_mode = "QUATERNION"
        if along is None:
            obj.rotation_quaternion = (1, 0, 0, 0)
        else:
            obj.rotation_quaternion = along.to_track_quat("-Y", "Z")
        obj.location = pos
        obj.scale = (1, 1, 1) if scale_axis_len is None else scale_axis_len
        return obj

    put("Crawler base", base_pos, None)
    mast = find(stand, "Mast")
    mast.rotation_mode = "QUATERNION"
    mast.rotation_quaternion = (1, 0, 0, 0)
    mast.location = mast_pos
    mast.scale = (1, 1, mast_h)  # blender z is game y
    boom = find(stand, "Boom")
    boom.rotation_mode = "QUATERNION"
    boom.rotation_quaternion = (boom_tip - mast_top).to_track_quat("-Y", "Z")
    boom.location = mast_top
    boom.scale = (1, boom_len, 1)
    cable = find(stand, "Cable")
    cable.rotation_mode = "QUATERNION"
    cable.rotation_quaternion = (hook - boom_tip).to_track_quat("-Y", "Z")
    cable.location = boom_tip
    cable.scale = (1, cable_len, 1)
    ball = find(stand, "Wrecking ball")
    ball.rotation_mode = "QUATERNION"
    ball.rotation_quaternion = (1, 0, 0, 0)
    ball.location = ball_pos
    bpy.context.view_layer.update()


def crane_shot(name, camera_at, focus, turn=0):
    scene = rp.setup(3.2, 1040, 700)
    rp.slab("Studio floor", 0, 0, 200, 200, .15, rp.swatch("Slate", (.105, .145, .19)))
    stand = rp.place(ASSETS / "wrecking-crane.glb", 0, 0, turn)
    assemble_crane(stand)
    rp.place(ASSETS / "city-taxi.glb", 6.5, 8, 0)
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .95
    camera.location = camera_at
    rp.aim(camera, focus)
    rp.render(scene, name + "-preview.png")


if __name__ == "__main__":
    shot("crushed-taxi", [("crushed-taxi", -3.4, 0, 35), ("city-taxi", 3.4, 0, 35)], (0, 0, .8), .55, (0, 16, 8), (1040, 460), 1.1)
    shot("rubble-pile", [("rubble-pile", -3.6, 0, 20), ("city-taxi", 4.2, 0, 20)], (0, 0, .8), .55, (0, 15, 9), (1040, 460), 1.1)
    # The facade front faces +z; turn it toward the camera that sits behind the player.
    shot("breakaway-facade", [("breakaway-facade", 0, 0, 180), ("city-taxi", -9, 2, 0)], (0, 0, 3.5), .75, (4, 16, 12), (1040, 560), 1.6)
    # Individual parts of the crane at rest (unit pieces sit at origin).
    shot("wrecking-crane-parts", [("wrecking-crane", 0, 0, 150), ("city-taxi", 7, 0, 150)], (0, 0, 2), .7, (6, 16, 8), (1040, 460), 1.1)
    # Assembled: behind (gameplay) and a front three-quarter.
    crane_shot("wrecking-crane", (9, 30, 13), (1, -8, 7))
    crane_shot("wrecking-crane-front", (-16, -36, 12), (1, -9, 6))
