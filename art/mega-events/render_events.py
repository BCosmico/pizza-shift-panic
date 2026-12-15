"""Render approval views of the mega-event props at gameplay scale.

Run from the repository root:
    blender -b --python-exit-code 1 --python art/mega-events/render_events.py
"""

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[0] / "vehicles"))
import render_previews as rp  # noqa: E402

import bpy  # noqa: E402

ASSETS = rp.ASSETS
rp.HERE = HERE  # previews are written beside this script


def scene_for(name, shots):
    scene = rp.setup(6, 1050, 590)
    rp.road()
    rp.courier()
    for asset, x, z, turn, y in shots:
        stand = rp.place(ASSETS / (asset + ".glb"), x, z, turn)
        stand.location.z = y
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .88
    camera.location = (.2, 9.4, 4.35)
    rp.aim(camera, (0, -17, 2.2))
    rp.render(scene, name)


def details(asset, first, second, scale=1, name=None):
    rp.details(asset, first, second, scale)
    # rp.details writes <asset>-preview.png beside this script


if __name__ == "__main__":
    rp.details("cargo-helicopter", -35, 140, scale=2.2)
    rp.details("shipping-container", -35, 145, scale=1.6)
    rp.details("dumpster", -35, 145, scale=.7)
    rp.details("market-stall", -35, 145, scale=.9)
    scene_for("gameplay-scale.png", [
        ("city-taxi", -3.2, 13, 0, 0), ("shipping-container", 0.5, 22, 0, .3),
        ("cargo-helicopter", 0, 30, 0, 17), ("dumpster", 3.5, 11, 25, 0),
        ("market-stall", -4.5, 20, 160, 0),
    ])
