"""Trial riders and hats: extra low-poly shapes added to the courier body, using the spare atlas strip y 64-72."""
import io,json,math,struct,sys
src=open(sys.argv[2]+'/skins.py',encoding='utf8').read().split('def pack(png)')[0]
exec(src)
n=struct.unpack('<I',raw[12:16])[0]; J=json.loads(raw[20:20+n]); D=raw[28+n:]
def rd(i):
    a=J['accessors'][i];v=J['bufferViews'][a['bufferView']];c={'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']];f='f' if a['componentType']==5126 else 'H'
    return list(struct.iter_unpack('<'+f*c,D[v['byteOffset']:][:a['count']*c*(4 if f=='f' else 2)]))
A=J['meshes'][2]['primitives'][0]; P,N,U=(rd(A['attributes'][k]) for k in ('POSITION','NORMAL','TEXCOORD_0')); I=[x[0] for x in rd(A['indices'])]
class Geo:
    def arc(s,rings,half,sides,cells,alt):
        """An open shell round the back of the head; rings are (y, rx, rz, z)."""
        pt=lambda r,k:[math.sin(math.radians(-half+2*half*k/sides))*r[1],r[0],r[3]-math.cos(math.radians(-half+2*half*k/sides))*r[2]]
        for i in range(len(rings)-1):
            for k in range(sides):
                a,b,c,e=pt(rings[i],k),pt(rings[i],k+1),pt(rings[i+1],k+1),pt(rings[i+1],k); q=cells[0] if k%3 else alt[0]
                m=(0,(rings[i][0]+rings[i+1][0])/2,rings[i][3]); s.tri([a,b,c],q,m); s.tri([a,c,e],q,m)
    def __init__(s): s.p=[];s.n=[];s.u=[]
    def tri(s,pts,cell,c):
        e=[[pts[k][i]-pts[0][i] for i in range(3)] for k in (1,2)]
        nn=[e[0][1]*e[1][2]-e[0][2]*e[1][1],e[0][2]*e[1][0]-e[0][0]*e[1][2],e[0][0]*e[1][1]-e[0][1]*e[1][0]]; l=math.hypot(*nn)
        if l<1e-9:return
        m=[sum(q[i] for q in pts)/3-c[i] for i in range(3)]
        if sum(a*b for a,b in zip(nn,m))<0: pts=[pts[0],pts[2],pts[1]]; nn=[-a for a in nn]
        for q in pts: s.p.append(tuple(q)); s.n.append(tuple(a/l for a in nn)); s.u.append(((cell*16+8)/128,68/128))
    def tube(s,rings,sides,cells):
        """rings: (centre, rx, rz) stacked along any path; the ring plane follows the path."""
        R=[]
        for i,(c,rx,rz) in enumerate(rings):
            a=rings[max(0,i-1)][0];b=rings[min(len(rings)-1,i+1)][0]; t=[y-x for x,y in zip(a,b)];l=math.hypot(*t) or 1;t=[x/l for x in t]
            sx=[1-t[0]*t[0],-t[0]*t[1],-t[0]*t[2]];l=math.hypot(*sx)
            sx=[x/l for x in sx] if l>.2 else [0,0,1]
            sz=[t[1]*sx[2]-t[2]*sx[1],t[2]*sx[0]-t[0]*sx[2],t[0]*sx[1]-t[1]*sx[0]]
            R.append([[c[k]+math.cos(q*math.tau/sides+.3)*rx*sx[k]+math.sin(q*math.tau/sides+.3)*rz*sz[k] for k in range(3)] for q in range(sides)])
        for i in range(len(R)-1):
            m=[(a+b)/2 for a,b in zip(rings[i][0],rings[i+1][0])]
            for q in range(sides):
                w=(q+1)%sides; cell=cells[(i if len(cells)<=len(R) else i)%len(cells)]
                s.tri([R[i][q],R[i][w],R[i+1][w]],cell,m); s.tri([R[i][q],R[i+1][w],R[i+1][q]],cell,m)
        mid=[sum(r[0][k] for r in rings)/len(rings) for k in range(3)]
        for i,k in ((0,0),(-1,-1)):
            for q in range(1,sides-1): s.tri([R[i][0],R[i][q],R[i][q+1]],cells[k],mid)
    def blob(s,c,r,cells,sides=6,sy=1):
        s.tube([((c[0],c[1]+r*sy*math.sin(a),c[2]),r*math.cos(a),r*math.cos(a)) for a in (-1.35,-.75,0,.75,1.35)],sides,cells)
    def up(s,rings,sides,cells): s.tube([((x,y,z),a,b) for x,y,z,a,b in rings],sides,cells)
def hair(g,a=0,b=1): g.up([(0,.40,.075,.155,.145),(0,.52,.08,.178,.17),(0,.62,.085,.18,.18),(0,.70,.08,.12,.12)],8,[a,b,b])
def glb(im,g,helmet=True,slim=False,wide=1):
    p,nn,u,ix=list(P),list(N),list(U),[]
    for t in range(0,len(I),3):
        q=I[t:t+3]; y=sum(P[k][1] for k in q)/3; x=sum(U[k][0] for k in q)/3*128
        if helmet or not(y>.4 and x>=64): ix+=q
    if slim:
        for k,(x,y,z) in enumerate(p):
            if y<.29: f=.80 if -.30<y<-.2 else .90 if y<.25 else .92; p[k]=(x*f,y,z*(.92 if y<0 else 1))
    if wide!=1: p=[(x*(wide if y<.2 else 1+(wide-1)*.6 if y<.29 else 1),y,z*(wide+.12 if y<.1 else 1)) for x,y,z in p]
    ix+=range(len(p),len(p)+len(g.p)); p+=g.p; nn+=g.n; u+=g.u
    j=json.loads(json.dumps(J)); b=io.BytesIO(); im.convert('RGB').save(b,'PNG')
    new={A['attributes']['POSITION']:(p,'fff'),A['attributes']['NORMAL']:(nn,'fff'),A['attributes']['TEXCOORD_0']:(u,'ff'),A['indices']:([(i,) for i in ix],'H')}
    rep={j['accessors'][k]['bufferView']:b''.join(struct.pack('<'+f,*v) for v in d) for k,(d,f) in new.items()}
    for k,(d,f) in new.items(): j['accessors'][k]['count']=len(d)
    ac=j['accessors'][A['attributes']['POSITION']]; ac['min']=[min(v[i] for v in p) for i in range(3)]; ac['max']=[max(v[i] for v in p) for i in range(3)]
    rep[j['images'][0]['bufferView']]=b.getvalue(); parts=[];at=0
    for i,v in enumerate(j['bufferViews']):
        q=rep.get(i) or D[v.get('byteOffset',0):][:v['byteLength']]; v['byteOffset']=at;v['byteLength']=len(q); q+=b'\0'*(-len(q)%4);parts.append(q);at+=len(q)
    j['buffers'][0]['byteLength']=at;js=json.dumps(j).encode();js+=b' '*(-len(js)%4);bb=b''.join(parts)
    return struct.pack('<4sII',b'glTF',2,28+len(js)+len(bb))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(bb),b'BIN\0')+bb, len(g.p)//3
def cells(im,cs):
    d=ImageDraw.Draw(im)
    for i,c in enumerate(cs): d.rectangle((i*16,64,i*16+15,71),fill=rgb(c))
def face(im,tone,lips=None,brow='#3a2018',lash=True):
    skin(im,tone); shaded(im,(32,104,76,128),tone,.12,.12); d=ImageDraw.Draw(im); k=rgb('#14121c')
    for y in range(105,118):
        for x in range(40,68):
            c=stock.getpixel((x,y))
            if min(c)>225 or max(c)<40: im.putpixel((x,y),c)
    for x in (41,58): d.rectangle((x,104,x+8,104),fill=rgb(brow))
    if lash:
        for e,o in ((40,-1),(67,1)):
            d.line([(e,108),(e+2*o,106)],fill=k); d.line([(e,111),(e+2*o,110)],fill=k)
        for x in (35,68): d.rectangle((x,117,x+4,118),fill=mix(rgb(tone),rgb('#ff5a70'),.4))
    d.rectangle((49,122,58,123),fill=rgb(lips) if lips else mix(rgb(tone),(60,10,10),.55))
def roxy():
    im,d=base('#18a09a','#ffe9c4','#ffe9c4','#ffe9c4','#ffe9c4','#3c4f86','#f4f0e6','#ff6f4d','#ff6f4d','#7a2036','#ff9070')
    d.rectangle((0,17,63,20),fill=rgb('#ff6f4d')); d.rectangle((0,22,63,24),fill=rgb('#ffc62e'))
    d.polygon(star(31,37,13),fill=rgb('#ffc62e'),outline=rgb('#8a4a10')); 
    for x in (74,94,114): d.rectangle((x-3,0,x+3,63),fill=rgb('#ffe9c4'))
    face(im,'#eab08c','#d83a48','#a03818'); cells(im,['#c8421c','#f06a28','#ff9a48','#18a09a'])
    g=Geo(); g.up([(0,.37,.05,.15,.14),(0,.46,.055,.19,.19)],8,[0])
    g.tube([((0,.44,-.13),.05,.05),((0,.45,-.20),.055,.055)],6,[3])
    g.tube([((0,.45,-.19),.05,.045),((0,.45,-.27),.085,.07),((.01,.36,-.35),.10,.08),((.03,.22,-.38),.095,.075),((.07,.08,-.38),.075,.06),((.12,-.03,-.35),.05,.04),((.18,-.09,-.32),.01,.01)],7,[1,2,1,2,1,2])
    for s in (-1,1): g.tube([((s*.165,.47,.17),.03,.045),((s*.175,.36,.18),.035,.045),((s*.15,.27,.16),.01,.01)],4,[1,0])
    return glb(im,g,True,True)
def luna():
    im,d=base('#7a56d8','#9d7cf0','#ffe27a','#4a2f9a','#ffe27a','#2c2550','#ffe27a','#ffffff','#3a2f80','#241c50','#5547b0')
    d.ellipse((17,17,45,45),fill=rgb('#ffe27a')); d.ellipse((25,14,49,38),fill=rgb('#7a56d8'))
    for x,y,r in ((40,24,5),(49,38,3),(12,24,3)): d.polygon(star(x,y,r),fill=(255,255,255))
    for x,y,r in ((70,14,4),(82,34,5),(92,12,5),(104,38,4),(118,18,5),(74,48,3),(96,50,4),(122,46,3)): d.polygon(star(x,y,r),fill=rgb('#ffe27a'))
    face(im,'#d99a72','#b83268','#1c1836'); cells(im,['#241c3c','#43346e','#ff5fa2','#ffe27a'])
    g=Geo(); g.up([(0,.37,.05,.15,.14),(0,.46,.055,.19,.19)],8,[0])
    for s in (-1,1):
        q=[(.13,.41,-.06),(.18,.33,-.15),(.21,.23,-.22),(.22,.12,-.25),(.22,.01,-.26),(.22,-.10,-.26)]
        for i,(x,y,z) in enumerate(q[:5]): g.blob((s*x,y,z),.068-.004*i,[1,0,1,0],6,1.05)
        g.blob((s*.22,-.07,-.27),.042,[2]); g.up([(s*.22,-.09,-.27,.03,.03),(s*.22,-.14,-.27,.055,.05),(s*.22,-.21,-.27,.01,.01)],5,[1,0])
    return glb(im,g,True,True)
def pepper():
    im,d=base('#ffc22a','#ff5a3c','#ffffff','#ff5a3c','#ffffff','#2a7f8f','#ff5a3c','#ffffff','#ffc22a','#ffc22a')
    d.ellipse((16,16,46,46),fill=rgb('#ff5a3c'),outline=rgb('#8a1c14')); 
    d.polygon([(31,40),(22,32),(22,25),(27,23),(31,27),(35,23),(40,25),(40,32)],fill=(255,255,255))
    face(im,'#8a5236','#c8364c','#24140e'); cells(im,['#2e1a18','#4c2c26','#ff5a3c','#ffe9c4'])
    g=Geo(); hair(g,0,0)
    g.up([(0,.575,.09,.187,.19),(0,.645,.09,.18,.182)],8,[2])
    for k in range(9):
        a=k*math.tau/9; g.blob((math.cos(a)*.115,.69+.02*(k%2),.05+math.sin(a)*.10),.085,[k%2,1,1,k%2])
    g.blob((0,.77,.05),.11,[1,0,1,0])
    for s in (-1,1):
        for x,y,z,r in ((.20,.50,.0,.10),(.23,.42,-.03,.085),(.17,.55,-.08,.09),(.17,.41,-.09,.09)): g.blob((s*x,y,z),r,[0,1,1,0])
        g.blob((s*.175,.36,.16),.028,[3])
    g.blob((0,.47,-.12),.12,[1,0,1,0])
    return glb(im,g,False,True)
def bianca():
    im,d=base('#ff6fae','#ffffff','#ffffff','#ffffff','#ffffff','#f7f2ff','#ff6fae','#ffffff','#46c8f0','#46c8f0')
    d.rectangle((0,16,63,17),fill=rgb('#46c8f0'))
    for a,b in (((22,20),(30,38)),((40,20),(33,38))): d.line([a,b],fill=rgb('#2d8a3a'),width=2)
    for x,y in ((24,38),(37,38)): d.ellipse((x-8,y-6,x+8,y+9),fill=rgb('#e0203c'),outline=rgb('#7a0c24')); d.rectangle((x-4,y-3,x-2,y),fill=(255,255,255))
    d.polygon([(30,20),(48,14),(46,24),(38,26)],fill=rgb('#46b84c'))
    face(im,'#f2bd9a','#e84078','#b88028'); cells(im,['#e0a030','#ffd45a','#fff0a0','#46c8f0','#2a8ec0','#ffffff'])
    g=Geo(); hair(g,0,1)
    g.arc([(.60,.187,.20,.075),(.50,.205,.215,.07),(.40,.215,.215,.06),(.31,.20,.19,.05),(.27,.165,.15,.055)],112,12,[1],[2])
    g.up([(0,.575,.08,.202,.205),(0,.62,.08,.205,.21),(0,.72,.075,.165,.17),(0,.765,.07,.07,.07)],8,[4,3,3])
    g.tube([((0,.60,-.08),.13,.018),((0,.575,-.19),.14,.018),((0,.54,-.28),.10,.014)],6,[3,3]); g.blob((0,.775,.07),.025,[5])
    g.tube([((-.14,.60,.21),.02,.03),((0,.595,.285),.022,.03),((.14,.60,.21),.02,.03)],4,[1,2])
    return glb(im,g,False,True)
def beard(g,a,b,end=.25): g.up([(0,.462,.14,.172,.17),(0,.37,.155,.155,.155),(0,(end+.37)/2,.165,.11,.115),(0,end,.17,.03,.03)],8,[a,b,a])
def tash(g,c,w=.12): g.tube([((-w,.445,.265),.012,.012),((-w*.55,.462,.315),.03,.026),((0,.468,.33),.022,.022),((w*.55,.462,.315),.03,.026),((w,.445,.265),.012,.012)],5,[c])
MH=['#4a2a1c','#643a26']
def h_santa():
    im=santa(); ImageDraw.Draw(im).rectangle((38,117,69,127),fill=rgb('#dfa47c')); cells(im,MH+['#ffffff','#e6e2f0','#d3202c','#ee4550']); g=Geo(); hair(g); beard(g,2,3); tash(g,2)
    g.tube([((0,.575,.09),.18,.18),((0,.60,.09),.225,.225),((0,.655,.085),.225,.225),((0,.685,.085),.18,.18)],10,[3,2,2])
    g.tube([((0,.67,.08),.185,.185),((0,.78,.05),.155,.15),((.04,.88,-.02),.115,.11),((.12,.92,-.12),.08,.075),((.20,.86,-.21),.055,.05),((.23,.76,-.25),.035,.035)],8,[4,5,4,5,4]); g.blob((.24,.71,-.26),.075,[3,2,2,2])
    return glb(im,g,False)
def h_chef():
    im=chef(); cells(im,MH+['#ffffff','#ddd8e4','#f4f0f4','#d8372c']); g=Geo(); hair(g)
    g.up([(0,.58,.09,.195,.20),(0,.62,.09,.197,.202)],10,[5]); g.up([(0,.62,.09,.192,.197),(0,.78,.085,.195,.2)],10,[2])
    g.blob((0,.90,.07),.15,[3,2,2,2],8)
    for k in range(7):
        a=k*math.tau/7; g.blob((math.cos(a)*.155,.86+.02*(k%2),.08+math.sin(a)*.155),.105,[3,2 if k%2 else 4,2,2])
    return glb(im,g,False)
def h_bee():
    im=bee(); cells(im,MH+['#ffc51c','#2a1d1a','#ffe27a','#ff8a2a']); g=Geo(); hair(g,2,2)
    g.up([(0,.46,.05,.205,.20),(0,.54,.055,.215,.215),(0,.60,.06,.21,.215),(0,.66,.06,.185,.19),(0,.73,.06,.10,.11)],8,[3,2,3,2])
    for s in (-1,1): g.tube([((s*.08,.69,.10),.016,.016),((s*.12,.82,.10),.014,.014),((s*.19,.91,.14),.014,.014)],4,[3]); g.blob((s*.20,.94,.15),.052,[5,2,2,4])
    return glb(im,g,False)
def h_prop():
    im=stock.copy(); cells(im,MH+['#e8332f','#ffcb2e','#2f7fe8','#34b858','#ffffff']); g=Geo(); hair(g)
    # wedge-coloured cap: one tube per face would be heavier, so the wedges are drawn straight
    R=[(.565,.20,.205),(.65,.195,.20),(.72,.14,.145),(.755,.03,.03)]
    for i in range(3):
        for q in range(8):
            pt=lambda r,k:[math.cos(k*math.tau/8)*r[1],r[0],.08+math.sin(k*math.tau/8)*r[2]]
            a,b,c,e=pt(R[i],q),pt(R[i],q+1),pt(R[i+1],q+1),pt(R[i+1],q); cl=2+q%4
            g.tri([a,b,c],cl,(0,.6,.08)); g.tri([a,c,e],cl,(0,.6,.08))
    g.tube([((0,.585,.25),.13,.015),((0,.575,.35),.10,.013)],6,[4])
    g.up([(0,.75,.08,.014,.014),(0,.84,.08,.014,.014)],5,[6]); g.blob((0,.845,.08),.028,[3])
    for s,c in ((-1,2),(1,4)): g.tube([((s*.02,.84,.08),.012,.02),((s*.12,.85,.08),.012,.055),((s*.23,.84,.08),.01,.04)],4,[c])
    return glb(im,g,False)

def rosa():
    im,d=base('#c84a6a','#f3d9e4','#fff2d8','#fff2d8','#fff2d8','#5a4a78','#7a4a30','#ffffff','#ffffff','#ffffff')
    for y in range(17,54,6):
        for x in range(2+(y//6%2)*4,64,8): d.rectangle((x,y,x+2,y+2),fill=rgb('#ffd4e0')); d.point((x+1,y+1),fill=rgb('#ffc62e'))
    face(im,'#eab896','#c84a5a','#a8a0b0'); d.ellipse((38,104,52,117),outline=rgb('#d8a020')); d.ellipse((55,104,69,117),outline=rgb('#d8a020')); d.line((52,110,55,110),fill=rgb('#d8a020'))
    cells(im,['#a8a4b8','#d4d0de','#f0eef6','#e0384a']); g=Geo(); hair(g,0,1)
    g.blob((0,.70,.05),.15,[0,1,2,2],8,.75); g.blob((0,.80,-.06),.115,[0,1,2,1],7); g.tube([((-.15,.86,-.08),.012,.012),((.15,.74,-.05),.012,.012)],4,[3]); g.blob((.16,.735,-.05),.03,[3])
    for s in (-1,1): g.blob((s*.17,.55,.10),.055,[1,2,1,0])
    return glb(im,g,False,True)
def coco():
    im,d=base('#28242e','#28242e','#ff5fb0','#ff5fb0','#ff5fb0','#3a5a9a','#ff5fb0','#ffffff','#28242e','#28242e')
    d.polygon([(36,14),(20,34),(30,34),(25,50),(44,28),(33,28),(42,14)],fill=rgb('#ff5fb0'),outline=(255,255,255))
    face(im,'#f0c09a','#e84a8a','#8a3a68'); cells(im,['#d83f92','#ff74bc','#ffa8d8','#46e0e8']); g=Geo(); hair(g,0,1)
    g.up([(0,.62,.08,.18,.185),(0,.70,.08,.14,.15),(0,.73,.08,.05,.06)],8,[1,1])
    for s in (-1,1): g.blob((s*.155,.76,.03),.10,[0,1,2,1],7); g.up([(s*.13,.69,.04,.075,.075),(s*.135,.715,.04,.075,.075)],7,[3]); g.tube([((s*.165,.60,.18),.03,.045),((s*.175,.46,.19),.028,.04),((s*.16,.34,.18),.012,.012)],4,[1,2])
    g.tube([((-.14,.615,.21),.022,.03),((0,.61,.285),.024,.032),((.14,.615,.21),.022,.03)],4,[1])
    return glb(im,g,False,True)
def marco():
    im=stock.copy(); return glb(im,Geo(),True)
def sal():
    im,d=base('#f4efe4','#f4efe4','#d8372c','#eab48e','#eab48e','#4a5a78','#3a2a26','#ffffff','#ffffff','#ffffff')
    for x in range(1,64,8): d.rectangle((x,0,x+2,63),fill=rgb('#d8372c'))
    for x in range(77,128,8): d.rectangle((x,104,x+2,127),fill=rgb('#d8372c'))
    for x in (12,46): d.rectangle((x,0,x+5,63),fill=rgb('#3a4866'))
    d.rectangle((0,50,63,63),fill=rgb('#3a4866'))
    face(im,'#eab48e',None,'#2c1c18',False); shaded(im,(48,72,64,88),'#eab48e'); cells(im,['#2c1c18','#4a3026','#eab48e','#f6caa8']); g=Geo()
    g.up([(0,.58,.10,.165,.18),(0,.68,.10,.145,.155),(0,.74,.10,.07,.08)],8,[2,3]); g.arc([(.60,.172,.185,.09),(.50,.178,.18,.085),(.42,.16,.16,.08)],95,7,[0],[1])
    tash(g,0,.17)
    return glb(im,g,False,False,1.16)
def otis():
    im,d=base('#2f9e5a','#ffd23a','#ffd23a','#ffd23a','#ffd23a','#7a4a2c','#ffffff','#ff7a2a','#ffffff','#ffffff')
    d.rectangle((0,15,63,17),fill=rgb('#e0382e')); d.ellipse((14,20,48,52),fill=rgb('#17151f')); d.ellipse((19,25,43,47),outline=rgb('#3a3748')); d.ellipse((24,29,38,43),fill=rgb('#ffd23a')); d.ellipse((30,35,32,37),fill=rgb('#17151f'))
    face(im,'#6e4028',None,'#1c1210',False); cells(im,['#1e1614','#352824','#ffd23a','#2f9e5a']); g=Geo(); hair(g,0,0)
    g.up([(0,.60,.085,.182,.185),(0,.70,.08,.188,.19),(0,.79,.075,.19,.19),(0,.81,.075,.165,.165)],8,[1,0]); 
    g.up([(0,.615,.085,.186,.19),(0,.635,.085,.187,.191)],8,[1])
    return glb(im,g,False)
def kenji():
    im,d=base('#e8eef4','#e0463a','#e0463a','#e0463a','#1f2a44','#1f2a44','#e0463a','#ffffff','#ffffff','#ffffff')
    d.ellipse((15,18,47,50),fill=rgb('#e0463a')); 
    for y,o in ((36,0),(41,4),(46,8)): 
        for x in range(15+o,47-o,8): d.arc((x,y-3,x+8,y+4),180,360,fill=(255,255,255))
    face(im,'#e6b48c',None,'#17151f',False); cells(im,['#17151f','#2e2c40','#4a4866','#e0463a']); g=Geo(); hair(g,0,1)
    for x,y,z,dx,dy,dz in ((0,.66,.20,.02,.16,.10),(-.11,.66,.16,-.10,.13,.08),(.11,.66,.16,.12,.13,.06),(0,.70,.06,0,.21,-.02),(-.12,.66,.03,-.15,.12,-.03),(.12,.66,.03,.15,.12,-.05),(-.07,.65,-.05,-.08,.12,-.15),(.08,.64,-.05,.08,.11,-.15),(0,.58,-.08,0,.03,-.17)):
        g.tube([((x,y,z),.085,.085),((x+dx*.5,y+dy*.55,z+dz*.5),.055,.055),((x+dx,y+dy,z+dz),.006,.006)],5,[0,1])
    g.up([(0,.585,.09,.183,.19),(0,.63,.09,.183,.19)],8,[3])
    return glb(im,g,False)
def viggo():
    im,d=base('#5a4636','#c8b090','#c8b090','#c8b090','#8a6a48','#3a4a52','#6a4a30','#f0d070','#f0d070','#f0d070')
    d.polygon([(31,14),(44,22),(40,36),(31,48),(22,36),(18,22)],fill=rgb('#c8d2dc'),outline=rgb('#2a2028')); d.polygon([(31,20),(36,30),(31,41),(26,30)],fill=rgb('#3f7fae'))
    face(im,'#f0c4a0',None,'#b8782a',False); cells(im,['#b8741e','#e0a03a','#f6c860','#5a4636']); g=Geo(); hair(g,0,1)
    g.up([(0,.62,.08,.18,.185),(0,.70,.08,.14,.15),(0,.73,.08,.05,.06)],8,[1,2]); g.arc([(.60,.187,.20,.075),(.45,.205,.21,.06),(.30,.22,.21,.03),(.16,.19,.17,.0)],105,12,[1],[2])
    beard(g,1,0,.16); tash(g,2,.13); g.blob((0,.19,.18),.035,[3])
    return glb(im,g,False,False,1.08)
def dex():
    im,d=base('#201e28','#201e28','#c8d0dc','#201e28','#201e28','#7a2a3a','#17151c','#ffffff','#ffffff','#ffffff')
    for x in range(4,62,7): d.rectangle((x,13,x+2,15),fill=rgb('#e4ecf4'))
    d.line((17,20,45,48),fill=rgb('#7dff3a'),width=6); d.line((45,20,17,48),fill=rgb('#7dff3a'),width=6)
    face(im,'#e8b898',None,'#2a6a18',False); cells(im,['#38a81e','#7dff3a','#c8ff70','#c8d0dc','#cfa184']); g=Geo(); g.up([(0,.42,.09,.15,.145),(0,.58,.09,.172,.175),(0,.68,.09,.135,.14),(0,.71,.09,.06,.07)],8,[4])
    for z,y,h in ((.23,.62,.20),(.14,.69,.24),(.04,.70,.25),(-.05,.65,.23),(-.10,.55,.20)):
        a=(z-.08)*1.6; g.tube([((0,y-.04,z),.035,.075),((0,y+h*.5,z+a*h*.5),.03,.065),((0,y+h,z+a*h),.008,.02)],5,[0,1])
    return glb(im,g,False)

def aloha():
    im,d=base('#18a8b8','#18a8b8','#ffffff','#dfa47c','#dfa47c','#f0e2c0','#a86a3a','#ffffff','#ffffff','#ffffff')
    def fl(x,y,c):
        for a in range(5): q=a*math.tau/5; d.ellipse((x+math.cos(q)*4-3,y+math.sin(q)*4-3,x+math.cos(q)*4+3,y+math.sin(q)*4+3),fill=rgb(c))
        d.ellipse((x-1,y-1,x+1,y+1),fill=rgb('#ffe45a'))
    for x,y,c in ((12,10,'#ff5a7a'),(34,16,'#ffffff'),(52,8,'#ff9a2a'),(20,32,'#ff9a2a'),(44,34,'#ff5a7a'),(8,50,'#ffffff'),(32,52,'#ff5a7a'),(56,54,'#ffffff')): fl(x,y,c)
    for x,y,c in ((84,112,'#ff5a7a'),(92,122,'#ffffff'),(110,120,'#ff9a2a'),(120,111,'#ff5a7a'),(24,80,'#ff5a7a'),(40,80,'#ffffff')): fl(x,y,c)
    im.paste(stock.crop((32,88,64,104)),(32,88)); g=Geo(); cells(im,MH); return glb(im,g)
def dino():
    im,d=base('#4cb83a','#3a9a2e','#ffd84a','#4cb83a','#ffd84a','#4cb83a','#ffd84a','#2a7020','#4cb83a','#2a7020','#6cd850')
    for x,y in ((8,20),(16,40),(52,24),(47,46),(56,44),(6,56)): d.ellipse((x-4,y-3,x+4,y+3),fill=rgb('#2f8a26'))
    for x,y in ((70,12),(84,30),(98,14),(112,34),(122,12),(76,48),(104,50)): d.ellipse((x-3,y-4,x+3,y+4),fill=rgb('#2f8a26'))
    d.rectangle((90,104,112,127),fill=rgb('#ffe890'))
    for y in range(106,128,4): d.line((90,y,112,y),fill=rgb('#d8b850'))
    cells(im,['#ff8a2a','#ffc04a']); g=Geo()
    for y,z,r in ((.70,-.0,.09),(.58,-.16,.09),(.42,-.16,.07),(.16,-.24,.10),(.0,-.26,.12),(-.16,-.27,.10)): g.tube([((0,y,z+.03),.03,r),((0,y+.03,z-.13),.004,.012)] if y<.65 else [((0,y,z+.05),.03,r),((0,y+.14,z-.02),.004,.012)],4,[0])
    return glb(im,g)
def tux():
    im,d=base('#20202c','#20202c','#20202c','#ffffff','#ffffff','#20202c','#17151c','#0c0a10','#20202c','#17151c')
    d.line((31,18,31,53),fill=rgb('#444458')); d.rectangle((25,28,37,30),fill=rgb('#444458')); d.rectangle((27,28,28,30),fill=rgb('#ffd23a')); d.rectangle((34,28,35,30),fill=rgb('#ffd23a'))
    d.polygon([(90,104),(112,104),(101,126)],fill=(255,255,255)); d.polygon([(94,105),(94,112),(101,109),(108,112),(108,105),(101,108)],fill=rgb('#e0243a'))
    for y in (114,119): d.point((101,y),fill=(0,0,0))
    cells(im,MH+['#20202c','#34344a','#e0243a']); g=Geo(); hair(g); g.up([(0,.62,.08,.29,.29),(0,.645,.08,.29,.29)],10,[3]); g.up([(0,.64,.08,.185,.19),(0,.70,.08,.185,.19)],10,[4]); g.up([(0,.70,.08,.185,.19),(0,.95,.08,.20,.205)],10,[2])
    return glb(im,g,False)
def shark():
    im,d=base('#4a86b0','#4a86b0','#ffffff','#4a86b0','#4a86b0','#4a86b0','#3a6a90','#ffffff','#4a86b0','#3a6a90','#6aa6d0')
    d.chord((12,18,50,54),180,360,fill=rgb('#a01830')) ; d.rectangle((12,36,50,44),fill=rgb('#a01830'))
    for x in range(12,50,6): d.polygon([(x,20+abs(x-29)//3),(x+6,20+abs(x-25)//3),(x+3,29+abs(x-28)//4)],fill=(255,255,255)); d.polygon([(x,45),(x+6,45),(x+3,36)],fill=(255,255,255))
    for x in (68,88,108):
        d.ellipse((x+4,22,x+12,34),fill=(255,255,255)); d.ellipse((x+7,25,x+11,32),fill=rgb('#17151f'))
    for x in range(64,128,6): d.polygon([(x,62),(x+6,62),(x+3,50)],fill=(255,255,255))
    d.rectangle((90,104,112,127),fill=rgb('#eef6fa')); cells(im,['#3a6a90','#5a9ac8']); g=Geo()
    g.tube([((0,.62,.06),.04,.20),((0,.82,-.04),.03,.12),((0,.96,-.15),.008,.02)],5,[0,1]); return glb(im,g)

def hatm(fn,im=None,cs=()):
    im=im or stock.copy(); cells(im,MH+list(cs)); g=Geo(); hair(g); fn(g); return glb(im,g,False)
def h_crown():
    def f(g):
        g.up([(0,.60,.085,.20,.205),(0,.65,.085,.205,.21)],10,[3]); g.up([(0,.65,.085,.195,.2),(0,.73,.085,.205,.21)],10,[2]); g.up([(0,.64,.085,.16,.165),(0,.80,.085,.12,.125),(0,.82,.085,.03,.03)],8,[4])
        for k in range(5): a=k*math.tau/5+.94; x,z=math.cos(a)*.2,.085+math.sin(a)*.205; g.up([(x,.71,z,.06,.06),(x*1.06,.87,.085+(z-.085)*1.06,.005,.005)],4,[2]); g.blob((x*1.06,.88,.085+(z-.085)*1.06),.03,[5+k%2])
    return hatm(f,None,['#ffc62e','#e89a18','#b0203a','#ff4a6a','#46d0ff'])
def h_cowboy():
    def f(g):
        g.up([(0,.62,.08,.20,.20),(0,.72,.08,.185,.2),(0,.80,.08,.15,.18),(0,.81,.08,.08,.12)],8,[4,2,2]); 
        def q(r,k): t=k*math.tau/12; x,z=math.cos(t),math.sin(t); X=x*r; return [X,.615+X*X*1.15,.08+z*r*.95]
        for k in range(12):
            for r0,r1 in ((.15,.27),(.27,.36)):
                a,b,c,e=q(r0,k),q(r0,k+1),q(r1,k+1),q(r1,k)
                for off,mid,col in ((.012,0,2),(-.012,2,3)):
                    v=[[w[0],w[1]+off,w[2]] for w in (a,b,c,e)]; g.tri([v[0],v[1],v[2]],col,(0,mid,0)); g.tri([v[0],v[2],v[3]],col,(0,mid,0))
    return hatm(f,None,['#b87838','#9a5e28','#e0382e'])
def h_cone():
    def f(g):
        g.tube([((-.23,.62,.08),.32,.022),((.23,.62,.08),.32,.022)],4,[2]); g.up([(0,.62,.08,.17,.17),(0,.76,.08,.125,.125),(0,.85,.08,.095,.095),(0,.99,.08,.05,.05),(0,1.04,.08,.03,.03)],8,[2,3,2,3])
    return hatm(f,None,['#ff6a1c','#ffffff'])
def h_duck():
    def f(g):
        g.up([(0,.59,.08,.19,.195),(0,.66,.08,.18,.185),(0,.69,.08,.12,.12)],8,[4]); g.blob((0,.77,.05),.17,[3,2,2,2],8,.75); g.blob((0,.94,.13),.115,[3,2,2,2],7); g.tube([((0,.92,.22),.06,.03),((0,.91,.31),.05,.012)],5,[5]); g.tube([((0,.80,-.09),.06,.05),((0,.90,-.19),.01,.01)],5,[2])
        for s in (-1,1): g.blob((s*.07,.965,.215),.022,[6]); g.blob((s*.155,.78,.03),.075,[3,3,2,2],5,.7)
    return hatm(f,None,['#ffd42a','#f0b018','#46c8f0','#ff7a1c','#17151f'])
def h_pizza():
    def f(g):
        g.up([(0,.60,.08,.19,.195),(0,.68,.08,.17,.17)],8,[5])
        A,B,C=[-.34,.72,-.20],[.34,.72,-.20],[0,.88,.44]
        for y,c in ((0,2),(-.05,3)): g.tri([[a[0],a[1]+y,a[2]] for a in (A,B,C)],c,(0,.6 if y==0 else 1.2,0))
        for a,b in ((A,C),(B,C)): lo=lambda q:[q[0],q[1]-.05,q[2]]; g.tri([a,b,lo(b)],3,(0,.75,0)); g.tri([a,lo(b),lo(a)],3,(0,.75,0))
        g.tube([((-.38,.72,-.21),.045,.045),((0,.72,-.24),.05,.05),((.38,.72,-.21),.045,.045)],6,[3])
        for x,z in ((-.14,-.06),(.13,-.08),(0,.14)): y=.725+(z+.2)*.25; g.up([(x,y,z,.075,.075),(x,y+.02,z,.07,.07)],7,[4])
    return hatm(f,None,['#ffd24a','#d08a30','#d02a20','#e0382e'])
def h_viking():
    def f(g):
        g.up([(0,.58,.08,.20,.205),(0,.63,.08,.203,.208)],10,[3]); g.up([(0,.63,.08,.195,.2),(0,.72,.08,.16,.165),(0,.79,.08,.07,.07),(0,.83,.08,.01,.01)],8,[2])
        for s in (-1,1): g.tube([((s*.17,.65,.08),.06,.06),((s*.29,.69,.08),.05,.05),((s*.36,.80,.08),.035,.035),((s*.35,.92,.08),.006,.006)],6,[4,5,4])
    return hatm(f,None,['#a8b4c4','#d89a28','#f6ecd0','#d8c8a0'])
def h_wizard():
    im=stock.copy()
    def f(g):
        g.up([(0,.60,.08,.33,.33),(0,.62,.08,.33,.33)],10,[3]); g.up([(0,.62,.08,.195,.2),(0,.67,.08,.185,.19)],8,[4]); g.tube([((0,.67,.08),.18,.18),((0,.82,.06),.13,.13),((.03,.97,.0),.08,.08),((.10,1.06,-.08),.04,.04),((.17,1.05,-.14),.008,.008)],8,[2,3,2,3])
        for x,y,z in ((.05,.78,.215),(-.09,.72,-.09),(.07,.80,-.075)): g.blob((x,y,z),.028,[4])
    return hatm(f,im,['#5a3ac8','#46289e','#ffd23a'])
def h_party():
    def f(g):
        g.up([(0,.63,.08,.14,.14),(0,.74,.08,.10,.10),(0,.85,.08,.06,.06),(0,.97,.08,.01,.01)],8,[2,3,4]); g.blob((0,.99,.08),.055,[5,3,5,2])
        for k in range(8): a=k*math.tau/8; g.blob((math.cos(a)*.15,.635,.08+math.sin(a)*.15),.035,[5])
    return hatm(f,None,['#ff4a9a','#46d0ff','#ffd23a','#ffffff'])
if __name__=='__main__':
    for f in (roxy,luna,pepper,bianca,rosa,coco,marco,sal,otis,kenji,viggo,dex,aloha,dino,tux,shark,h_santa,h_chef,h_bee,h_prop,h_crown,h_cowboy,h_cone,h_duck,h_pizza,h_viking,h_wizard,h_party):
        b,t=f(); open(f'{out}/{f.__name__}.glb','wb').write(b); print(f.__name__,t,end='; ')
