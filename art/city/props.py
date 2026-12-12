"""Blender 5.3. Model in game coordinates (X right, Y up, Z forward)."""
import bpy
from math import pi, cos, sin
from mathutils import Vector
from pathlib import Path

here = Path(__file__).resolve().parent
assets = here.parents[1] / "src/assets"
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, colors = [], [], []
mat = bpy.data.materials.new('Street paint')
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new('ShaderNodeVertexColor')
paint.layer_name = 'Paint'
bsdf = nodes.get('Principled BSDF')
mat.node_tree.links.new(paint.outputs[0], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 1

def solid(points, polygons, color):
    start = len(verts)
    verts.extend((x,z,y) for x,y,z in points)
    faces.extend(tuple(i+start for i in p) for p in polygons)
    colors.extend([tuple(bytes.fromhex(color))]*(len(points)))

def box(x,y,z,w,h,d,color,angle=0):
    points = []
    for c in (-d/2,d/2):
        for a,b in [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]:
            points.append((x+a*cos(angle)-b*sin(angle),y+b*cos(angle)+a*sin(angle),z+c))
    solid(points, [(0,1,2,3),(7,6,5,4),(4,5,1,0),(5,6,2,1),(6,7,3,2),(7,4,0,3)], color)

def drum(y,h,r,t,color,n=12):
    points = [(a*cos(i*2*pi/n),b,a*sin(i*2*pi/n)) for a,b in [(r,y),(t,y+h)] for i in range(n)]
    solid(points,[tuple(reversed(range(n))),tuple(range(n,2*n))]+
          [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],color)

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    attr = mesh.color_attributes.new(name='Paint', type='BYTE_COLOR', domain='POINT')
    for cell,rgb in zip(attr.data,colors):
        cell.color_srgb = (*[v/255 for v in rgb],1)
    mesh.materials.append(mat)
    mesh.calc_loop_triangles()
    print(name,len(mesh.loop_triangles),'triangles')
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    colors.clear()
    return obj

for i in range(4):
    box(0,-.405+i*.27,0,.94,.266,1.04,['cc7434','ef9c49'][i%2])
for s in [-1,1]:
    for j in [-1,1]:
        box(j*.45,0,s*.55,.1,1.12,.1,'894220')
        box(0,j*.49,s*.56,.81,.14,.12,'ffc16a')
        box(0,0,s*.55+j*.021,.1,1.09,.042,'9a5026',j*.76)
        box(j*.45,0,0,.1,1.12,1.02,'df944a')
        for k in [-1,1]:
            box(j*.45,k*.48,s*.609,.048,.048,.018,'472a32')
crate = finish('Crate')
drum(.04,1.55,.46,.46,'2b5bbd')
for y in [0,.45,1.12,1.53]:
    drum(y,.1,.5,.5,'172f63')
drum(.55,.57,.465,.465,'ff971d')
drum(.96,.1,.47,.47,'ffe58a')
drum(1.62,.03,.4,.4,'5488d3')
barrel = finish('Drum')
box(0,.045,0,.59,.09,.59,'553747')
for y,h,r,t,c in [(.09,.24,.265,.18,'ff6936'),(.33,.16,.18,.12,'fff4db'),(.49,.21,.12,.05,'ff6936')]:
    drum(y,h,r,t,c,8)
cone = finish('Cone')
solid([(x,y,z) for z in [-.19,.19] for x,y in [(0,-2.25),(1.95,1.04),(-1.95,1.04)]],
      [(0,1,2),(5,4,3),(3,4,1,0),(4,5,2,1),(5,3,0,2)],'ffce49')
box(0,1.05,0,4,.43,.48,'f5812e')
for s in [-1,1]:
    for x,y in [(-.8,.46),(.66,.32),(0,-.62)]:
        box(x,y,s*.2,.49,.5,.05,'dc3344',.24)
slice_sign = finish('Beacon')
bpy.ops.wm.save_as_mainfile(filepath=str(here/'street.blend'))
bpy.ops.export_scene.gltf(filepath=str(assets/'street.glb'), export_format='GLB', export_yup=True)

# Compare against the existing scooter at ground level after exporting the kit.
crate.location = (-2,0,.57)
crate.scale.x = 1.5
barrel.location = (1.8,0,0)
barrel.scale.x = 1.55
cone.location = (.95,-.75,0)
slice_sign.location = (0,5,4)
bpy.ops.import_scene.gltf(filepath=str(assets/'scooter.glb'))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.world = bpy.data.worlds.new('Day')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.42,.5,.75,1)
bpy.ops.object.light_add(type='SUN', location=(0,0,8))
bpy.context.object.data.energy = 2
bpy.context.object.rotation_euler = (.6,-.4,0)
bpy.ops.object.camera_add(location=(3,-10,4))
cam = bpy.context.object
cam.data.lens = 40
cam.rotation_euler = (Vector((0,0,2.4))-cam.location).to_track_quat('-Z','Y').to_euler()
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 840,560
scene.render.filepath = str(here/'preview.png')
bpy.ops.render.render(write_still=True)
