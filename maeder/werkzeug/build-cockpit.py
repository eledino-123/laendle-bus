"""Cockpit: Armaturenbrett, Lenkrad mit Naht, Hände in Handschuhen, Türen, Himmel, Pedale.
Formen als Abstandsfelder (weich verschmolzen), daraus Netze; Umgebungsschatten in die Punkte gebacken.
Koordinaten wie im Spiel: x links, y hoch, z vorn. Aufruf: build-cockpit.py <ziel.glb> [vorschau.png]"""
import sys,math,numpy as np,bpy,time
from skimage.measure import marching_cubes
ZIEL=sys.argv[1];PREV=sys.argv[2] if len(sys.argv)>2 else None
T0=time.time();F=np.float32;V=lambda *a:np.array(a,F)
# ---------- Abstandsfelder ----------
def ln(p):return np.sqrt((p*p).sum(-1))
def kugel(p,c,r):return ln(p-V(*c))-r
def elli(p,c,r):q=(p-V(*c));r=V(*r);k0=ln(q/r);k1=ln(q/(r*r));return k0*(k0-1)/np.maximum(k1,1e-6)
def kiste(p,c,h,r=.01,M=None):
    q=p-V(*c)
    if M is not None:q=q@np.array(M,F).T
    q=np.abs(q)-(V(*h)-r);return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def kapsel(p,a,b,ra,rb=None):
    rb=ra if rb is None else rb;a=V(*a);b=V(*b);ab=b-a;t=np.clip(((p-a)@ab)/max(1e-9,float(ab@ab)),0,1);return ln(p-a-t[...,None]*ab)-(ra+(rb-ra)*t)
def zyl(p,a,b,r,rd=.002):
    a=V(*a);b=V(*b);L=float(np.linalg.norm(b-a));d=(b-a)/L;q=p-a;h=q@d;rr=ln(q-h[...,None]*d);x=rr-(r-rd);y=np.abs(h-L/2)-(L/2-rd);return np.minimum(np.maximum(x,y),0)+np.sqrt(np.maximum(x,0)**2+np.maximum(y,0)**2)-rd
def su(a,b,k=.02):h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def sd(a,b,k=.01):return -su(-a,b,k)          # a ohne b
def si(a,b,k=.01):return -su(-a,-b,k)
def poly2(u,v,pts,r=0):
    """Vieleck (konvex oder nicht) in zwei Koordinaten, gerundet"""
    pts=np.array(pts,F);d=np.full(u.shape,1e9,F);s=np.ones(u.shape,F);n=len(pts);j=n-1
    for i in range(n):
        e=pts[j]-pts[i];wx=u-pts[i][0];wy=v-pts[i][1];t=np.clip((wx*e[0]+wy*e[1])/(e@e),0,1);d=np.minimum(d,(wx-e[0]*t)**2+(wy-e[1]*t)**2)
        c=np.stack([v>=pts[i][1],v<pts[j][1],e[0]*wy>e[1]*wx]);s=np.where(c.all(0)|(~c).all(0),-s,s);j=i
    return s*np.sqrt(d)-r
def rausch(p,f,seed=0):
    q=p*f+seed*7.3;return (np.sin(q[...,0]*1.7+np.sin(q[...,1]*2.1)*1.3)+np.sin(q[...,1]*1.9+np.sin(q[...,2]*1.6)*1.4)+np.sin(q[...,2]*2.3+np.sin(q[...,0]*1.5)*1.2))/3
# ---------- Netz ----------
bpy.ops.wm.read_factory_settings(use_empty=True);col=bpy.context.scene.collection;MAT={};OBJ=[]
FARB=dict(kunst=(.035,.036,.039),kunst2=(.022,.023,.025),leder=(.03,.029,.029),handschuh=(.20,.095,.042),naht=(.55,.5,.42),himmel=(.33,.32,.30),alu=(.62,.63,.65),klavier=(.008,.008,.009),metall=(.5,.5,.52),lack=(.02,.09,.42),gummi=(.015,.015,.015),stoff=(.045,.05,.062),sitz=(.06,.062,.07),teppich=(.02,.02,.022),chrom=(.85,.85,.87),rot=(.5,.02,.01))
def mat(n):
    if n not in MAT:
        m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*FARB[n],1);b.inputs['Roughness'].default_value={'klavier':.08,'alu':.3,'chrom':.08,'lack':.25,'leder':.5,'handschuh':.48,'himmel':.95,'teppich':1}.get(n,.68);b.inputs['Metallic'].default_value=1 if n in('alu','chrom','metall') else 0;MAT[n]=m
    return MAT[n]
def netz(name,v,f,m,no=None,ao=True):
    me=bpy.data.meshes.new(name);me.from_pydata([(float(a),float(-c),float(b)) for a,b,c in v],[],[tuple(int(i) for i in q) for q in f]);o=bpy.data.objects.new(name,me);col.objects.link(o);me.materials.append(mat(m));me.shade_smooth()
    if no is not None:me.normals_split_custom_set_from_vertices([(float(a),float(-c),float(b)) for a,b,c in no])
    OBJ.append(o);return o
def feld(name,f,lo,hi,h,m,ziel=None):
    """Abstandsfeld -> Netz. h = Auflösung in m, ziel = Dreiecke nach dem Ausdünnen"""
    lo=np.array(lo,float);hi=np.array(hi,float);n=np.ceil((hi-lo)/h).astype(int)+1;ax=[(lo[i]+np.arange(n[i])*h).astype(F) for i in range(3)];D=np.empty(n,F);st=max(1,int(3e6//(n[1]*n[2])))
    for i in range(0,n[0],st):
        g=np.stack(np.meshgrid(ax[0][i:i+st],ax[1],ax[2],indexing='ij'),-1);D[i:i+st]=f(g)
    v,q,_,_=marching_cubes(D,0,spacing=(h,)*3);v=v+lo
    me=bpy.data.meshes.new('t');me.from_pydata([tuple(map(float,a)) for a in v],[],[tuple(map(int,a)) for a in q]);o=bpy.data.objects.new('t',me);col.objects.link(o)
    if ziel:ziel=int(ziel*(.9 if 'hand' in name else .62))
    if ziel and len(q)>ziel:
        d=o.modifiers.new('d','DECIMATE');d.ratio=ziel/len(q);dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    v=np.array([a.co for a in me.vertices]);q=[tuple(p.vertices) for p in me.polygons];bpy.data.objects.remove(o)
    p=v.astype(F);e=max(h*.6,.0008);no=np.stack([f(p+V(*(e*np.eye(3)[i])))-f(p-V(*(e*np.eye(3)[i]))) for i in range(3)],-1);no/=np.maximum(ln(no)[:,None],1e-9)
    # Umlaufsinn nach der Normalen richten
    a=np.array([v[t[1]]-v[t[0]] for t in q[:400]]);b=np.array([v[t[2]]-v[t[0]] for t in q[:400]]);s=(np.cross(a,b)*no[[t[0] for t in q[:400]]]).sum()
    if s<0:q=[t[::-1] for t in q]
    print(f'{name:14s} {len(q):7d} Dreiecke  {time.time()-T0:.0f}s',flush=True);return netz(name,v,q,m,no)
# ---------- Maße ----------
AU=V(.36,1.20,-.50);LC=V(.36,.845,-.01);TIL=math.radians(26);AX=V(0,math.sin(TIL),-math.cos(TIL));UP=V(0,math.cos(TIL),math.sin(TIL));LR=.184
WMAT=np.array([[1,0,0],UP,AX],F)                       # Welt -> Lenkradebene (x, hoch, zum Fahrer)
# ---------- Armaturenbrett ----------
def koerper(p):
    x,y,z=p[...,0],p[...,1],p[...,2];ax_=np.abs(x)
    top=.915+.012*np.exp(-((z-.42)/.2)**2)-.10*np.clip(z-.55,0,1)**1.3-.03*(ax_/.72)**4           # Oberseite leicht gewölbt
    vorn=.235+.05*(ax_/.72)**2+np.where(y<.80,(.80-y)*.42,0)+np.clip(.045-(top-y),0,.045)**2*9   # Front, unten zurückgezogen
    d=np.maximum(y-top,vorn-z)*.86;d=np.maximum(d,np.maximum(.565-y,z-.86));d=np.maximum(d,ax_-.735)
    return d
def brett(p):
    x,y,z=p[...,0],p[...,1],p[...,2];d=koerper(p)-.004
    # Instrumentenhutze über dem Lenkrad
    hu=elli(p,(.36,.885,.36),(.185,.098,.235));hu=si(hu,-(z-.165-(.36-y+.5)*.02),.018);d=su(d,hu,.045)
    hoehl=poly2(x-.36,y-.872,[(-.135,-.062),(.135,-.062),(.142,.0),(.10,.052),(0,.066),(-.10,.052),(-.142,.0)],.004);d=sd(d,np.maximum(hoehl,z-(.268+(y-.872)*-.28)),.006)
    # Mittelkonsole, zum Fahrer gedreht
    c=math.radians(9);M=[[math.cos(c),0,math.sin(c)],[0,1,0],[-math.sin(c),0,math.cos(c)]]
    mk=kiste(p,(-.005,.715,.37),(.128,.215,.17),.022,M);d=su(d,mk,.03)
    # Beifahrerseite: Zierleiste als Stufe, Handschuhfach-Fuge
    st=np.abs(y-.815+.02*np.clip(-x-.2,0,1));d=d+.0045*np.exp(-(st/.009)**2)*(x<-.15)
    gl=np.abs(poly2(x+.43,y-.69,[(-.20,-.075),(.205,-.075),(.215,.062),(-.21,.062)],.02));d=np.maximum(d,-(np.maximum(gl-.0016,-(koerper(p)+.011))))
    # Lüfter aus dem Körper schneiden
    for cx,cy in((.615,.845),(-.615,.845)):d=sd(d,np.maximum(ln(np.stack([x-cx,y-cy],-1))-.047,z-.42),.006)
    q=(p-V(-.005,.715,.37))@np.array(M,F).T
    for cx in(-.058,.058):d=sd(d,np.maximum(poly2(q[...,0]-cx,q[...,1]-.155,[(-.046,-.026),(.046,-.026),(.046,.026),(-.046,.026)],.006),q[...,2]+.125),.004)
    d=sd(d,np.maximum(poly2(q[...,0],q[...,1]-.055,[(-.096,-.052),(.096,-.052),(.096,.052),(-.096,.052)],.005),q[...,2]+.163),.003)      # Radio
    d=sd(d,np.maximum(poly2(q[...,0],q[...,1]+.165,[(-.095,-.03),(.095,-.03),(.095,.03),(-.095,.03)],.01),q[...,2]+.07),.006)              # Ablage
    return d
feld('brett',brett,(-.76,.44,.10),(.76,1.02,.88),.0042,'kunst',62000)
c_=math.radians(9);KM=np.array([[math.cos(c_),0,math.sin(c_)],[0,1,0],[-math.sin(c_),0,math.cos(c_)]]);KO=np.array([-.005,.715,.37])
K=lambda x,y,z:tuple(KO+np.array([x,y,z])@KM)          # Konsole lokal -> Welt
def kkiste(p,c,h,r):return kiste(p,K(*c),h,r,KM)
def teile(name,fs,lo,hi,h,m,ziel=None):return feld(name,lambda p:np.minimum.reduce([f(p) for f in fs]),lo,hi,h,m,ziel)
# Lüfterlamellen
la=[]
for cx in(.615,-.615):
    la.append(lambda p,cx=cx:np.abs(ln(np.stack([p[...,0]-cx,p[...,1]-.845],-1))-.0455)-.0035+np.maximum(np.abs(p[...,2]-.268)-.014,0))
    for i in range(-2,3):la.append(lambda p,cx=cx,i=i:kiste(p,(cx,.845+i*.016,.285),(.042*math.sqrt(1-(i*.3)**2),.0016,.012),.0012))
    la.append(lambda p,cx=cx:kiste(p,(cx,.845,.272),(.006,.012,.006),.003))
for cx in(-.058,.058):
    for i in range(-1,2):la.append(lambda p,cx=cx,i=i:kkiste(p,(cx,.155+i*.0165,-.152),(.045,.0016,.012),.0012))
    la.append(lambda p,cx=cx:kkiste(p,(cx,.155,-.164),(.006,.010,.005),.003))
teile('luefter',la[:7],(.56,.79,.24),(.67,.90,.31),.0016,'kunst2',5000);teile('luefter',la[7:14],(-.67,.79,.24),(-.56,.90,.31),.0016,'kunst2',5000);teile('luefter',la[14:],(-.13,.83,.17),(.12,.91,.27),.0016,'kunst2',5000)
# Radio und Klimaregler
ra=[lambda p:kkiste(p,(0,.055,-.158),(.097,.053,.010),.004)]
feld('radio',ra[0],(-.12,.70,.18),(.11,.84,.25),.002,'klavier',5000)
kn=[lambda p,a=a:zyl(p,K(a,.022,-.168),K(a,.022,-.192),.0125,.003)-.0004*np.cos(np.arctan2(p[...,1]-K(a,.022,0)[1],p[...,0]-K(a,.022,-.18)[0])*24) for a in(-.075,.075)]
kn+=[lambda p,a=a,b=b:kkiste(p,(a,b,-.169),(.0105,.0052,.003),.002) for a in(-.0375,-.0125,.0125,.0375) for b in(.014,.030)]
teile('knoepfe',kn,(-.11,.71,.155),(.10,.77,.23),.0013,'kunst2',16000)
kl=[]
for a in(-.07,0,.07):
    kl.append(lambda p,a=a:np.minimum(zyl(p,K(a,-.062,-.160),K(a,-.062,-.190),.021,.004)-.0005*np.cos(np.arctan2(p[...,1]-K(a,-.062,0)[1],p[...,0]-K(a,-.062,-.18)[0])*30),kkiste(p,(a,-.062,-.192),(.0035,.018,.006),.002)))
teile('klima',kl,(-.11,.62,.16),(.11,.69,.24),.0014,'kunst2',16000)
teile('klimaring',[lambda p,a=a:np.maximum(zyl(p,K(a,-.062,-.168),K(a,-.062,-.176),.0255,.001),-zyl(p,K(a,-.062,-.1),K(a,-.062,-.2),.0222,.001)) for a in(-.07,0,.07)],(-.11,.62,.17),(.11,.69,.24),.0016,'alu',6000)
# ---------- Mitteltunnel, Schalthebel ----------
def tunnel(p):
    d=kiste(p,(-.005,.43,-.06),(.115,.13,.46),.035);d=sd(d,kiste(p,(-.005,.57,.13),(.075,.05,.085),.02),.01);d=sd(d,np.minimum(zyl(p,(-.005,.49,-.12),(-.005,.62,-.12),.038),zyl(p,(-.005,.49,-.215),(-.005,.62,-.215),.038)),.006);return su(d,kiste(p,(-.005,.56,-.40),(.10,.06,.15),.03),.02)
feld('tunnel',tunnel,(-.14,.28,-.58),(.13,.65,.42),.005,'kunst',12000)
GL=V(-.005,.545,.13);GK=V(-.005,.715,.085)
def sack(p):
    y=(p[...,1]-.555)/.11;t=np.clip(y,0,1);r=.066*(1-t)**1.3+.012;c=GL+(GK-GL)*t[...,None];q=p-c;q=np.abs(q);d=np.maximum(q[...,0],q[...,2])*.55+np.sqrt(q[...,0]**2+q[...,2]**2)*.45;return np.maximum(d-r-.0025*np.sin(y*26+np.arctan2(q[...,0],q[...,2])),np.maximum(-y,y-1)*.11)*.7
feld('sack',sack,(-.085,.55,.04),(.075,.68,.21),.0022,'leder',7000)
feld('knauf',lambda p:su(elli(p,GK+V(0,.018,0),(.024,.030,.026)),kapsel(p,GL,GK,.0065),.02),(-.04,.63,.04),(.04,.77,.14),.0016,'leder',6000)
feld('knaufring',lambda p:zyl(p,GK-V(0,.014,-.004),GK-V(0,.006,-.002),.0165,.002),(-.03,.69,.05),(.03,.72,.13),.0014,'alu',2000)
# ---------- Lenkrad (eigener Knoten, lokal: x, hoch, zum Fahrer) ----------
def kranz(p):
    x,y,z=p[...,0],p[...,1],p[...,2];a=np.arctan2(y,x);r=np.sqrt(x*x+y*y)
    d=np.sqrt(((r-LR)*1.0)**2+(z*.94)**2)-.0162
    for w in(math.radians(16),math.radians(164)):d=d-.0022*np.exp(-((a-w)/.16)**2)          # Daumenauflagen
    d=d+.0010*np.exp(-(((np.abs(np.abs(a)-math.pi/2)-.95))/.008)**2);return d                # Ledernähte quer
def nabe(p):
    x,y,z=p[...,0],p[...,1],p[...,2];pr=poly2(x,y,[(-.040,.030),(0,.036),(.040,.030),(.036,-.012),(.016,-.044),(-.016,-.044),(-.036,-.012)],.030)
    d=np.maximum(pr,np.abs(z+.012)-.024-.010*(1-np.clip((x*x+y*y)/.005,0,1)));d=su(d,pr+.0,.001);return np.maximum(pr*.9,np.abs(z+.014)-(.030-.20*np.clip(pr+.03,0,1)))*.8
def speiche(p):
    x,y,z=p[...,0],np.copy(p[...,1]),p[...,2];ax_=np.abs(x);h=.030+.020*np.exp(-((ax_-.05)/.03)**2)-.004*np.clip((ax_-.08)/.1,0,1);d=kiste(np.stack([ax_,y-.004,z+.012-.012*np.clip((ax_-.06)/.11,0,1)],-1),(.115,0,0),(.066,.03,.0095),.008);return np.maximum(d,np.abs(y-.004)-h)
B6=.22
feld('lk_kranz',kranz,(-B6,-B6,-.03),(B6,B6,.03),.0026,'leder',26000)
feld('lk_speiche',speiche,(-.19,-.06,-.05),(.19,.06,.03),.0022,'kunst2',9000)
feld('lk_nabe',nabe,(-.085,-.09,-.06),(.085,.08,.04),.0019,'leder',14000)
def unten(p):
    x,y,z=np.abs(p[...,0]),p[...,1],p[...,2];t=np.clip((-.05-y)/.12,0,1);cx=.020+.016*t;d=np.maximum(np.abs(x-cx)-(.0095+.002*t),np.abs(z+.008+.002*t)-.0045);return np.maximum(d,np.maximum(y+.050,-.176-y))-.0012
feld('lk_alu',unten,(-.06,-.19,-.03),(.06,-.03,.01),.0018,'alu',5000)
feld('lk_zier',lambda p:np.maximum(np.abs(poly2(p[...,0],p[...,1],[(-.040,.030),(0,.036),(.040,.030),(.036,-.012),(.016,-.044),(-.016,-.044),(-.036,-.012)],.031))-.0009,np.abs(p[...,2]-.0035)-.002),(-.085,-.09,-.005),(.085,.08,.01),.0011,'alu',9000)
bt=[lambda p,a=a,b=b:kiste(p,(a,b,.0045),(.0092,.0066,.004),.0022) for s in(-1,1) for a in(s*.096,s*.118) for b in(.013,-.004)]
teile('lk_tasten',bt,(-.14,-.02,-.004),(.14,.03,.012),.0012,'klavier',9000)
# Ziernaht rund um den Kranz: einzelne Stiche
def stiche():
    v=[];f=[];n=132;S=6
    for i in range(n):
        a=2*math.pi*i/n
        for s in(0,1):
            pts=[]
            for e in(-1,1):
                w=a+e*.0125*(1 if s else -1)*.55+s*.0;ph=(.55 if e>0 else .18);rr=LR-.0172*math.cos(ph);zz=.0172*math.sin(ph)/.94;pts.append(np.array([rr*math.cos(w),rr*math.sin(w),zz]))
            d=pts[1]-pts[0];d/=np.linalg.norm(d);u=np.cross(d,[0,0,1]);u/=np.linalg.norm(u);w=np.cross(d,u);b=len(v)
            for q in pts:
                for k in range(S):
                    t=2*math.pi*k/S;v.append(q+(u*math.cos(t)+w*math.sin(t))*.00075)
            for k in range(S):f.append((b+k,b+(k+1)%S,b+S+(k+1)%S,b+S+k))
            f.append(tuple(range(b,b+S))[::-1]);f.append(tuple(range(b+S,b+2*S)))
    v=np.array(v);return netz('lk_naht',v,f,'naht')
stiche()
# ---------- Hände: links bei 9 Uhr, rechts gespiegelt ----------
# lokal: T = Kranz entlang nach oben, O = nach außen, A = zum Fahrer
def hand(p):
    """p in Lenkradkoordinaten, linke Hand (x>0)"""
    x,y,z=p[...,0],p[...,1],p[...,2];w0=math.radians(4);r=np.sqrt(x*x+y*y);T=(np.arctan2(y,x)-w0)*LR;q=np.stack([T,r-LR,z],-1)
    d=np.full(x.shape,1e9,F)
    fin=[(.0335,.0092,.000),(.0125,.0097,.003),(-.0090,.0093,.002),(-.0295,.0082,-.003)]
    for i,(t,fr,o) in enumerate(fin):
        k=[(t*.86-.002,.0455+o,.018),(t,.0375+o*.7,-.0235),(t*.98,.0085,-.0345),(t*.95,-.0185,-.0215),(t*.93,-.0245,-.0085)]
        f=kapsel(q,k[0],k[1],fr*1.10,fr*1.03)
        for a,b,ra,rb in((k[1],k[2],1.03,.98),(k[2],k[3],.98,.93),(k[3],k[4],.93,.85)):f=su(f,kapsel(q,a,b,fr*ra,fr*rb),.004)
        # Lederfalten an den Gelenken
        f=f+.0007*np.sin((q[...,2]*1.0+q[...,1]*.4)*900+i)*np.exp(-((q[...,2]+.012)/.014)**2)
        d=su(d,f,.0045) if i else f
    hr=kiste(np.stack([q[...,0],q[...,1],q[...,2]],-1),(-.002,.0465,.040),(.0395,.0135,.030),.0125)
    d=su(d,hr,.012)
    d=su(d,elli(q,(-.014,.030,.056),(.026,.018,.024)),.014)                                     # Daumenballen
    d=su(d,kapsel(q,(-.012,.046,.058),(-.050,.056,.100),.026,.0265),.02)                        # Handgelenk
    dm=su(su(kapsel(q,(-.010,.026,.052),(.018,.0125,.0345),.0135,.0125),kapsel(q,(.018,.0125,.0345),(.047,.0045,.0285),.0122,.0112),.006),kapsel(q,(.047,.0045,.0285),(.066,.0025,.0235),.0110,.0090),.005);d=su(d,dm,.007)
    d=d+.0006*np.sin(q[...,0]*760)*np.exp(-((q[...,0]-.046)/.008)**2)*(q[...,1]<.02)
    d=d+.0011*rausch(q,75,2)*np.exp(-((q[...,2]-.055)/.03)**2)
    for t in(-.019,.002,.022):d=d+.0011*np.exp(-((q[...,0]-t)/.0016)**2)*np.exp(-((q[...,2]-.036)/.018)**2)*(q[...,1]>.045)   # Ziernähte Handrücken
    return np.maximum(d,-(kranz(p)-.0002))
feld('lk_handL',hand,(.13,-.11,-.055),(.27,.095,.14),.00175,'handschuh',26000)
def spiegeln(o,name):
    me=o.data;v=[(-a.co.x,a.co.y,a.co.z) for a in me.vertices];f=[tuple(p.vertices)[::-1] for p in me.polygons];n=[(0,0,0)]*len(v)
    for l,cn in zip(me.loops,me.corner_normals):n[l.vertex_index]=(-cn.vector.x,cn.vector.y,cn.vector.z)
    q=netz(name,[(a,c,-b) for a,b,c in v],f,me.materials[0].name,[(a,c,-b) for a,b,c in n]);return q
spiegeln(OBJ[-1],'lk_handR')
# Unterarm mit Ärmel: Ursprung am Handgelenk, zeigt nach +z
def arm(p):
    x,y,z=p[...,0],p[...,1],p[...,2];t=np.clip(z/.34,0,1);a=np.arctan2(y,x);r=np.sqrt(x*x+(y*1.08)**2)
    fa=.0022*np.sin(z*150+2.2*np.sin(a*2+1)+1.4*np.sin(z*40))*np.exp(-z*5)+.0030*np.sin(z*62+1.8*np.sin(a+z*9))*(.35+t)+.0016*np.sin(a*3+z*50)
    R=.0375+.019*t+fa;R=R+.004*np.exp(-((z-.006)/.006)**2);d=np.maximum(r-R,np.maximum(-z,z-.36));return sd(d,np.maximum(r-.031,z-.03),.002)*.8
feld('arm',arm,(-.075,-.075,-.005),(.075,.075,.37),.003,'stoff',14000)
feld('bund',lambda p:np.maximum(np.abs(np.sqrt(p[...,0]**2+(p[...,1]*1.05)**2)-.031-.0012*np.sin(p[...,2]*500))-.002,np.abs(p[...,2]+.004)-.016),(-.045,-.045,-.03),(.045,.045,.02),.0017,'handschuh',6000)
# ---------- Lenksäule, Hebel, Instrumententräger ----------
S0=LC-AX*.035;S1=LC-AX*.30
feld('saeule',lambda p:su(kapsel(p,S0,S1,.040,.062),kiste(p,tuple(LC-AX*.095),(.062,.040,.045),.02,WMAT),.03),(.24,.60,-.05),(.48,.96,.34),.004,'kunst2',7000)
HB=LC-AX*.062
def hebel(p):
    d=1e9
    for s,dy in((1,.012),(-1,.012)):
        a=HB+V(s*.05,dy,0);b=HB+V(s*.155,dy+.030,0)-AX*.006;e=su(kapsel(p,a,b,.0062,.0078),kapsel(p,a+(b-a)*.72,b,.0095,.0088),.006);d=np.minimum(d,e)
    return d
feld('hebel',hebel,(.17,.79,.02),(.55,.93,.09),.0018,'kunst2',8000)
# ---------- Karosserie innen: Rahmen mit Ausschnitten ----------
def kabine(p,o=0.):
    x,y,z=np.abs(p[...,0]),p[...,1],p[...,2]
    e=[x-.735-np.clip(y-.93,-1,1)*0+np.clip(y-.93,0,1)*.36,(y-1.405)+.10*x*x+.05*np.clip(-z-.2,0,2)**2,((z-.80)*.565+(y-.945)*.825),-z-1.25,-y+.25]
    d=e[0]*.94
    for q in e[1:]:d=-su(-d,-q,.05)
    return d-o
def rahmen(p):
    x,y,z=np.abs(p[...,0]),p[...,1],p[...,2];d=np.maximum(kabine(p,.030),-kabine(p))
    sch=poly2(x,y,[(0,.90),(.672,.90),(.655,.965),(.535,1.322),(.47,1.345),(0,1.358)],.0);d=sd(d,np.maximum(sch,-(z-.06)),.012)     # Windschutzscheibe
    sei=poly2(z,y,[(-.50,.945),(.585,.945),(.60,.962),(.135,1.318),(.06,1.335),(-.50,1.335)],.0);d=sd(d,np.maximum(sei,.40-x),.012) # Seitenfenster vorn
    hin=poly2(z,y,[(-1.12,.965),(-.60,.95),(-.60,1.33),(-.92,1.32)],.0);d=sd(d,np.maximum(hin,.40-x),.012)
    hk=poly2(x,y,[(0,.97),(.60,.97),(.50,1.30),(0,1.315)],.0);d=sd(d,np.maximum(hk,z+1.05),.012);return d
feld('rahmen',lambda p:np.maximum(rahmen(p),.90-p[...,1]),(-.80,.88,-1.32),(.80,1.46,.90),.0062,'himmel',46000)
def tuer(p):
    x,y,z=p[...,0],p[...,1],p[...,2];w=.735-.03*np.clip((.95-y)/.4,0,1);d=np.maximum(np.abs(x-w-.012)-.016,np.maximum(np.maximum(y-.945,.33-y),np.maximum(z-.62,-z-.72)))-.006
    br=kiste(p,(.735,.925,-.05),(.028,.026,.66),.018);d=su(d,br,.02)
    al=kiste(p,(.690,.735+0,-.18),(.042,.024,.24),.018);d=su(d,al,.025);d=sd(d,kiste(p,(.688,.765,-.10),(.020,.022,.055),.01),.006)   # Armlehne mit Griffmulde
    d=sd(d,np.maximum(np.abs(poly2(z,y,[(-.52,.79),(.36,.79),(.44,.90),(-.52,.90)],.01))-.0015,-(x-.70)),.002)
    ta=kiste(p,(.70,.45,-.02),(.040,.07,.30),.02);d=su(d,ta,.02);return sd(d,kiste(p,(.70,.50,-.02),(.022,.07,.28),.012),.006)
t_=feld('tuerL',tuer,(.61,.31,-.76),(.79,.97,.68),.005,'kunst',16000);spiegeln(t_,'tuerR')
g_=feld('griffL',lambda p:np.minimum(su(kapsel(p,(.694,.845,.10),(.686,.845,.20),.0065),kiste(p,(.708,.845,.15),(.010,.021,.068),.008),.008),1e9),(.66,.80,.06),(.73,.89,.24),.0017,'alu',5000);spiegeln(g_,'griffR')
# Boden, Fußraum, Spritzwand
feld('boden',lambda p:np.minimum.reduce([kiste(p,(0,.23,-.2),(.72,.03,1.1),.01),kiste(p,(0,.40,.80),(.72,.20,.03),.02),kiste(p,(.43,.30,.70),(.30,.02,.16),.02,[[1,0,0],[0,.82,-.57],[0,.57,.82]])])+.002*rausch(p,160),(-.76,.18,-1.3),(.76,.62,.86),.012,'teppich',9000)
# Pedale: gelochtes Alu
def pedal(cx,cy,cz,w,h,n):
    a=math.radians(52);M=[[1,0,0],[0,math.cos(a),math.sin(a)],[0,-math.sin(a),math.cos(a)]]
    def f(p):
        q=(p-V(cx,cy,cz))@np.array(M,F).T;d=kiste(q,(0,0,0),(w,h,.0045),.004)
        for i in range(n):
            for s in((-.5,.5) if w>.024 else (0,)):d=sd(d,np.maximum(ln(np.stack([q[...,0]-s*w,q[...,1]-(i/(n-1)-.5)*h*1.5],-1))-.0058,np.abs(q[...,2])-.03),.0015)
        return np.minimum(d,kapsel(q,(0,h*.5,.01),(0,h*2.2,.06),.007))
    return f
for nm,c in(('kup',(.445,.40,.50,.033,.030,3)),('bre',(.345,.40,.49,.034,.030,3)),('gas',(.235,.375,.54,.024,.058,6))):feld('pedal_'+nm,pedal(*c),(c[0]-.045,c[1]-.09,c[2]-.09),(c[0]+.045,c[1]+.17,c[2]+.10),.0022,'alu',5000)
# Innenspiegel, Sonnenblenden, Handyhalter
feld('spiegelg',lambda p:su(kiste(p,(0,1.292,.14),(.120,.034,.014),.014,[[.97,0,-.24],[0,1,0],[.24,0,.97]]),kapsel(p,(0,1.30,.155),(0,1.372,.20),.009),.012),(-.14,1.24,.08),(.14,1.40,.24),.003,'kunst2',6000)
feld('blenden',lambda p:np.minimum(kiste(p,(.33,1.362,.06),(.155,.008,.072),.007,[[1,0,0],[0,.98,.17],[0,-.17,.98]]),kiste(p,(-.33,1.362,.06),(.155,.008,.072),.007,[[1,0,0],[0,.98,.17],[0,-.17,.98]])),(-.5,1.33,-.03),(.5,1.395,.15),.004,'himmel',6000)
HC=V(.150,.985,.125);hr=AU-HC;hr=hr/np.linalg.norm(hr);hx=np.cross([0,1,0],hr);hx/=np.linalg.norm(hx);hy=np.cross(hr,hx);HM=np.array([hx,hy,hr],F)
feld('handy',lambda p:kiste(p,HC,(.0375,.079,.0042),.004,HM) if 0 else np.maximum(poly2(((p-HC)@HM.T)[...,0],((p-HC)@HM.T)[...,1],[(-.0285,-.070),(.0285,-.070),(.0285,.070),(-.0285,.070)],.009),np.abs(((p-HC)@HM.T)[...,2])-.0042),(HC[0]-.06,HC[1]-.10,HC[2]-.06),(HC[0]+.06,HC[1]+.10,HC[2]+.06),.0015,'klavier',6000)
def halter(p):
    q=(p-HC)@HM.T;d=np.minimum(kiste(q,(-.042,-.012,-.004),(.005,.020,.010),.004),kiste(q,(.042,-.012,-.004),(.005,.020,.010),.004));d=np.minimum(d,kiste(q,(0,-.012,-.012),(.044,.012,.005),.004));return su(d,kapsel(p,HC-HM[2]*.014-HM[1]*.014,(.135,.905,.235),.008,.014),.01)
feld('halter',halter,(.06,.89,.03),(.24,1.02,.26),.0022,'kunst2',7000)
# Motorhaube, wie man sie über das Brett sieht
n=40;v=[];f=[];no=[]
for i in range(n+1):
    for j in range(n+1):
        z=.86+.86*i/n;x=-.74+1.48*j/n;v.append((x,.945-.02*((z-.86)/.5)-.16*max(0,(z-.95)/.77)**2.2-.10*(abs(x)/.74)**3.2+.012*math.exp(-((abs(x)-.42)/.05)**2)*(1-(z-.86)/1.0),z))
for i in range(n):
    for j in range(n):a=i*(n+1)+j;f.append((a,a+n+1,a+n+2,a+1))
netz('haube',v,f,'lack')
# Wischer
feld('wischer',lambda p:np.minimum.reduce([kapsel(p,(.50,.935,.845),(.02,.957,.800),.0045),kapsel(p,(-.06,.935,.845),(-.50,.957,.800),.0045),kapsel(p,(.50,.925,.86),(.27,.955,.825),.007),kapsel(p,(-.06,.925,.86),(-.28,.955,.825),.007)]),(-.55,.90,.77),(.55,.98,.89),.003,'gummi',6000)
# Sitze (Beifahrer, Lehnen im Rückspiegel)
def sitz(p):
    d=1e9
    for s in(-1,1):
        q=p-V(s*.36,0,0);k=elli(q,(0,.50,-.28),(.25,.10,.27));k=su(k,kiste(q,(0,.46,-.28),(.21,.07,.24),.05),.05);l=kiste(q,(0,.78,-.66),(.20,.29,.05),.05,[[1,0,0],[0,.97,-.24],[0,.24,.97]]);l=su(l,np.minimum(kapsel(q,(.19,.58,-.54),(.17,.95,-.66),.045),kapsel(q,(-.19,.58,-.54),(-.17,.95,-.66),.045)),.05);l=su(l,kiste(q,(0,1.13,-.76),(.11,.075,.04),.035),.01);d=np.minimum(d,su(k,l,.04))
    return d+.0016*np.cos(p[...,0]*120)*(np.abs(np.abs(p[...,0])-.36)<.13)
feld('sitze',lambda p:np.where(p[...,0]>.05,np.maximum(sitz(p),p[...,2]+.52),sitz(p)),(-.64,.34,-.86),(.64,1.25,.02),.0095,'sitz',14000)
# ---------- zusammenbauen: Lenkrad liegt lokal, für das Backen in die Welt drehen ----------
from mathutils import Matrix,Vector
B=lambda v:Vector((float(v[0]),float(-v[2]),float(v[1])));X=B((1,0,0));Y=B(UP);Z=B(AX)
# lokale Achsen der Lenkradteile in Blender: x->x, y->z, z->-y
LM=Matrix.Translation(B(LC))@Matrix(((X.x,-Z.x,Y.x),(X.y,-Z.y,Y.y),(X.z,-Z.z,Y.z))).to_4x4()
lk=[o for o in OBJ if o.name.startswith('lk_')];arm_=[o for o in OBJ if o.name in('arm','bund')]
for o in lk:o.matrix_world=LM
HGL=LC+np.array([1,0,0])*( (LR+.055)*math.cos(math.radians(4)-.045/LR))+UP*((LR+.055)*math.sin(math.radians(4)-.045/LR))+AX*.098
def armstellen(o,hg,el):
    d=np.array(el)-hg;d=d/np.linalg.norm(d);x=np.cross([0,1,0],d);x/=np.linalg.norm(x);y=np.cross(d,x);a,b,c=B(x),B(y),B(d);o.matrix_world=Matrix.Translation(B(hg))@Matrix(((a.x,-c.x,b.x),(a.y,-c.y,b.y),(a.z,-c.z,b.z))).to_4x4()
ELL=(.70,.72,-.50)
for o in arm_:armstellen(o,HGL,ELL)
# ---------- Umgebungsschatten backen ----------
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=32;w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=.42;w.use_nodes=True
bpy.context.view_layer.update()
for o in OBJ:
    for q in bpy.context.selected_objects:q.select_set(False)
    o.select_set(True);bpy.context.view_layer.objects.active=o;a=o.data.color_attributes.new('ao','FLOAT_COLOR','POINT');o.data.color_attributes.active_color=a
    try:bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    except Exception as e:print('AO',o.name,e)
print('AO fertig',round(time.time()-T0),'s',flush=True)
if PREV:
    for o in list(arm_):
        q=o.copy();q.data=o.data;col.objects.link(q);armstellen(q,np.array([2*LC[0]-HGL[0],HGL[1],HGL[2]]),(.02,.72,-.50))
    for m in MAT.values():
        nt=m.node_tree;b=nt.nodes['Principled BSDF']
    w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.66,.8,1);w.node_tree.nodes['Background'].inputs[1].default_value=3
    l=bpy.data.lights.new('s','SUN');l.energy=3;l.angle=.02;lo=bpy.data.objects.new('s',l);lo.rotation_euler=(math.radians(50),0,math.radians(-140));col.objects.link(lo)
    c=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',c);col.objects.link(co);sc.camera=co;c.clip_start=.02;c.sensor_fit='VERTICAL';c.angle=math.radians(88);co.location=B(AU);d=B(V(0,-.36,1));co.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x=462;sc.render.resolution_y=1000;sc.cycles.samples=16;sc.cycles.use_denoising=True;sc.view_settings.view_transform='AgX';sc.render.filepath=PREV;bpy.ops.render.render(write_still=True)
    for o in [q for q in col.objects if q.name.startswith(('arm.','bund.','s','c')) and q not in OBJ]:bpy.data.objects.remove(o)
# ---------- Ausgabe: je Material ein Netz; Lenkrad und Arm eigene Knoten ----------
for o in lk+arm_:o.matrix_world=Matrix.Identity(4)
def zus(l,name):
    with bpy.context.temp_override(active_object=l[0],selected_editable_objects=l,selected_objects=l,object=l[0]):bpy.ops.object.join()
    l[0].name=name
zus(lk,'lenkrad');zus(arm_,'arm');ha=[o for o in OBJ if o.name=='haube'] if 0 else [];rest=[o for o in col.objects if o.type=='MESH' and o.name not in('lenkrad','arm')];zus(rest,'innen')
bpy.ops.export_scene.gltf(filepath=ZIEL,export_format='GLB',export_yup=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_texcoords=False,export_normals=True,export_animations=False,export_cameras=False,export_lights=False)
import os;print('fertig',os.path.getsize(ZIEL)//1024,'KB',round(time.time()-T0),'s')
