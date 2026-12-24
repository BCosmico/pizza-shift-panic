import sys,glob,json,random
from PIL import Image,ImageEnhance,ImageOps,ImageFilter,ImageChops
S=sys.argv[1];pick=json.loads(sys.argv[2]) if len(sys.argv)>2 else {}
default=sys.argv[3] if len(sys.argv)>3 else 'zit'
A=S+'/p3/src/assets/';O=S+'/p3orig/';import os
CROP3={'windows':(25,15,1005,372),'shop':(50,40,975,362),'wall':(0,130,265,395)}
CROP={'shop':(34,30,482,390),'wall':(145,10,495,360),'asphalt':(0,150,165,315),'bolt':(6,6,506,506),'disc':(6,6,506,506),'sign':(4,4,508,508)}
def src(n):
    i=Image.open(sorted(glob.glob(f'{S}/comfy/{pick.get(n,default)}/{n}_*.png'))[-1]).convert('RGB');return (lambda C:i.crop(C[n]) if n in C else i)(CROP3 if pick.get(n,default)=='klein3' else CROP)
def q(i,n=16):  # 15-bit colour and a 16-entry palette, as in a PS1 4-bit texture
    return i.convert('RGB').point(lambda v:v>>3<<3).quantize(n,method=Image.MEDIANCUT,dither=Image.FLOYDSTEINBERG).convert('RGB')
def small(i,s,sharp=1.5,con=1.12):return ImageEnhance.Contrast(ImageEnhance.Sharpness(i.resize(s,Image.LANCZOS)).enhance(sharp)).enhance(con)
def seam(i):
    w,h=i.size;off=ImageChops.offset(i,w//2,h//2);m=Image.new('L',(w,h));m.putdata([int(255*min(1,min(x,w-1-x,y,h-1-y)/(w*.12))) for y in range(h) for x in range(w)]);return Image.composite(i,off,m)
def tint(i,mean,sat,con):  # multiplied by the district paint in game, so keep it light and nearly neutral
    g=ImageEnhance.Contrast(ImageEnhance.Color(ImageOps.autocontrast(i,cutoff=1)).enhance(sat)).enhance(con);d=list(g.convert('L').getdata());return ImageEnhance.Brightness(g).enhance(mean*len(d)/sum(d))
def cut(i,th=26):
    m=i.convert('L').point(lambda v:255 if v>th else 0).filter(ImageFilter.MedianFilter(9));o=i.convert('RGBA');o.putalpha(m);return o.crop(m.getbbox())
def fit(z,w,h,n=16):
    k=min(w/z.width,h/z.height);s=(max(1,round(z.width*k)),max(1,round(z.height*k)));r=z.resize(s,Image.LANCZOS);a=r.getchannel('A').point(lambda v:255 if v>120 else 0)
    c=q(small(r.convert('RGB'),s),n).convert('RGBA');c.putalpha(a);o=Image.new('RGBA',(w,h));o.paste(c,((w-s[0])//2,(h-s[1])//2),c);return o
for n in('windows','shop','bolt','disc'):q(small(src(n),(64,64))).save(A+n+'.png')
q(small(src('sign'),(64,64))).save(A+'slice.png')
q(tint(small(seam(src('wall')),(64,64)),205,.55,.8)).save(A+'stucco.png')
q(tint(small(seam(src('trainbrick')),(64,64)),205,.6,.95)).save(A+'train-brick.png')
q(tint(small(seam(src('asphalt')),(64,64)),222,.3,.3)).save(A+'asphalt.png')
z=cut(src('pizza'));fit(z,48,48).save(A+'slice-trail-slice.png')
r=Image.open(O+'road-panels.png').convert('RGB');bg=r.crop((256+24,128,256+28,240)).resize((80,112),0);r.paste(bg,(256+24,136));pz=fit(z,80,96);r.paste(pz,(256+24,140),pz);r.save(A+'road-panels.png')
e=Image.open(O+'effects.png').convert('RGBA')
def put(c,col,row):e.paste(c,(col*32,row*32))
put(fit(z,32,32),5,2)
B=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]
def dither(rgb,al):  # 1-bit alpha: transparency is faked by a 4x4 ordered pattern
    o=rgb.convert('RGBA');a=al.load();o.putalpha(Image.new('L',al.size));p=o.load()
    for y in range(al.height):
        for x in range(al.width):
            c=p[x,y];p[x,y]=(*c[:3],255 if a[x,y]/255>(B[y%4][x%4]+.5)/16 else 0)
    return o
f=src('fire');f=f.crop(f.convert('L').point(lambda v:255 if v>40 else 0).getbbox())
for k in range(6):
    s=(20+[0,3,1,4,2,3][k],25+[0,4,7,2,5,6][k]);g=(ImageOps.mirror(f) if k%2 else f).resize(s,Image.LANCZOS);g=ImageEnhance.Color(ImageEnhance.Brightness(g).enhance(1.05)).enhance(1.25)
    al=g.convert('L').point(lambda v:0 if v<22 else min(255,int((v-10)*2.6)));t=dither(q(g),al);c=Image.new('RGBA',(32,32));c.paste(t,((32-s[0])//2,32-s[1]),t);put(c,k,0)
sm=src('smoke');sm=sm.crop(sm.convert('L').point(lambda v:255 if v>30 else 0).getbbox())
def puff(size,tone,op,rot):  # solid lit lobes; only the thin parts and the outline break into the dither pattern
    s=(size,size);g=sm.rotate(rot,Image.BICUBIC).resize(s,Image.LANCZOS);l=ImageOps.autocontrast(g.convert('L'))
    body=l.point(lambda v:0 if v<20 else 255).filter(ImageFilter.GaussianBlur(size/16));bl=l.filter(ImageFilter.GaussianBlur(size/20))
    al=Image.new('L',s);al.putdata([int(max(0,min(255,b*(op*2.1-.5*(1-v/255))))) for b,v in zip(body.getdata(),bl.getdata())])
    t=dither(q(ImageOps.colorize(l,*tone),8),al);c=Image.new('RGBA',(32,32));c.paste(t,((32-size)//2,(32-size)//2),t);return c
for k,(z0,op) in enumerate([(12,1),(17,.92),(22,.78),(26,.6),(29,.42),(31,.26)]):put(puff(z0,((62,54,72),(148,140,154),(236,230,228)),op,k*37),k,1)
for (c,r_),z0,op,k in(((6,1),20,.85,1),((7,1),26,.6,2),((0,2),31,.36,3)):put(puff(z0,((104,72,44),(182,142,96),(240,212,164)),op,k*50),c,r_)
e.save(A+'effects.png')

# Clean version: whole brick rows so the tile repeats without a seam, and three windows joined into one unit.
g=lambda n:Image.open(f'{S}/comfy/klein4/{n}_00001_.png').convert('RGB')
u=512/300
def bricks(n,bottom,mean,sat):
    i=tint(small(g(n).crop((0,int(2*u),512,int(bottom*u))),(64,64),1.4,1),mean,sat,1)
    return q(i.point(lambda v:v if v>190 else int(138+v*52/190)))  # soft joints, never black
bricks('wall',256,212,.45).save(A+'stucco.png')
bricks('trainbrick',264,212,.9).save(A+'train-brick.png')
w=g('windows');k=1024/300;o=Image.new('RGB',(3*297,400))
for i,x in enumerate((8,107,207)):o.paste(w.crop((int(x*k),14,int(x*k)+297,414)),(i*297,0))
o=o.crop((0,0,891,372));f=o.crop((0,296,891,372));f=ImageEnhance.Brightness(ImageEnhance.Color(f).enhance(1.7)).enhance(1.5);o.paste(f,(0,296))
q(small(o,(64,64)),64).save(A+'windows.png')
q(small(g('shop').crop((int(10*k),int(9*k),int(293*k),int(112*k))),(64,64)),32).save(A+'shop.png')
q(tint(small(seam(src('asphalt')),(64,64)),226,.3,.2)).save(A+'asphalt.png')
