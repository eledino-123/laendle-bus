import urllib.request as u,urllib.parse as q,sys,os,time
from concurrent.futures import ThreadPoolExecutor as P
from pyproj import Transformer
B='https://vogis.cnv.at/mapserver/mapserv?';T=Transformer.from_crs(4326,31254,always_xy=True)
import math
la0,lo0=47.3515,9.6175;kx=111320*math.cos(math.radians(la0));ky=110574
c=[T.transform(lo0+x/kx,la0-z/ky) for x in(-1720,1720) for z in(-1530,1530)];x0=math.floor(min(p[0] for p in c)/100)*100;x1=math.ceil(max(p[0] for p in c)/100)*100;y0=math.floor(min(p[1] for p in c)/100)*100;y1=math.ceil(max(p[1] for p in c)/100)*100
print(x0,x1,y0,y1);J=[];st=600
for x in range(x0,x1,st):
    for y in range(y0,y1,st):
        X,Y=min(x+st,x1),min(y+st,y1)
        for n in('oberflaeche','gelaende'):J.append((f'{n}_{x}_{y}.tif',B+f'map=i_hoehen_und_gelaende_r_wms.map&service=WCS&version=2.0.1&request=GetCoverage&coverageId=hoehenmodell_{n}_50cm&format=image/tiff&subset=x({x},{X})&subset=y({y},{Y})'))
        for n in('ef2025_10cm','ir2025_10cm'):J.append((f'{n[:2]}_{x}_{y}.jpg',B+f'map=i_luftbilder_r_wms.map&service=WMS&version=1.1.1&request=GetMap&layers={n}&styles=&srs=EPSG:31254&bbox={x},{y},{X},{Y}&width={(X-x)*5}&height={(Y-y)*5}&format=image/jpeg'))
def g(j):
    f,l=j
    if os.path.exists(f) and os.path.getsize(f)>20000:return
    for k in range(3):
        try:
            d=u.urlopen(l,timeout=60).read()
            if len(d)<3000:print(f,d[:300])
            open(f,'wb').write(d);return
        except Exception as e:time.sleep(2);er=e
    print('FEHLT',f,er)
if len(sys.argv)>1:J=J[:4]
t=time.time()
with P(4) as p:list(p.map(g,J))
print(len(J),time.time()-t)
