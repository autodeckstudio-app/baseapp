# the sign-in picture: a deeper blue, then the size the page uses
from PIL import Image; import numpy as np, colorsys
A='/home/user/baseapp/apps/customer/public/sign-in/'
for n,f,s in(('tall','car',(780,1660)),('broad','car-wide',(1600,1000))):
    i=np.asarray(Image.open(f'stage/v_punch_sign-{n}.png').convert('RGB').resize(s,Image.LANCZOS)).astype(float)
    mx,mn=i.max(-1),i.min(-1); sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1),0); w=np.clip((sat-.3)/.3,0,1)*(i[...,2]>=i[...,0]+8)
    g=i.mean(-1,keepdims=True); o=i*(1-w[...,None])+w[...,None]*((i*.88+g*.12)*.78)
    Image.fromarray(np.clip(o,0,255).astype('uint8')).save(A+f+'.webp',quality=80,method=6)
