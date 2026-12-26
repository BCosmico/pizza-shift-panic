"""python gen.py A|B|C : writes an option's courier.glb into src/assets and src/option.ts"""
import sys, json, struct, io, math
from math import sin, cos, tau, hypot, radians
from pathlib import Path
from PIL import Image, ImageDraw
OPT=sys.argv[1]; HERE=Path(__file__).parent; STOCK=HERE.parent/'courier-stock.glb'
def add(a,b): return tuple(x+y for x,y in zip(a,b))
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def mul(a,k): return tuple(x*k for x in a)
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a):
    n=hypot(*a) or 1; return tuple(x/n for x in a)
def mean(p): return tuple(sum(q[i] for q in p)/len(p) for i in range(3))
def lerp(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))
def rgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
def mix(a,b,t): return tuple(round(x+(y-x)*t) for x,y in zip(a,b))

class Geo:
    def __init__(s,smooth=60): s.f=[]; s.smooth=8 if FLAT else smooth; s.ao=lambda p:1
    def tri(s,p,uv,inside):
        n=cross(sub(p[1],p[0]),sub(p[2],p[0]))
        if hypot(*n)<1e-9: return
        if dot(n,sub(mean(p),inside))<0: p=[p[0],p[2],p[1]]; uv=[uv[0],uv[2],uv[1]]
        s.f.append((p,uv,unit(cross(sub(p[1],p[0]),sub(p[2],p[0]))),hypot(*n)))
    def quad(s,p,uv,inside):
        s.tri([p[0],p[1],p[2]],[uv[0],uv[1],uv[2]],inside); s.tri([p[0],p[2],p[3]],[uv[0],uv[2],uv[3]],inside)
    def loft(s,rings,uv,caps=(0,0),skip=None,closed=True):
        n=len(rings[0])
        for i in range(len(rings)-1):
            a,b=rings[i],rings[i+1]; m=mean(a+b)
            for j in range(n if closed else n-1):
                k=(j+1)%n
                if skip and skip(i,j): continue
                u=uv(i,j); s.quad([a[j],a[k],b[k],b[j]],u,m)
        for on,r,i,o in ((caps[0],rings[0],0,rings[1]),(caps[1],rings[-1],len(rings)-2,rings[-2])):
            if on:
                c=mean(r)
                for j in range(n):
                    u=uv(i,j); s.tri([c,r[j],r[(j+1)%n]],[lerp(u[0],u[2],.5)]*3,mean(o))
    def both(s,p,uv):
        for d in (1,-1):
            n=cross(sub(p[1],p[0]),sub(p[2],p[0])); q=add(mean(p),mul(unit(n),d*.01))
            (s.quad if len(p)==4 else s.tri)(list(p),list(uv),q)
    def tube(s,path,n,box,caps=(1,1),turn=.5):
        """path: (centre, side radius, other radius). The texture box wraps once round and once along."""
        rings=[]
        for i,(c,r1,r2) in enumerate(path):
            t=unit(sub(path[min(len(path)-1,i+1)][0],path[max(0,i-1)][0]))
            sd=(1-t[0]*t[0],-t[0]*t[1],-t[0]*t[2]); sd=unit(sd) if hypot(*sd)>.2 else (0,0,1); ot=cross(t,sd)
            rings.append([add(c,add(mul(sd,cos((q+turn)*tau/n)*r1),mul(ot,sin((q+turn)*tau/n)*r2))) for q in range(n)])
        s.loft(rings,wrap(box,n,len(path)-1),caps)
    def ball(s,c,r,n,m,box,sq=(1,1,1),turn=0):
        rings=[[(c[0]+r*sq[0]*sin(a)*sin(tau*j/n+turn),c[1]-r*sq[1]*cos(a),c[2]+r*sq[2]*sin(a)*cos(tau*j/n+turn)) for j in range(n)] for a in [max(.02,math.pi*i/m) if i<m else math.pi-.02 for i in range(m+1)]]
        s.loft(rings,wrap(box,n,m))
    def clump(s,pts,w,th,box,out=(0,0,1)):
        """A hair clump: a ridge along pts, flat behind, tapering to its tip."""
        rings=[]
        for i,p in enumerate(pts):
            t=unit(sub(pts[min(len(pts)-1,i+1)],pts[max(0,i-1)])); sd=unit(cross(t,out)); o=unit(cross(sd,t))
            if dot(o,out)<0:o=mul(o,-1)
            k=w[i]
            rings.append([add(p,mul(sd,k)),add(p,mul(o,th*k)),add(p,mul(sd,-k)),add(p,mul(o,-th*.4*k))])
        s.loft(rings,wrap(box,4,len(pts)-1),(1,0))
    def verts(s,T,L):
        """Smooth normals up to the crease angle, baked light, transformed by T."""
        near={}
        F=[([T(p) for p in f[0]],f[1]) for f in s.f]; N=[];A=[]
        for p,_ in F:
            n=cross(sub(p[1],p[0]),sub(p[2],p[0])); A.append(hypot(*n)); N.append(unit(n))
        for i,(p,_) in enumerate(F):
            for q in p: near.setdefault(tuple(round(x,4) for x in q),[]).append(i)
        c=cos(radians(s.smooth)); P=[];NN=[];U=[];C=[]
        for i,(p,uv) in enumerate(F):
            for q,t in zip(p,uv):
                n=(0,0,0)
                for j in near[tuple(round(x,4) for x in q)]:
                    if dot(N[i],N[j])>c: n=add(n,mul(N[j],A[j]))
                n=unit(n); P.append(q);NN.append(n);U.append(t);C.append(L(q,n,s.ao(q)))
        return P,NN,U,C
def wrap(box,n,m):
    x0,y0,x1,y1=box
    def f(i,j):
        a,b=x0+(x1-x0)*j/n,x0+(x1-x0)*(j+1)/n; v0,v1=y1+(y0-y1)*(1-i/m),y1+(y0-y1)*(1-(i+1)/m)
        return [(a,v0),(b,v0),(b,v1),(a,v1)]
    return f
def light(q,n,ao=1):
    k=max(0,dot(n,unit((.45,.75,.55)))); k=(.30+.70*k)*ao
    lo,hi=(.40,.33,.46),(1,.97,.93)
    return tuple(max(0,min(1,a+(b-a)*k)) for a,b in zip(lo,hi))+(1,)

# ---------------------------------------------------------------- glTF in and out
raw=STOCK.read_bytes(); jl=struct.unpack('<I',raw[12:16])[0]; G=json.loads(raw[20:20+jl]); B=raw[28+jl:]
def acc(i):
    a=G['accessors'][i]; v=G['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0)
    k={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; t={5126:'f',5123:'H',5125:'I'}[a['componentType']]
    z=struct.unpack_from('<%d%s'%(k*a['count'],t),B,o); return [z[j:j+k] if k>1 else z[j] for j in range(0,len(z),k)]
v=G['bufferViews'][G['images'][0]['bufferView']]
atlas=Image.open(io.BytesIO(B[v['byteOffset']:v['byteOffset']+v['byteLength']])).convert('RGBA')
def front(c,accent,seam):
    for y in range(104,128):
        for x in range(76,127):
            atlas.putpixel((x,y),mix(mix(c,(255,235,200),.14),mix(c,(50,14,40),.20),(y-104)/23)+(255,))
        for x,k in((99,seam),(100,accent),(101,mix(accent,(255,255,255),.35) if y%2 else accent),(102,seam)): atlas.putpixel((x,y),k+(255,))
    for q in():
        for i in range(9): atlas.putpixel((101+q*(9+i),119-i//4),seam+(255,)); atlas.putpixel((101+q*(9+i),120-i//4),mix(c,(255,235,200),.2)+(255,))
front(rgb('d8683c'),rgb('ffbf79'),rgb('9c4430'))
for i,c in((1,'d8683c'),(2,'ec8a4c')):
    for y in range(16):
        for x in range(16): atlas.putpixel((i*16+x,72+y),mix(mix(rgb(c),(255,235,200),.14),mix(rgb(c),(50,14,40),.20),y/15)+(255,))
class Out:
    def __init__(s): s.b=b'';s.v=[];s.a=[];s.m=[];s.n=[];s.mat=[];s.img=[]
    def view(s,d):
        s.b+=b'\0'*(-len(s.b)%4); s.v.append(dict(buffer=0,byteOffset=len(s.b),byteLength=len(d))); s.b+=d; return len(s.v)-1
    def arr(s,rows,kind):
        k=len(rows[0]); d=struct.pack('<%df'%(k*len(rows)),*[x for r in rows for x in r])
        a=dict(bufferView=s.view(d),componentType=5126,count=len(rows),type=kind)
        if kind=='VEC3': a.update(min=[min(r[i] for r in rows) for i in range(3)],max=[max(r[i] for r in rows) for i in range(3)])
        s.a.append(a); return len(s.a)-1
    def material(s,name,im):
        f=io.BytesIO(); im.save(f,'PNG'); s.img.append(dict(mimeType='image/png',name=name,bufferView=s.view(f.getvalue())))
        s.mat.append(dict(name=name,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=1,baseColorTexture=dict(index=len(s.img)-1)))); return len(s.mat)-1
    def node(s,name,geo,mat,pivot,T=lambda p:p):
        P,N,U,C=geo.verts(T,light)
        if OPT=='J': # ink: a black copy, pushed outward and turned inside out
            sm={}
            for p,n in zip(P,N): k=tuple(round(x,4) for x in p); sm[k]=add(sm.get(k,(0,0,0)),n)
            Q=[add(p,mul(unit(sm[tuple(round(x,4) for x in p)]),.0085)) for p in P]
            for i in range(0,len(Q),3):
                if any(hypot(*sm[tuple(round(x,4) for x in P[i+j])])<.5 for j in range(3)): continue # two-sided cloth has no outside
                for j in (0,2,1): P.append(Q[i+j]);N.append(mul(N[i+j],-1));U.append(U[i+j]);C.append((0,0,0,1))
        ix=list(range(len(P))); s.a.append(dict(bufferView=s.view(struct.pack('<%dH'%len(ix),*ix)),componentType=5123,count=len(ix),type='SCALAR')); idx=len(s.a)-1
        s.m.append(dict(name=name,primitives=[dict(material=mat,indices=idx,attributes=dict(POSITION=s.arr([sub(p,pivot) for p in P],'VEC3'),NORMAL=s.arr(N,'VEC3'),TEXCOORD_0=s.arr(U,'VEC2'),COLOR_0=s.arr(C,'VEC4')))]))
        s.n.append(dict(name=name,mesh=len(s.m)-1,translation=list(pivot))); return len(P)//3
    def save(s,path):
        d=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(s.n))))],nodes=s.n,meshes=s.m,accessors=s.a,bufferViews=s.v,materials=s.mat,images=s.img,samplers=[dict(magFilter=9728,minFilter=9728)],textures=[dict(source=i,sampler=0) for i in range(len(s.img))],buffers=[dict(byteLength=len(s.b))])
        t=json.dumps(d).encode(); t+=b' '*(-len(t)%4); b=s.b+b'\0'*(-len(s.b)%4)
        path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(t)+len(b))+struct.pack('<I4s',len(t),b'JSON')+t+struct.pack('<I4s',len(b),b'BIN\0')+b)

# ---------------------------------------------------------------- options
O={'A':dict(S=1.24,lift=.02,neck=.062,name='Arcade hero'),
   'B':dict(S=1.20,lift=.0,neck=.075,name='Mascot toon'),
   'C':dict(S=1.03,lift=.02,neck=.072,name='Street racer'),
   'D':dict(S=1.24,lift=.02,neck=.062,name='Arcade hero, big smile'),
   'E':dict(S=1.50,lift=-.01,neck=.060,name='Super-deformed'),
   'F':dict(S=1.14,lift=.02,neck=.068,name='Flat polygon'),
   'G':dict(S=1.16,lift=.035,neck=.052,name='Cool cartoon'),
   'H':dict(S=1.24,lift=.01,neck=.070,name='Toy figure'),
   'I':dict(S=1.22,lift=.0,neck=.062,name='Clay puppet'),
   'J':dict(S=1.24,lift=.02,neck=.062,name='Comic ink'),
   'K':dict(S=1.18,lift=.02,neck=.066,name='Goggle crew')}[OPT]
BOD=dict(A='A',B='B',C='C',D='A',E='E',F='C',G='G',H='E',I='E',J='A',K='C')[OPT]; FLAT=OPT=='F'
PIV=(0,.36,.06); S=O['S']
def head(p): return (p[0]*S,1.35+PIV[1]+O['lift']+(p[1]-PIV[1])*S,PIV[2]+(p[2]-PIV[2])*S)
exec((HERE/'faces.py').read_text(encoding='utf8'))
exec((HERE/'body.py').read_text(encoding='utf8'))
