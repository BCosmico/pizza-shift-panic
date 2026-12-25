"""Trial scooter patterns, pizza boxes and turbo flames: a 256 px scooter texture painted from 3D position, extra box
shapes, and recolored flame cells."""
import io,json,math,struct,sys,random,colorsys
from PIL import Image,ImageDraw
G,E,out=sys.argv[1:]
raw=open(G,'rb').read();n=struct.unpack('<I',raw[12:16])[0];J=json.loads(raw[20:20+n]);D=raw[28+n:]
st=J['bufferViews'][J['images'][0]['bufferView']];stock=Image.open(io.BytesIO(D[st['byteOffset']:][:st['byteLength']])).convert('RGB')
def rgb(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def rd(i):
    a=J['accessors'][i];v=J['bufferViews'][a['bufferView']];c={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']];f='f' if a['componentType']==5126 else 'H'
    return list(struct.iter_unpack('<'+f*c,D[v['byteOffset']:][:a['count']*c*(4 if f=='f' else 2)]))
A=J['meshes'][2]['primitives'][0];P,N,U=(rd(A['attributes'][k]) for k in ('POSITION','NORMAL','TEXCOORD_0'));I=[x[0] for x in rd(A['indices'])]
PAINT={(0x98,0x2e,0x37):1,(0xed,0x60,0x53):0,(0xcc,0x40,0x3e):0}
Z0,Y0=-1.25,.2
# Regions in a 256 square; the lower half repeats them darker, for the vents and shaded panels.
def uv(p,axis,dark):
    x,y,z=p; oy=128 if dark else 0
    a,b={0:((z-Z0)/2.56*128,(1.48-y)/1.28*64),1:(192+(x+.64)/1.28*64,(z-Z0)/2.56*128),2:(128+(x+.64)/1.28*64,(1.48-y)/1.28*64)}[axis]
    return (a/256,(b+oy)/256)
def where(px,py):
    if px<128 and py<64: return 0,(.5,1.48-py/64*1.28,Z0+px/128*2.56)
    if px>=192: return 1,((px-192)/64*1.28-.64,1.4,Z0+py/128*2.56)
    if px<192 and py<64: return 2,((px-128)/64*1.28-.64,1.48-py/64*1.28,1.)
def build(pat,box=None):
    im=Image.new('RGB',(256,256),(128,128,128)); d=ImageDraw.Draw(im)
    for py in range(128):
        for px in range(256):
            w=where(px,py)
            if w and pat:
                c=pat(w[0],*w[1],px,py); c=rgb(c) if isinstance(c,str) else c
                im.putpixel((px,py),c); im.putpixel((px,py+128),tuple(round(v*.62) for v in c))
    im.paste(stock,(0,64)); p,nn,u=[],[],[]
    for t in range(0,len(I),3):
        q=I[t:t+3];c=[sum(U[k][a] for k in q)/3 for a in (0,1)];col=stock.getpixel((int(c[0]*64),int(c[1]*64)))
        for k in q:
            p.append(P[k]);nn.append(N[k]);ax=max(range(3),key=lambda i:abs(N[q[0]][i]))
            if pat and col in PAINT: u.append(uv(P[k],ax,PAINT[col]))
            else: u.append((U[k][0]/4,(U[k][1]*64+64)/256))
    if box:
        art_top,art_side,extra=box; im.paste(art_top,(0,192)); im.paste(art_side,(64,192)); 
        def quad(pts,nrm,r):
            x0,y0,x1,y1=r; T=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
            for t in ((0,1,2),(0,2,3)):
                e=[[pts[t[k]][i]-pts[t[0]][i] for i in range(3)] for k in (1,2)];cr=[e[0][1]*e[1][2]-e[0][2]*e[1][1],e[0][2]*e[1][0]-e[0][0]*e[1][2],e[0][0]*e[1][1]-e[0][1]*e[1][0]]
                t=t if sum(a*b for a,b in zip(cr,nrm))>0 else (t[0],t[2],t[1])
                for k in t: p.append(pts[k]);nn.append(nrm);u.append((T[k][0]/256,T[k][1]/256))
        def cube(x0,x1,y0,y1,z0,z1,rt,rs):
            quad([(x0,y1,z1),(x1,y1,z1),(x1,y1,z0),(x0,y1,z0)],(0,1,0),rt)
            quad([(x0,y1,z0),(x1,y1,z0),(x1,y0,z0),(x0,y0,z0)],(0,0,-1),rs); quad([(x1,y1,z1),(x0,y1,z1),(x0,y0,z1),(x1,y0,z1)],(0,0,1),rs)
            quad([(x0,y1,z1),(x0,y1,z0),(x0,y0,z0),(x0,y0,z1)],(-1,0,0),rs); quad([(x1,y1,z0),(x1,y1,z1),(x1,y0,z1),(x1,y0,z0)],(1,0,0),rs)
        cube(-.36,.36,.93,1.18,-1.165,-.655,(0,192,64,240),(64,192,128,216))
        for i,(b,c) in enumerate(extra):
            d.rectangle((i*8,244,i*8+7,251),fill=rgb(c)); r=(i*8+2,246,i*8+6,250); cube(*b,r,r)
    j=json.loads(json.dumps(J));f=io.BytesIO();im.save(f,'PNG')
    new={A['attributes']['POSITION']:(p,'fff'),A['attributes']['NORMAL']:(nn,'fff'),A['attributes']['TEXCOORD_0']:(u,'ff'),A['indices']:([(i,) for i in range(len(p))],'H')}
    rep={}
    # The wheels share the texture, so their coordinates move with the stock tile.
    for m in j['meshes'][:2]:
        k=m['primitives'][0]['attributes']['TEXCOORD_0']; rep[j['accessors'][k]['bufferView']]=b''.join(struct.pack('<ff',a/4,(b*64+64)/256) for a,b in rd(k))
    for k,(d_,ff) in new.items(): j['accessors'][k]['count']=len(d_); rep[j['accessors'][k]['bufferView']]=b''.join(struct.pack('<'+ff,*v) for v in d_)
    ac=j['accessors'][A['attributes']['POSITION']];ac['min']=[min(v[i] for v in p) for i in range(3)];ac['max']=[max(v[i] for v in p) for i in range(3)]
    rep[j['images'][0]['bufferView']]=f.getvalue();parts=[];at=0
    for i,v in enumerate(j['bufferViews']):
        q=rep.get(i) or D[v.get('byteOffset',0):][:v['byteLength']];v['byteOffset']=at;v['byteLength']=len(q);q+=b'\0'*(-len(q)%4);parts.append(q);at+=len(q)
    j['buffers'][0]['byteLength']=at;js=json.dumps(j).encode();js+=b' '*(-len(js)%4);bb=b''.join(parts)
    return struct.pack('<4sII',b'glTF',2,28+len(js)+len(bb))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(bb),b'BIN\0')+bb
rnd=random.Random(7); PTS=[(rnd.uniform(-.6,.6),rnd.uniform(.2,1.4),rnd.uniform(-1.2,1.2),rnd.uniform(.6,1.4)) for _ in range(150)]
def grid(a,b,c,r,seed):
    """Distance to the nearest spot on a jittered, staggered grid, in spot radii."""
    best=9
    j0=math.floor(b/c)
    for j in range(j0-1,j0+2):
        i0=math.floor(a/c-.5*(j%2))
        for i in range(i0-1,i0+3):
            h=random.Random(i*7919+j*104729+seed); u=(i+.5*(j%2)+.5+h.uniform(-.16,.16))*c; v=(j+.5+h.uniform(-.14,.14))*c; t=math.atan2(b-v,a-u)
            best=min(best,math.hypot(a-u,b-v)/(r*h.uniform(.8,1.2)*(1+.18*math.sin(2*t+i)+.12*math.sin(3*t+j))))
    return best
def along(ax,x,y,z): return (z,y) if ax==0 else (x,z) if ax==1 else (x,y)
def spots(ax,x,y,z,scale,seed=0,k=.13):
    a,b=along(ax,x,y,z); best=9
    for i,(p,q,r,s) in enumerate(PTS[seed:]):
        u,v=(r,q) if ax==0 else (p,r) if ax==1 else (p,q); best=min(best,math.hypot(a-u,(b-v)*1.1)/(k*s*scale)+.12*math.sin(7*math.atan2(b-v,a-u)+i))
    return best
def stripes(ax,x,y,z,*_):
    if ax==0: return '#ffffff' if .74<y<.84 or .87<y<.90 else '#1f5fd8'
    return '#ffffff' if abs(x)<.10 or .14<abs(x)<.17 else '#1f5fd8'
def flames(ax,x,y,z,*_):
    a=z if ax<2 else 1.; w=.5+.28*math.sin(y*17+(x*14 if ax else 0))+.12*math.sin(y*41); t=(1.05-a)/1.5
    if ax==2: t=(y-.3)/1.3; w=.5+.25*math.sin(x*22)
    return '#fff0a0' if t<w-.32 else '#ffc81e' if t<w-.16 else '#ff7a14' if t<w else '#c81e14' if t<w+.05 else '#201a28'
def cow(*a): return '#2a2430' if grid(*along(*a[:4]),.30,.115,3)<1 else '#fbf7ee'
def checker(ax,x,y,z,*_): a,b=along(ax,x,y,z); return '#f8f4ea' if (math.floor(a/.13)+math.floor(b/.13))%2 else '#e0302c'
def leopard(*a):
    s=grid(*along(*a[:4]),.15,.058,5); return '#c8741e' if s<.5 else '#3a1c14' if s<1 else '#ffc04a'
def candy(ax,x,y,z,*_): a,b=along(ax,x,y,z); return '#e0243a' if (a+b)%.30<.15 else '#fff6f2'
def melon(ax,x,y,z,*_):
    h=y if ax!=1 else 1.2
    if h<.52: a=along(ax,x,y,z)[0]; return '#1f7a34' if (a+.03*math.sin(y*40))%.2<.09 else '#58c04a'
    if h<.60: return '#f0f8d8'
    a,b=along(ax,x,y,z); u,v=a%.24-.12,(b%.22)-.11; return '#2a1a1e' if (u/.022)**2+(v/.042)**2<1 else '#ff4a5e'
def galaxy(ax,x,y,z,px,py):
    a,b=along(ax,x,y,z); v=math.sin(a*4+b*3)+math.sin(b*7-a*2)*.6
    if (px*73+py*151+px*py*7)%97==0: return '#ffffff'
    return '#ff5ac8' if v>1.15 else '#8a3ae0' if v>.5 else '#3a2aa0' if v>-.4 else '#181448'
def pepperoni(*a): s=grid(*along(*a[:4]),.27,.088,9); return '#d8301e' if s<.8 else '#8a1610' if s<1 else '#ffc83a' if (a[4]*7+a[5]*13)%11 else '#ffe48a'
def tiger(ax,x,y,z,*_):
    a,b=along(ax,x,y,z); w=math.sin(a*19+math.sin(b*8)*1.6); t=.55 if ax!=0 else .1+abs(y-.75)*-.2+.45; return '#20161c' if w>t+.1 else '#ff8a1e' if ax==1 or y>.45 else '#fff0d8'
def camo(ax,x,y,z,*_):
    a,b=along(ax,x,y,z); v=math.sin(a*8+math.sin(b*9))+math.sin(b*11+math.sin(a*7)*1.4); return '#ff4aa0' if v>.8 else '#ff9ad0' if v>-.1 else '#b83ae0' if v>-.9 else '#fff0fa'
def circuit(ax,x,y,z,px,py):
    gx,gy=px%16,py%16;on=(gy==4 and gx<11) or (gx==10 and 4<=gy<13) or (gy==12 and gx>=10); node=(gx-3)**2+(gy-12)**2<=4
    return '#b8ffe0' if node else '#22e8a0' if on else '#0c2a3a'
def solid(c): return lambda *a:c
SC=dict(s_stripes=stripes,s_flames=flames,s_cow=cow,s_checker=checker,s_leopard=leopard,s_candy=candy,s_melon=melon,s_galaxy=galaxy,s_pepperoni=pepperoni,s_tiger=tiger,s_camo=camo,s_circuit=circuit)
for k,f in SC.items(): open(f'{out}/{k}.glb','wb').write(build(f))
def art(fn_top,fn_side):
    t=Image.new('RGB',(64,48));s=Image.new('RGB',(64,24));fn_top(ImageDraw.Draw(t));fn_side(ImageDraw.Draw(s));return t,s
R=rgb
def bx_check():
    def f(w,h): return lambda d:[d.rectangle((x,y,x+7,y+7),fill=R('#f8f4ea' if (x//8+y//8)%2 else '#1c1a26')) for x in range(0,w,8) for y in range(0,h,8)]
    return (*art(f(64,48),f(64,24)),[])
def bx_melon():
    def t(d):
        d.rectangle((0,0,63,47),fill=R('#1f8a3a'));d.rectangle((4,4,59,43),fill=R('#f0f8d8'));d.rectangle((7,7,56,40),fill=R('#ff4a5e'))
        for x,y in ((15,14),(30,12),(46,15),(22,24),(38,25),(14,33),(30,35),(48,33)):d.ellipse((x-1,y-2,x+1,y+2),fill=R('#2a1a1e'))
    def s(d):
        d.rectangle((0,0,63,23),fill=R('#58c04a'))
        for x in range(2,64,10):d.line([(x,0),(x+3,6),(x,12),(x+3,18),(x,23)],fill=R('#1f7a34'),width=4)
    return (*art(t,s),[])
def bx_gift():
    def t(d):
        d.rectangle((0,0,63,47),fill=R('#d8243a'))
        for x in range(4,64,10):
            for y in range(4,48,10):d.rectangle((x,y,x+1,y+1),fill=(255,255,255))
        d.rectangle((28,0,35,47),fill=R('#ffd23a'));d.rectangle((0,20,63,27),fill=R('#ffd23a'))
    def s(d): d.rectangle((0,0,63,23),fill=R('#d8243a'));d.rectangle((28,0,35,23),fill=R('#ffd23a'))
    return (*art(t,s),[((-.17,-.03,1.18,1.29,-.97,-.85),'#ffd23a'),((.03,.17,1.18,1.29,-.97,-.85),'#ffd23a'),((-.04,.04,1.18,1.25,-.95,-.87),'#e89a18')])
def bx_gold():
    def t(d): d.rectangle((0,0,63,47),fill=R('#ffc62e'));d.rectangle((3,3,60,44),outline=R('#fff3a0'),width=2);d.polygon([(8,44),(26,3),(36,3),(18,44)],fill=R('#fff3a0'));d.rectangle((3,44,60,47),fill=R('#c8821a'))
    def s(d): d.rectangle((0,0,63,23),fill=R('#f0a81e'));d.rectangle((0,0,63,2),fill=R('#fff3a0'));d.rectangle((0,20,63,23),fill=R('#b87014'));d.rectangle((24,7,39,16),fill=R('#ffdf60'),outline=R('#b87014'))
    return (*art(t,s),[])
def bx_cheese():
    def h(d,ps):
        for x,y,r in ps:d.ellipse((x-r,y-r,x+r,y+r),fill=R('#d8921a'));d.ellipse((x-r+1,y-r+2,x+r,y+r),fill=R('#f0ae28'))
    def t(d): d.rectangle((0,0,63,47),fill=R('#ffd84a'));h(d,((12,12,6),(34,20,8),(54,10,5),(18,36,7),(50,36,7)))
    def s(d): d.rectangle((0,0,63,23),fill=R('#ffce38'));h(d,((10,10,5),(30,15,6),(50,9,5)))
    return (*art(t,s),[])
def bx_chest():
    def t(d):
        d.rectangle((0,0,63,47),fill=R('#8a4e24'))
        for y in range(0,48,8):d.line((0,y,63,y),fill=R('#5a2e14'))
        for x in (6,52):d.rectangle((x,0,x+5,47),fill=R('#ffc62e'))
    def s(d): d.rectangle((0,0,63,23),fill=R('#7a4420'));d.rectangle((0,8,63,11),fill=R('#ffc62e'));[d.rectangle((x,0,x+5,23),fill=R('#ffc62e')) for x in (6,52)];d.rectangle((27,5,36,16),fill=R('#ffe27a'),outline=R('#5a2e14'));d.rectangle((31,9,32,13),fill=R('#2a1408'))
    return (*art(t,s),[((-.31,.31,1.18,1.25,-1.10,-.72),'#9a5a2c')])
def bx_boom():
    def t(d): d.rectangle((0,0,63,47),fill=R('#2c2a3c'));[d.rectangle((10+i*8,18,14+i*8,28),fill=R(c)) for i,c in enumerate(('#ff4a6a','#ffd23a','#46e080','#46c8f0','#c86aff','#ffffff'))]
    def s(d):
        d.rectangle((0,0,63,23),fill=R('#c0c8d8'))
        for x in (3,42):d.ellipse((x,2,x+18,21),fill=R('#1c1a26'));d.ellipse((x+4,6,x+14,17),fill=R('#5a5870'));d.ellipse((x+7,9,x+11,14),fill=R('#ff4a6a'))
        d.rectangle((24,4,39,11),fill=R('#17324a'));[d.rectangle((26+i*3,10-h,27+i*3,10),fill=R('#46e080')) for i,h in enumerate((3,5,2,4))]
    return (*art(t,s),[((-.30,-.26,1.18,1.32,-.93,-.89),'#c0c8d8'),((.26,.30,1.18,1.32,-.93,-.89),'#c0c8d8'),((-.30,.30,1.32,1.36,-.93,-.89),'#c0c8d8')])
def bx_bug():
    def t(d): d.rectangle((0,0,63,47),fill=R('#e8281e'));d.rectangle((30,0,33,47),fill=R('#1c1620'));d.rectangle((0,0,63,7),fill=R('#1c1620'));[d.ellipse((x-5,y-5,x+5,y+5),fill=R('#1c1620')) for x,y in ((14,18),(49,18),(20,35),(43,35),(6,42),(57,42))]
    def s(d): d.rectangle((0,0,63,23),fill=R('#e8281e'));d.rectangle((0,17,63,23),fill=R('#1c1620'));[d.ellipse((x-4,4,x+4,12),fill=R('#1c1620')) for x in (12,32,52)]
    return (*art(t,s),[])
def bx_dice():
    def dots(d,ps):[d.ellipse((x-4,y-4,x+4,y+4),fill=R('#1c1a26')) for x,y in ps]
    def t(d): d.rectangle((0,0,63,47),fill=R('#fffaf0'));dots(d,((13,10),(50,10),(32,24),(13,38),(50,38)))
    def s(d): d.rectangle((0,0,63,23),fill=R('#f0e8d8'));dots(d,((12,12),(32,12),(52,12)))
    return (*art(t,s),[])
BX=dict(b_check=bx_check,b_melon=bx_melon,b_gift=bx_gift,b_gold=bx_gold,b_cheese=bx_cheese,b_chest=bx_chest,b_boom=bx_boom,b_bug=bx_bug,b_dice=bx_dice)
for k,f in BX.items(): open(f'{out}/{k}.glb','wb').write(build(None,f()))
FL=dict(f_red='#4a0410 #b00c20 #ff2a3a #ff8a80 #ffe8e0',f_lime='#0c3a10 #1c8a1e #54e028 #c0ff50 #fbffd8',f_pink='#5a0a48 #c81e88 #ff5ab8 #ffa8dc #fff0fa',f_grape='#2a0a5a #6a1ec0 #a850ff #dca0ff #fbf0ff',f_gold='#6a3a08 #c8860e #ffc81e #ffee70 #ffffe8',f_ghost='#6a7088 #a8b0c4 #dce4ee #f6faff #ffffff',f_melon='#0c5a24 #28b048 #ff4a6a #ff9aa8 #fff0f0',f_sunset='#3a1470 #a82a90 #ff5a4a #ffb03a #fff0a0',f_shadow='#0c0814 #281a40 #4a2a78 #e03aff #ffd0ff',f_mint='#0a4a40 #169a80 #3ae8b8 #a8ffe0 #f4fffb')
src=Image.open(E).convert('RGBA'); src.save(out+'/f_orange.png')
def ramp(cs,t): t*=len(cs)-1;i=min(int(t),len(cs)-2);return tuple(round(a+(b-a)*(t-i)) for a,b in zip(cs[i],cs[i+1]))
def lum(c): return min(1,max(0,(c[1]*.75+c[2]*.25+c[0]*.12-10)/245))
for k in [*FL,'f_rainbow']:
    im=src.copy()
    for y in range(32):
        for x in range(192):
            c=im.getpixel((x,y))
            if not c[3]: continue
            t=lum(c)
            if k=='f_rainbow': h=(y/32*.95+x//32*.16)%1; q=colorsys.hsv_to_rgb(h,1-.55*t**2,.75+.25*t); q=tuple(round(v*255) for v in q)
            else: q=ramp([rgb(h) for h in FL[k].split()],t)
            im.putpixel((x,y),(*q,c[3]))
    im.save(f'{out}/{k}.png')
print('ok')
