"""Mosaike in Spielkoordinaten (x Ost, z Süd) umrechnen"""
import numpy as np,cv2,os,re,math
from pyproj import Transformer
import sys
W,S,E,N=9.595,47.338,9.640,47.365; LO,LA=(W+E)/2,(S+N)/2
KX=111320*math.cos(math.radians(LA)); KY=111195
P=lambda lo,la:((lo-LO)*KX,(LA-la)*KY)
X0,Z0=P(W,N); X1,Z1=P(E,S)
GX0,GX1,GY0,GY1=-55800,-52300,244500,247700
T=Transformer.from_crs(4326,31254,always_xy=True)
r=np.random.default_rng(1);x=r.uniform(X0,X1,4000);z=r.uniform(Z0,Z1,4000);a,b=T.transform(LO+x/KX,LA-z/KY)
B=lambda x,z:np.column_stack([x,z,np.ones_like(x),x*x,x*z,z*z]);A=B(x,z);ca=np.linalg.lstsq(A,a,rcond=None)[0];cb=np.linalg.lstsq(A,b,rcond=None)[0]
if __name__=='__main__':
    print('Affinfehler m',abs(A@ca-a).max(),abs(A@cb-b).max(),ca,cb)
    def warp(src,px,out,interp,bv=0):
        w,h=round((X1-X0)*out),round((Z1-Z0)*out)
        # lokal px -> x,z -> GK -> Quell-px (Pixelmitten)
        o=np.zeros((h,w)+src.shape[2:],src.dtype);xs=X0+(np.arange(w)+.5)/out
        for q in range(0,h,1000):
            zs=Z0+(np.arange(q,min(h,q+1000))+.5)/out;X,Z=np.meshgrid(xs,zs)
            f=lambda c:c[0]*X+c[1]*Z+c[2]+c[3]*X*X+c[4]*X*Z+c[5]*Z*Z
            o[q:q+1000]=cv2.remap(src,((f(ca)-GX0)*px-.5).astype('f4'),((GY1-f(cb))*px-.5).astype('f4'),interp,borderMode=cv2.BORDER_CONSTANT,borderValue=bv)
        return o
    w=(GX1-GX0)*2;h=(GY1-GY0)*2;d=np.full((h,w),-1,'f4')
    for f in os.listdir('h'):
        i,j=map(int,f[:-4].split('_'));q=(i*50-GX0)*2;p=(GY1-(j*50+50))*2
        if 0<=q<w and 0<=p<h:d[p:p+100,q:q+100]=np.nan_to_num(np.load('h/'+f),nan=-1)
    np.save('L_dsm.npy',warp(d,2,2,cv2.INTER_NEAREST,-1))
    if not os.path.exists('L_ef.npy'):
        for n in('ef','ir'):np.save(f'L_{n}.npy',warp(np.load(n+'.npy'),5,4,cv2.INTER_AREA if 0 else cv2.INTER_LINEAR))
    print({n:np.load(f'L_{n}.npy',mmap_mode='r').shape for n in('dsm','ef','ir')})
