# Night lights: picks the lit parts (windows, neon, dome glass) out of a building's colour picture
import sys, colorsys
from PIL import Image, ImageFilter
import numpy as np
def hsv(a):
    m=a.max(-1); n=a.min(-1); d=m-n; s=np.where(m>0,d/np.maximum(m,1e-6),0); r,g,b=a[...,0],a[...,1],a[...,2]; dd=np.maximum(d,1e-6)
    h=np.where(m==r,((g-b)/dd)%6,np.where(m==g,(b-r)/dd+2,(r-g)/dd+4))*60; return h,s,m
def band(x,lo,hi,e): return np.clip((x-lo)/e+.5,0,1)*np.clip((hi-x)/e+.5,0,1)
for n in ['casino','cards','boards','arcade']:
    a=np.asarray(Image.open(n+'.webp').convert('RGB')).astype(float)/255; h,s,v=hsv(a); out=np.zeros_like(a)
    if n=='casino':
        m=band(h,28,52,6)*band(s,.16,.6,.06)*np.clip((v-.86)/.06,0,1); out=m[...,None]*np.array([1,.72,.3])
    if n=='cards':
        m=band(h,8,42,6)*band(s,.05,.3,.05)*band(v,.33,.6,.05); out=np.clip(m*1.9,0,1)[...,None]*np.array([1,.66,.28])
        g=band(h,95,150,10)*band(s,.12,.42,.05)*band(v,.3,.52,.05); out=np.maximum(out,g[...,None]*np.array([.1,.55,.3]))
    if n=='boards':
        m=band(h,30,60,8)*band(s,.05,.32,.05)*np.clip((v-.8)/.06,0,1); out=m[...,None]*np.array([.0,.0,.0])
    if n=='arcade':
        c=band(h,178,215,8)*band(s,.3,1.2,.06)*np.clip((v-.78)/.08,0,1); p=band(h,318,346,6)*band(s,.35,1.2,.06)*np.clip((v-.82)/.08,0,1)
        out=c[...,None]*np.array([.2,.85,1])+p[...,None]*np.array([1,.22,.6]); out=np.clip(out,0,1)
    im=Image.fromarray((out*255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.7)).resize((512,512),Image.LANCZOS)
    if out.max()>0: im.save(n+'-e.webp',quality=82,method=6); print(n,round(float(out.mean()),4))
