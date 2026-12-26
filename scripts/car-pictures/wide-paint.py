# blender side: the wide studio in every paint, as PNG. wide-paint.py <prefix> [paints]
import sys,os; pre0,only=sys.argv[1],sys.argv[2:]; sys.argv=['x',pre0]; src=open('/tmp/claude-0/s/562818171296/scratchpad/rc/paint.py').read(); exec(src[:src.index("for v in('hero-lit'")]); pre=pre0
for v in('lit','dark'):
    w,b=load(f'{R}stage/{pre}_wide-{v}_w.exr'),load(f'{R}stage/{pre}_wide-{v}_b.exr'); w[...,3]=1; b[...,3]=1
    for k,hx in P.items():
        if only and k not in only: continue
        out(w,b,hx,f'{O}{pre}-{k}-wide{"" if v=="lit" else "-dark"}.png')
