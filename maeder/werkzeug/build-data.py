"""Baut data.json für die Mäder-Fahrt.
Aufruf: python3 build-data.py <ordner mit osm_*.xml> <ordner mit Overture-parquet> <ordner mit terrarium-Kacheln>
Quellen: OpenStreetMap (ODbL), Overture Maps (ODbL), Terrain Tiles/Terrarium (AWS Open Data)."""
import sys,glob,json,math,heapq,random,re,os
import xml.etree.ElementTree as X
import numpy as np, pyarrow.parquet as pq
from PIL import Image
import shapely
from shapely import wkb
from shapely.geometry import Point,LineString,box
from shapely.strtree import STRtree
OSM,OV,DEM=sys.argv[1:4]; random.seed(6841)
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
for r in ov('building'):
    g=geo(r)
    if not BOX.contains(g.centroid): continue
    nm=(r['names'] or {}).get('primary') or ''
    for p in polys(g):
        p=p.simplify(.25); a=p.area; c=r['class']; fnr=r['num_floors']
        if a<9 or p.geom_type!='Polygon': continue
        h=r['height'] or (fnr*3+.4 if fnr else None)
        if not h or h<2.2: h=2.6 if a<45 or c in('garage','shed','carport') else 5.8 if a<420 else 7.5
        mr=p.minimum_rotated_rectangle; q=list(mr.exterior.coords)[:4]
        ra=a/max(mr.area,1); gable=c in ROOFS and r['roof_shape'] not in('flat','skillion') and a<520 and ra>.74 and a>14
        if c in('church','chapel'): gable=True; h=max(h,8 if c=='church' else 4)
        if gable: h=max(2.3,h-(min(math.dist(q[0],q[1]),math.dist(q[1],q[2]))*.2 if r['height'] else 0))
        kind=3 if c in('church','chapel') else 2 if (r['subtype'] in('industrial','commercial') or a>900) else 1 if a<45 or c in('garage','shed') else 0
        over=max((dl[i].intersection(p).length for i in dtree.query(p)),default=0)
        if over>2.5: kind=4;gable=False;h=max(h if h<9 else 5.2,5.2)   # Dach über der Straße (Zoll, Tankstelle)
        b=dict(p=fl(list(p.exterior.coords)[:-1]),h=round(h,1),y=round(min(hy(*k[:2]) for k in p.exterior.coords),1),k=kind)
        if gable: b['r']=fl(q)
        if kind!=4 and any(dl[i].distance(p)<1.3 for i in dtree.query(p.buffer(1.3))): b['x']=1
        if nm: b['n']=nm
        bl.append(b);bg.append(p)
btree=STRtree(bg); rd=[l.buffer(w['w']/2+1.6) for l,w in zip(ln,ways)]; rtree=STRtree(rd)
free=lambda x,z,m=2.5:not any(bg[i].distance(Point(x,z))<m for i in btree.query(Point(x,z).buffer(m))) and not any(rd[i].contains(Point(x,z)) for i in rtree.query(Point(x,z)))
area=[];wat=[];lin=[];trees=[];wood=[]
for r in ov('land_use'):
    c=r['class'];k={'meadow':'m','grass':'g','farmland':'f','garden':'g','pitch':'p','residential':'r','orchard':'o','vineyard':'o','cemetery':'c','industrial':'i','commercial':'i','retail':'i','school':'r','playground':'c','quarry':'q','park':'g','recreation_ground':'g','plant_nursery':'o','allotments':'g','farmyard':'r'}.get(c)
    if k: area+=[(p.area,k,p) for p in polys(geo(r).intersection(BOX))]
for r in ov('land'):
    g=geo(r);c=r['class']
    if g.geom_type=='Point' and c=='tree':
        if BOX.contains(g): trees.append((g.x,g.y,1))
    elif c in('forest','wood','scrub'):
        for p in polys(g.intersection(BOX)): area.append((p.area,'w',p));wood.append((p,170 if c!='scrub' else 90))
    elif c=='tree_row' and 'Line' in g.geom_type:
        g=g.intersection(BOX)
        for l in getattr(g,'geoms',[g]):
            for i in range(int(l.length//9)): q=l.interpolate(i*9+4);trees.append((q.x,q.y,1))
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
for p,d in wood: scatter(p,d*.42,2,4200)
for a,k,p in area:
    if k=='o': scatter(p,110,0,200)
for g in random.sample(bg,min(1500,len(bg))):       # Gartenbäume
    a=random.random()*6.28;R=math.sqrt(g.area)/2+random.uniform(5,9);x,z=g.centroid.x+R*math.cos(a),g.centroid.y+R*math.sin(a)
    if BOX.contains(Point(x,z)) and free(x,z) and not wet(x,z): trees.append((x,z,0))
area.sort(key=lambda t:-t[0])
stops=[];seen=set()
for i,t in pt.items():
    if t.get('highway')=='bus_stop' and t.get('name') and inb(nd[i]): stops.append([t['name'],round(nd[i][0],1),round(nd[i][1],1)])
mb=[geo(r) for r in ov('division_area') if (r['names'] or {}).get('primary')=='Mäder']
out=dict(box=[round(v,1) for v in(X0,Z0,X1,Z1)],base=round(BASE,1),grid=[G,nx,nz],h=[round(float(v),1) for v in H.ravel()],far=[FG,fn,far],
 nodes=[round(v,1) for p in xy for v in p],lift=[round(a-b,1) for a,b in zip(Y,gy)],ways=ways,buildings=bl,
 areas=[[k]+[fl(p.simplify(.8).exterior.coords)] for a,k,p in area],water=[[fl(p.simplify(.8).exterior.coords)]+[fl(i.coords) for i in p.interiors] for p in wat],
 lines=lin,trees=[v for t in trees for v in(round(t[0],1),round(t[1],1),t[2])],stops=stops,border=fl(polys(mb[0])[0].simplify(3).exterior.coords) if mb else [])
dst=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data.json')
json.dump(out,open(dst,'w'),ensure_ascii=False,separators=(',',':'))
print('KB',os.path.getsize(dst)//1024,'Häuser',len(bl),'Giebel',sum('r' in b for b in bl),'Wege',len(ways),'fahrbar',sum(w['d'] for w in ways),'Bäume',len(trees),'Brückenkreuzungen',lifted,'maxLift',max(out['lift']))
print('Höhe',BASE,H.min(),H.max(),'Fern',min(far),max(far)); print('Stops',sorted({s[0] for s in stops})); print('Gemeindegrenze',len(out['border']))
print([(b['n'],b['p'][:2]) for b in bl if 'n' in b])
