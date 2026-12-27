import bpy,sys,numpy as np
from scipy.ndimage import gaussian_filter as gf
from PIL import Image
im=bpy.data.images.load(sys.argv[1]); im.colorspace_settings.name='Non-Color'; w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(h,w,4)[::-1,:,:3]
k=w/1920; hi=np.clip(a-.62,0,1)
bl=sum(np.stack([gf(hi[...,c],s*k) for c in range(3)],-1)*q for s,q in ((5,.35),(22,.45),(80,.6))); a=1-(1-a)*(1-np.clip(bl,0,1)*.75)
l=a@np.array([.21,.72,.07],np.float32); a=l[...,None]+(a-l[...,None])*1.22
sh=np.clip(1-l*2.1,0,1)[...,None]; a=a+sh*np.array([-.010,.006,.014]); a=a*np.array([.985,1,1.01])
a=np.clip(a,0,1); a=a*.55+(a*a*(3-2*a))*.45
y,x=np.mgrid[0:h,0:w]; d=np.hypot((x/w-.5)*1.05,(y/h-.52)*.9); a*=(1-np.clip(d-.28,0,1)**1.5*1.5)[...,None]
s=max(1,round(k)); a[:,s:,0]=a[:,s:,0]*.6+a[:,:-s,0]*.4; a[:,:-s,2]=a[:,:-s,2]*.6+a[:,s:,2]*.4
rng=np.random.default_rng(3); a+=gf(rng.normal(0,1,(h,w)),.6)[...,None]*.017
Image.fromarray((np.clip(a,0,1)*255+rng.random((h,w,1))).clip(0,255).astype(np.uint8)).save(sys.argv[2],quality=93)
