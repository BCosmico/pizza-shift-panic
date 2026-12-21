"""Render scale previews of the Beach Boulevard models from their exported GLBs.

    blender -b --python-exit-code 1 --python art/beach/render_previews.py

Uses the traffic preview helpers (studio, road, scooter and courier) so the bus, ball and palm sit beside the real
scooter, city bus and oncoming truck at the game's chase-camera angle.
"""

import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "vehicles"))
import render_previews as rp  # noqa: E402

ASSETS = rp.ASSETS


def details(filename, first, second, scale=1, width=1040, height=460):
    scene = rp.setup(scale, width, height)
    stand_a = rp.place(ASSETS / (filename + ".glb"), turn=first)
    stand_b = rp.place(ASSETS / (filename + ".glb"), turn=second)
    x_a, _, top = rp.bounds(stand_a)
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
    rp.aim(camera, (0, 0, top[1] * .47))
    rp.render(scene, filename + "-preview.png")


def chase(filename, items, target, height=.9):
    scene = rp.setup(6, 1050, 590)
    rp.road()
    rp.courier()
    for name, x, z, turn in items:
        rp.place(ASSETS / (name + ".glb"), x, z, turn)
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .88
    camera.location = (.2, 9.4, 4.35)
    rp.aim(camera, (0, -target, height))
    rp.render(scene, filename)


if __name__ == "__main__":
    rp.HERE = HERE
    details("tour-bus", -50, 140, scale=2.2)
    details("beach-ball", 0, 0, scale=.18)
    details("palm", 0, 90, scale=.9)
    # Bus at the settled pull-out angle (28 degrees) beside the city bus and the scooter, then the real chase view.
    chase("bus-scale.png", [("tour-bus", -3.2, 28, -28), ("city-bus", 4.4, 24, 0)], 22, height=1.4)
    chase("beach-scale.png", [("beach-ball", 1.6, 9, 0), ("beach-ball", -2.5, 14, 0), ("palm", 7.2, 16, 0), ("palm", -7.2, 26, 0)], 17, height=2.4)
