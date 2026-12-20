"""Render scale previews of the market models from their exported GLBs.

    blender -b --python-exit-code 1 --python art/night-market/render_previews.py

Uses the traffic preview helpers (studio, road, scooter and courier) so the cart and awning sit beside the real
scooter and taxi at the game's chase-camera angle.
"""

import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "vehicles"))
import render_previews as rp  # noqa: E402

ASSETS = rp.ASSETS


def details(filename, first, second, scale=1, lift=0.0):
    scene = rp.setup(scale, 1040, 460)
    stand_a = rp.place(ASSETS / (filename + ".glb"), turn=first)
    stand_b = rp.place(ASSETS / (filename + ".glb"), turn=second)
    x_a, _, height = rp.bounds(stand_a)
    x_b, *_ = rp.bounds(stand_b)
    span = max(x_a[1] - x_a[0], x_b[1] - x_b[0])
    separation = span * 1.15
    stand_a.location.x = -separation / 2 - sum(x_a) / 2
    stand_b.location.x = separation / 2 - sum(x_b) / 2
    rp.slab("Studio floor", 0, 0, 200, 200, .15, rp.swatch("Slate", (.105, .145, .19)))
    camera = scene.camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = separation + span * 1.12
    camera.location = (0, 14 * scale, 7.2 * scale)
    rp.aim(camera, (0, 0, height[1] * .47))
    rp.render(scene, filename + "-preview.png")


def chase(filename, items, target, awnings=()):
    scene = rp.setup(6, 1050, 590)
    rp.road()
    rp.courier()
    for name, x, z, turn in items:
        rp.place(ASSETS / (name + ".glb"), x, z, turn)
    # Awnings hang from their hinge: the origin is the top outer corner, so lift it to 2.4 m.
    for x, z, turn in awnings:
        stand = rp.place(ASSETS / "market-awning.glb", x, z, turn)
        stand.location.z = 2.4
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .88
    camera.location = (.2, 9.4, 4.35)
    rp.aim(camera, (0, -target, .75))
    rp.render(scene, filename)


def awning_view():
    scene = rp.setup(5, 1040, 460)
    rp.slab("Studio floor", 0, 0, 200, 200, .15, rp.swatch("Slate", (.105, .145, .19)))
    rp.place(ASSETS / "scooter.glb", 0.0, 0.0)
    rp.place(ASSETS / "courier.glb", 0.0, 0.0)
    for x, turn in ((4.0, 0), (-4.0, 180)):
        stand = rp.place(ASSETS / "market-awning.glb", x + (4.3 if turn == 0 else -4.3), 6.0, turn)
        stand.location.z = 2.4
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .9
    camera.location = (0, 13, 3.2)
    rp.aim(camera, (0, -3, 1.1))
    rp.render(scene, "market-awning-preview.png")


if __name__ == "__main__":
    # Rendered into this folder (render() uses the vehicles HERE, so override the path).
    rp.HERE = HERE
    details("food-cart", -40, 142)
    awning_view()
    chase("market-scale.png", [("city-taxi", -3.2, 13, 0), ("food-cart", 2.2, 10.2, -65)], 14,
          awnings=[(-3.7 + 4.3 + 4.3 - 4.3, 22, 0)])
