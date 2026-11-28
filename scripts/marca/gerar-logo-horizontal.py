"""
Gera o logotipo horizontal com fundo transparente a partir da arte oficial
(brand/fonte/torq-ai-logo-horizontal-original.png). O desenho não é redesenhado:
apenas o fundo e os enfeites da moldura são removidos e a arte é recortada.
Uso: python3 scripts/marca/gerar-logo-horizontal.py
"""
import os
os.chdir(os.path.join(os.path.dirname(__file__), "..", ".."))
from PIL import Image, ImageFilter
import numpy as np
im=Image.open('brand/fonte/torq-ai-logo-horizontal-original.png').convert('RGB')
a=np.array(im).astype(float)
H,W,_=a.shape
bg=np.array([15,1,32],float)
m=a.max(axis=2)
alpha=np.clip((m-58)/(150-58),0,1)
yy,xx=np.mgrid[0:H,0:W]
cx,cy=415,341
r=np.hypot(xx-cx,yy-cy)
alpha=np.where(r<205,1.0,alpha)
# right part: keep only the wordmark band
right=(xx>=800)
alpha=np.where(right&((yy<205)|(yy>522)),0,alpha)
# far left decorations above/below the gear
alpha=np.where((xx<175)&((yy<300)|(yy>560)),0,alpha)
alpha=np.where((xx<110)|(xx>2060)|(yy<70)|(yy>612),0,alpha)
alpha=np.where((xx>560)&(xx<800)&((yy>585)|(yy<110)),0,alpha)
# un-premultiply against background
a3=alpha[...,None]
col=np.where(a3>0.02,(a-bg*(1-a3))/np.maximum(a3,0.02),a)
col=np.clip(col,0,255)
rgba=np.dstack([col,alpha*255]).astype(np.uint8)
out=Image.fromarray(rgba,'RGBA')
bbox=out.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox()
print('bbox',bbox)
x0,y0,x1,y1=bbox
pad=6
out=out.crop((max(0,x0-pad),max(0,y0-pad),min(W,x1+pad),min(H,y1+pad)))
w = 720
h = round(out.size[1] * w / out.size[0])
r = out.resize((w, h), Image.LANCZOS)
r.save("public/brand/torq-ai-logo-horizontal.png", optimize=True)
r.save("public/brand/torq-ai-logo-horizontal.webp", quality=90, method=6)
print("logo horizontal", w, h)
