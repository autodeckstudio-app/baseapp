# python cover-mix.py <prefix> <hex> : the cover frames over the car in one colour (a look at what the phone draws), and the strip itself
import sys; pre,hx=sys.argv[1:3]; sys.argv=['x']; src=open('/tmp/claude-0/s/562818171296/scratchpad/rc/mix.py').read(); exec(src[:src.index("if __name__")])
import glob,re
D='/tmp/claude-0/s/562818171296/scratchpad/rc/stage/'
def disp(a):
    p=D+'_t_'+pre+'.png'; i=bpy.data.images.new('t',a.shape[1],a.shape[0],alpha=True,float_buffer=True); i.pixels.foreach_set(a.ravel()); i.save_render(p,scene=s); bpy.data.images.remove(i); i=bpy.data.images.load(p); r=np.empty(a.size,dtype=np.float32); i.pixels.foreach_get(r); bpy.data.images.remove(i); return r.reshape(a.shape)[...,:3]
def soft(a,n=3):
    for _ in range(n): p=np.pad(a,1,'edge'); a=(p[:-2,1:-1]+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:]+2*a)/6
    return a
ex=lambda n: load(D+pre+'_cv'+n+'.exr')
bare=disp(ex('_bare')); car=ex('_car')[...,3]
fr=sorted(int(re.findall(r'_cv(\d+)_f',p)[0]) for p in glob.glob(D+pre+'_cv*_f.exr'))
for f in fr:
    F=disp(ex(f'{f}_f')); m=np.clip(ex(f'{f}_m')[...,3],0,1); d=np.abs(F-bare).max(-1); fl=np.clip((soft(d,2)-.012)/.03,0,1)*(1-car)
    a=np.maximum(m,fl); o=np.concatenate([F,a[...,None]],-1).astype(np.float32); np.save(D+f'{pre}_cv{f}.npy',o[::-1])
np.save(D+f'{pre}_bare.npy',bare[::-1])
