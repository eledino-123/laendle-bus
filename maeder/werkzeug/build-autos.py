"""Modelliert die Fahrzeuge mit Blender (pip install bpy) und schreibt modelle/*.glb.
Eigene Entwürfe, keine realen Marken. s = Längsachse (vorn +), x = quer, z = hoch.
Aufruf: build-autos.py [klein|kombi|bus] [vorschau-ordner]"""
import bpy,sys,os,math
import numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from scipy.interpolate import PchipInterpolator as PC, splprep, splev
HIER=os.path.dirname(os.path.abspath(__file__));WHAT=sys.argv[1];PREV=sys.argv[2] if len(sys.argv)>2 else None
bpy.ops.wm.read_factory_settings(use_empty=True);col=bpy.context.scene.collection
MAT={}
def mat(n,c,r=.5,m=0,e=0,a=1,coat=0):
    if n in MAT:return MAT[n]
    q=bpy.data.materials.new(n);q.use_nodes=True;b=q.node_tree.nodes.get('Principled BSDF') or q.node_tree.nodes.new('ShaderNodeBsdfPrincipled');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m;b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.04
    if e:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e
    if a<1:b.inputs['Alpha'].default_value=a;q.surface_render_method='BLENDED'
    MAT[n]=q;return q
M=dict(lack=mat('lack',(.02,.09,.42),.32,.25,coat=1),glas=mat('glas',(.02,.03,.03),.04,0,a=.42),plast=mat('plast',(.022,.023,.025),.62),gummi=mat('gummi',(.018,.018,.018),.88),alu=mat('alu',(.62,.63,.65),.28,1),chrom=mat('chrom',(.9,.9,.9),.08,1),
 innen=mat('innen',(.045,.046,.05),.85),stoff=mat('stoff',(.09,.1,.12),.95),linse=mat('linse',(.85,.9,.95),.04,0,a=.22),vorn=mat('vorn',(1,.94,.82),.2,0,2),rueck=mat('rueck',(.45,.005,.01),.12,0,.3,coat=1),blink=mat('blink',(.75,.22,.01),.15,coat=1),schild=mat('schild',(.9,.9,.88),.5),anzeige=mat('anzeige',(.9,.35,.05),.5,0,1),stahl=mat('stahl',(.08,.08,.085),.5,.8))
def obj(name,v,f,m,smooth=True):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(p) for p in v],[],f);me.validate();o=bpy.data.objects.new(name,me);col.objects.link(o);me.materials.append(M[m]);
    import bmesh
    b=bmesh.new();b.from_mesh(me);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(me);b.free()
    if smooth:me.shade_smooth()
    return o
P=lambda s,x,z:(x,-s,z)
def loft(prof,o,name,m,ns=120,nr=22,smin=None,smax=None):
    """prof(s,o)-> Halbring-Stützpunkte [(x,z)], von unten Mitte bis oben Mitte"""
    L0,L1=prof.rng;a=(smin if smin is not None else L0-o);b=(smax if smax is not None else L1+o);t=np.linspace(0,1,ns);ss=a+(b-a)*(.5-.5*np.cos(np.pi*t))*.55+(b-a)*t*.45
    V=[];F=[];K=2*nr-2
    for s in ss:
        h=prof(float(np.clip(s,L0,L1)),o);d=np.r_[0,np.cumsum(np.hypot(*np.diff(h,axis=0).T))];d/=d[-1]
        # gleichmäßige Stützstellen, damit Ringe zueinander passen
        kn=np.linspace(0,1,len(h));u=np.linspace(0,1,nr);xx=PC(kn,h[:,0])(u);zz=PC(kn,h[:,1])(u);xx[0]=xx[-1]=0
        ring=[(x,z) for x,z in zip(xx,zz)]+[(-x,z) for x,z in zip(xx[-2:0:-1],zz[-2:0:-1])]
        for x,z in ring:V.append(P(s-prof.bow(s)*x*x,x,z))
    for i in range(ns-1):
        for j in range(K):F.append((i*K+j,i*K+(j+1)%K,(i+1)*K+(j+1)%K,(i+1)*K+j))
    # Stirnflächen als gewölbtes Netz statt einer großen Fläche
    C=14
    for i,s in((0,ss[0]),(ns-1,ss[-1])):
        rows=[]
        for j in range(nr):
            r=i*K+j;l=i*K+(K-j)%K
            if j in(0,nr-1):rows.append([r]*(C+1));continue
            x0,_,z=V[r];row=[r]
            for q in range(1,C):x=x0*(1-2*q/C);row.append(len(V));V.append(P(s-prof.bow(s)*x*x,x,z))
            rows.append(row+[l])
        for j in range(nr-1):
            for q in range(C):
                f=[];[f.append(e) for e in(rows[j][q],rows[j][q+1],rows[j+1][q+1],rows[j+1][q]) if e not in f]
                if len(f)>2:F.append(tuple(f))
    return obj(name,V,F,m)
def prism(poly,axis,a,b,name='pr',m='plast',r=0,seg=4):
    """poly in (s,z) bei axis x, (x,z) bei axis s; r = Eckradius"""
    p=[Vector(q) for q in poly]
    if r:
        q=[]
        for i,c in enumerate(p):
            u=(p[i-1]-c);v=(p[(i+1)%len(p)]-c);k=min(r,u.length*.45,v.length*.45);A=c+u.normalized()*k;B=c+v.normalized()*k
            for t in np.linspace(0,1,seg+1):q.append(A*(1-t)**2+c*2*t*(1-t)+B*t*t)
        p=q
    n=len(p);g=(lambda q,w:P(q[0],w,q[1])) if axis=='x' else (lambda q,w:P(w,q[0],q[1])) if axis=='s' else (lambda q,w:P(q[0],q[1],w))
    return obj(name,[g(q,a) for q in p]+[g(q,b) for q in p],[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],m,False)
def cyl(s,x0,x1,z,r,name='cy',m='gummi',n=40):return prism([(s+r*math.cos(a),z+r*math.sin(a)) for a in np.linspace(0,2*math.pi,n,endpoint=False)],'x',x0,x1,name,m)
def box(s0,s1,x0,x1,z0,z1,m='plast',bev=.01,name='bx'):
    o=prism([(s0,z0),(s1,z0),(s1,z1),(s0,z1)],'x',x0,x1,name,m)
    if bev:mod(o,'BEVEL',width=bev,segments=2,limit_method='ANGLE');o.data.shade_smooth();sharp(o)
    return o
def apply(o):
    dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg);o.modifiers.clear();old=o.data;o.data=me;return o
def mod(o,t,**k):
    q=o.modifiers.new('m',t)
    for a,b in k.items():setattr(q,a,b)
    return apply(o)
def bo(a,b,op='DIFFERENCE',keep=False):
    for solver in('MANIFOLD','EXACT'):
        q=a.modifiers.new('b','BOOLEAN');q.object=b;q.operation=op;q.solver=solver
        dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(a.evaluated_get(dg));a.modifiers.clear()
        if len(me.polygons) and (op!='DIFFERENCE' or len(me.polygons)!=len(a.data.polygons) or solver=='EXACT'):a.data=me;break
    if not keep:bpy.data.objects.remove(b)
    return a
def dup(o,name=None):
    q=o.copy();q.data=o.data.copy();col.objects.link(q)
    if name:q.name=name
    return q
def setm(o,m):o.data.materials.clear();o.data.materials.append(M[m]);[setattr(p,'material_index',0) for p in o.data.polygons];return o
def sharp(o,ang=32):o.data.set_sharp_from_angle(angle=math.radians(ang))
def normals(o,ref,tol=.0035):
    """Saubere Lackreflexe: Normalen der ungeschnittenen Fläche übernehmen"""
    me=ref.data;bv=BVHTree.FromPolygons([v.co for v in me.vertices],[tuple(p.vertices) for p in me.polygons]);vn=[v.normal.copy() for v in me.vertices];m2=o.data;m2.shade_smooth();fl=[]
    cn=[n.vector.copy() for n in m2.corner_normals]
    for p in m2.polygons:
        c=bv.find_nearest(p.center);on=c[3] is not None and c[3]<tol*2 and abs(p.normal.dot(c[1]))>.9
        for li in p.loop_indices:
            n=p.normal
            if on:
                co=m2.vertices[m2.loops[li].vertex_index].co;q=bv.find_nearest(co)
                if q[3]<tol*2:
                    f=me.polygons[q[2]].vertices;
                    if len(f)<6:
                        w=[1/((me.vertices[i].co-q[0]).length+1e-4) for i in f];n=sum((vn[i]*k for i,k in zip(f,w)),Vector())
                        if n.dot(p.normal)<0:n=-n
            fl.append(n.normalized())
    m2.normals_split_custom_set(fl)
def rad(R,B,name='rad',sp=5):
    """Reifen mit Profil und Leichtmetallfelge, Achse x, Außenseite +x"""
    pr=[(-B/2+.02,R*.66),(-B/2,R*.72),(-B/2-.004,R*.86),(-B/2+.012,R*.955),(-B/2+.03,R*.992),(-.012,R),(-.01,R*.975),(.01,R*.975),(.012,R),(B/2-.03,R*.992),(B/2-.012,R*.955),(B/2+.004,R*.86),(B/2,R*.72),(B/2-.02,R*.66)];n=56;V=[];F=[]
    for i in range(n):
        a=2*math.pi*i/n
        for x,r in pr:V.append((x,-r*math.cos(a),r*math.sin(a)))
    k=len(pr)
    for i in range(n):
        for j in range(k-1):F.append((i*k+j,i*k+j+1,((i+1)%n)*k+j+1,((i+1)%n)*k+j))
    t=obj(name+'_g',V,F,'gummi');sharp(t,40);parts=[t]
    rm=[(B/2-.018,R*.67),(B/2-.008,R*.655),(B/2-.02,R*.62),(-B/2+.02,R*.6),(-B/2+.015,R*.66)];V=[];F=[]
    for i in range(n):
        a=2*math.pi*i/n
        for x,r in rm:V.append((x,-r*math.cos(a),r*math.sin(a)))
    k=len(rm)
    for i in range(n):
        for j in range(k-1):F.append((i*k+j,i*k+j+1,((i+1)%n)*k+j+1,((i+1)%n)*k+j))
    e=obj(name+'_f',V,F,'alu');sharp(e,40);parts.append(e)
    for i in range(sp):
        for off in(-.13,.13):
            o=prism([(-.024,R*.1),(.024,R*.1),(.016,R*.63),(-.016,R*.63)],'x',B/2-.05,B/2-.022,'sp','alu');mod(o,'BEVEL',width=.006,segments=2);o.data.shade_smooth();sharp(o);o.data.transform(Matrix.Rotation(2*math.pi*i/sp+off,4,'X'));parts.append(o)
    parts.append(cyl(0,B/2-.06,B/2-.012,0,R*.17,'nb','alu',24));d=cyl(0,-.01,.012,0,R*.46,'bs','stahl',32);parts.append(d);b=cyl(0,-B/2+.02,-B/2+.03,0,R*.6,'bk','stahl',24);parts.append(b)
    for i in range(5):
        a=2*math.pi*(i+.5)/5;parts.append(cyl(R*.1*math.cos(a),B/2-.02,B/2-.008,R*.1*math.sin(a),.008,'mu','stahl',6))
    return join(parts,name)
def join(l,name):
    for o in bpy.context.selected_objects:o.select_set(False)
    with bpy.context.temp_override(active_object=l[0],selected_editable_objects=l,selected_objects=l,object=l[0]):bpy.ops.object.join()
    l[0].name=name;return l[0]
class Prof:
    def __init__(s,c):s.c=c;s.rng=(c['top'][0][0],c['top'][-1][0]);s.f={k:PC(*np.array(sorted(c[k])).T) for k in('top','gurt','unten','breit')};s.dach=c['dach']
    def bow(s,q):
        a,b=s.rng;return s.c['bug']*max(0,(q-.2*b)/(.8*b))**2-s.c['heck']*max(0,(q-.35*a)/(.65*a))**2
    def __call__(s,q,o):
        a,b=s.rng;t,g,u,w=(float(s.f[k](q)) for k in('top','gurt','unten','breit'));e=min(b-q,q-a);rr=.10;end=1-(1-math.sqrt(max(0,1-(1-min(1,e/rr))**2)))*.13
        mid=(t+u)/2;hh=lambda z:mid+(z-mid)*(1-(1-end)*1.2)+np.sign(z-mid)*o;w=w*end+o;k=np.clip((t-g)/.42,0,1);wr=w*(.93-(.93-s.dach)*k)
        zs=u+(g-u)*.52
        return np.array([(0,hh(u)),(w*.55,hh(u)),(w*.86,hh(u)),(w*.95,hh(u+.035)),(w*.982,hh(u+(zs-u)*.5)),(w,hh(zs)),(w*.992,hh(g-.07)),(w*.965,hh(g-.012)),(w*(.95-.02*k),hh(g+(t-g)*.10)),(wr+(w*.93-wr)*.45,hh(g+(t-g)*.5)),(wr,hh(g+(t-g)*.84)),(wr*.88,hh(t-(t-g)*.055-.004)),(wr*.5,hh(t-.004)),(0,hh(t))])
def pkw(c):
    p=Prof(c);W=c['W']/2;outer=loft(p,0,'ref','lack');body=dup(outer,'karosserie');a,b=p.rng;R=c['R'];ax=c['achse'];out=[]
    cab=Prof(c);inn=loft(cab,-.045,'inn','innen',smin=c['kab'][0],smax=c['kab'][1]);cut=box(c['kab'][0]-.3,c['kab'][1]+.3,-1.2,1.2,-.2,c['boden'],bev=0);inn=bo(inn,cut)
    fen=[(q,'x',-1.3,1.3) for q in c['fenster']]+[(c['front'],'s',c['frontab'],b+.2),(c['heckf'],'s',a-.3,c['heckab'])]
    glas=loft(p,-.006,'glas','glas');gi=loft(p,-.014,'gi','glas');glas=bo(glas,gi)
    pr=[prism(q,k,u,v,r=.05) for q,k,u,v in fen];alle=pr[0];
    gl=[bo(dup(glas),dup(q),'INTERSECT') for q in pr];bpy.data.objects.remove(glas)
    # schwarze Fensterrahmen: etwas größerer Ausschnitt, dünn aufgesetzt
    for (q,k,u,v),o in zip(fen,pr):
        cen=Vector((sum(e[0] for e in q)/len(q),sum(e[1] for e in q)/len(q)));big=[tuple(cen+(Vector(e)-cen)*(1+.045/max(.2,(Vector(e)-cen).length))) for e in q];s1=loft(p,.0015,'rh','plast');s2=loft(p,-.02,'rh2','plast');s1=bo(s1,s2);r=bo(s1,prism(big,k,u,v,r=.06),'INTERSECT');r=bo(r,o,keep=True);normals(r,outer);out.append(r)
    bo(body,inn)
    for o in pr:bo(body,o)
    for s in ax:
        for sd in(-1,1):bo(body,cyl(s,sd*(W-.24),sd*(W+.2),R,R+.055,n=56))
        for sd in(-1,1):   # Radlaufkante
            o=loft(p,.007,'rl','plast');o=bo(o,cyl(s,sd*(W-.12),sd*(W+.3),R,R+.082,n=56),'INTERSECT');o=bo(o,cyl(s,-2,2,R,R+.052,n=56));o=bo(o,box(s-1,s+1,-2,2,-.2,c['unten'][3][1]+.0,bev=0));normals(o,outer,.008);out.append(o)
        out.append(cyl(s,-W+.25,W-.25,R,.05,'achse','stahl',12))
    # Fugen: Türen, Haube, Heckklappe
    def fuge(poly,k,u,v,d=.004):
        for i,q in enumerate(poly[:-1]):
            q0,q1=Vector(q),Vector(poly[i+1]);n=(q1-q0).normalized();n=Vector((-n.y,n.x))*d;e=(q1-q0).normalized()*d;w=prism([tuple(q0-n-e),tuple(q1-n+e),tuple(q1+n+e),tuple(q0+n-e)],k,u,v);g=loft(p,-.012,'fg','plast',ns=60);w=bo(w,g);bo(body,w)
    for q in c['fugen']:
        fuge(q,'x',.2,1.3);fuge(q,'x',-1.3,-.2)
    fuge(c['haube'],'z',.5,1.6);fuge(c['klappe'],'s',a-.3,a+.7)
    # Stoßfänger und Schweller aus Kunststoff
    for s0,s1,z in((b-.62,b+.3,c['stoss']),(a-.3,a+.5,c['stoss']+.02),(ax[1]+.1,ax[0]-.1,c['unten'][3][1]+.075)):
        o=loft(p,.006,'st','plast');o=bo(o,box(s0,s1,-1.3,1.3,-.1,z,bev=0),'INTERSECT')
        for s in ax:o=bo(o,cyl(s,-2,2,R,R+.055,n=56))
        normals(o,outer,.008);out.append(o)
    # Leuchten
    for sd in(-1,1):
        h=[(sd*x,z) for x,z in c['licht']];o=loft(p,-.001,'li','linse');i=loft(p,-.012,'li2','linse');o=bo(o,i);o=bo(o,prism(h,'s',b-.6,b+.3,r=.035),'INTERSECT');normals(o,outer);out.append(o)
        t=prism(h,'s',b-.5,b+.3,r=.035);g=loft(p,-.10,'gr','plast',ns=70);t=bo(t,g);bo(body,t)
        k=loft(p,-.085,'rf','chrom',ns=70);k2=loft(p,-.10,'rf2','chrom',ns=70);k=bo(k,k2);k=bo(k,prism(h,'s',b-.6,b+.3,r=.035),'INTERSECT');out.append(k)
        cx=sum(e[0] for e in h)/len(h);cz=sum(e[1] for e in h)/len(h);sl=c['lichts']
        for dx,rr in((-.045*sd,.05),(.06*sd,.036)):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=10,radius=rr,location=P(sl-abs(dx)*(.6 if dx*sd>0 else 0),cx+dx,cz));q=bpy.context.object;q.scale=(1,.55,1);q.data.materials.append(M['vorn']);q.data.shade_smooth();out.append(q)
        r=[(sd*x,z) for x,z in c['rueckl']];o=loft(p,.004,'rl','rueck');i=loft(p,-.02,'rl2','rueck');o=bo(o,i);o=bo(o,prism(r,'s',a-.3,a+.42,r=.03),'INTERSECT');normals(o,outer,.006);out.append(o)
        o=box(b-.62,b-.55,sd*(W-.05),sd*(W+.004),.56,.585,'blink',.004);out.append(o)
    # Grill, Kennzeichen, Embleme
    gx,g0,g1=c['grill'];o=prism([(-gx,g0),(gx,g0),(gx,g1),(-gx,g1)],'s',b-.4,b+.3,r=.02);g=loft(p,-.05,'g1','plast',ns=70);o=bo(o,g);bo(body,o)
    for z in np.linspace(g0+.012,g1-.012,5):
        o=loft(p,-.012,'gl','plast',ns=70);i=loft(p,-.04,'gi','plast',ns=70);o=bo(o,i);o=bo(o,prism([(-gx,z-.005),(gx,z-.005),(gx,z+.005),(-gx,z+.005)],'s',b-.4,b+.3),'INTERSECT');out.append(o)
    zk=c['kz'];o=box(b+.004,b+.016,-.26,.26,zk[0]-.055,zk[0]+.055,'schild',.003,'kz_v');out.append(o);o=box(a-.02,a-.008,-.26,.26,zk[1]-.055,zk[1]+.055,'schild',.003,'kz_h');out.append(o)
    # Spiegel, Griffe, Wischer, Antenne, Auspuff
    for sd in(-1,1):
        ms,mz=c['spiegel'];o=box(ms-.05,ms+.06,sd*(W-.0),sd*(W+.17),mz-.055,mz+.065,'lack',.032);out.append(o);out.append(box(ms-.056,ms-.046,sd*(W+.02),sd*(W+.155),mz-.04,mz+.052,'chrom',.004));out.append(box(ms-.0,ms+.04,sd*(W-.09),sd*(W+.03),mz-.075,mz-.045,'plast',.01))
        for q in c['griffe']:out.append(box(q[0]-.075,q[0]+.075,sd*(W-.012),sd*(W+.022),q[1]-.013,q[1]+.013,'plast',.009))
    cs,cz=c['wischer']
    for x0,x1 in((-.52,-.02),(.02,.5)):
        v=[P(cs,x0,cz),P(cs-.10,x1,cz+.075)];d=Vector(v[1])-Vector(v[0]);bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=.007,depth=d.length,location=(Vector(v[0])+Vector(v[1]))/2,rotation=d.to_track_quat('Z','Y').to_euler());bpy.context.object.data.materials.append(M['plast']);out.append(bpy.context.object)
    out.append(cyl(0,0,.09,0,.025,'ausp','stahl',14));o=out[-1];o.data.transform(Matrix.Translation(P(a+.16,-.42,.225))@Matrix.Rotation(math.pi/2,4,'Z'))
    # Innenraum
    I=[];sx=.36;fs=c['sitz'];bo_=c['boden']
    for s in fs:
        for x in((-sx,sx) if s==fs[0] else (-.3,.3)):
            I.append(box(s-.24,s+.26,x-.24,x+.24,bo_+.12,bo_+.27,'stoff',.05));o=box(-.07,.06,x-.23,x+.23,0,.56,'stoff',.05);o.data.transform(Matrix.Translation(P(s-.2,0,bo_+.24))@Matrix.Rotation(-.24,4,'X'));I.append(o);o=box(-.05,.04,x-.12,x+.12,.6,.77,'stoff',.035);o.data.transform(Matrix.Translation(P(s-.2,0,bo_+.24))@Matrix.Rotation(-.24,4,'X'));I.append(o)
    ds=c['dash'];o=prism([(ds-.02,bo_+.25),(ds+.42,bo_+.25),(ds+.45,c['dashz']-.06),(ds+.12,c['dashz']),(ds+.02,c['dashz']-.03),(ds-.02,c['dashz']-.12)],'x',-W+.1,W-.1,'dash','innen',r=.03);sharp(o);I.append(o)
    o=prism([(ds-.05,c['dashz']-.02),(ds+.16,c['dashz']-.005),(ds+.14,c['dashz']+.055),(ds-.03,c['dashz']+.05)],'x',.17,.55,'hutze','innen',r=.03);I.append(o)
    out.append(box(ds-.055,ds-.05,.2,.52,c['dashz']-.12,c['dashz']+.02,'anzeige',0,'instrumente'));I.append(box(ds-.03,ds-.015,-.13,.13,c['dashz']-.13,c['dashz']-.02,'plast',.008))
    bpy.ops.mesh.primitive_torus_add(major_segments=48,minor_segments=12,major_radius=.185,minor_radius=.016);lr=[bpy.context.object];lr[0].data.materials.append(M['innen']);lr[0].data.shade_smooth()
    for an in(0,math.pi,-math.pi/2):
        bpy.ops.mesh.primitive_cube_add(size=1);q=bpy.context.object;q.data.transform(Matrix.Rotation(an,4,'Z')@Matrix.Translation((.105,0,-.012))@Matrix.Diagonal((.15,.035,.014,1)));q.data.materials.append(M['innen']);lr.append(q)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.065);q=bpy.context.object;q.data.transform(Matrix.Translation((0,0,-.012))@Matrix.Diagonal((1.15,.95,.45,1)));q.data.materials.append(M['innen']);q.data.shade_smooth();lr.append(q);lk=join(lr,'lenkrad');lk.location=P(ds-.2,sx,c['dashz']-.1);lk.rotation_euler=(math.radians(66),0,0)
    fl=dup(inn) if False else None
    I.append(box(c['kab'][0]+.1,c['kab'][1]-.05,-W+.12,W-.12,bo_-.02,bo_+.01,'innen',0))
    sharp(body);normals(body,outer);setm(body,'lack') if False else None
    for g in gl:normals(g,outer,.012)
    bpy.data.objects.remove(outer)
    join([body]+I+out,'auto');join(gl,'scheiben');r=rad(R,c['RB']);r.name='rad';r.location=(5,0,0);return ax,R,W
KL=dict(W=1.66,R=.285,RB=.175,achse=(1.13,-1.17),dach=.66,bug=.16,heck=.09,boden=.34,kab=(-1.52,.92),
 top=[(-1.74,.86),(-1.70,.98),(-1.60,1.20),(-1.46,1.365),(-1.25,1.425),(-.7,1.462),(-.1,1.445),(.12,1.40),(.45,1.215),(.80,.985),(.92,.935),(1.25,.855),(1.5,.765),(1.66,.67),(1.72,.62)],
 gurt=[(-1.74,.80),(-1.6,.915),(-1.2,.93),(0,.885),(.8,.845),(1.25,.775),(1.55,.68),(1.72,.56)],unten=[(-1.74,.31),(-1.5,.235),(-1.2,.205),(0,.19),(1.2,.2),(1.5,.215),(1.72,.27)],breit=[(-1.74,.735),(-1.5,.79),(-1.1,.822),(0,.83),(1.0,.822),(1.4,.785),(1.72,.70)],
 fenster=[[(.63,.925),(.125,1.325),(-.40,1.365),(-.42,.945)],[(-.50,.95),(-.48,1.365),(-1.08,1.34),(-1.32,1.20),(-1.36,.985)]],front=[(-.67,.94),(.67,.94),(.52,1.355),(-.52,1.355)],frontab=.0,heckf=[(-.58,1.01),(.58,1.01),(.47,1.315),(-.47,1.315)],heckab=-1.38,
 fugen=[[(.66,.33),(.68,.80),(.60,.885)],[(.66,.33),(-.40,.33),(-.455,.60),(-.45,.915)]],haube=[(.93,-.66),(1.60,-.60),(1.60,.60),(.93,.66)],klappe=[(-.62,1.0),(-.60,.60),(.60,.60),(.62,1.0)],stoss=.50,
 licht=[(.40,.575),(.42,.665),(.56,.715),(.70,.72),(.735,.61),(.66,.565)],lichts=1.585,rueckl=[(.60,.68),(.60,.93),(.80,.95),(.85,.70)],grill=(.27,.585,.635),kz=(.40,.52),spiegel=(.62,.965),griffe=[(-.30,.80)],wischer=(.86,.985),sitz=(-.22,-.98),dash=.42,dashz=.92)
KO=dict(KL);KO.update(W=1.80,R=.32,RB=.205,achse=(1.40,-1.30),dach=.68,bug=.2,heck=.07,boden=.34,kab=(-2.06,1.02),
 top=[(-2.30,.88),(-2.26,1.02),(-2.12,1.30),(-1.98,1.42),(-1.5,1.475),(-.7,1.495),(-.05,1.47),(.18,1.42),(.55,1.21),(.95,.99),(1.08,.955),(1.5,.90),(1.95,.80),(2.18,.70),(2.26,.63)],
 gurt=[(-2.3,.82),(-2.1,.93),(-1.5,.94),(0,.90),(.95,.87),(1.5,.82),(2.0,.72),(2.26,.57)],unten=[(-2.3,.33),(-2.0,.25),(-1.4,.20),(0,.18),(1.4,.19),(2.0,.21),(2.26,.27)],breit=[(-2.3,.80),(-2.0,.86),(-1.3,.895),(0,.90),(1.3,.89),(1.9,.84),(2.26,.74)],
 fenster=[[(.71,.945),(.165,1.35),(-.24,1.385),(-.26,.955)],[(-.34,.96),(-.32,1.39),(-1.02,1.385),(-1.14,1.10),(-1.12,.97)],[(-1.22,.975),(-1.12,1.38),(-1.76,1.35),(-1.98,1.12),(-1.96,1.0)]],front=[(-.73,.965),(.73,.965),(.58,1.375),(-.58,1.375)],frontab=.05,heckf=[(-.64,1.03),(.64,1.03),(.53,1.36),(-.53,1.36)],heckab=-1.9,
 fugen=[[(.80,.32),(.82,.82),(.70,.90)],[(.80,.32),(-.22,.32),(-.30,.6),(-.30,.925)],[(-.22,.32),(-.90,.32),(-1.17,.70),(-1.18,.94)]],haube=[(1.12,-.74),(2.08,-.64),(2.08,.64),(1.12,.74)],klappe=[(-.68,1.0),(-.66,.62),(.66,.62),(.68,1.0)],stoss=.50,
 licht=[(.42,.60),(.44,.68),(.66,.735),(.80,.745),(.82,.66),(.62,.60)],lichts=2.08,rueckl=[(.62,.72),(.62,.92),(.86,.95),(.92,.74)],grill=(.33,.575,.665),kz=(.42,.54),spiegel=(.72,.99),griffe=[(-.14,.82),(-1.0,.83)],wischer=(1.02,1.005),sitz=(-.12,-.98),dash=.52,dashz=.94)
def bus():
    L=5.2;W=1.26;c=dict(R=.48);p=[(-.0,.34)];ax=(2.75,-2.35)
    class B:
        rng=(-L,L)
        def bow(s,q):return .05*max(0,q/L)**8
        def __call__(s,q,o):
            e=min(L-q,q+L);k=1-(1-math.sqrt(max(0,1-(1-min(1,e/.16))**2)))*.07;w=W*k+o;t=(3.0-(max(0,(q-4.75)/.45)**2*.12))+o;u=.32-o
            return np.array([(0,u),(w*.6,u),(w*.93,u),(w*.99,u+.05),(w,u+.3),(w,1.0),(w,1.4),(w*.995,1.9),(w*.985,2.4),(w*.96,2.72),(w*.90,t-.10),(w*.8,t-.02),(w*.45,t),(0,t)])
    p=B();ref=loft(p,0,'ref','lack',nr=30);body=dup(ref,'k');out=[];gl=[];inn=loft(p,-.06,'i','innen',smin=-L+.08,smax=L-.07);inn=bo(inn,box(-9,9,-2,2,-1,.42,bev=0));bo(body,inn)
    fen=[];x=-L+.35
    for i in range(6):fen.append([(x,1.32),(x+1.42,1.32),(x+1.42,2.42),(x,2.42)]);x+=1.5
    F=[(q,'x',-2,0) for q in fen]+[(q,'x',0,2) for q in fen]+[([(L-1.3+.05,1.25),(L-.22,1.05),(L-.30,2.45),(L-1.25,2.45)],'x',-2,0),([(-1.12,1.12),(1.12,1.12),(1.06,2.52),(-1.06,2.52)],'s',L-.6,L+.5),([(-.95,1.5),(.95,1.5),(.9,2.4),(-.9,2.4)],'s',-L-.5,-L+.5)]
    # Türen rechts (x<0 ist rechts): große Glasflügel
    T=[(L-1.15,L-.28),(-.45,.75)]
    F=[f for f in F if not(f[1]=='x' and f[3]<=0 and any(min(q[0] for q in f[0])<b+.05 and max(q[0] for q in f[0])>a-.05 for a,b in T))]
    for a,b in T:F+=[([(a,.55),((a+b)/2-.02,.55),((a+b)/2-.02,2.4),(a,2.4)],'x',-2,0),([((a+b)/2+.02,.55),(b,.55),(b,2.4),((a+b)/2+.02,2.4)],'x',-2,0)]
    F.append(([(1.0+.35,1.32),(L-1.35-.1,1.32),(L-1.35-.1,2.42),(1.35,2.42)],'x',-2,0)) if 0 else None
    g=loft(p,-.004,'g','glas',nr=30);g2=loft(p,-.014,'g2','glas',nr=30);g=bo(g,g2)
    for q,k,a,b in F:
        o=prism(q,k,a,b,r=.05);gl.append(bo(dup(g),o,'INTERSECT',keep=True));cen=Vector((sum(e[0] for e in q)/len(q),sum(e[1] for e in q)/len(q)));big=[(e[0]+math.copysign(.035,e[0]-cen.x),e[1]+math.copysign(.035,e[1]-cen.y)) for e in q];r=loft(p,.002,'r','plast',nr=30);r2=loft(p,-.02,'r2','plast',nr=30);r=bo(r,r2);r=bo(r,prism(big,k,a,b,r=.06),'INTERSECT');r=bo(r,o,keep=True);out.append(r);bo(body,o)
    bpy.data.objects.remove(g)
    for s in ax:
        for sd in(-1,1):bo(body,cyl(s,sd*(W-.42),sd*(W+.2),.48,.56,n=48))
        out.append(cyl(s,-1,1,.48,.08,'a','stahl',12))
    sk=loft(p,.004,'sk','plast',nr=30);sk=bo(sk,box(-9,9,-2,2,0,.46,bev=0),'INTERSECT')
    for s in ax:sk=bo(sk,cyl(s,-2,2,.48,.56,n=48))
    out.append(sk)
    for sd in(-1,1):
        for x,m,r in((.98,'vorn',.085),(.76,'vorn',.07)):
            o=cyl(0,-.03,.05,0,r+.02,'l','chrom',24);o.data.transform(Matrix.Translation(P(L-.0,sd*x,.78))@Matrix.Rotation(-math.pi/2,4,'Z'));out.append(o);o=cyl(0,-.02,.055,0,r,'l',m,24);o.data.transform(Matrix.Translation(P(L+.0,sd*x,.78))@Matrix.Rotation(-math.pi/2,4,'Z'));out.append(o)
        out.append(box(-L-.012,-L+.05,sd*.98,sd*1.13,.9,1.35,'rueck',.01));out.append(box(-L-.012,-L+.05,sd*.98,sd*1.13,1.37,1.5,'blink',.01))
        out.append(box(L+.05,L+.12,sd*(W+.02),sd*(W+.2),1.95,2.4,'plast',.03));out.append(box(L-.1,L+.1,sd*(W-.12),sd*(W+.1),2.44,2.49,'plast',.015))
    out.append(box(L+.0,L+.018,-.95,.95,2.6,2.84,'plast',.01));out.append(box(L+.018,L+.022,-.88,.88,2.63,2.81,'schild',0,'ziel'))
    out.append(box(L+.01,L+.03,-.26,.26,.45,.56,'schild',.003));out.append(box(-L-.02,-L-.005,-.26,.26,.62,.73,'schild',.003))
    out.append(box(-1.8,1.6,-.7,.7,2.98,3.14,'lack',.05))
    for sd in(-1,1):
        for s in np.arange(-L+.7,3.2,.82):
            if sd<0 and -.7<s<.95:continue
            out.append(box(s,s+.42,sd*.35,sd*1.12,.82,.92,'stoff',.03));out.append(box(s-.05,s+.02,sd*.35,sd*1.12,.85,1.52,'stoff',.03))
        for s in np.arange(-L+1,4,1.6):out.append(cyl(0,0,1.95,0,.017,'st','anzeige' if 0 else 'blink',8));out[-1].data.transform(Matrix.Translation(P(s,sd*.33,.42))@Matrix.Rotation(-math.pi/2,4,'Y'))
        out.append(box(-L+.4,L-1.4,sd*.55,sd*.75,2.88,2.9,'vorn',0,'licht_i'))
    out.append(box(L-.55,L-.2,-1.1,1.1,.45,1.1,'innen',.05));out.append(box(L-1.2,L-.75,.45,.95,.8,.92,'stoff',.04));out.append(box(L-1.25,L-1.15,.45,.95,.85,1.6,'stoff',.04))
    sharp(body);normals(body,ref);bpy.data.objects.remove(ref);join([body]+out,'auto');join(gl,'scheiben');r=rad(.48,.28,sp=8);r.location=(5,0,0);return ax,.48,W
ax,R,W={'klein':lambda:pkw(KL),'kombi':lambda:pkw(KO),'bus':bus}[WHAT]()
for o in list(col.objects):
    if o.name.split('.')[0] not in('auto','scheiben','rad','lenkrad'):print('übrig',o.name);bpy.data.objects.remove(o)
for o in col.objects:
    if o.type=='MESH':print(WHAT,o.name,len(o.data.polygons),'Flächen')
# vereinfachte Fassung für Ferne und parkende Autos
ls=[dup(o) for o in col.objects if o.name in('auto','scheiben')]
for o in ls:mod(o,'DECIMATE',ratio=.22)
for s in ax:
    for sd in(-1,1):
        w=dup(bpy.data.objects['rad']);mod(w,'DECIMATE',ratio=.16);w.location=(0,0,0);w.data.transform(Matrix.Translation(P(s,sd*(W-.115),R))@Matrix.Rotation(0 if sd>0 else math.pi,4,'Z'));ls.append(w)
join(ls,'lod').location=(0,0,0)
out=os.path.join(HIER,'..','modelle',WHAT+'.glb');bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_texcoords=False,export_apply=True,export_extras=False);print(os.path.getsize(out)//1024,'KB')
if PREV:
    sc=bpy.context.scene;rr=bpy.data.objects['rad']
    for s in ax:
        for sd in(-1,1):q=rr.copy();col.objects.link(q);q.location=P(s,sd*(W-.115),R);q.rotation_euler=(0,0,0 if sd>0 else math.pi)
    rr.hide_render=True;bpy.data.objects['lod'].hide_render=True;w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;nt=w.node_tree;bg=nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground');bg.inputs[0].default_value=(.10,.12,.17,1)
    M['boden']=mat('boden',(.05,.05,.055),.25);obj('b',[(-20,-20,0),(20,-20,0),(20,20,0),(-20,20,0)],[(0,1,2,3)],'boden')
    for loc,e,sz in(((-3,-3,4.5),420,3),((4,2,3.5),260,2.5),((0,5,3),160,2)):
        l=bpy.data.lights.new('l','AREA');l.energy=e;l.size=sz;o=bpy.data.objects.new('l',l);col.objects.link(o);o.location=loc;o.rotation_euler=(-Vector(loc)+Vector((0,0,.6))).to_track_quat('-Z','Y').to_euler()
    sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.render.resolution_x=900;sc.render.resolution_y=560;sc.view_settings.view_transform='AgX';k=2.1 if WHAT=='bus' else 1
    for i,loc in enumerate(((-3.0*k,-4.6*k,1.5*k),(3.2*k,4.4*k,1.7*k))):
        cd=bpy.data.cameras.new('c');cd.lens=42;co=bpy.data.objects.new('c',cd);col.objects.link(co);co.location=loc;co.rotation_euler=(-Vector(loc)+Vector((0,0,.62*k**.5))).to_track_quat('-Z','Y').to_euler();sc.camera=co;sc.render.filepath=f'{PREV}/auto_{WHAT}_{i}.png';bpy.ops.render.render(write_still=True)
