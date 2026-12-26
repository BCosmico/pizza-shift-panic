"""Shapes and the GLB writer shared by build_courier.py and build_heads.py. Plain Python: no Blender.

Texture coordinates are pixels of the atlas. Every triangle faces away from the `inside` point it is given. Normals are
smoothed across edges flatter than the crease angle, and soft light from the upper front right is baked into the vertex
colors, as mid-1990s console models did.
"""
import io
import json
import struct
from math import cos, hypot, pi, radians, sin, tau

BODY_Y = 1.35  # every still node sits at this height, the origin of the courier's body

# The head is larger than life: courier-mesh coordinates are scaled about a point in the neck.
HEAD_SCALE, HEAD_LIFT, HEAD_PIVOT = 1.24, .02, (0, .36, .06)


def head(p):
    """A head-piece point (hats, hair, faces; y above BODY_Y) as it sits on the courier."""
    k, (_, y, z) = HEAD_SCALE, HEAD_PIVOT
    return p[0]*k, y + HEAD_LIFT + (p[1] - y)*k, z + (p[2] - z)*k


def unhead(p):
    k, (_, y, z) = HEAD_SCALE, HEAD_PIVOT
    return p[0]/k, y + (p[1] - y - HEAD_LIFT)/k, z + (p[2] - z)/k


def add(a, b): return tuple(x + y for x, y in zip(a, b))
def sub(a, b): return tuple(x - y for x, y in zip(a, b))
def mul(a, k): return tuple(x*k for x in a)
def dot(a, b): return sum(x*y for x, y in zip(a, b))
def cross(a, b): return a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]
def mean(pts): return tuple(sum(p[i] for p in pts)/len(pts) for i in range(3))
def lerp(a, b, t): return tuple(x + (y - x)*t for x, y in zip(a, b))
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def mix(a, b, t): return tuple(round(x + (y - x)*t) for x, y in zip(a, b))


def unit(a):
    n = hypot(*a) or 1
    return tuple(x/n for x in a)


def ellipse(y, z, w, d, n=8):
    """A level ring. Index 0 and 1 straddle the back."""
    return [(w*sin(tau*(j-.5)/n), y, z - d*cos(tau*(j-.5)/n)) for j in range(n)]


def wrap(box, n, m):
    """A texture box wrapped once round n columns and once along m bands."""
    x0, y0, x1, y1 = box

    def uv(i, j):
        a, b = x0 + (x1-x0)*j/n, x0 + (x1-x0)*(j+1)/n
        v0, v1 = y1 + (y0-y1)*(1-i/m), y1 + (y0-y1)*(1-(i+1)/m)
        return [(a, v0), (b, v0), (b, v1), (a, v1)]
    return uv


def flat(box):
    """The middle of a texture box, for every corner."""
    u = (box[0] + box[2])/2, (box[1] + box[3])/2
    return [u]*4


class Geo:
    def __init__(self, crease=60):
        self.faces, self.ghosts = [], []  # ghosts shape the normals of a neighbouring mesh and are not written
        self.crease = crease
        self.shade = lambda p: 1  # extra darkening by position

    def tri(self, p, uv, inside):
        n = cross(sub(p[1], p[0]), sub(p[2], p[0]))
        if hypot(*n) < 1e-9:
            return
        if dot(n, sub(mean(p), inside)) < 0:
            p, uv = [p[0], p[2], p[1]], [uv[0], uv[2], uv[1]]
        self.faces.append((list(p), list(uv)))

    def quad(self, p, uv, inside):
        self.tri([p[0], p[1], p[2]], [uv[0], uv[1], uv[2]], inside)
        self.tri([p[0], p[2], p[3]], [uv[0], uv[2], uv[3]], inside)

    def both(self, p, uv):
        """A two-sided triangle or quad."""
        n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0])))
        for side in (1, -1):
            (self.quad if len(p) == 4 else self.tri)(list(p), list(uv), add(mean(p), mul(n, side*.01)))

    def loft(self, rings, uv, caps=(0, 0), skip=None):
        n = len(rings[0])
        for i in range(len(rings)-1):
            a, b = rings[i], rings[i+1]
            for j in range(n):
                k = (j+1) % n
                if not (skip and skip(i, j)):
                    self.quad([a[j], a[k], b[k], b[j]], uv(i, j), mean(a + b))
        for on, i, other in ((caps[0], 0, 1), (caps[1], len(rings)-1, len(rings)-2)):
            if on:
                r, c = rings[i], mean(rings[i])
                for j in range(n):
                    u = uv(min(i, len(rings)-2), j)
                    self.tri([c, r[j], r[(j+1) % n]], [lerp(u[0], u[2], .5)]*3, mean(rings[other]))

    def tube(self, path, n, box, caps=(1, 1), turn=.5):
        """path: (centre, side radius, other radius)."""
        rings = []
        for i, (c, r1, r2) in enumerate(path):
            t = unit(sub(path[min(len(path)-1, i+1)][0], path[max(0, i-1)][0]))
            side = (1-t[0]*t[0], -t[0]*t[1], -t[0]*t[2])
            side = unit(side) if hypot(*side) > .2 else (0, 0, 1)
            other = cross(t, side)
            rings.append([add(c, add(mul(side, cos((q+turn)*tau/n)*r1), mul(other, sin((q+turn)*tau/n)*r2)))
                          for q in range(n)])
        self.loft(rings, wrap(box, n, len(path)-1), caps)

    def ball(self, c, r, n, m, box, squash=(1, 1, 1), turn=0):
        angles = [min(pi-.02, max(.02, pi*i/m)) for i in range(m+1)]
        self.loft([[(c[0] + r*squash[0]*sin(a)*sin(tau*j/n+turn), c[1] - r*squash[1]*cos(a),
                     c[2] + r*squash[2]*sin(a)*cos(tau*j/n+turn)) for j in range(n)] for a in angles], wrap(box, n, m))

    def clump(self, pts, widths, thick, box, out=(0, 0, 1)):
        """A lock of hair: a ridge along pts, flat behind, usually tapering to its tip."""
        rings = []
        for i, p in enumerate(pts):
            t = unit(sub(pts[min(len(pts)-1, i+1)], pts[max(0, i-1)]))
            side = unit(cross(t, out))
            o = unit(cross(side, t))
            if dot(o, out) < 0:
                o = mul(o, -1)
            w = widths[i]
            rings.append([add(p, mul(side, w)), add(p, mul(o, thick*w)), add(p, mul(side, -w)), add(p, mul(o, -thick*.4*w))])
        self.loft(rings, wrap(box, 4, len(pts)-1), (1, 0))

    def corners(self, place):
        """(point, normal, uv, light) of every triangle corner, moved by `place`."""
        moved = [([place(p) for p in f[0]], f[1]) for f in self.faces]
        around = moved + [([place(p) for p in f[0]], None) for f in self.ghosts]
        key = lambda p: tuple(round(v, 4) for v in p)
        normals, near = [], {}
        for i, (p, _) in enumerate(around):
            normals.append(cross(sub(p[1], p[0]), sub(p[2], p[0])))
            for q in p:
                near.setdefault(key(q), []).append(i)
        flats, limit = [unit(n) for n in normals], cos(radians(self.crease))
        for i, (points, uvs) in enumerate(moved):
            for p, uv, own in zip(points, uvs, self.faces[i][0]):
                n = (0, 0, 0)
                for j in near[key(p)]:
                    if dot(flats[i], flats[j]) > limit:
                        n = add(n, normals[j])
                n = unit(n)
                yield p, n, uv, light(n, self.shade(own))


def light(n, shade):
    k = (.30 + .70*max(0, dot(n, unit((.45, .75, .55)))))*shade
    return tuple(max(0, min(255, round((a + (b-a)*k)*255))) for a, b in zip((.40, .33, .46), (1, .97, .93))) + (255,)


class Glb:
    """One texture and material. Identical data is stored once, so heads that differ only in uv share their points."""
    def __init__(self, name, image, small=False):
        self.name, self.size, self.small = name, image.size, small
        self.blob, self.views, self.accessors, self.meshes, self.nodes, self.seen = b'', [], [], [], [], {}
        png = io.BytesIO()
        image.save(png, 'PNG', optimize=True)
        self.image = self._view(png.getvalue())

    def _view(self, data, **extra):
        self.blob += b'\0'*(-len(self.blob) % 4)
        self.views.append(dict(buffer=0, byteOffset=len(self.blob), byteLength=len(data), **extra))
        self.blob += data
        return len(self.views)-1

    def _accessor(self, data, count, kind, ctype, target=34962, stride=None, **extra):
        key = data, kind, ctype
        if key not in self.seen:
            view = self._view(data, target=target, **(dict(byteStride=stride) if stride else {}))
            self.accessors.append(dict(bufferView=view, componentType=ctype, count=count, type=kind, **extra))
            self.seen[key] = len(self.accessors)-1
        return self.seen[key]

    def node(self, name, geo, origin=(0, BODY_Y, 0), place=lambda p: p, uv=lambda u: u):
        """`place` moves points into courier space above the ground, `uv` moves pixels. Returns the triangle count."""
        table, index = {}, []
        for p, n, u, c in geo.corners(place):
            u = uv(u)
            corner = (struct.pack('<3f', *sub(p, origin)), tuple(round(v*127) for v in n) if self.small else n,
                      (u[0]/self.size[0], u[1]/self.size[1]), c)
            index.append(table.setdefault(corner, len(table)))
        points = [struct.unpack('<3f', v[0]) for v in table]
        count = len(table)
        normal = (self._accessor(b''.join(struct.pack('<3bx', *v[1]) for v in table), count, 'VEC3', 5120, stride=4, normalized=True)
                  if self.small else self._accessor(b''.join(struct.pack('<3f', *v[1]) for v in table), count, 'VEC3', 5126))
        attributes = dict(
            POSITION=self._accessor(b''.join(v[0] for v in table), count, 'VEC3', 5126,
                                    min=[min(p[i] for p in points) for i in range(3)], max=[max(p[i] for p in points) for i in range(3)]),
            NORMAL=normal,
            TEXCOORD_0=self._accessor(b''.join(struct.pack('<2H', *(round(t*65535) for t in v[2])) for v in table), count, 'VEC2', 5123, normalized=True),
            COLOR_0=self._accessor(b''.join(struct.pack('<4B', *v[3]) for v in table), count, 'VEC4', 5121, normalized=True))
        self.meshes.append(dict(name=name, primitives=[dict(material=0, attributes=attributes, indices=self._accessor(
            struct.pack(f'<{len(index)}H', *index), len(index), 'SCALAR', 5123, target=34963))]))
        self.nodes.append(dict(name=name, mesh=len(self.meshes)-1, translation=[round(v, 5) for v in origin]))
        return len(index)//3

    def save(self, path):
        doc = dict(asset=dict(version='2.0', generator='art/courier/mesh.py'), scene=0,
                   scenes=[dict(nodes=list(range(len(self.nodes))))], nodes=self.nodes, meshes=self.meshes,
                   accessors=self.accessors, bufferViews=self.views, buffers=[dict(byteLength=len(self.blob))],
                   materials=[dict(name=self.name, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1,
                                                                             baseColorTexture=dict(index=0)))],
                   images=[dict(mimeType='image/png', name=self.name, bufferView=self.image)],
                   samplers=[dict(magFilter=9728, minFilter=9728)], textures=[dict(source=0, sampler=0)])
        if self.small:  # byte normals; Babylon needs no loader extension, so it is not listed as required
            doc['extensionsUsed'] = ['KHR_mesh_quantization']
        text = json.dumps(doc, separators=(',', ':')).encode()
        text += b' '*(-len(text) % 4)
        blob = self.blob + b'\0'*(-len(self.blob) % 4)
        path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28+len(text)+len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text
                         + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
        return path.stat().st_size
