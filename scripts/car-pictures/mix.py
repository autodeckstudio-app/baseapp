import bpy,sys,os,numpy as np
S='/tmp/claude-0/s/562818171296/scratchpad/rc/fleet/'
s=bpy.context.scene; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
def lin(hx): c=[int(hx[i:i+2],16)/255 for i in(1,3,5)]; return np.array([x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c],dtype=np.float32)
# How strong each paint sits in the soft light: share of the white film, and how much sheen to take away.
TONE={'#f2f3f4':(.85,0),'#c3c8cd':(.4,0),'#5f666d':(.5,.006),'#090a0c':(1,.009),'#8e1420':(.48,.006),'#1d3b8b':(.36,.002),'#2f4a3a':(.75,.004),'#4a3226':(.8,.006),'#c8501a':(.5,.008),'#a58a5a':(.42,.006)}
def tone(hx): f,d=TONE.get(hx,(1,0)); return lin(hx)*f-d
def load(p):
    i=bpy.data.images.load(p); a=np.empty(i.size[0]*i.size[1]*4,dtype=np.float32); i.pixels.foreach_get(a); r=a.reshape(i.size[1],i.size[0],4); bpy.data.images.remove(i); return r
def holes(w,b):
    from collections import deque
    A=w[...,3]; H,W=A.shape; free=A<.5; out_=np.zeros_like(free); out_[0]=free[0]; out_[-1]=free[-1]; out_[:,0]=free[:,0]; out_[:,-1]=free[:,-1]
    while 1:
        n=out_.copy(); n[1:]|=out_[:-1]; n[:-1]|=out_[1:]; n[:,1:]|=out_[:,:-1]; n[:,:-1]|=out_[:,1:]; n&=free
        if (n==out_).all(): break
        out_=n
    # everything inside the outline that lets the page show through becomes dark glass or tyre
    near=out_.copy()
    for _ in range(2): q=near.copy(); q[1:]|=near[:-1]; q[:-1]|=near[1:]; q[:,1:]|=near[:,:-1]; q[:,:-1]|=near[:,1:]; near=q
    ins=~near
    for r in (w,b): k=(1-r[...,3:4])*ins[...,None]; r[...,:3]+=k*np.array([.012,.013,.015],dtype=np.float32); r[...,3:4]+=k
def out(w,b,hx,dst):
    r=b.copy(); r[...,:3]=np.clip(b[...,:3]+np.clip(w[...,:3]-b[...,:3],0,None)*tone(hx),0,None)
    i=bpy.data.images.new('t',r.shape[1],r.shape[0],alpha=True,float_buffer=True); i.alpha_mode='PREMUL'; i.pixels.foreach_set(r.ravel()); i.save_render(dst,scene=s); bpy.data.images.remove(i)
if __name__=='__main__':
    for n in sys.argv[2:]:
        w,b=load(S+n+'_w.exr'),load(S+n+'_b.exr'); holes(w,b)
        for hx in sys.argv[1].split(','): out(w,b,hx,S+n+'_'+hx[1:]+'.png')
