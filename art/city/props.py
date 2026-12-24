"""Blender 5.3. Model in game coordinates (X right, Y up, Z forward)."""
import bpy
from math import pi, cos, sin
from mathutils import Vector
from pathlib import Path

here = Path(__file__).resolve().parent
assets = here.parents[1] / "src/assets"
bpy.ops.wm.read_factory_settings(use_empty=True)
# street-props.png is painted by art/ps1-look/build.py: crate, barrel side, barrel lid, then one chip per color.
SIZE = 128
CRATE, SIDE, LID = (0, 0, 64, 64), (64, 0, 64, 64), (0, 64, 32, 32)
CHIPS = ['553747', 'ff6936', 'fff4db', 'ffce49', 'f5812e', 'dc3344']
QUAD = [(0,0),(1,0),(1,1),(0,1)]
verts, faces, uvs = [], [], []
mat = bpy.data.materials.new('Street paint')
mat.use_nodes = True
nodes = mat.node_tree.nodes
paint = nodes.new('ShaderNodeTexImage')
paint.image = bpy.data.images.load(str(here/'street-props.png'))
paint.image.pack()
paint.interpolation = 'Closest'
bsdf = nodes.get('Principled BSDF')
mat.node_tree.links.new(paint.outputs[0], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 1

def at(region, u, v):
    """Atlas position of u (from the left) and v (from the bottom), half a pixel inside the region."""
    x, y, w, h = region
    return (x + .5 + u*(w-1))/SIZE, 1 - (y + .5 + (1-v)*(h-1))/SIZE

def solid(points, polygons, pictures):
    """pictures: a chip color, or one list of UVs per polygon."""
    start = len(verts)
    verts.extend((x,z,y) for x,y,z in points)
    faces.extend(tuple(i+start for i in p) for p in polygons)
    if isinstance(pictures, str):
        chip = (32 + CHIPS.index(pictures)*16, 64, 16, 16)
        low, high = min(p[1] for p in points), max(p[1] for p in points)
        pictures = [[at(chip, .5, (points[i][1]-low)/(high-low)) for i in p] for p in polygons]
    uvs.extend(uv for face in pictures for uv in face)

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

def barrel_part(low, high, r, n=12, caps=False):
    """A band of the barrel. The picture is wrapped once around it, over its full height of 1.65 m."""
    ring = [(cos(i*2*pi/n), sin(i*2*pi/n)) for i in range(n)]
    points = [(r*c,y,r*s) for y in (low, high) for c,s in ring]
    # Every face is flat to the light, so the painted roundness is not shaded a second time.
    polygons = [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    pictures = [[at(SIDE,i/n,low/1.65),at(SIDE,(i+1)/n,low/1.65),at(SIDE,(i+1)/n,high/1.65),at(SIDE,i/n,high/1.65)]
                for i in range(n)]
    if caps:
        lid = [at(LID,.5+.5*c,.5+.5*s) for c,s in ring]
        polygons += [tuple(range(n,2*n)), tuple(reversed(range(n)))]
        pictures += [lid, lid[::-1]]
    solid(points, polygons, pictures)

def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    layer = mesh.uv_layers.new(name='Paint')
    for cell,uv in zip(layer.data,uvs):
        cell.uv = uv
    mesh.materials.append(mat)
    mesh.calc_loop_triangles()
    print(name,len(mesh.loop_triangles),'triangles')
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    uvs.clear()
    return obj

# The crate: one box with its frame, planks and nails painted on every face.
w, h, d = .5, .56, .62
side = [at(CRATE,u,v) for u,v in QUAD]
solid([(-w,-h,-d),(w,-h,-d),(w,h,-d),(-w,h,-d),(-w,-h,d),(w,-h,d),(w,h,d),(-w,h,d)],
      [(0,1,2,3),(5,4,7,6),(4,0,3,7),(1,5,6,2),(3,2,6,7),(4,5,1,0)], [side]*6)
crate = finish('Crate')
barrel_part(0,1.63,.465)
for y in [0,.45,1.12]:
    barrel_part(y,y+.115,.5,caps=True)
barrel_part(1.53,1.65,.5,caps=True)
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
