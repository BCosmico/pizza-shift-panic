"""Render two views of the editable model without saving the staged scene."""
from pathlib import Path
from math import radians
import bpy
from mathutils import Vector

scene = bpy.context.scene
parts = list(scene.objects)
for offset, angle in [(-.92, 45), (.92, -125)]:
    stand = bpy.data.objects.new("Turntable", None)
    scene.collection.objects.link(stand)
    for part in parts:
        duplicate = part.copy()
        scene.collection.objects.link(duplicate)
        duplicate.parent = stand
    stand.rotation_euler.z = radians(angle)
    stand.location.x = offset
for part in parts:
    part.hide_render = True

def aim(obj, point):
    obj.rotation_euler = (Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()

scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.view_settings.view_transform = 'Standard'
scene.view_settings.exposure = -.65
scene.world = bpy.data.worlds.new("Softbox")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.31,.35,.40,1)
for position, energy, size in [((2,4,5),340,4),((-3,2,3),180,3),((1,-3,4),250,2)]:
    bpy.ops.object.light_add(type='AREA',location=position)
    lamp = bpy.context.object
    lamp.data.energy = energy
    lamp.data.shape = 'DISK'
    lamp.data.size = size
    aim(lamp,(0,0,1.3))
bpy.ops.object.camera_add(location=(0,6,2.75))
camera = bpy.context.object
aim(camera,(0,0,1.24))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 3.45
scene.camera = camera
scene.render.resolution_x = 920
scene.render.resolution_y = 560
scene.render.resolution_percentage = 100
scene.render.filepath = str(Path(bpy.data.filepath).with_name("courier-preview.png"))
bpy.ops.render.render(write_still=True)
