"""Baut data.json für die Mäder-Fahrt.
Aufruf: python3 build-data.py <ordner mit osm_*.xml> <ordner mit Overture-parquet> <ordner mit terrarium-Kacheln> <vog>
<vog> enthält haus.json (haus.py), gruen.json (boden.py) sowie adressen.json und solardaecher.json vom VoGIS-WFS.
Quellen: OpenStreetMap (ODbL), Overture Maps (ODbL), Land Vorarlberg - data.vorarlberg.gv.at, Terrain Tiles/Terrarium (AWS Open Data)."""
import sys,glob,json,math,heapq,random,re,os
import xml.etree.ElementTree as X
import numpy as np, pyarrow.parquet as pq
from PIL import Image
import shapely
from shapely import wkb
from shapely.geometry import Point,LineString,Polygon,box,shape
from shapely.strtree import STRtree
OSM,OV,DEM,VOG=sys.argv[1:5]; random.seed(6841)
W,S,E,N=9.595,47.338,9.640,47.365; LO,LA=(W+E)/2,(S+N)/2
KX=111320*math.cos(math.radians(LA)); KY=111195
P=lambda lo,la:((lo-LO)*KX,(LA-la)*KY)          # x Ost, z Süd, Meter
X0,Z0=P(W,N); X1,Z1=P(E,S); BOX=box(X0,Z0,X1,Z1)
# --- Höhen
tiles={}
def dem(lo,la,z):
    n=2**z; fx=(lo+180)/360*n*256-.5; fy=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n*256-.5
    def px(i,j):
        k=(z,i//256,j//256)
        if k not in tiles: tiles[k]=np.asarray(Image.open(f'{DEM}/{z}_{k[1]}_{k[2]}.png').convert('RGB')).astype(float)
        r,g,b=tiles[k][j%256,i%256]; return r*256+g+b/256-32768
    i,j=math.floor(fx),math.floor(fy);u,v=fx-i,fy-j
    return (px(i,j)*(1-u)+px(i+1,j)*u)*(1-v)+(px(i,j+1)*(1-u)+px(i+1,j+1)*u)*v
G=20; nx=math.ceil((X1-X0)/G)+1; nz=math.ceil((Z1-Z0)/G)+1
H=np.array([[dem(LO+(X0+i*G)/KX,LA-(Z0+j*G)/KY,14) for i in range(nx)] for j in range(nz)])
for _ in range(2):
    q=np.pad(H,1,mode='edge'); H=(q[1:-1,1:-1]*4+(q[:-2,1:-1]+q[2:,1:-1]+q[1:-1,:-2]+q[1:-1,2:])*2+q[:-2,:-2]+q[2:,2:]+q[:-2,2:]+q[2:,:-2])/16
BASE=float(np.percentile(H,20)); H-=BASE
def hy(x,z):
    a=min(max((x-X0)/G,0),nx-1.001);b=min(max((z-Z0)/G,0),nz-1.001);i,j=int(a),int(b);u,v=a-i,b-j
    p,q,r,s=H[j,i],H[j,i+1],H[j+1,i],H[j+1,i+1]
    return p+(q-p)*u+(r-p)*v if u+v<=1 else s+(r-s)*(1-u)+(q-s)*(1-v)
FG=500; FR=20000; fn=2*FR//FG+1
far=[round(dem(LO+(-FR+i*FG)/KX,LA-(-FR+j*FG)/KY,10)-BASE) for j in range(fn) for i in range(fn)]
# --- OSM
nd={};wy={};pt={}
for f in glob.glob(OSM+'/osm_*.xml'):
    r=X.parse(f).getroot()
    for e in r.iter('node'):
        nd[e.get('id')]=P(float(e.get('lon')),float(e.get('lat')))
        t={a.get('k'):a.get('v') for a in e.findall('tag')}
        if t: pt[e.get('id')]=t
    for e in r.findall('way'):
        wy[e.get('id')]=([a.get('ref') for a in e.findall('nd')],{a.get('k'):a.get('v') for a in e.findall('tag')})
WD=dict(motorway=11,motorway_link=6,trunk=9,primary=8,secondary=7.4,tertiary=6.6,residential=5.4,unclassified=5.2,living_street=5,service=3.8,track=2.8,pedestrian=4,cycleway=2.6,path=1.6,footway=1.8)
DR={'motorway','motorway_link','trunk','primary','secondary','tertiary','residential','unclassified','living_street','service'}
idx={};xy=[];ways=[]
inb=lambda p:X0<=p[0]<=X1 and Z0<=p[1]<=Z1
for i,(ns,t) in wy.items():
    c=t.get('highway')
    if c not in WD or t.get('area')=='yes': continue
    tun=t.get('tunnel') not in(None,'no')
    pts=[n for n in ns if n in nd]
    L=LineString([nd[n] for n in pts]).length if len(pts)>1 else 0
    if tun and (L>150 or c not in DR): continue
    run=[]
    def flush():
        if len(run)>1:
            ids=[]
            for n in run:
                if n not in idx: idx[n]=len(xy); xy.append(nd[n])
                ids.append(idx[n])
            ow=t.get('oneway')
            if ow=='-1': ids.reverse()
            ms=t.get('maxspeed','')
            ways.append(dict(c=c,w=WD[c],n=t.get('name') or t.get('ref') or '',s=int(ms) if ms.isdigit() else 0,
              o=int(ow in('yes','1','-1') or c=='motorway' or t.get('junction')=='roundabout'),b=int(t.get('bridge') not in(None,'no')),
              l=int(t['layer']) if re.fullmatch(r'-?\d+',t.get('layer','')) else 0,
              d=int(c in DR and t.get('access') not in('private','no') and t.get('service') not in('driveway','parking_aisle')),p=ids))
    for n in pts:
        if inb(nd[n]): run.append(n)
        else: flush();run=[]
    flush()
# --- Brücken anheben, Rampen auslaufen lassen
gy=[hy(*p) for p in xy]; Y=gy[:]
ln=[LineString([xy[i] for i in w['p']]) for w in ways]; tr=STRtree(ln); grp=lambda w:w['c']=='motorway'
adj={}
for w in ways:
    for a,b in zip(w['p'],w['p'][1:]):
        d=math.dist(xy[a],xy[b]); adj.setdefault(a,[]).append((b,d,grp(w)));adj.setdefault(b,[]).append((a,d,grp(w)))
hq=[];lifted=0
for k,w in enumerate(ways):
    if not w['b']: continue
    top=max(gy[w['p'][0]],gy[w['p'][-1]])
    for m in tr.query(ln[k]):
        o=ways[m]
        if m!=k and o['c'] in DR and o['l']<max(w['l'],1) and not o['b'] and ln[k].crosses(ln[m]) and not set(o['p'])&set(w['p']):
            q=ln[k].intersection(ln[m]).centroid; top=max(top,hy(q.x,q.y)+5.4);lifted+=1
    if top<max(gy[w['p'][0]],gy[w['p'][-1]])+.5: 
        for i in w['p']: Y[i]=max(Y[i],gy[i])
        continue
    for i in w['p']:
        if top>Y[i]: Y[i]=top;heapq.heappush(hq,(-top,i,grp(w)))
while hq:
    y,i,g=heapq.heappop(hq);y=-y
    if y<Y[i]-1e-6: continue
    for j,d,e in adj.get(i,[]):
        if e!=g: continue
        v=y-d*(.03 if g else .07)
        if v>Y[j]+.05: Y[j]=v;heapq.heappush(hq,(-v,j,g))
# --- Overture
def ov(n): return pq.read_table(f'{OV}/{n}.parquet').to_pylist()
def geo(r): return shapely.transform(wkb.loads(r['geometry']),lambda a:np.column_stack([(a[:,0]-LO)*KX,(LA-a[:,1])*KY]))
polys=lambda g:[p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>4]
fl=lambda cs,k=1:[round(float(v),k) for c in cs for v in c[:2]]
ROOFS={'residential','house','detached','apartments','farm','barn','semidetached_house','terrace','garage','shed','farm_auxiliary','church','chapel','school','kindergarten','hotel',None}
bl=[];bg=[];dl=[l for l,w in zip(ln,ways) if w['d']];dtree=STRtree(dl)
R2=lambda v:round(float(v),2)
def teil(t,w,g):
    """Dachteil in Weltkoordinaten: [x,z,ex,ez,l,h,typ,...], First immer längs; Höhen über Boden"""
    a,b,l,h=t['r'];co,si=math.cos(w),math.sin(w);x,z=a*co-b*si,a*si+b*co;m=t['m'];G_,K_=t.get('g',[]),t.get('k',[])
    if m[0]=='g' and m[1]==1:                       # Achsen tauschen: u'=v, v'=-u
        ex,ez=-si,co;l,h=h,l;c=-m[2];G_=[[q[1],-q[0],q[3],q[2],q[4]] for q in G_];K_=[[q[1],-q[0],q[2]] for q in K_]
    else: ex,ez=co,si;c=m[2] if m[0]=='g' else 0
    o=[R2(x),R2(z),round(ex,4),round(ez,4),R2(l),R2(h)]
    if m[0]=='f': o+=['f',R2(m[1]-g)]
    elif m[0]=='p': o+=['p',round(m[1],3),round(m[2],3),R2(m[3]-g)]
    else: o+=['g',R2(c),R2(m[3]-g),round(m[4],3),R2(m[5])]
    return o,[[len(bl)*0]+[R2(v) for v in q[:4]]+[R2(q[4]-g)] for q in G_],[[0]+[R2(v) for v in q] for q in K_]
for o in json.load(open(VOG+'/haus.json')):
    p=Polygon(o['p']);a=p.area;v=o.get('ov') or {};c=v.get('class');nm=o.get('n') or '';fnr=v.get('num_floors')
    b=dict(p=fl(list(p.simplify(.1).exterior.coords)[:-1]),y=round(min(hy(*k[:2]) for k in p.exterior.coords),1))
    if 'g' in o and (o.get('T') or o.get('st')):
        T=o.get('T') or [];st=o.get('st');gt=o['g']
        if st: b['st']=[[R2(max(2.2,y)),fl(q)] for y,q in st];h=b['st'][0][0];top=max(q[0] for q in b['st'])
        else:
            b['T']=[];b['g']=[];b['s']=[]
            for t in T:
                q,G_,K_=teil(t,o['w'],gt);i=len(b['T']);b['T'].append(q)
                b['g']+=[[i]+k[1:] for k in G_];b['s']+=[[i]+k[1:] for k in K_ if abs(k[1])<q[4]-.3 and abs(k[2])<q[5]-.3]
            def traufe(q): return q[7] if q[6]=='f' else q[9]-abs(q[7])*q[4]-abs(q[8])*q[5] if q[6]=='p' else q[8]-q[9]*(q[5]+abs(q[7]))
            hp=max(b['T'],key=lambda q:q[4]*q[5]);h=max(2.1,traufe(hp));top=max(q[7] if q[6]=='f' else q[9] if q[6]=='p' else q[8] for q in b['T'])
            if not b['g']: del b['g']
            b['s']=sorted(b['s'],key=lambda k:-k[3])[:3]
            if not b['s']: del b['s']
        if top<1.6: continue                         # abgerissen oder noch nicht gebaut
        # Fehlhöhen (Baum über der Hütte) abfangen
        if a<30 and h>5:
            b.pop('T',0);b.pop('g',0);b.pop('s',0);h=2.6;b['st']=[[2.6,b['p']]]
    else:                                             # Schweiz: keine Höhenkacheln, Dach geschätzt
        h=v.get('height') or (fnr*3+.4 if fnr else None) or (2.6 if a<45 or c in('garage','shed','carport') else 5.8 if a<420 else 7.5)
        mr=p.minimum_rotated_rectangle;q=list(mr.exterior.coords)[:4]
        if a/max(mr.area,1)>.74 and 14<a<520 and v.get('roof_shape') not in('flat','skillion') and c in ROOFS:
            d1,d2=math.dist(q[0],q[1]),math.dist(q[1],q[2]);A,B=(q[0],q[1]) if d1>d2 else (q[1],q[2]);l,hh=max(d1,d2)/2,min(d1,d2)/2;b['T']=[[R2(mr.centroid.x),R2(mr.centroid.y),round((B[0]-A[0])/(2*l),4),round((B[1]-A[1])/(2*l),4),R2(l),R2(hh),'g',0,R2(h+hh*.6),.6,0]]
        else: b['st']=[[R2(h),b['p']]]
    kind=3 if c in('church','chapel') or 'Bartholom' in nm or nm=='St. Rochus' else 2 if (v.get('subtype') in('industrial','commercial') or a>900) and not re.search('schule|halle|Saal|Kindergarten',nm) else 1 if a<48 or (c in('garage','shed') and a<90) else 0
    over=max((dl[i].intersection(p).length for i in dtree.query(p)),default=0)
    if over>2.5:
        kind=4;b.pop('T',0);b.pop('g',0);b.pop('s',0);h=max(h if h<9 else 5.2,5.2);b['st']=[[h,b['p']]]
    b.update(h=round(h,1),k=kind)
    for nt,tz,tw in(('Bartholom',(453.2,238.7),(2.3,19.6,31.6)),('St. Rochus',(-266.1,788.8),(1.3,11.5,15.7))):   # Kirchtürme
        if nt in nm and len(b.get('T',[]))>2:
            b['T']=[q for q in b['T'] if math.dist(q[:2],tz)>1.2];q=b['T'][0];b['tu']=[*tz,q[2],q[3],*tw];b.pop('g',0);b.pop('s',0);b['T']=[t if t[6]=='g' else t[:6]+['f',4.6 if tw[0]>2 else 3.4] for t in b['T']]
    if o.get('c'): b['c']=[round(q) for q in o['c']]
    if o.get('veg',0)>25: b['v']=1
    if kind!=4 and any(dl[i].distance(p)<1.3 for i in dtree.query(p.buffer(1.3))): b['x']=1
    if nm: b['n']=nm
    bl.append(b);bg.append(p)
btree=STRtree(bg); rd=[l.buffer(w['w']/2+1.6) for l,w in zip(ln,ways)]; rtree=STRtree(rd)
free=lambda x,z,m=2.5:not any(bg[i].distance(Point(x,z))<m for i in btree.query(Point(x,z).buffer(m))) and not any(rd[i].contains(Point(x,z)) for i in rtree.query(Point(x,z)))
area=[];wat=[];lin=[];trees=[];wood=[]
for r in ov('land_use'):
    c=r['class'];k={'meadow':'m','grass':'g','farmland':'f','garden':'g','pitch':'p','residential':'r','orchard':'o','vineyard':'o','cemetery':'c','industrial':'i','commercial':'i','retail':'i','school':'r','playground':'c','quarry':'q','park':'g','recreation_ground':'g','plant_nursery':'o','allotments':'g','farmyard':'r'}.get(c)
    if k: area+=[(p.area,k,p) for p in polys(geo(r).intersection(BOX))]
gr=json.load(open(VOG+'/gruen.json'))
from scipy.spatial import cKDTree
BN=cKDTree([q[:2] for q in gr['baum']]);wald=[]
for r in ov('land'):
    g=geo(r);c=r['class']
    if g.geom_type=='Point' and c=='tree':
        if BOX.contains(g) and BN.query((g.x,g.y))[0]>6: wald.append((g.x,g.y))
    elif c in('forest','wood','scrub'):
        for p in polys(g.intersection(BOX)): area.append((p.area,'w',p));wood.append((p,170 if c!='scrub' else 90))
    elif c=='tree_row' and 'Line' in g.geom_type:
        g=g.intersection(BOX)
        for l in getattr(g,'geoms',[g]):
            for i in range(int(l.length//9)):
                q=l.interpolate(i*9+4)
                if BN.query((q.x,q.y))[0]>7: wald.append((q.x,q.y))
for r in ov('water'):
    g=geo(r).intersection(BOX)
    if g.is_empty: continue
    wat+=[p for p in polys(g)]
    for l in getattr(g,'geoms',[g]):
        if l.geom_type=='LineString' and r['subtype']!='river': lin.append([{'ditch':1.4,'drain':1.4,'stream':3,'canal':5}.get(r['class'],2)]+fl(l.simplify(.5).coords))
wt=STRtree(wat); wet=lambda x,z:any(wat[i].contains(Point(x,z)) for i in wt.query(Point(x,z)))
def scatter(p,per,s,cap):
    a,b,c,d=p.bounds;n=min(cap,int(p.area/per));o=0
    for _ in range(n*4):
        x,z=random.uniform(a,c),random.uniform(b,d)
        if o<n and p.contains(Point(x,z)) and free(x,z) and not wet(x,z): trees.append((x,z,s));o+=1
wt2=[p for p,d in wood];WT=STRtree(wt2)
for x,z in gr['fern']+wald:
    if free(x,z,1) and not wet(x,z) and not any(wt2[i].contains(Point(x,z)) for i in WT.query(Point(x,z))): trees.append((x,z,1 if random.random()<.12 else 0,round(random.uniform(7,14),1),0,90,110,70))
wl=[]
_t=trees;trees=wl
for p,d in wood: scatter(p,d*.42,2,4200)
trees=_t
for x,z,_ in wl:
    if BN.query((x,z))[0]>4: trees.append((x,z,1 if random.random()<.4 else 0,round(random.uniform(11,21),1),0,80,100,62))
nah=0
for x,z,h,r_,t,*c in gr['baum']:
    if free(x,z,.6) and not wet(x,z): trees.append((x,z,t,round(min(h,30),1),round(r_,1),*[round(v) for v in c]));nah+=1
print('echte Bäume',nah,'von',len(gr['baum']))
area.sort(key=lambda t:-t[0])
stops=[];seen=set()
for i,t in pt.items():
    if t.get('highway')=='bus_stop' and t.get('name') and inb(nd[i]): stops.append([t['name'],round(nd[i][0],1),round(nd[i][1],1)])
# --- Hecken, Pools, Solar, Adressen, Schutzwege, Orte
rdn=[l.buffer(w['w']/2+.3) for l,w in zip(ln,ways)];rtn=STRtree(rdn);auf=lambda x,z:any(rdn[i].contains(Point(x,z)) for i in rtn.query(Point(x,z)))
HE=[]
for x,z,dx,dz,l,h,b in gr['hecke']:
    if not any(auf(x+dx*l*t,z+dz*l*t) for t in(-1,-.5,0,.5,1)) and free(x,z,.4) and inb((x,z)): HE+=[round(x,1),round(z,1),round(dx,3),round(dz,3),round(l,1),round(min(h,2.4),1),round(max(b,.25),2)]
PO=[v for x,z,a,b,an,ro in gr['pool'] if free(x,z,1) and not wet(x,z) for v in(round(x,1),round(z,1),round(a,1),round(b,1),round(an,3),ro)]
AU=[v for x,z,an in gr['auto'] if not auf(x,z) and free(x,z,1) and not wet(x,z) for v in(round(x,1),round(z,1),round(an,2))]
SO=[];btree2=STRtree(bg)
for f in json.load(open(VOG+'/solardaecher.json'))['features']:
    g=shapely.transform(shape(f['geometry']),lambda a:np.column_stack([(a[:,0]-LO)*KX,(LA-a[:,1])*KY]))
    for p in polys(g):
        i=max(btree2.query(p),key=lambda i:bg[i].intersection(p).area,default=None)
        if i is None or bg[i].intersection(p).area<.5*p.area: continue
        q=list(p.minimum_rotated_rectangle.exterior.coords);a,b=math.dist(q[0],q[1]),math.dist(q[1],q[2]);cx,cz=p.minimum_rotated_rectangle.centroid.coords[0]
        SO.append([int(i),R2(cx),R2(cz),round((q[1][0]-q[0][0])/a,3),round((q[1][1]-q[0][1])/a,3),R2(a/2),R2(b/2),int('therm' in (f['properties']['typ'] or '')),round(p.area/(a*b),2)])
SN=[];ADR=dict(s=SN,o=[],a=[]);gm=ADR['o'];ohne=0;schon=set()
for f in json.load(open(VOG+'/adressen.json'))['features']:
    q=f['properties'];lo,la=f['geometry']['coordinates'][0][:2];x,z=P(lo,la);nr=(q['hausnr'] or '').strip()
    if not nr or not q['strasse'] or not inb((x,z)) or (q['gemeinde'],q['strasse'],nr) in schon: continue
    schon.add((q['gemeinde'],q['strasse'],nr));pt_=Point(x,z);c=[i for i in btree2.query(pt_.buffer(18)) if bg[i].distance(pt_)<18]
    if not c: ohne+=1;continue
    i=min(c,key=lambda i:bg[i].distance(pt_)+(7 if bl[i]['k']==1 else 0)+(0 if bg[i].area>45 else 3))
    k=(q['strasse'],q['gemeinde'])
    if k not in SN: SN.append(k)
    ADR['a']+=[SN.index(k),nr,round(x,1),round(z,1),int(i)]
print('Adressen',len(ADR['a'])//5,'ohne Haus',ohne,'Straßen',len(SN),'Solar',len(SO),'Hecken',len(HE)//7,'Pools',len(PO)//6,'Autos',len(AU)//3)
ZE=[]
for i,t in pt.items():
    if t.get('highway')=='crossing' and (t.get('crossing') in('zebra','marked','traffic_signals','uncontrolled') or t.get('crossing:markings') not in(None,'no')) and i in idx: ZE.append(idx[i])
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'orte.py')).read())
ORTE=[]
for n,typ,x,z,bg_,fg,unter in ORTE_:
    q=Point(x,z);i=min(range(len(bg)),key=lambda i:bg[i].distance(q)+(0 if bg[i].area>60 else 4))
    if bg[i].distance(q)>12: print('Ort ohne Haus',n,bg[i].distance(q));continue
    ORTE.append([n,typ,int(i),bg_,fg,unter,x,z])
mb=[geo(r) for r in ov('division_area') if (r['names'] or {}).get('primary')=='Mäder']
out=dict(box=[round(v,1) for v in(X0,Z0,X1,Z1)],base=round(BASE,1),grid=[G,nx,nz],h=[round(float(v),1) for v in H.ravel()],far=[FG,fn,far],
 nodes=[round(v,1) for p in xy for v in p],lift=[round(a-b,1) for a,b in zip(Y,gy)],ways=ways,buildings=bl,
 areas=[[k]+[fl(p.simplify(.8).exterior.coords)] for a,k,p in area],water=[[fl(p.simplify(.8).exterior.coords)]+[fl(i.coords) for i in p.interiors] for p in wat],
 lines=lin,trees=[v for t in trees for v in(round(t[0],1),round(t[1],1),*t[2:])],hecken=HE,pools=PO,autos=AU,adr=ADR,solar=SO,zebra=ZE,orte=ORTE,stops=stops,border=fl(polys(mb[0])[0].simplify(3).exterior.coords) if mb else [])
dst=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data.json')
json.dump(out,open(dst,'w'),ensure_ascii=False,separators=(',',':'))
print('KB',os.path.getsize(dst)//1024,'Häuser',len(bl),'mit echtem Dach',sum('T' in b or 'st' in b for b in bl),'Wege',len(ways),'fahrbar',sum(w['d'] for w in ways),'Bäume',len(trees),'Brückenkreuzungen',lifted,'maxLift',max(out['lift']))
print('Höhe',BASE,H.min(),H.max(),'Fern',min(far),max(far)); print('Stops',sorted({s[0] for s in stops})); print('Gemeindegrenze',len(out['border']))

