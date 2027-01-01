import json,re,os,math,time,gzip,urllib.request as u,numpy as np,shapely
from concurrent.futures import ThreadPoolExecutor as P
from pyproj import Transformer
from shapely.geometry import shape,box
from shapely.ops import transform
T=Transformer.from_crs(4326,31254,always_xy=True);os.makedirs('h',exist_ok=True)
X0,X1,Y0,Y1=-55800,-52300,244500,247700
g=[f for f in json.load(open('gebaeudeflaechen.json'))['features']]
ti={}
for f in g:
    s=transform(T.transform,shape(f['geometry']))
    if s.area<12:continue
    m=f['properties']['pgem_name']=='Maeder';b=s.buffer(1.5).bounds
    for i in range(math.floor(b[0]/50),math.floor(b[2]/50)+1):
        for j in range(math.floor(b[1]/50),math.floor(b[3]/50)+1):
            if X0<=i*50<X1 and Y0<=j*50<Y1 and s.buffer(1.5).intersects(box(i*50,j*50,i*50+50,j*50+50)):ti[i,j]=ti.get((i,j),False) or m
K=sorted(ti,key=lambda k:(not ti[k],abs(k[0]*50+54000)+abs(k[1]*50-246000)));print(len(K),sum(ti.values()),flush=True)
B="https://vogis.cnv.at/mapserver/mapserv?map=i_hoehen_und_gelaende_r_wms.map&service=WMS&version=1.1.1&request=GetFeatureInfo&layers=hoehenmodell_oberflaeche_50cm&query_layers=hoehenmodell_oberflaeche_50cm&styles=&srs=EPSG:31254&width=100&height=100&x=50&y=50&info_format=text/plain&radius=bbox&feature_count=100000&bbox="
R=re.compile(r"x = '([-\d.]+)'\s+y = '([-\d.]+)'\s+value_0 = '([-\d.e+]+)'")
def g1(k):
    i,j=k;f=f'h/{i}_{j}.npy'
    if os.path.exists(f):return
    for q in range(3):
        try:
            r=u.urlopen(u.Request(B+f'{i*50},{j*50},{i*50+50},{j*50+50}',headers={'Accept-Encoding':'gzip'}),timeout=90);d=r.read()
            if r.headers.get('Content-Encoding')=='gzip':d=gzip.decompress(d)
            a=np.full((100,100),np.nan,'f4')
            for x,y,v in R.findall(d.decode('latin1')):
                c=int((float(x)-i*50)*2);w=int((j*50+50-float(y))*2)
                if 0<=c<100 and 0<=w<100:a[w,c]=float(v)
            if np.isnan(a).mean()>.5:raise ValueError('leer')
            np.save(f,a);return
        except Exception as e:time.sleep(3);er=e
    print('FEHLT',k,er,flush=True)
with P(3) as p:list(p.map(g1,K))
print('fertig',len(os.listdir('h')))
