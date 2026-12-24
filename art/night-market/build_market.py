"""Build the Neon Night Market food cart and squeeze awning with Blender's bundled Python.

    blender -b --python-exit-code 1 --python art/night-market/build_market.py

Reuses the traffic builder's palette atlas and MeshBuilder (art/vehicles/build_vehicles.py), so the models share
the project's 64 x 64 nearest-filtered atlas look. Exports food-cart.glb and market-awning.glb to src/assets/ and
writes the editable scenes beside this script.

Coordinates are the game's: X across, Y up, Z along the model's travel (+Z is the front).
"""

import sys
from math import cos, sin, tau
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "src" / "assets"
sys.path.insert(0, str(HERE.parent / "vehicles"))
import build_vehicles as bv  # noqa: E402  (needs the path above; building only runs under __main__)

# District palette: deep plum, teal, warm red, gold. The shared atlas keys are re-used under new names.
MARKET = {
    "paint": "d9473f", "light": "ff7a5a", "dark": "4a2352", "roof": "2aa6a0", "cargo": "fff0ca",
    "cargo_dark": "8d2f3b", "cargo_light": "3c1c47", "gold": "ffc94a", "amber": "ff9d3a", "steel": "9fa6b8",
    "bronze": "8c5a3a", "blue": "35c3b6", "blue_dark": "1c7a7c",
}

# Footprint measured from the hazard data in src/stage.ts: HALF_LENGTH 1.15 across the road while crossing
# (the model's Z axis), HALF_WIDTH 0.8 along the road (the model's X axis), and FOODCART_TOP 1.5 m.
CART_HALF_WIDTH, CART_HALF_LENGTH, CART_TOP = 0.8, 1.15, 1.5
# The squeeze awning is the collision panel: 8.6 wide, 2.4 high, 1 deep. The mesh origin is the hinge.
AWNING_WIDTH, AWNING_HEIGHT, AWNING_DEPTH, AWNING_STRIPES = 8.6, 2.4, 1.0, 16


def wheel(builder, name, x, z, radius, width, sides, side):
    """A chunky low-poly wheel whose origin sits on its axle, so it can spin about X."""
    sections = [(-.5, .78), (-.32, 1), (.32, 1), (.5, .78)]
    rings = [[(x + side * width * step, radius + radius * scale * cos(tau * i / sides),
               z + radius * scale * sin(tau * i / sides)) for i in range(sides)] for step, scale in sections]
    faces = [tuple(reversed(range(sides)))]
    colors = ["rubber"]
    for j in range(3):
        for i in range(sides):
            a, b = sides * j + i, sides * j + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
            colors.append("tread" if j == 1 and i % 2 else "rubber")
    faces.append(tuple(range(sides * 3, sides * 4)))
    wheel_builder = bv.MeshBuilder(builder.material, skin=builder.skin)
    wheel_builder.hub, wheel_builder.radius = (x, radius, z), radius
    wheel_builder.add([p for ring in rings for p in ring], faces, colors + ["wheel"])
    return wheel_builder.finish(name, (x, radius, z))


def empty(name, point):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.location = bv.xyz(point)
    bpy.context.collection.objects.link(obj)
    return obj


def food_cart():
    body = bv.MeshBuilder()
    # Cart box, painted plum with a teal front panel and a gold counter.
    body.box(0, .56, -.05, 1.50, .56, 1.86, "dark")
    body.box(0, .45, .91, 1.52, .38, .06, "roof")
    body.box(0, .86, -.05, 1.60, .07, 1.98, "gold")
    # Rear push bar, still inside the 2.3 m collision length.
    body.box(0, .55, -1.12, 1.10, .07, .06, "steel")
    # Posts and the striped canopy (red and cream), top at 1.49 so a full jump clears it.
    for sx in (-1, 1):
        for sz in (-.78, .52):
            body.box(sx * .70, 1.12, sz, .06, .47, .06, "steel")
    for i in range(4):
        z = -.97 + i * .39
        body.box(0, 1.445, z + .195, 1.58, .07, .39, "paint" if i % 2 == 0 else "cargo")
    body.box(0, 1.34, .60, 1.58, .12, .05, "gold")
    # Noodle pot with red broth and a chimney vent at the back left.
    body.loft([[(.27 * cos(tau * i / 8), .86 + y, .62 + .27 * sin(tau * i / 8)) for i in range(8)]
               for y in (0, .26)], 8, "red", ["steel"] * 8)
    body.box(-.50, 1.14, -.62, .13, .56, .13, "steel")
    body.box(-.50, 1.43, -.62, .19, .06, .19, "shade")
    # Hanging lantern under the front-right canopy corner (the pot stays uncovered at the front) and a flag-sized menu board on the front.
    body.box(.62, 1.12, .52, .17, .24, .17, "amber")
    body.box(0, .62, 1.02, .66, .34, .04, "cream")
    # Its own painted atlas, like the traffic (art/vehicles/skin.py).
    body.skin = skin = bv.Skin("Food Cart", bv.COMMON | MARKET, body, chip_area=.08)
    for z in (-.7, -.2, .3):
        skin.seam("side", z, z, .32, .80)
    skin.fill("side", -.95, .85, .70, .76, "ffc94a")
    skin.disc("side", -.45, .53, .15, "ff7a5a")
    skin.disc("side", .05, .53, .15, "35c3b6")
    skin.disc("side", .55, .53, .15, "ff7a5a")
    skin.fill("front", -.33, .33, .45, .79, "fff0ca")
    skin.fill("front", -.24, .24, .52, .60, "d9473f", only=("cream",))  # a noodle bowl with steam
    skin.fill("front", -.16, .16, .48, .52, "d9473f", only=("cream",))
    for x in (-.12, 0, .12):
        skin.fill("front", x - .02, x + .02, .64, .74, "8d6a5c", only=("cream",))
    body.material = skin.material()
    body.finish("Cart body")
    # Two large rear wheels and two small front casters. Origins are on the axles.
    wheel(body, "Wheel.L", -.70, -.56, .31, .14, 7, -1)
    wheel(body, "Wheel.R", .70, -.56, .31, .14, 7, 1)
    wheel(body, "Caster.L", -.60, .74, .19, .08, 6, -1)
    wheel(body, "Caster.R", .60, .74, .19, .08, 6, 1)
    # Steam leaves the chimney top; the game puffs sprites from here.
    empty("Steam vent", (-.50, 1.47, -.62))
    return 460


def awning():
    material, uv = bv.atlas("Market Awning", bv.COMMON | MARKET)
    cloth = bv.MeshBuilder(material, uv)
    # Stripes are separate quads of canvas hanging 2.4 m from the hinge. Local -X runs toward the road centre.
    stripe = AWNING_WIDTH / AWNING_STRIPES
    palette = ["paint", "cargo", "roof", "cargo", "dark", "cargo", "gold", "cargo"]
    for i in range(AWNING_STRIPES):
        x = -(i + .5) * stripe
        cloth.box(x, -AWNING_HEIGHT / 2 - .06, 0, stripe, AWNING_HEIGHT - .22, AWNING_DEPTH * .84, palette[i % len(palette)])
        # Scalloped valance along the bottom edge.
        cloth.box(x, -AWNING_HEIGHT + .06, 0, stripe, .12, AWNING_DEPTH, "gold" if i % 2 else "paint")
    # Roller tube along the top edge (the hinge line) and a metal end cap at the curb side.
    rings = [[(x, -.07 + .11 * cos(tau * i / 6), .11 * sin(tau * i / 6)) for i in range(6)] for x in (-AWNING_WIDTH, 0)]
    cloth.loft(rings, 6, "steel", ["steel"] * 6)
    cloth.box(-.06, -.07, 0, .14, .30, AWNING_DEPTH, "shade")
    cloth.box(-AWNING_WIDTH / 2, -AWNING_HEIGHT + .22, AWNING_DEPTH / 2 + .01, AWNING_WIDTH - .2, .10, .02, "cargo_light")
    cloth.finish("Awning")
    hinge = bpy.data.objects.new("Hinge", None)
    hinge.empty_display_type = "ARROWS"
    bpy.context.collection.objects.link(hinge)
    return 700


def build():
    for filename, shape in (("food-cart", food_cart), ("market-awning", awning)):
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
