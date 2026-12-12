"""Render approval views from the exported GLBs without changing the model files."""

from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "src" / "assets"


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def setup(scale, width, height):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -.56
    scene.world = bpy.data.worlds.new("Blue-gray studio")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.31, .37, .46, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = .53
    for location, power, size in [
        ((-4, 3, 8), 1450, 7.5), ((4, -4, 6), 950, 6), ((2, 7, 3), 235, 5),
    ]:
        bpy.ops.object.light_add(type="AREA", location=Vector(location) * scale)
        obj = bpy.context.object
        obj.data.energy = power * scale**2
        obj.data.shape = "DISK"
        obj.data.size = size * scale
        aim(obj, (0, 0, 0))
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    return scene


def swatch(name, color):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .95
    return material


def slab(name, x, y, width, length, height, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, -height / 2))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (width, length, height)
    obj.data.materials.append(material)
    return obj


def place(path, x=0, z=0, turn=0):
    old_objects = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    model = set(bpy.data.objects) - old_objects
    stand = bpy.data.objects.new(path.stem, None)
    bpy.context.collection.objects.link(stand)
    for obj in model:
        if obj.parent is None:
            obj.parent = stand
    stand.location = (x, -z, 0)
    stand.rotation_euler.z = radians(turn)
    bpy.context.view_layer.update()
    return stand


def bounds(stand):
    points = [obj.matrix_world @ Vector(corner)
              for obj in stand.children_recursive if obj.type == "MESH"
              for corner in obj.bound_box]
    return [(min(p[i] for p in points), max(p[i] for p in points)) for i in range(3)]


def render(scene, filename):
    scene.render.filepath = str(HERE / filename)
    bpy.ops.render.render(write_still=True)


def details(filename, first, second, scale=1):
    scene = setup(scale, 1040, 460)
    stand_a = place(ASSETS / (filename + ".glb"), turn=first)
    stand_b = place(ASSETS / (filename + ".glb"), turn=second)
    x_a, _, height = bounds(stand_a)
    x_b, *_ = bounds(stand_b)
    span = max(x_a[1] - x_a[0], x_b[1] - x_b[0])
    separation = span * 1.15
    stand_a.location.x = -separation / 2 - sum(x_a) / 2
    stand_b.location.x = separation / 2 - sum(x_b) / 2
    slab("Studio floor", 0, 0, 200, 200, .15, swatch("Slate", (.105,.145,.19)))
    camera = scene.camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = separation + span * 1.12
    camera.location = (0, 14 * scale, 7.2 * scale)
    aim(camera, (0, 0, height[1] * .47))
    render(scene, filename + "-preview.png")


def road():
    slab("Asphalt",0,-105,18,260,.2,swatch("Asphalt",(.075,.084,.10)))
    shoulder = swatch("Shoulder concrete",(.14,.16,.19))
    for side in (-1, 1):
        slab("Shoulder",side*13,-105,8,260,.19,shoulder)
    edge = swatch("Faded ivory",(.47,.44,.36))
    yellow = swatch("Lane paint",(.61,.39,.125))
    for side in (-1, 1):
        slab("Edge stripe",side*8.6,-40,.11,110,.001,edge).location.z = .004
    for z in range(-1, 90, 8):
        slab("Lane dash",0,-z,.13,3.8,.001,yellow).location.z = .004


def courier():
    place(ASSETS / "scooter.glb")
    place(ASSETS / "courier.glb")
    parcel = swatch("Pizza box", (.72,.51,.28))
    box = slab("Pizza box", 0, .91, .68, .47, .20, parcel)
    box.location.z = 1.03


def chase(filename, vehicles, target, truck=False):
    scene = setup(6, 1050, 590)
    road()
    courier()
    for name, x, z, turn in vehicles:
        place(ASSETS / (name + ".glb"), x, z, turn)
    camera = scene.camera
    camera.data.type = "PERSP"
    camera.data.sensor_fit = "VERTICAL"
    camera.data.angle_y = .88
    camera.location = (.2, 9.4, 4.35)
    aim(camera, (0, -target, .75 if truck else .50))
    render(scene, filename)


if __name__ == "__main__":
    details("city-taxi", -40, 142)
    details("crossing-van", -59, 126)
    details("utility-cart", -42, 142)
    details("event-hatch-teal", -40, 144)
    details("oncoming-truck", 27, -144, scale=3.3)
    chase("street-scale.png", [("city-taxi", -3.2, 13, 0), ("crossing-van", 4.8, 24, 87),
                               ("utility-cart", 2.7, 10.1, -60)], 17)
    chase("truck-scale.png", [("oncoming-truck", 0, 35, 0), ("event-hatch-teal", -4.5, 16, 0),
                              ("event-hatch-pink", 4.5, 18, 0), ("event-hatch-gold", 2.0, 23, 0)],
          20, truck=True)
