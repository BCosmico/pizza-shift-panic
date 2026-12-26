AT=lambda x0,y0,x1,y1:((x0+.5)/128,(y0+.5)/128,(x1-.5)/128,(y1-.5)/128)
NAMES="rust clay orange sand ink denim fade cuff sole boot skin cheek".split()
T_={n:AT(i%8*16,72+i//8*16,i%8*16+16,88+i//8*16) for i,n in enumerate(NAMES)}
def ell(y,z,w,d,n=8): return [(w*sin(tau*(j-.5)/n),y,z-d*cos(tau*(j-.5)/n)) for j in range(n)]
BODY={'A':[(.99,-.10,.20,.165),(1.09,-.085,.205,.165),(1.30,-.03,.245,.185),(1.47,.01,.290,.195),(1.575,.025,.255,.165),(1.655,.035,.13,.115)],
      'B':[(.99,-.10,.185,.16),(1.09,-.085,.195,.165),(1.30,-.03,.275,.20),(1.48,.01,.355,.225),(1.60,.025,.30,.18),(1.66,.035,.15,.125)],
      'C':[(.99,-.10,.215,.165),(1.09,-.085,.215,.165),(1.30,-.03,.265,.185),(1.48,.01,.315,.195),(1.585,.025,.265,.160),(1.665,.035,.125,.110)],
      'E':[(.99,-.10,.205,.17),(1.09,-.085,.215,.175),(1.28,-.04,.235,.185),(1.43,.0,.250,.18),(1.53,.02,.215,.15),(1.60,.035,.12,.11)],
      'G':[(.99,-.10,.175,.145),(1.09,-.085,.17,.145),(1.30,-.03,.215,.16),(1.49,.01,.275,.175),(1.59,.025,.235,.150),(1.665,.035,.115,.105)]}[BOD]
def interp(y,a): # texture row at a height
    for (y0,v0),(y1,v1) in zip(a,a[1:]):
        if y<=y1: return v0+(v1-v0)*(max(y,y0)-y0)/(y1-y0)
    return a[-1][1]
def body():
    g=Geo(60); rings=[ell(*r) for r in BODY]
    fr=[(.99,127),(1.09,124.5),(1.54,109),(1.665,104.6)]; bk=[(.99,63),(1.09,55),(1.54,18),(1.665,2)]
    def uv(i,j):
        t=fr if j in(3,4,5) else bk if j in(7,0,1) else None
        v0,v1=[interp(BODY[k][0],t or bk) for k in(i,i+1)]
        if t is fr: x=77+(j-3)*16; a,b=x,x+16
        elif t: x=1+(j+1)%8*20; a,b=x,x+20
        else: a,b,v0,v1=17,31,87-15*i/5,87-15*(i+1)/5
        return [(a/128,v0/128),(b/128,v0/128),(b/128,v1/128),(a/128,v1/128)]
    g.loft(rings,uv,(1,0),skip=lambda i,j:j==4)
    # the zip column is split at the centre line, so the zip runs straight
    for i in range(len(rings)-1):
        a,b=rings[i],rings[i+1]; u=uv(i,4); ma,mb=lerp(a[4],a[5],.5),lerp(b[4],b[5],.5); ua,ub=lerp(u[0],u[1],.5),lerp(u[3],u[2],.5); m=mean(a+b)
        g.quad([a[4],ma,mb,b[4]],[u[0],ua,ub,u[3]],m); g.quad([ma,a[5],b[5],mb],[ua,u[1],u[2],ub],m)
    # hem
    r0=BODY[0]; g.loft([ell(r0[0]-.012,r0[1],r0[2]*1.05,r0[3]*1.05),ell(r0[0]+.055,r0[1]+.005,r0[2]*1.08,r0[3]*1.08)],wrap(T_['rust'],1,1).__call__ if 0 else lambda i,j:wrap(T_['rust'],1,1)(0,0),(1,1))
    # standing collar, open at the throat, with folded points
    y,z,w,d=BODY[-1]; n=8
    lo=ell(y-.03,z,w*1.08,d*1.12); hi=ell(y+.062,z-.012,w*1.16,d*1.22)
    box=T_['orange']
    for j in range(n):
        if j in(4,): continue
        k=(j+1)%n; q=wrap(box,1,1)(0,0); m=(0,y,z)
        g.quad([lo[j],lo[k],hi[k],hi[j]],q,m); g.quad([lo[j],lo[k],hi[k],hi[j]],[(u,v+8/128*0) for u,v in q],add(mean([lo[j],lo[k],hi[k],hi[j]]),mul(sub(mean([lo[j],lo[k],hi[k],hi[j]]),m),1)))
    for s in(-1,1):
        a,b=hi[5 if s<0 else 4],lo[5 if s<0 else 4]
        g.both([a,(s*abs(b[0])*2.5,y-.035,z+d*.95),(s*.035,y-.115,z+d*1.42)],wrap(box,1,1)(0,0)[:3])
    # shirt in the open neck
    g.tri([(-w*.6,y+.012,z+d*.86),(w*.6,y+.012,z+d*.86),(0,y-.115,z+d*1.36)],[((48+8)/128,(72+2)/128)]*3 if 0 else [((112+8)/128,(72+3)/128)]*3,(0,y,0))
    g.ao=lambda p:.72 if p[1]<1.02 else 1
    return g
def neck():
    g=Geo(80); b=BODY[-1]; r=O['neck']; bot=head((0,.36,.06)); 
    n=8; rr=[[(r*k*sin(tau*(j-.5)/n),y,z-r*1.12*k*cos(tau*(j-.5)/n)) for j in range(n)] for y,z,k in((b[0]-.06,.045,1.25),(b[0]+.02,.05,1.02),(bot[1]+.05,.085,1.0))]
    g.loft(rr,lambda i,j:sw(SKIN)); g.ao=lambda p:.62 if p[1]>b[0]+.05 else .8
    return g
AR=dict(A=(.095,.088,.082),B=(.12,.095,.085),C=(.10,.088,.075),E=(.098,.094,.090),G=(.082,.074,.074))[BOD]; HANDS=dict(A=1.22,B=1.55,C=1.05,E=1.35,G=1.25)[BOD]
def arm(s):
    g=Geo(60); sx=BODY[3][2]; x0=sx-.035; r=AR
    p=[((s*(x0-.07),1.555,.02),r[0]*.66,r[0]*.8),((s*(x0+.018),1.520,.035),r[0],r[0]*1.10),((s*(.385),1.38,.13),r[1]*1.02,r[1]*1.05),((s*.402,1.295,.215),r[1],r[1]*1.02),((s*.392,1.312,.33),r[1]*.95,r[1]*.95),((s*.383,1.335,.445),r[2],r[2])]
    g.tube(p,7,T_['clay'],(1,0)); g.tube([((s*.384,1.332,.425),r[2]*1.12,r[2]*1.12),((s*.381,1.339,.478),r[2]*1.10,r[2]*1.10)],7,T_['sand'],(1,1))
    h=HANDS; c=(s*.38,1.342,.545)
    # a fist on the grip: a rounded block, a thumb and painted knuckles
    g.tube([((s*.38,1.34,.468),.045*h,.040*h),((s*.38,1.347,.505),.066*h,.050*h),((s*.38,1.350,.565),.068*h,.054*h),((s*.38,1.335,.600),.052*h,.040*h)],6,T_['cheek'],(0,1))
    g.tube([((s*(.38-.050*h),1.345,.500),.020*h,.020*h),((s*(.38-.066*h),1.336,.545),.022*h,.022*h),((s*(.38-.045*h),1.318,.585),.014*h,.014*h)],5,T_['cheek'],(1,1))
    return g
LG=dict(A=(.120,.098,.080),B=(.115,.095,.080),C=(.125,.098,.080),E=(.125,.105,.090),G=(.105,.088,.092))[BOD]; SH=dict(A=1.18,B=1.42,C=1.0,E=1.35,G=1.45)[BOD]
def leg(s):
    g=Geo(60); r=LG
    g.tube([((s*.13,1.04,-.15),r[0]*.95,r[0]),((s*.22,1.03,-.02),r[0]*1.08,r[0]*1.08),((s*.345,.965,.20),r[1]*1.08,r[1]*1.10),((s*.392,.90,.285),r[1]*1.05,r[1]*1.05),((s*.412,.78,.275),r[1]*.98,r[1]),((s*.428,.54,.215),r[2],r[2]*1.05)],7,T_['denim'],(1,0))
    g.tube([((s*.427,.575,.218),r[2]*1.10,r[2]*1.14),((s*.43,.50,.212),r[2]*1.12,r[2]*1.16)],7,T_['cuff'],(1,1))
    # sneaker: a sole slab, a rounded toe and a high ankle
    x=s*.43; k=SH; z0,z1=.225-.125*k,.225+.225*k; w=.078*(.75+.25*k)*1.12
    def sect(y,i,z0,z1): return [(x-w*.75*i,y,z0),(x+w*.75*i,y,z0),(x+w*i,y,z0+.09),(x+w*1.08*i,y,z1-.09),(x+w*.6*i,y,z1),(x-w*.6*i,y,z1),(x-w*1.08*i,y,z1-.09),(x-w*i,y,z0+.09)]
    g.loft([sect(.39,1.0,z0,z1),sect(.425,1.04,z0-.005,z1+.008)],wrap(T_['cuff'],8,1),(1,1))
    g.loft([sect(.425,.97,z0,z1-.005),sect(.425+.055*k,.92,z0+.005,z1-.03),sect(.49+.03*k,.70,z0+.015,.225+.075),sect(.56,.62,z0+.03,.225+.055)],wrap(T_['boot'],8,3),(0,1))
    return g
def old(name):
    n=[x for x in G['nodes'] if x['name']==name][0]; m=G['meshes'][n['mesh']]['primitives'][0]; t=n['translation']
    P=[add(p,t) for p in acc(m['attributes']['POSITION'])]; U=acc(m['attributes']['TEXCOORD_0']); I=acc(m['indices']); N=acc(m['attributes']['NORMAL'])
    g=Geo(50)
    for i in range(0,len(I),3):
        a=I[i:i+3]; p=[P[q] for q in a]; c=sub(mean(p),mul(mean([N[q] for q in a]),.05)); g.tri(p,[U[q] for q in a],c)
    return g
out=Out(); coat=out.material('Coat',atlas); tri={}
hs=lambda p:head(sub(p,(0,1.35,0)))
tri['Body']=out.node('Body',body(),coat,(0,1.35,0)); tri['Helmet']=out.node('Helmet',old('Helmet'),coat,(0,1.35,0),hs)
for s,n in((-1,'L'),(1,'R')):
    tri['Arm.'+n]=out.node('Arm.'+n,arm(s),coat,(s*.29,1.55,.02)); tri['Leg.'+n]=out.node('Leg.'+n,leg(s),coat,(s*.20,1.01,-.09))
for who in R:
    im=face_tex(who); im.save(HERE.parent/f'face-{OPT}-{who}.png'); m=out.material('Face '+who,im)
    g=build_head(who); nk=neck()
    # join the neck, given in world space, into the head node by undoing T
    inv=lambda p:(p[0]/S,PIV[1]+(p[1]-1.35-PIV[1]-O['lift'])/S,PIV[2]+(p[2]-PIV[2])/S)
    ha,na=g.ao,nk.ao; keys=set()
    for p,u,a,b in nk.f: g.f.append(([inv(q) for q in p],u,a,b)); keys.update(tuple(round(c,4) for c in inv(q)) for q in p)
    tw=lambda q:tuple(round(c,4) for c in inv(q)); g.ao=lambda q:(na(q) if tw(q) in keys else ha(inv(q)))
    a=out.node('Head.'+who,g,m,(0,1.35,0),head); b=out.node('Hair.'+who,build_hair(who),m,(0,1.35,0),head); u=build_hair(who,True)
    if u.f: out.node('Under.'+who,u,m,(0,1.35,0),head)
    tri[who]=(a,b)
out.save(HERE/'src/assets/courier.glb')
(HERE/'src/option.ts').write_text('export const OPTION: undefined | { s: number; piv: number[]; lift: number; riders: string[] } = '+json.dumps(dict(s=S,piv=PIV,lift=O['lift'],riders=list(R)))+';\n')
base=sum(v for v in tri.values() if isinstance(v,int)); print(OPT,'body+limbs+helmet',base,'| head,hair',{k:v for k,v in tri.items() if not isinstance(v,int)})
