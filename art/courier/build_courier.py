"""Build the courier with Blender's bundled Python. See art/courier/README.md."""
from pathlib import Path
from math import cos, sin, tau, radians
import bpy
import bmesh
from mathutils import Vector

HERE = Path(__file__).resolve().parent
GLB = HERE.parents[1] / "src/assets/courier.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

# Pixel atlas in top-left image coordinates. The upper half holds painted panels.
SIZE = 128
palette = {
    "rust": "ae5439", "clay": "cf6841", "orange": "e6864b", "sand": "ffbf79",
    "ink": "25303c", "denim": "374e65", "fade": "607589", "cuff": "899499",
    "sole": "393035", "boot": "a36a41", "skin": "bd8062", "cheek": "dfa47c",
    "teal": "218888", "light": "36aaa3", "deep": "205559", "ivory": "ffe5ac",
    "cheese": "ffb93d", "red": "b84635",
}
atlas = ["rust"] * (SIZE * SIZE)
NAMED = len(palette)


def paint(points, color):
    """Fill a small polygon with the even-odd rule at pixel centers."""
    for y in range(min(p[1] for p in points), max(p[1] for p in points)):
        for x in range(min(p[0] for p in points), max(p[0] for p in points)):
            inside = False
            for (a, b), (c, d) in zip(points, points[1:] + points[:1]):
                if (b > y + .5) != (d > y + .5):
                    inside ^= x + .5 < (c-a) * (y+.5-b) / (d-b) + a
            if inside:
                atlas[y * SIZE + x] = color


def rect(x, y, w, h, color):
    paint([(x,y),(x+w,y),(x+w,y+h),(x,y+h)], color)


rect(0,0,64,64,"clay")
paint([(0,0),(64,0),(64,12),(34,17),(0,12)],"orange")
rect(0,54,64,5,"rust")
rect(0,55,64,1,"sand")
# The slice on the back is the game's one pizza, drawn by art/ps1-look/build.py (48 x 41, atlas x 8, y 12).
def picture(file, left, top):
    art = bpy.data.images.load(str(HERE/file))
    art_w, art_h = art.size
    art_pixels = list(art.pixels)
    for y in range(art_h):
        for x in range(art_w):
            r,g,b,a = art_pixels[((art_h-1-y)*art_w+x)*4:][:4]
            if a > .5:
                color = "%02x%02x%02x" % (round(r*255), round(g*255), round(b*255))
                palette[color] = color
                atlas[(top+y)*SIZE+left+x] = color
    bpy.data.images.remove(art)


picture("jacket-slice.png",8,12)
# The helmet's enamel and bolt, from the same script (64 x 64).
picture("helmet.png",64,0)
# A worn knee panel.
rect(0,120,32,8,"denim")
paint([(6,122),(20,120),(26,125),(11,127)],"fade")
# Coat front with a split collar, brass zipper and slanted pocket welts.
rect(76,104,50,24,"clay")
paint([(76,104),(97,104),(100,109),(94,108)],"orange")
paint([(105,104),(126,104),(108,109),(102,110)],"orange")
rect(100,105,2,22,"rust")
rect(101,108,1,16,"sand")
paint([(80,117),(90,121),(89,123),(79,119)],"rust")
paint([(111,121),(121,117),(122,119),(112,123)],"rust")
swatch = {}
for i, color in enumerate(list(palette)[:NAMED]):
    x,y = (i%8)*16, 72+(i//8)*16
    rect(x,y,16,16,color)
    swatch[color] = ((x+8)/SIZE, 1-(y+8)/SIZE)
# Painted face and clothes from art/ps1-look/people.py, over the flat swatches (the helmet's four stay flat).
picture("face.png",32,104)
picture("clothes.png",0,72)
image = bpy.data.images.new("Courier 128", width=SIZE, height=SIZE, alpha=False)
rgba = {k: [int(v[i:i+2],16)/255 for i in (0,2,4)] + [1] for k,v in palette.items()}
image.pixels.foreach_set([v for y in reversed(range(SIZE)) for key in atlas[y*SIZE:(y+1)*SIZE] for v in rgba[key]])
image.pack()
mat = bpy.data.materials.new("Courier • painted canvas and enamel")
mat.use_nodes = True
tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
tex.image = image
tex.interpolation = "Closest"
shader = mat.node_tree.nodes.get("Principled BSDF")
shader.inputs["Roughness"].default_value = 1
mat.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])


def blender(p):
    x,height,forward = p
    return Vector((x,-forward,height))


class Part:
    def __init__(self,name,pivot):
        self.name,self.pivot = name,blender(pivot)
        self.vertices,self.faces,self.uvs = [],[],[]

    def face(self, inds, color):
        self.faces.append(inds)
        if isinstance(color,str):
            u,v = swatch[color]
            e = 7.5/SIZE if len(inds) == 4 and color not in ("teal","light","deep","ivory") else 0
            # A quad shows its whole tile of cloth. A cap and the helmet use only the middle.
            color = [(u-e,v-e),(u+e,v-e),(u+e,v+e),(u-e,v+e)] if e else [(u,v)]*len(inds)
        self.uvs.append(color)

    def loft(self, rings, sides, colors, panel=None, tilts=None, caps=(True,True)):
        """Join elliptical sections. Each section gives x,height,forward,width/depth radii."""
        start = len(self.vertices)
        for k,(x,h,z,w,d) in enumerate(rings):
            tilt = radians(tilts[k]) if tilts else 0
            for j in range(sides):
                angle = tau*(j-.5)/sides
                self.vertices.append(blender((x+w*sin(angle),h+d*cos(angle)*sin(tilt),z-d*cos(angle)*cos(tilt)))-self.pivot)
        if caps[0]:
            self.face(list(reversed(range(start,start+sides))),colors[0])
        for i in range(len(rings)-1):
            for j in range(sides):
                a = start+i*sides+j
                b = start+i*sides+(j+1)%sides
                uv = panel(i,j) if panel else None
                if uv is not False:
                    self.face([a,b,b+sides,a+sides], uv or colors[i])
        end = start+(len(rings)-1)*sides
        if caps[1]:
            self.face(list(range(end,end+sides)),colors[-1])

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices,[],self.faces)
        mesh.materials.append(mat)
        uv = mesh.uv_layers.new()
        for poly,coords in zip(mesh.polygons,self.uvs):
            for idx,coord in zip(poly.loop_indices,coords):
                uv.data[idx].uv = coord
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = self.pivot
        return obj


def panel_uv(x0,x1,y0,y1):
    return [(x/SIZE,1-y/SIZE) for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]


body = Part("Body",(0,1.35,0))
# Its own node at the body's origin, so hats and hair can take its place.
helmet = Part("Helmet",(0,1.35,0))
def jacket(i,j):
    # Three adjoining rear faces share the graphic across the shoulder blades.
    if j in (3,4,5):
        rows = [127,125,109,105]
        x = 77+(j-3)*16
        return panel_uv(x,x+16,rows[i],rows[i+1])
    if j in (7,0,1):
        col = (j+1)%8
        rows = [63,55,18,2]
        return panel_uv(1+col*20,21+col*20,rows[i],rows[i+1])
body.loft([(0,.99,-.10,.24,.20),(0,1.09,-.09,.29,.21),(0,1.54,.00,.37,.22),
           (0,1.65,.03,.26,.16)],8,["rust","clay","orange"],jacket)
body.loft([(0,1.62,.04,.14,.12),(0,1.74,.06,.12,.12)],5,["rust"], caps=(False,False))
body.loft([(0,1.68,.09,.11,.14),(0,1.77,.14,.15,.17),(0,1.95,.11,.16,.18)],6,["skin","cheek"],
          lambda i,j: panel_uv(32.5,75.5,127.5,104.5) if i==1 and j==3 else None, caps=(True,False))
# Bridged nose under the open brow and a short rubber peak in profile.
body.loft([(0,1.81,.278,.032,.024),(0,1.835,.298,.040,.035),
           (0,1.885,.275,.024,.016)],4,["skin","cheek"])
helmet.loft([(0,1.938,.205,.152,.096),(0,1.966,.208,.161,.108)],
          4,["ink"])
def shell(i,j):
    if i in (1,2) and j in (7,0,1):
        col = (j+1)%8
        return panel_uv(65+col*20,85+col*20,[0,61,23][i],[0,23,2][i])
    if i in (1,2) and j in (2,6):
        return panel_uv(65,126,[0,61,23][i],[0,23,2][i])
    if i in (0,1) and j in (3,4,5):
        return False
helmet.loft([(0,1.76,.05,.17,.18),(0,1.80,.05,.205,.215),
           (0,1.95,.06,.21,.23),(0,2.035,.06,.16,.18),(0,2.07,.06,.09,.10)],
          8,["ink","teal","teal","light"],shell)
body.finish()
helmet.finish()

for sign,side in [(-1,"L"),(1,"R")]:
    def mirrored(rows):
        return [(sign*x,h,z,w,d) for x,h,z,w,d in rows]
    arm = Part("Arm."+side,(sign*.29,1.55,.02))
    arm.loft(mirrored([(.305,1.60,.045,.112,.12),
        (.398,1.30,.21,.096,.095),(.385,1.33,.43,.075,.075),
        (.38,1.34,.49,.077,.06)]),5,["clay","orange","sand"], tilts=[0,-48,-90,-90], caps=(True,False))
    arm.loft(mirrored([(.38,1.34,.475,.066,.061),
                       (.38,1.34,.58,.063,.050)]),5,["cheek"], tilts=[-90,-90])
    arm.finish()
    leg = Part("Leg."+side,(sign*.20,1.01,-.09))
    leg.loft(mirrored([(.20,1.07,-.12,.15,.17),(.29,.98,.05,.148,.225),
        (.408,.90,.30,.117,.15),(.427,.55,.215,.091,.10),
        (.43,.50,.21,.098,.097)]),5,["denim","denim","denim","cuff"], panel=lambda i,j: panel_uv(1,30,127,120) if side=="L" and i==2 and j==2 else None,
        tilts=[-80,-80,-43,0,0], caps=(False,False))
    leg.loft(mirrored([(.43,.39,.27,.11,.18),(.43,.425,.27,.114,.183),
                       (.43,.52,.24,.096,.135),(.43,.565,.20,.086,.085)]),5,["sole","boot","boot"])
    leg.finish()

for obj in bpy.context.scene.objects:
    obj.data.calc_loop_triangles()
triangles = sum(len(o.data.loop_triangles) for o in bpy.context.scene.objects)
assert triangles <= 450, triangles
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"courier.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(GLB), export_format="GLB", export_yup=True)
print(f"Courier exported: {triangles} triangles")
