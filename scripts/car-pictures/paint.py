# blender side: every shot in every paint, as PNG. python paint.py <prefix>
import sys; pre=sys.argv[1]; sys.argv=['x']; src=open('/tmp/claude-0/s/562818171296/scratchpad/rc/mix.py').read(); exec(src[:src.index("if __name__")])
import os
R='/tmp/claude-0/s/562818171296/scratchpad/rc/'; O=R+'out/'; os.makedirs(O,exist_ok=True)
P={'white':'#f2f3f4','silver':'#c3c8cd','grey':'#5f666d','black':'#090a0c','red':'#8e1420','blue':'#1d3b8b','green':'#2f4a3a','brown':'#4a3226','orange':'#c8501a','gold':'#a58a5a'}
DO=os.environ.get('DO','pic,cut')
for v in('hero-lit','hero-dark','side-lit','side-dark') if 'pic' in DO else ():
    w,b=load(f'{R}stage/{pre}_{v}_w.exr'),load(f'{R}stage/{pre}_{v}_b.exr'); w[...,3]=1; b[...,3]=1
    for k,hx in P.items():
        if os.environ.get('INK','') in ('',k): out(w,b,hx,f'{O}{pre}-{k}-{v.replace("-lit","")}.png')
for v in('three','side','top') if 'cut' in DO else ():
    w,b=load(f'{S}{pre}_{v}_w.exr'),load(f'{S}{pre}_{v}_b.exr'); holes(w,b)
    for k,hx in P.items(): out(w,b,hx,f'{O}{pre}-{k}-cut-{v}.png')
for v in('front','paint','glass','wheel') if 'svc' in DO else ():
    w,b=load(f'{R}stage/{pre}_svc-{v}_w.exr'),load(f'{R}stage/{pre}_svc-{v}_b.exr'); w[...,3]=1; b[...,3]=1
    for k,hx in P.items(): out(w,b,hx,f'{O}{pre}-{k}-svc-{v}.png')
print('OK',pre)
