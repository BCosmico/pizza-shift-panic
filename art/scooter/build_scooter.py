"""Build the red step-through scooter with Blender's bundled Python."""
from math import cos, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

SIZE = 64
# Start with solid paint chips, then add a small embossed cooling panel.
colors = {
    "red": "cc403e", "light": "ed6053", "shade": "982e37", "wine": "652c36",
    "rubber": "211e28", "tread": "3a333d", "seat": "332a32", "piping": "615052",
    "steel": "786f71", "alloy": "bca398", "cream": "decdb0", "mat": "494148",
    "tail": "ff5945", "tailShade": "a52c31", "plate": "e3c697", "bolt": "dbb478",
}
keys = list(colors)
pixels = [colors[keys[(y // 16) * 4 + x // 16]] for y in range(SIZE) for x in range(SIZE)]


def rectangle(x0, y0, x1, y1, color):
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixels[y * SIZE + x] = colors[color]


for y in (3, 6, 9):
    rectangle(3, y, 13, y + 1, "wine")
    rectangle(4, y + 1, 13, y + 2, "light")
rectangle(3, 12, 6, 13, "cream")

image = bpy.data.images.new("Scooter paint 64", width=SIZE, height=SIZE, alpha=False)
rgba = {v: [int(v[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [1] for v in colors.values()}
image.pixels.foreach_set([c for pixel in pixels for c in rgba[pixel]])
image.pack()
material = bpy.data.materials.new("Scooter paint, rubber and enamel")
material.use_nodes = True
nodes = material.node_tree.nodes
texture = nodes.new("ShaderNodeTexImage")
texture.image = image
texture.interpolation = "Closest"
shader = nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = 1
material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])


def mesh(name, points, faces, finishes):
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x, -z, y) for x, y, z in points], [], faces)
    data.materials.append(material)
    uv = data.uv_layers.new()
    for face, color in zip(data.polygons, finishes, strict=True):
        if color == "vents":
            coords = [(1, 1), (1, 15), (15, 15), (15, 1)]
        else:
            index = keys.index(color)
            coords = [(index % 4 * 16 + 8, index // 4 * 16 + 8)] * len(face.vertices)
        for loop, (u, v) in zip(face.loop_indices, coords, strict=True):
            uv.data[loop].uv = (u / SIZE, v / SIZE)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def loft(name, rings, sides, cap, side_colors):
    points = [point for ring in rings for point in ring]
    faces = [list(reversed(range(sides)))]
    colors = [cap]
    for ring in range(len(rings) - 1):
        for side in range(sides):
            a = ring * sides + side
            b = ring * sides + (side + 1) % sides
            faces.append([a, b, b + sides, a + sides])
            colors.append(side_colors(ring, side))
    faces.append(list(range(len(points) - sides, len(points))))
    colors.append(cap)
    return mesh(name, points, faces, colors)


def bevel_ring(width, bottom, top, z, chamfer):
    half = width / 2
    return [(-half + chamfer, bottom, z), (half - chamfer, bottom, z),
            (half, bottom + chamfer, z), (half, top - chamfer, z),
            (half - chamfer, top, z), (-half + chamfer, top, z),
            (-half, top - chamfer, z), (-half, bottom + chamfer, z)]


def body(name, sections, cap, finish):
    return loft(name, [bevel_ring(*section) for section in sections], 8, cap, finish)


def box(name, center, size, color):
    x, y, z = center
    w, h, d = (n / 2 for n in size)
    points = [(x + a*w, y + b*h, z + c*d) for c in (-1, 1)
              for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
    return loft(name, [points[:4], points[4:]], 4, color, lambda *_: color)


def shaft(name, start, end, radius, sides, color):
    origin, tip = Vector(start), Vector(end)
    axis = (tip - origin).normalized()
    right = axis.cross(Vector((0, 1, 0)))
    if right.length < .001:
        right = axis.cross(Vector((1, 0, 0)))
    right.normalize()
    up = axis.cross(right)
    rings = [[tuple(center + radius * (cos(tau*i/sides)*right + sin(tau*i/sides)*up))
              for i in range(sides)] for center in (origin, tip)]
    return loft(name, rings, sides, color, lambda *_: color)


# Wheels share axle height and track positions with the original rig.
for label, z in [("Rear", -.82), ("Front", .84)]:
    sections = [(-.137,.287),(-.104,.36),(.104,.36),(.137,.287)]
    rings = [[(x,.38+r*cos(tau*i/10),z+r*sin(tau*i/10)) for i in range(10)] for x,r in sections]
    # Alternating facets make the spin readable on a ten-sided tire.
    wheel_colors = [("rubber", "tread"), ("tread", "rubber"), ("rubber", "tread")]
    loft(label + " tire", rings, 10, "alloy", lambda ring, side: wheel_colors[ring][side % 2])
    shaft(label + " hub", (-.149,.38,z), (.149,.38,z), .092, 6, "steel")

body("Rear cowl", [(.42,.44,.77,-1.13,.05),
                   (.78,.40,.96,-.55,.10),(.62,.34,.86,-.18,.08),
                   (.44,.33,.72,.01,.055)], "shade",
     lambda ring, side: "vents" if ring == 0 and side in (2,6)
     else ("shade","shade","red","light","light","light","red","shade")[side])
body("Saddle", [(.46,.86,.95,-.56,.024),(.61,.86,.99,-.38,.03),
                (.38,.86,.95,.23,.023)], "seat",
     lambda _, side: "piping" if side in (3,5) else "seat")
body("Step and lower sill", [(1.04,.28,.39,-.12,.026),
                             (1.04,.28,.39,.39,.026),(.72,.30,.39,.53,.026)], "shade",
     lambda _, side: "mat" if side in (3,4,5) else "light" if side in (2,6) else "red")

# Sculpt the front apron as a rising stack with a small central nose.
apron = [(0.36,.34,.49,.61),(.55,.53,.49,.74),(.63,.84,.52,.79),
         (.62,1.08,.54,.79),(.47,1.19,.56,.73)]
rings = [[(-w/2,y,back), (w/2,y,back), (w/2,y,nose-.10), (0,y+.018,nose),
          (-w/2,y,nose-.10)] for w,y,back,nose in apron]
loft("Leg shield", rings, 5, "light", lambda ring, side:
     ("shade","red","light","red","shade")[side])
shaft("Steering column", (0,.64,.70), (0,1.33,.55), .059, 6, "shade")
for side in (-1, 1):
    shaft("Fork", (side*.12,.38,.84), (side*.10,.73,.72), .036, 5, "steel")
    shaft("Grip", (side*.29,1.34,.55), (side*.443,1.34,.55), .044, 6, "rubber")
shaft("Handlebar", (-.32,1.34,.55), (.32,1.34,.55), .029, 6, "alloy")
body("Instrument pod", [(.43,1.20,1.39,.51,.04),
                         (.37,1.19,1.34,.76,.039)], "red",
     lambda _, side: "seat" if side == 4 else "light" if side in (3,5) else "red")

def mudguard(name, z, width, angles):
    rings = []
    for angle in angles:
        y = .38 + .407*cos(angle)
        depth = z + .407*sin(angle)
        rings.append([(-width/2,y-.043,depth), (width/2,y-.043,depth),
                      (width/2,y,depth), (width*.27,y+.033,depth),
                      (-width*.27,y+.033,depth), (-width/2,y,depth)])
    loft(name, rings, 6, "shade", lambda _, side:
         ("shade","red","light","light","light","red")[side])

mudguard("Front fender", .84, .34, [-1.0,-.45,.42,1.04])
# Level load surface over the rising cowl, with the underside following its slope.
loft("Rear rack", [[(-.34,bottom,z),(.34,bottom,z),(.34,.925,z),(-.34,.925,z)]
                   for z,bottom in [(-1.15,.765),(-.65,.88)]], 4, "steel",
     lambda _, side: "alloy" if side == 2 else "steel")
box("Tail lamp housing", (0,.65,-1.13), (.35,.135,.11), "wine")
box("Tail lens", (0,.65,-1.19), (.27,.085,.037), "tail")
box("Plate", (0,.50,-1.155), (.27,.084,.026), "plate")
shaft("Exhaust", (.365,.445,-.97), (.365,.445,-.43), .067, 6, "steel")
box("Headlight lens", (0,1.23,.777), (.29,.105,.043), "cream")

parts = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
for obj in parts:
    obj.data.calc_loop_triangles()
triangles = sum(len(obj.data.loop_triangles) for obj in parts)
assert triangles <= 650, triangles
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / "scooter.blend"), compress=True)
# Keep named parts in the source while the runtime scooter draws as one mesh.
# The wheels stay separate nodes, with origins on their axles, so the game can spin them.
def join(objs, name, mesh_name):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    bpy.context.object.name = name
    bpy.context.object.data.name = mesh_name
    return bpy.context.object

groups = {"Rear wheel": [], "Front wheel": [], "Scooter": []}
for obj in parts:
    label = obj.name.split()[0]
    groups[label + " wheel" if obj.name.endswith((" tire", " hub")) and label in ("Rear", "Front") else "Scooter"].append(obj)
for name, objs in groups.items():
    joined = join(objs, name, name + " mesh")
    if name != "Scooter":
        z = .84 if name.startswith("Front") else -.82
        bpy.context.scene.cursor.location = (0, -z, .38)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
bpy.ops.export_scene.gltf(filepath=str(HERE.parents[1] / "src/assets/scooter.glb"), export_format="GLB")
print(f"Scooter exported: {triangles} triangles")
