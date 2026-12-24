"""Build and export the selected traffic models with Blender's bundled Python."""

from math import cos, sin, tau
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from skin import Skin  # noqa: E402  (needs the path above)

ASSETS = HERE.parents[1] / "src" / "assets"
SIZE = 64
COMMON = {
    "rubber": "211e28", "tread": "34323c", "rim": "a9a7a3", "hub": "666571",
    "trim": "393747", "shade": "282634", "steel": "777784", "bright": "a7a4aa",
    "glass": "303747", "reflection": "465365", "lamp": "fff0ba", "red": "f74f44",
    "red_dark": "a62c39", "amber": "ffae38", "plate": "cccad0", "cream": "fff0ca",
    "gold": "ffca48", "blue": "3d526e", "blue_dark": "313b55", "seat": "535052",
    "paint": "ffc548", "light": "ffdb6a", "dark": "c1812c", "roof": "f7d15c",
    "cargo": "932e3a", "cargo_light": "b74a49", "cargo_dark": "702839", "bronze": "a17143",
}


def xyz(point):
    x, y, z = point
    return Vector((x, -z, y))


def atlas(name, colors):
    """Flat color chips and a few details. The vehicles use skin.py; the props of other builders still use this."""
    pixels = [colors["trim"]] * (SIZE * SIZE)
    uv = {}

    def rectangle(x0, y0, x1, y1, color):
        for y in range(y0, y1):
            for x in range(x0, x1):
                pixels[y * SIZE + x] = colors[color]

    for i, color in enumerate(colors):
        x, y = 8 * (i % 8), 8 * (i // 8)
        rectangle(x, y, x + 8, y + 8, color)
        uv[color] = ((x + 4) / SIZE, (y + 4) / SIZE)

    panels = {"checkers": (0, 32, 32, 40), "taxi_sign": (0, 40, 20, 44),
              "stripes": (0, 44, 32, 60),
              "vents": (36, 32, 62, 45), "door_ribs": (36, 47, 62, 62)}
    for panel, (x0, y0, x1, y1) in panels.items():
        uv[panel] = [((x + dx) / SIZE, (y + dy) / SIZE)
                     for x, y, dx, dy in [(x0, y0, .5, .5), (x1, y0, -.5, .5),
                                           (x1, y1, -.5, -.5), (x0, y1, .5, -.5)]]
    for x in range(0, 32, 4):
        for y in (32, 36):
            rectangle(x, y, x + 4, y + 4, "shade" if (x + y) % 8 else "gold")
    rectangle(0, 40, 20, 44, "cream")
    for i, glyph in enumerate(("111010010010", "010101111101", "101010010101", "111010010111")):
        for j, pixel in enumerate(glyph):
            if pixel == "1":
                x, y = 2 + i * 4 + j % 3, 43 - j // 3
                rectangle(x, y, x + 1, y + 1, "shade")
    for y in range(44, 60):
        for x in range(32):
            rectangle(x, y, x + 1, y + 1, "gold" if (x - y) % 12 < 6 else "shade")
    rectangle(36, 32, 62, 45, "shade")
    for y in (34, 37, 40, 43):
        rectangle(37, y, 61, y + 1, "steel")
    rectangle(36, 47, 62, 62, "paint")
    for y in (50, 54, 58):
        rectangle(37, y, 61, y + 1, "dark")
        rectangle(37, y + 1, 61, y + 2, "light")

    image = bpy.data.images.new(name + " paint", width=SIZE, height=SIZE, alpha=False)
    rgba = {color: [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [1]
            for color in colors.values()}
    image.pixels.foreach_set([channel for pixel in pixels for channel in rgba[pixel]])
    image.pack()
    material = bpy.data.materials.new(name + " atlas")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .86
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    texture.interpolation = "Closest"
    material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    return material, uv


class MeshBuilder:
    def __init__(self, material=None, uv=None, skin=None):
        self.material = material
        self.uv = uv
        self.skin = skin
        self.points = []
        self.faces = []
        self.finishes = []

    def add(self, points, faces, finishes):
        start = len(self.points)
        self.points.extend(points)
        self.faces.extend([tuple(start + i for i in face) for face in faces])
        self.finishes.extend(finishes)

    def panel(self, corners, finish):
        self.add(corners, [(0, 1, 2, 3)], [finish])

    def loft(self, rings, sides, cap, finishes):
        sections = len(rings) - 1
        faces = [tuple(reversed(range(sides)))]
        colors = [cap]
        for section in range(sections):
            for side in range(sides):
                a = section * sides + side
                b = section * sides + (side + 1) % sides
                faces.append((a, b, b + sides, a + sides))
                colors.append(finishes[side])
        faces.append(tuple(range(sections * sides, len(rings) * sides)))
        self.add([p for ring in rings for p in ring], faces, colors + [cap])

    def box(self, x, y, z, width, height, depth, finish):
        w, h, d = width / 2, height / 2, depth / 2
        rings = [[(x + a*w, y + b*h, z + c*d) for a, b in
                  [(-1, -1), (1, -1), (1, 1), (-1, 1)]] for c in (-1, 1)]
        self.loft(rings, 4, finish, [finish] * 4)

    def body(self, sections, cap="paint", finish=None, band=None):
        rings = []
        for z, half, bottom, top, bevel in sections:
            ring = [(-half + bevel, bottom, z), (half - bevel, bottom, z),
                    (half, bottom + bevel, z), (half, top - bevel, z),
                    (half - bevel, top, z), (-half + bevel, top, z),
                    (-half, top - bevel, z), (-half, bottom + bevel, z)]
            if band:
                edge = max(bottom + bevel + .003, min(band, top - bevel - .003))
                ring.insert(3, (half, edge, z))
                ring.insert(8, (-half, edge, z))
            rings.append(ring)
        colors = ["shade", "dark", "paint", "light", "light", "light", "paint", "dark"]
        if band:
            colors = ["shade", "blue_dark", "blue", "paint", "light", "light",
                      "light", "paint", "blue", "blue_dark"]
        self.loft(rings, len(colors), cap, [finish] * len(colors) if finish else colors)

    def finish(self, name, origin=(0, 0, 0), direction=1):
        pivot = xyz((direction * origin[0], origin[1], direction * origin[2]))
        data = bpy.data.meshes.new(name)
        data.from_pydata([xyz((direction*x, y, direction*z)) - pivot
                         for x, y, z in self.points], [], self.faces)
        data.materials.append(self.material)
        uv = data.uv_layers.new()
        for polygon, finish in zip(data.polygons, self.finishes, strict=True):
            coords = self.skin.coords(self, polygon.index) if self.skin else self.uv[finish]
            if isinstance(coords, tuple):
                coords = [coords] * len(polygon.vertices)
            for loop, coordinate in zip(polygon.loop_indices, coords, strict=True):
                uv.data[loop].uv = coordinate
        mesh = bmesh.new()
        mesh.from_mesh(data)
        bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
        mesh.to_mesh(data)
        mesh.free()
        data.calc_loop_triangles()
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.location = pivot
        return obj


def interpolate(sections, z):
    for left, right in zip(sections, sections[1:]):
        if z <= right[0]:
            t = (z - left[0]) / (right[0] - left[0])
            return tuple(a + t * (b - a) for a, b in zip(left[1:], right[1:]))
    return sections[-1][1:]


def fenders(body, sections, axles, radius, sill, band=None):
    """Cut the wheel openings into the lower shell with four-sided arch profiles."""
    arch = radius + .075
    stations = {z for z, *_ in sections}
    for axle in axles:
        stations.update(round(axle + arch * sin(tau * i / 8), 5) for i in range(-2, 3))
    rings = []
    for z in sorted(stations):
        half, top = interpolate(sections, z)
        dx = min(abs(z - axle) for axle in axles)
        opening = radius + max(0, arch**2 - dx**2)**.5 if dx < arch + .00001 else sill
        bottom = max(sill, opening - .055)
        rings.append((z, half, bottom, top, min(.10, (top - bottom) * .38)))
    body.body(rings, band=band)
    body.box(0, .40, 0, sections[1][1] * 1.14, .26, (sections[-1][0] - sections[0][0]) * .84, "shade")


def wheel(material, skin, name, x, z, radius, width, direction, sides=8):
    wheel = MeshBuilder(material, skin=skin)
    wheel.hub, wheel.radius = (x, radius, z), radius
    sign = 1 if x > 0 else -1
    sections = [(-.5, .81), (-.33, 1), (.31, 1), (.5, .81), (.53, .46)]
    rings = [[(x + sign * width * step, radius + radius * scale * cos(tau * i / sides),
               z + radius * scale * sin(tau * i / sides)) for i in range(sides)] for step, scale in sections]
    faces = [tuple(reversed(range(sides)))]
    colors = ["rubber"]
    for j, color in enumerate(("rubber", "tread", "rubber", "wheel")):
        for i in range(sides):
            a, b = sides*j + i, sides*j + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
            colors.append("rubber" if j == 1 and i % 2 else color)
    faces.append(tuple(range(sides * 4, sides * 5)))
    wheel.add([p for ring in rings for p in ring], faces, colors + ["wheel"])
    return wheel.finish(name, (x, radius, z), direction)


def mix(a, b, t):
    return tuple(left + (right - left) * t for left, right in zip(a, b))


def face_detail(body, face, finish, u0, v0, u1, v1, offset):
    points = []
    for u, v in [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]:
        p = mix(mix(face[0], face[1], u), mix(face[3], face[2], u), v)
        points.append(tuple(a + b for a, b in zip(p, offset)))
    body.panel(points, finish)


def cabin(body, base, roof, rear_glass=True, side_split=.52):
    """A sloped roof with separate glass, pillars and colored window reflections."""
    def ring(section):
        half, y, rear, front = section
        return [(-half, y, rear), (half, y, rear), (half, y, front), (-half, y, front)]

    bottom, top = ring(base), ring(roof)
    body.loft([bottom, top], 4, "roof", ["paint", "paint", "paint", "paint"])
    for edge, offset in enumerate(((0, 0, -.009), (.009, 0, 0),
                                   (0, 0, .009), (-.009, 0, 0))):
        after = (edge + 1) % 4
        face = (bottom[edge], bottom[after], top[after], top[edge])
        if edge == 0 and not rear_glass:
            continue
        splits = [(0.08, .92)]
        if edge % 2 and side_split:
            split = side_split if edge == 1 else 1 - side_split
            splits = [(.07, split - .022), (split + .022, .93)]
        for lo, hi in splits:
            face_detail(body, face, "glass", lo, .10, hi, .89, offset)
            face_detail(body, face, "reflection", lo + .015, .70, hi - .012, .86,
                        tuple(value * 1.25 for value in offset))


def car_details(body, half, front, rear, y):
    for sign in (-1, 1):
        body.box(sign * half * .72, y, front, half * .36, .20, .045, "lamp")
        body.box(sign * half * .70, y, rear, half * .42, .24, .045, "red")
        body.box(sign * half * .91, y, rear - .003, .13, .24, .048, "red_dark")
    body.box(0, y - .045, rear - .022, .37, .13, .025, "plate")
    body.panel([(-half*.42,y-.13,front+.028),(half*.42,y-.13,front+.028),
                (half*.42,y+.08,front+.028),(-half*.42,y+.08,front+.028)], "vents")


def taxi(body):
    axles, radius = (-1.59, 1.58), .40
    fenders(body, [(-2.66, 1.31, .99), (-2.46, 1.43, 1.13), (-1.17, 1.43, 1.15),
                   (1.10, 1.41, 1.14), (2.43, 1.39, .99), (2.63, 1.28, .94)], axles, radius, .42)
    cabin(body, (1.27, 1.13, -1.52, 1.25), (1.02, 1.73, -.97, .68))
    body.body([(-.38,.29,1.71,1.87,.022),(.08,.27,1.71,1.87,.022)], "cream", "cream")
    body.panel([(.27,1.715,-.382),(-.27,1.715,-.382),(-.27,1.865,-.382),
                (.27,1.865,-.382)], "taxi_sign")
    body.panel([(-.25,1.715,.082),(.25,1.715,.082),(.25,1.865,.082),
                (-.25,1.865,.082)], "taxi_sign")
    # On top too, readable from the chase camera behind.
    body.panel([(.26,1.874,-.36),(-.26,1.874,-.36),(-.26,1.874,.06),(.26,1.874,.06)], "taxi_sign")
    body.box(0, .53, -2.63, 2.67, .23, .20, "dark")
    body.box(0, .52, 2.59, 2.59, .24, .19, "dark")
    body.box(0, .79, -2.657, 2.48, .26, .07, "shade")
    car_details(body, 1.28, 2.625, -2.70, .83)
    for s in (-1, 1):
        body.panel([(s*1.437,.85,-1.05),(s*1.429,.85,1.03),
                    (s*1.429,1.01,1.03),(s*1.437,1.01,-1.05)], "checkers")
        for z in (-.6,.39):
            body.box(s*1.419,1.07,z,.043,.063,.20,"dark")
        body.box(s*1.36,1.30,.82,.22,.11,.21,"trim")
    return axles, 1.22, radius, .35, "rim"


def van(body):
    axles, radius = (-1.71, 1.60), .43
    fenders(body, [(-2.76,1.45,1.25),(-2.61,1.54,1.37),(-1.3,1.54,1.37),
                   (.69,1.54,1.36),(1.72,1.48,1.23),(2.62,1.42,.96),
                   (2.74,1.37,.91)], axles, radius, .44, band=.88)
    body.body([(-2.72,1.47,1.22,2.52,.11),(-2.54,1.54,1.23,2.60,.14),
               (.50,1.54,1.25,2.60,.14),(.76,1.49,1.25,2.51,.13)])
    cabin(body, (1.46,1.20,.34,2.12),(1.27,2.26,.34,.92),
          rear_glass=False, side_split=None)
    body.box(0,.57,-2.73,2.96,.21,.23,"trim")
    body.box(0,.53,2.69,2.77,.23,.22,"trim")
    body.box(0,.78,-2.785,.44,.17,.028,"plate")
    body.box(0,1.59,-2.729,.028,1.49,.018,"dark")
    for s in (-1, 1):
        body.panel([(s*1.551,1.50,-2.34),(s*1.551,1.50,.25),
                    (s*1.551,2.29,.25),(s*1.551,2.29,-2.34)], "roof")
        body.box(s*1.32,1.34,-2.74,.19,.52,.06,"red_dark")
        body.box(s*1.32,1.46,-2.78,.14,.21,.025,"red")
        body.box(s*1.32,1.18,-2.78,.14,.12,.025,"amber")
        body.box(s*.96,.82,2.752,.49,.24,.055,"lamp")
        body.box(s*1.43,1.64,1.40,.26,.18,.23,"trim")
        body.box(s*.17,1.33,-2.75,.13,.06,.055,"trim")
    return axles, 1.33, radius, .33, "rim"


def cart(body):
    axles, radius = (-1.04, .98), .30
    fenders(body, [(-1.72,.97,.72),(-1.55,1.09,.77),(.50,1.09,.75),
                   (1.54,1.08,.72),(1.69,.99,.67)], axles, radius, .32)
    body.box(0,.73,-1.12,1.96,.13,1.08,"dark")
    body.box(0,.94,-1.64,2.02,.37,.11,"paint")
    body.panel([(-.88,.80,-1.697),(.88,.80,-1.697),(.88,1.07,-1.697),
                (-.88,1.07,-1.697)], "door_ribs")
    body.box(0,.96,-.59,1.94,.37,.095,"paint")
    body.box(0,1.36,.92,1.70,.037,.04,"trim")
    body.body([(-.79,.99,1.77,1.89,.042),(1.04,.98,1.77,1.89,.042)],"cream","cream")
    # Leave the cabin open so the posts and seats give the cart its silhouette.
    for s in (-1, 1):
        body.box(s*.95,.94,-1.111,.10,.37,.948,"paint")
        body.box(s*.46,.79,-.08,.68,.17,.59,"seat")
        body.box(s*.46,1.01,-.36,.68,.47,.14,"seat")
        body.box(s*.84,1.32,-.59,.066,.99,.067,"trim")
        body.box(s*.83,1.28,.92,.07,1.05,.07,"trim")
        body.box(s*.78,.62,-1.732,.21,.11,.065,"red")
    body.box(0,.47,-1.70,2.02,.16,.17,"trim")
    body.box(0,.81,.97,1.70,.22,.36,"dark")
    body.box(-.43,.97,.74,.075,.29,.075,"trim")
    outer = [(-.43 + .19*cos(tau*i/8), 1.13 + .08*sin(tau*i/8),
              .69 + .17*sin(tau*i/8)) for i in range(8)]
    inner = [mix((-.43,1.13,.69), point, .77) for point in outer]
    body.add(outer + inner, [(i,(i+1)%8,(i+1)%8 + 8,i+8) for i in range(8)], ["trim"] * 8)
    body.box(-.43,1.13,.691,.34,.044,.055,"trim")
    return axles, .91, radius, .30, "hub"


def hatch(body):
    axles, radius = (-1.62, 1.40), .41
    fenders(body, [(-2.64,1.31,1.13),(-2.43,1.41,1.18),(-1.06,1.42,1.21),
                   (.80,1.39,1.19),(2.38,1.36,.99),(2.63,1.25,.94)], axles, radius, .38)
    cabin(body, (1.33,1.17,-2.55,1.07),(1.13,1.86,-1.96,.42))
    body.box(0,.57,-2.61,2.66,.25,.23,"trim")
    body.box(0,.53,2.61,2.56,.22,.21,"trim")
    body.box(0,.81,-2.647,2.48,.29,.08,"dark")
    car_details(body,1.30,2.638,-2.695,.86)
    for s in (-1, 1):
        body.box(s*1.413,1.10,.07,.044,.058,.18,"shade")
        body.box(s*1.34,1.32,.68,.21,.115,.20,"trim")
    return axles, 1.23, radius, .35, "bronze"


def truck(body):
    # Build facing forward, then turn the whole assembly toward the player on export.
    body.box(0,1.17,-.28,17.1,.64,10.99,"shade")
    body.box(0,5.53,-1.95,19.2,7.66,7.90,"cargo")
    body.box(0,9.30,-1.95,19.04,.20,7.82,"cargo_light")
    body.box(0,1.78,-1.95,19.21,.16,7.91,"cargo_dark")
    for s in (-1, 1):
        for z in (-4.65,-2.98,-1.31,.36,1.78):
            body.box(s*9.608,5.52,z,.05,7.14,.11,"cargo_light")
        body.box(s*9.64,1.97,-1.95,.11,.19,7.60,"steel")
        body.box(s*9.63,9.02,-1.95,.095,.15,7.69,"cargo_dark")
        body.box(s*1.24,5.32,-5.921,.105,6.52,.075,"cargo_dark")
        for x in (4.92,9.23):
            body.box(s*x,8.94,-5.93,.31,.17,.058,"amber")
        body.box(s*9.17,8.94,2.02,.36,.19,.075,"amber")
        body.box(s*7.92,1.96,-5.94,.72,.24,.082,"red")
    body.box(0,5.38,-5.943,.088,6.69,.042,"cargo_dark")
    body.box(0,8.73,2.01,18.62,.16,.08,"cargo_dark")
    body.box(0,8.39,2.013,17.92,.14,.08,"cargo_light")
    body.box(0,1.37,-5.79,18.0,.38,.36,"trim")
    # Extend the cargo walls above the chassis, leaving the axle and skirt heights fixed.
    body.points[:] = [(x, y + max(0, y - 2) * (12.4 - 9.4) / (9.4 - 2), z)
                      for x, y, z in body.points]
    # The cab is centered in the much broader cargo body.
    cab_start = len(body.points)
    body.body([(1.65,5.03,1.62,4.27,.20),(2.08,5.16,1.61,4.33,.24),
               (4.79,5.02,1.48,4.26,.23),(5.70,4.80,1.47,3.08,.18),
               (5.81,4.69,1.44,2.94,.15)])
    body.body([(2.02,5.02,4.23,4.54,.12),(4.84,4.88,4.13,4.54,.14)], "paint")
    windscreen = [(-4.77,3.01,5.752),(4.77,3.01,5.752),
                  (4.74,4.15,4.867),(-4.74,4.15,4.867)]
    for lo, hi in ((.035,.488),(.512,.965)):
        face_detail(body,windscreen,"glass",lo,.04,hi,.98,(0,0,.026))
        face_detail(body,windscreen,"reflection",lo+.023,.76,hi-.025,.92,(0,0,.035))
    for s in (-1, 1):
        side = [(s*4.99,2.51,2.53),(s*4.89,2.51,5.15),
                (s*4.82,4.03,4.93),(s*5.09,4.03,2.53)]
        face_detail(body,side,"glass",.12,.24,.82,.93,(s*.10,0,0))
        body.box(s*5.23,2.77,4.29,.85,.10,.13,"trim")
        body.box(s*5.68,3.13,4.38,.26,.72,.28,"trim")
    body.panel([(-2.63,1.83,5.84),(2.63,1.83,5.84),(2.63,2.65,5.84),
                (-2.63,2.65,5.84)], "vents")
    # Fit the visor and marker lights under the 10.5-unit cab limit.
    h = 10.5 - .34
    scale = (h - 1.48) / (4.54 - 1.48)
    body.points[cab_start:] = [(x * 1.10, 1.48 + (y - 1.48) * scale, z)
                               for x, y, z in body.points[cab_start:]]
    body.box(0,h-.05,4.77,11.44,.36,1.87,"dark")
    body.box(0,h+.08,4.8,11.38,.14,1.83,"light")
    for x in [-4.9,-4.25,-1,0,1,4.25,4.9]:
        body.box(x,h+.22,5.46,.42,.23,.27,"amber")
    for s in (-1,1):
        body.box(s*6.45,h*.59,2.4,.51,h*.80,.60,"trim")
        body.box(s*6.45,h*.91,2.4,.56,h*.17,.65,"steel")
        body.box(s*6.45,h*.992,2.4,.61,.11,.67,"shade")
        body.box(s*7.99,4.13,2.12,2.54,3.98,.17,"cargo_dark")
        for y in (2.73,3.3,3.87,4.44,5.01,5.58):
            body.box(s*7.99,y,2.23,2.11,.16,.12,"steel")
        for y in (2.4,2.98):
            body.box(s*4.32,y,5.95,1.54,.48,.06,"trim")
            body.box(s*4.32,y,5.99,1.27,.31,.04,"lamp")
        body.box(s*5.91,h*.66,4.10,.46,1.58,.40,"trim")
    body.box(0,3.04,5.85,6.42,2.86,.13,"steel")
    body.box(0,3.04,5.93,6.16,2.61,.06,"shade")
    for y in (2.05,2.53,3.01,3.49,3.97):
        body.box(0,y,5.98,5.99,.12,.04,"bright")
    body.box(0,3.04,6.005,.34,2.57,.03,"steel")
    body.box(0,1.14,5.65,19.2,.73,.60,"trim")
    for s in (-1, 1):
        lo, hi = sorted((s*1.60,s*8.98))
        body.panel([(lo,.84,5.962),(hi,.84,5.962),(hi,1.42,5.962),(lo,1.42,5.962)],"stripes")
        body.box(s*10.99,1.21,5.66,3.18,.45,.52,"steel")
        body.box(s*12.69,1.24,5.62,.62,.65,.69,"bright")
        body.box(s*12.69,1.24,5.971,.46,.49,.057,"shade")
    return (-4.56,-2.24,3.63), 8.33, .94, 1.32, "steel"


def bus(body):
    body.box(0, 2.43, 0, 3.56, 3.74, 11.84, "paint")
    body.box(0, 4.33, 0, 3.47, .16, 11.65, "light")
    body.box(0, .63, 0, 3.6, .35, 12, "shade")
    body.box(0, 1.06, 0, 3.59, .25, 11.89, "cream")
    for side in (-1, 1):
        for index in range(7):
            z = (index - 3) * 1.64
            body.box(side * 1.79, 3.06, z, .04, 1.73, 1.6, "glass")
            body.box(side * 1.816, 3.63, z, .02, .44, 1.44, "reflection")
        body.box(0, 3.03, side * 5.94, 3.22, 1.76, .05, "glass")
        body.box(0, 3.62, side * 5.98, 1.95, .4, .04, "shade")
        for x in (-1.47, 1.47):
            for y in (1.34, 1.74):
                body.box(x, y, side * 5.97, .35, .29, .08, "red" if side < 0 else "lamp")
    for y in (1.4, 1.56, 1.72, 1.88):
        body.box(0, y, -5.95, 1.85, .09, .06, "trim")
    body.box(0, .96, -5.98, .83, .25, .04, "plate")
    return (-3.75, 4.1), 1.64, .69, .46, "rim"


# Beach Boulevard tour bus: open-top double-decker, 2.6 m wide, 11 m long, 4.2 m high (BUS_WIDTH, BUS_LENGTH and
# BUS_HEIGHT in src/stage.ts). Origin at ground level in the middle of the footprint, nose toward +Z.
BEACH = {
    "paint": "f4604f", "light": "ff8f78", "dark": "b8413f", "roof": "fff4dc", "cargo": "fbfaf4",
    "cargo_light": "dff6f4", "cargo_dark": "1fb2ae", "blue": "37c9c2", "blue_dark": "168e8d", "gold": "ffd27a",
    "amber": "ff9d2e", "seat": "1d9aa3", "glass": "2d4658", "reflection": "6fb8c8", "bronze": "ff7e3a",
    "shade": "2b2c3c", "trim": "393747",
}
BUS_HALF_WIDTH, BUS_HALF_LENGTH = 1.3, 5.5


def side_panel(body, sign, y0, y1, z0, z1, finish, x=1.262):
    body.panel([(sign * x, y0, z0), (sign * x, y0, z1), (sign * x, y1, z1), (sign * x, y1, z0)], finish)


def tour_bus(body):
    axles, radius = (-3.55, 3.5), .56
    # Lower deck: coral shell on a dark skirt, a white band under the sunset-orange stripe, sea-glass windows.
    body.box(0, .62, 0, 2.5, .5, 10.9, "shade")
    body.box(0, 1.55, 0, 2.5, 1.7, 10.9, "paint")
    for sign in (-1, 1):
        side_panel(body, sign, .96, 1.18, -5.4, 5.4, "cargo")
        side_panel(body, sign, 1.2, 1.32, -5.4, 5.4, "bronze")
        for i in range(6):
            z = -4.2 + i * 1.68
            side_panel(body, sign, 1.52, 2.26, z - .72, z + .72, "glass")
    # Windscreen, destination board and lamps on the nose, tail lights and plate on the back.
    body.panel([(-1.0, 1.45, 5.46), (1.0, 1.45, 5.46), (1.0, 2.25, 5.46), (-1.0, 2.25, 5.46)], "glass")
    body.panel([(-.9, 1.95, 5.468), (-.1, 1.95, 5.468), (-.1, 2.2, 5.468), (-.9, 2.2, 5.468)], "reflection")
    body.box(0, 2.31, 5.5, 1.5, .14, .06, "cargo_dark")
    for sign in (-1, 1):
        body.box(sign * .92, .98, 5.5, .32, .2, .08, "lamp")
        body.box(sign * .92, .98, -5.5, .32, .2, .08, "red")
    body.box(0, .62, 5.52, 2.56, .28, .2, "trim")
    body.box(0, .62, -5.52, 2.56, .28, .2, "trim")
    body.box(0, .86, -5.52, .6, .16, .04, "plate")
    # Upper deck: cream floor, turquoise-striped rails, a glass windscreen and five rows of open-air seats.
    body.box(0, 2.5, 0, 2.6, .2, 10.9, "cargo")
    for sign in (-1, 1):
        body.box(sign * 1.25, 2.95, .1, .1, .7, 10.6, "cargo")
        body.box(sign * 1.31, 2.9, .1, .03, .24, 10.6, "blue")
        for i in range(5):
            body.box(sign * .57, 2.98, -3.7 + i * 1.46, .9, .7, .14, "seat")
    body.box(0, 3.05, 5.2, 2.5, 1.0, .06, "glass")
    body.box(0, 3.58, 5.2, 2.6, .12, .16, "cargo")
    body.box(0, 3.0, -5.4, 2.5, .7, .1, "cargo")
    # Striped sun canopy over the rear third (concept C), top at 4.2 m.
    for sign in (-1, 1):
        for z in (-5.2, -1.5):
            body.box(sign * 1.16, 3.7, z, .08, 1.0, .08, "trim")
    for i in range(5):
        body.box(-1.04 + i * .52, 4.15, -3.35, .52, .1, 4.2, "paint" if i % 2 == 0 else "cargo")
    return axles, 1.07, radius, .42, "rim"


def tour_bus_indicators(material, skin):
    """One blinking node per side: amber lamps at the nose, tail and mid-body. They sit just proud of the dim housings."""
    for sign, name in ((-1, "Indicator.L"), (1, "Indicator.R")):
        lamps = MeshBuilder(material, skin=skin)
        lamps.box(sign * 1.2, 1.1, 5.49, .24, .16, .08, "amber")
        lamps.box(sign * 1.2, 1.1, -5.49, .24, .16, .08, "amber")
        lamps.box(sign * 1.24, 1.1, 0, .08, .16, .5, "amber")
        lamps.finish(name, origin=(sign * 1.2, 1.1, 0))


SPECS = [
    ("city-bus", "City Bus", bus, {"paint":"ffbf17", "light":"ffdf61"}, 1, 1200),
    ("city-taxi", "City Taxi", taxi, {}, 1, 850),
    ("crossing-van", "Crossing Van", van, {"paint":"e8ddc1","light":"f4e9d1",
        "dark":"c2b9a2","roof":"f0e5cc"}, 1, 960),
    ("crossing-van-coral", "Crossing Van Coral", van, {"paint":"f97756","light":"ff9c75",
        "dark":"bf5946","roof":"ff916e"}, 1, 960),
    ("crossing-van-teal", "Crossing Van Teal", van, {"paint":"4fe5cc","light":"83eddb",
        "dark":"348e89","roof":"78ddcd"}, 1, 960),
    ("utility-cart", "Utility Cart", cart, {"paint":"46a99a","light":"70c4af",
        "dark":"2d756e","roof":"f6e5bb"}, 1, 900),
    *[("event-hatch-" + key, "Event Hatch " + key.title(), hatch, dict(zip(
       ("paint","light","dark","roof"), shades)), 1, 840)
      for key, shades in [
          ("teal",("52d3b9","81e7cd","328c87","6bdcca")),
          ("pink",("ef72a1","ffaabf","ae477a","f98ab0")),
          ("gold",("ffbc57","ffda80","ba772e","ffd071"))]],
    ("oncoming-truck", "Oncoming Truck", truck, {"paint":"cf453e","light":"f1624e",
        "dark":"96363b","roof":"e45143"}, -1, 1700),
    ("tour-bus", "Tour Bus", tour_bus, BEACH, 1, 900),
]
# How each atlas is divided, and what is painted on the shape. Lengths are in metres on the model.
LAYOUT = {"city-bus": "long", "tour-bus": "long", "oncoming-truck": "wide"}
PIZZA = HERE.parents[1] / "src" / "assets" / "slice-trail-slice.png"


def paint_van(skin):
    # Cab door, sliding door on its rail, and a stripe under the shop's pizza.
    for y, color in ((1.27, "fff8e8"), (1.33, "e04838"), (1.39, "ffc848")):
        skin.fill("side", -2.70, .30, y, y + .05, color)
    skin.door("side", .44, 1.06, .62, 1.21, handle=(.62, 1.08))
    skin.door("side", -.86, .30, .62, 2.36, handle=(-.70, 1.12))
    skin.seam("side", -2.4, -.90, 1.47, 1.47)
    skin.disc("side", -1.72, 1.96, .42, "fff8e8")
    skin.disc("side", -1.72, 1.96, .37, "e8503c" if skin.name.endswith("Teal") else "1f9c98")
    skin.picture("side", PIZZA, -2.04, -1.40, 1.64, 2.28)
    # Rear doors with their own windows.
    skin.seam("rear", 0, 0, .72, 2.44)
    for s in (-1, 1):
        skin.door("rear", *sorted((s * .06, s * 1.12)), .72, 2.44)
        skin.window("rear", *sorted((s * .18, s * .98)), 1.68, 2.26)
        skin.handle("rear", s * .20, 1.42, .16)
    for x in (-.9, -.45, 0, .45, .9):
        skin.seam("top", -2.5, .45, x, x)
    # Grille and badge.
    skin.fill("front", -.62, .62, .72, .92, "38404c")
    skin.tone("front", -.62, .62, .84, .86, 1.5)
    skin.tone("front", -.62, .62, .77, .79, 1.5)


def paint_doors(skin, posts, low, high, handle):
    """Car doors between the given posts, with a handle near the rear edge of each."""
    for rear, front in zip(posts, posts[1:]):
        skin.door("side", rear, front, low, high)
        skin.handle("side", rear + .20, handle)


def paint_taxi(skin):
    paint_doors(skin, (-1.02, -.02, .98), .56, 1.12, 1.07)
    skin.seam("side", -2.45, -2.04, .92, .92)
    for x in (-1.02, 1.02):  # bonnet and boot lid
        skin.seam("top", 1.28, 2.52, x, x)
        skin.seam("top", -2.5, -1.55, x, x)
    skin.seam("top", 2.50, 2.50, -1.02, 1.02)
    skin.tone("top", 1.4, 2.4, -.42, -.34, 1.3)
    skin.tone("top", 1.4, 2.4, .34, .42, 1.3)


def paint_hatch(skin):
    paint_doors(skin, (-.62, .78), .52, 1.15, 1.06)
    skin.fill("side", -2.4, 2.4, .70, .76, "fff8e8")
    for x in (-.30, .30):  # racing stripes over the bonnet and roof
        skin.fill("top", -2.6, 2.6, x - .15, x + .15, "fff8e8", only=("paint", "light", "roof"))
    for x in (-1.0, 1.0):
        skin.seam("top", 1.12, 2.5, x, x)


def paint_cart(skin):
    skin.fill("side", -1.5, 1.4, .60, .66, "fff0ca")
    skin.seam("side", -.62, -.62, .40, .75)
    skin.seam("side", .45, .45, .40, .75)
    for x in (-.55, 0, .55):
        skin.seam("top", -.72, .98, x, x, only=("cream",))
    for x in (-.62, .62):
        skin.disc("front", x, .52, .12, "fff4c0")


def paint_bus(skin):
    skin.fill("side", -5.8, 5.8, 1.78, 1.96, "e8483c")
    skin.fill("side", -5.8, 5.8, 1.96, 2.04, "fff8e8")
    for z in range(-3, 4):
        skin.seam("side", z * 1.64 + .82, z * 1.64 + .82, 1.2, 1.76)
    for z in (-3.75, 4.1):  # the shell has no wheel openings, so they are painted
        skin.disc("side", z, .69, 1.08, "e0a010", only=("paint", "cream"))
        skin.disc("side", z, .69, .92, "282634")
    skin.fill("front", -1.7, 1.7, 1.96, 2.06, "fff8e8")
    skin.fill("rear", -1.7, 1.7, 1.96, 2.06, "fff8e8")
    for y in (1.36, 1.52, 1.68):
        skin.fill("front", -.95, .95, y, y + .07, "504c58")
    for x in (-1.1, -.55, .55, 1.1):
        skin.seam("top", -5.6, 5.6, x, x)
    for z in (-3, 2.4):  # roof hatches
        skin.door("top", z - .7, z + .7, -.42, .42)


def paint_tour_bus(skin):
    for i in range(6):
        z = -5.04 + i * 1.68
        skin.seam("side", z, z, 1.36, 2.36)
    skin.fill("side", -5.4, 5.4, 1.20, 1.32, "ff7e3a")
    skin.fill("side", -5.4, 5.4, 1.00, 1.06, "37c9c2", only=("cargo",))
    for z in (-3.55, 3.5):
        skin.disc("side", z, .56, .78, "282634")
    skin.fill("front", -1.2, 1.2, 1.20, 1.32, "ff7e3a")
    for y in (.92, 1.04):
        skin.fill("front", -.6, .6, y, y + .06, "504c58")
    skin.door("rear", -.5, .5, .95, 2.2)
    skin.window("rear", -.4, .4, 1.5, 2.1)


def paint_truck(skin):
    cargo = ("cargo", "cargo_light", "cargo_dark")
    # Soft pressed ribs on the cargo box. The cab in front of them keeps its plain, glossy panels.
    for i in range(24):
        x = -9.6 + i * .8
        for view in ("front", "rear"):
            skin.tone(view, x, x + .24, 2, 12.2, 1.14, only=cargo)
            skin.tone(view, x + .56, x + .8, 2, 12.2, .86, only=cargo)
    for i in range(10):
        z = -5.9 + i * .8
        skin.tone("side", z, z + .2, 2, 12.2, 1.12, only=cargo)
        skin.tone("side", z + .5, z + .7, 2, 12.2, .88, only=cargo)
    for view, low, high in (("side", -5.8, 1.9), ("front", -9.5, 9.5), ("rear", -9.5, 9.5)):
        skin.fill(view, low, high, 6.2, 7.0, "ffca48", only=cargo)
        skin.fill(view, low, high, 7.0, 7.3, "fff0ca", only=cargo)
    skin.seam("front", -5.2, 5.2, 4.62, 4.62, only=("paint", "light", "dark"))
    skin.tone("front", -5.3, 5.3, 9.55, 9.9, 1.3, only=("paint",))


PAINT = {van: paint_van, taxi: paint_taxi, hatch: paint_hatch, cart: paint_cart, bus: paint_bus,
         tour_bus: paint_tour_bus, truck: paint_truck}
EXTRAS = {"tour-bus": tour_bus_indicators}
SAVED = {"city-bus", "city-taxi", "crossing-van", "utility-cart", "event-hatch-teal", "oncoming-truck", "tour-bus"}


def build(only=()):
    """Build every spec, or only the named files: `blender -b --python build_vehicles.py -- tour-bus`."""
    for filename, name, shape, palette, direction, budget in SPECS:
        if only and filename not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        body = MeshBuilder()
        axles, track, radius, width, hub, *sides = shape(body)
        colors = COMMON | palette
        colors["rim"] = colors[hub]
        body.skin = skin = Skin(name, colors, body, LAYOUT.get(filename, "car"))
        if shape in PAINT:
            PAINT[shape](skin)
        body.material = material = skin.material()
        body.finish(name + " body", direction=direction)
        for i, z in enumerate(axles):
            for side, sign in (("L", -1), ("R", 1)):
                wheel(material, skin, f"Axle {i + 1}.{side}", sign * track, z, radius, width, direction, *sides)
        if filename in EXTRAS:
            EXTRAS[filename](material, skin)
        triangles = sum(len(obj.data.loop_triangles) for obj in bpy.context.scene.objects)
        assert triangles <= budget, (filename, triangles, budget)
        if filename in SAVED:
            bpy.ops.wm.save_as_mainfile(filepath=str(HERE / (filename + ".blend")), compress=True)
        bpy.ops.export_scene.gltf(filepath=str(ASSETS / (filename + ".glb")),
                                  export_format="GLB", export_yup=True)
        print(f"{filename}: {triangles} triangles", flush=True)


if __name__ == "__main__":
    import sys
    build(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ())
