"""Pizzeria menu scene for the title screen mockup, using the shipped courier and scooter.

blender -b --python-exit-code 1 --python scene.py -- <KIT_DIR> <desktop|phone> <on|off> <out.png> [scale%]
KIT_DIR is the folder holding kit.py from art/crazygames-covers/blender (crazygames-covers branch).
"""
import random
import sys
from math import radians
from pathlib import Path

sys.dont_write_bytecode = True
args = sys.argv[sys.argv.index("--") + 1:]
sys.path.insert(0, args[0])
import bpy  # noqa: E402
import kit as k  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
k.ASSETS = ROOT / "src" / "assets"
fmt, lit, out = args[1], args[2] == "on", args[3]
s = k.reset(*{"desktop": (1920, 1080), "phone": (1170, 2040)}[fmt])
s.render.resolution_percentage = int(args[4]) if len(args) > 4 else 100
s.cycles.samples = 96
k.sky([(0, "#2a1b4d"), (.55, "#5b2a78"), (.8, "#38206a"), (1, "#1b1445")], "#6a5bd0", .42)
m, b = k.mat, k.box
F = 4.0  # facade plane; the camera looks along +Y

# Street, curb and pavement. The low roughness lets the neon reflect like wet asphalt.
b((0, -8, -.5), (60, 16, 1), m("#322d4c", 0, .3))
b((0, .1, -.4), (60, .3, 1.1), m("#ff8a70"))
b((0, 2.2, -.42), (60, 4, 1.1), m("#6a4f80", 0, .7))
for i in range(-14, 15):
    b((i * 1.6, 2.2, .131), (.04, 3.9, .005), m("#543d69"))
for i in range(-6, 7):
    b((i * 4.2, -5.2, .006), (2.2, .16, .01), m("#ffd9a0"))

# Pizzeria shell with a recessed, glowing shop window.
wall, dark, trim = m("#94364a"), m("#2b1f3c"), m("#f3b27a")
b((0, F + 3, 6.9), (11, 6, 6.8), wall)
for x, w in ((-5.2, .6), (5.2, .6), (1.75, .5)):
    b((x, F + .2, 1.8), (w, .5, 3.6), wall)
b((-1.7, F + .2, .45), (6.7, .5, .75), m("#6d2740"))
rng = random.Random(2)
for i in rng.sample(range(22 * 18), 80):
    b((-5.2 + i % 22 * .49, F - .012, 5.75 + i // 22 * .24), (.42, .04, .16), m(rng.choice(["#a8455a", "#7f2c40"])))
b((0, F - .1, 3.62), (11.2, .4, .22), trim)
b((0, F - .1, 5.5), (11.2, .4, .18), trim)
b((0, F + 3, 10.4), (11.6, 6.6, .4), dark)
# Interior: warm wall, oven, counter, lamps and stacked boxes.
b((0, F + 2.6, 1.9), (10.4, .1, 3.6), m("#ffbe68", .55))
b((0, F + 1.4, .1), (10.4, 2.6, .1), m("#c9713a"))
b((-3.6, F + 2.1, 1.6), (2.2, .9, 2.2), m("#b5523c"))
b((-3.6, F + 1.62, 1.6), (1.3, .06, .8), m("#ff7a1c", 2.6))
b((-3.6, F + 1.6, 2.1), (1.5, .1, .16), dark)
b((-.3, F + 1.3, .85), (3.4, .6, 1.1), m("#1f8f86"))
b((-.3, F + 1.25, 1.43), (3.6, .75, .1), m("#fff0d2"))
for i, (x, n) in enumerate(((-1.2, 5), (-.3, 3), (.7, 6))):
    for j in range(n):
        b((x, F + 1.2, 1.55 + j * .13), (.62, .55, .11), m("#ffe9bd" if j % 2 else "#e8b878"))
for x in (-2.2, -.6, 1):
    b((x, F + .9, 3.2), (.03, .03, .8), dark)
    b((x, F + .9, 2.78), (.36, .36, .16), m("#ffe9a0", 3))
for x in (-4.9, -2.75, -.6, 1.5):
    b((x, F, 2.15), (.1, .12, 2.9), dark)
b((-1.7, F, 3.45), (6.7, .12, .12), dark)
b((-1.7, F - .08, .86), (6.8, .3, .12), trim)
# Door.
b((3.4, F + .1, 1.7), (2.7, .1, 3.3), dark)
b((3.4, F + .03, 1.95), (1.9, .1, 2.1), m("#ffcf7a", .8))
b((3.4, F + .0, .55), (2.1, .12, .6), m("#1f8f86"))
b((2.6, F - .1, 1.6), (.08, .1, .6), m("#ffd05c"))
# Awning.
for i in range(16):
    b((-4.85 + i * .647, F - .75, 3.2), (.647, 1.7, .1), m("#d8433a" if i % 2 else "#fff0d2"), (radians(20), 0, 0))
    b((-4.85 + i * .647, F - 1.53, 2.76), (.647, .06, .3), m("#d8433a" if i % 2 else "#fff0d2"))
# Upstairs windows.
for x, warm in ((-3.6, 1), (0, 0), (3.6, 1)):
    b((x, F - .04, 7.6), (2.2, .2, 2), dark)
    for q in (-.5, .5):
        b((x + q, F - .1, 7.6), (.88, .2, 1.7), m("#ffd774", .9) if warm else m("#4a87b8", .2))
    b((x, F - .2, 6.5), (2.5, .4, .14), trim)

# Neon sign: extruded Jersey lettering, a slice and a bulb frame.
glow = 1 if lit else .06
SX = 0
b((SX, F - .25, 4.55), (6.2, .24, 1.62), m("#21163a"))
pink, cyan = m("#ff4f7d", 3.4 * glow), m("#46f0ff", 2.6 * glow)
for z in (3.8, 5.3):
    b((SX, F - .42, z), (6.1, .06, .07), cyan)
for x in (-3.05, 3.05):
    b((SX + x, F - .42, 4.55), (.07, .06, 1.55), cyan)
curve = bpy.data.curves.new("neon", "FONT")
curve.font = bpy.data.fonts.load(str(ROOT / "art/effects/fonts/Jersey10-Regular.ttf"))
curve.body, curve.size, curve.extrude, curve.align_x = "PIZZA", 1.75, .05, "CENTER"
curve.materials.append(pink)
text = bpy.data.objects.new("neon", curve)
bpy.context.collection.objects.link(text)
text.location, text.rotation_euler = (SX - .45, F - .44, 4.0), (radians(90), 0, 0)
y = F - .44
k.quad([(SX + 1.75, y, 4.98), (SX + 2.75, y, 4.98), (SX + 2.25, y, 4.02)], m("#ffcf3a", 2.6 * glow))
b((SX + 2.25, y - .02, 5.03), (1.16, .08, .13), m("#ff8a2e", 2.6 * glow))
for x, z in ((2.05, 4.78), (2.42, 4.72), (2.23, 4.42)):
    b((SX + x, y - .05, z), (.15, .06, .15), m("#ff3b30", 2 * glow))

# Neighbours.
for x, w, c, a in ((-10.4, 9, "#23736f", ("#ffb52e", "#5b3040")), (10.4, 9, "#5d4596", ("#2bb8a4", "#fff0d2"))):
    b((x, F + 3.4, 6), (w, 6, 12), m(c))
    b((x, F + .3, 1.75), (7, .3, 2.9), dark)
    for i in range(3):
        b((x + (i - 1) * 2.25, F + .2, 1.7), (2, .3, 2.5), m("#8d6bc4", .35))
    for i in range(12):
        b((x - 3.7 + i * .68, F - .4, 3.35), (.68, 1.5, .1), m(a[i % 2]), (radians(18), 0, 0))
    for fl in range(2):
        for i in range(3):
            xx, z = x + (i - 1) * 2.8, 5.8 + fl * 3
            b((xx, F + .36, z), (1.9, .2, 1.9), dark)
            on = rng.random() < .5
            b((xx, F + .3, z), (1.6, .2, 1.6), m("#ffd774", .8) if on else m("#4a87b8", .15))
# String lights across the front.
for i in range(27):
    x = -9 + i * .7
    z = 6.05 - .5 * (1 - (((x + 9) % 6.3) / 3.15 - 1) ** 2)
    b((x, 1.2, z), (.12, .12, .16), m(["#ffd05c", "#ff755d", "#83f0bd"][i % 3], 2.4))
    b((x + .35, 1.2, z + .08), (.7, .02, .02), dark)
# Pavement dressing: menu board without lettering, crates, planter, lamp.
for i in range(3):
    b((4.95, 2.7, .35 + i * .42), (.95, .8, .38), m(["#e8a34f", "#c97b33", "#e8a34f"][i]))
b((-4.7, 2.9, .4), (1.2, .6, .6), m("#1f8f86"))
for i in range(9):
    b((-5.15 + i * .11, 2.9 + (i % 3 - 1) * .13, .85 + (i % 2) * .14), (.26, .26, .4), m(["#3fae6a", "#2c8a55"][i % 2]), (0, .2 * (i % 3 - 1), i))
k.flush()

# Hero, unbevelled so it matches the in-game models. Parked, facing the menu.
at = {"desktop": (.75, -2.3, 0), "phone": (0, -2.3, 0)}[fmt]
rig = k.empty("hero", at, (0, 0, -52))
k.load("courier", rig, 0, .75)
k.load("scooter", rig, 0, .38)
k.pizza_box((0, .88, 1.0), parent=rig)

hx = at[0]
k.camera(*{"desktop": ((.1, -9.6, 1.75), (-.55, 4, 2.35), 33), "phone": ((-.2, -10.4, 1.7), (0, 4, .25), 47)}[fmt])
if fmt == "phone":
    s.camera.data.sensor_fit = "HORIZONTAL"
    s.camera.data.lens = 46
    s.camera.data.shift_y = -.1
else:
    s.camera.data.shift_x = -.17
if lit:
    k.light("AREA", (SX, 2.6, 4.5), (SX, -3, 0), 260, "#ff4f8d", 3)
k.light("AREA", (-1.5, 2.2, 2.4), (-1, -3, .3), 330, "#ffb45e", 4)
k.light("AREA", (hx - 4.5, -6.5, 4.5), (hx, -1.5, 1.1), 430, "#ffe3c0", 3)
k.light("AREA", (hx + 4, -4, 3), (hx, -1.5, 1.1), 260, "#5fc8ff", 2)
k.light("AREA", (0, -5, 11), (0, 4, 6), 700, "#a07cff", 6)
s.render.filepath = out
bpy.ops.render.render(write_still=True)
