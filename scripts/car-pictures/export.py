# python export.py pic|cut|svc|cover <prefix,..> : the PNGs into each app's public/cars, close-ups into public/services as webp
import sys,os,json,glob; S='/tmp/claude-0/s/562818171296/scratchpad/rc/'; sys.path.insert(0,S+'py')
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import numpy as np
A='/home/user/baseapp/apps/'; what,P=sys.argv[1],sys.argv[2].split(','); C='white silver grey black red blue green brown orange gold'.split()
Q={'hero':78,'hero-dark':74,'side':76,'side-dark':72}
if what=='pic':
    def one(a): p,c,v=a; Image.open(f'{S}out/{p}-{c}-{v}.png').convert('RGB').resize((780,1040 if 'hero' in v else 860),Image.LANCZOS).save(f'{A}customer/public/cars/{p}-{c}-{v}.webp',quality=Q[v],method=6)
    list(ThreadPoolExecutor(3).map(one,[(p,c,v) for p in P for c in C for v in Q]))
if what=='cut':
    # all cars were filmed by the same camera, so one common scale keeps a Swift smaller than an Innova; wheels stand on one line
    FIX={'creta':1.155}  # this model came in smaller than its real length
    for v,(W,H) in {'three':(760,404),'side':(420,150),'top':(190,380)}.items():
        box={p:Image.open(f'{S}out/{p}-white-cut-{v}.png').getchannel('A').point(lambda a:255 if a>90 else 0).getbbox() for p in P}
        k0=min(W*.985/max((b[2]-b[0])*FIX.get(p,1) for p,b in box.items()),H*.985/max((b[3]-b[1])*FIX.get(p,1) for p,b in box.items())); k={p:k0*FIX.get(p,1) for p in P}; print(v,round(k0,3),{p:(round((b[2]-b[0])*k[p]),round((b[3]-b[1])*k[p])) for p,b in box.items()})
        def one(a):
            p,c=a; b=box[p]; q=k[p]; i=Image.open(f'{S}out/{p}-{c}-cut-{v}.png').convert('RGBA'); i=i.crop((max(0,b[0]-3),max(0,b[1]-3),min(i.width,b[2]+3),min(i.height,b[3]+3)))
            r=i.convert('RGBa').resize((round(i.width*q),round(i.height*q)),Image.LANCZOS).convert('RGBA'); o=Image.new('RGBA',(W,H),(0,0,0,0)); o.paste(r,(0 if v=='side' else (W-r.width)//2,(H-r.height)//2 if v=='top' else H-r.height+round(2*q)))
            for a_ in('studio','admin'): o.save(f'{A}{a_}/public/cars/{p}-{c}-{v}.webp',quality=82,method=6)
        list(ThreadPoolExecutor(4).map(one,[(p,c) for p in P for c in C]))
if what=='svc':
    def one(a): p,c,v=a; Image.open(f'{S}out/{p}-{c}-svc-{v}.png').convert('RGB').resize((780,700),Image.LANCZOS).save(f'{A}customer/public/services/{p}-{c}-{v}.webp',quality=78,method=6)
    list(ThreadPoolExecutor(3).map(one,[(p,c,v) for p in P for c in C for v in('front','paint','glass','wheel')]))
if what=='cover':
    F=[50]+list(range(54,93,2))
    for p in P:
        st=Image.new('RGBA',(360*7,480*3),(0,0,0,0))
        for n,f in enumerate(F): st.paste(Image.fromarray((np.clip(np.load(f'{S}stage/{p}_cv{f}.npy'),0,1)*255).astype('uint8'),'RGBA'),(n%7*360,n//7*480))
        st.save(f'{A}customer/public/cars/{p}-cover.webp',quality=70,alpha_quality=80,method=6); Image.open(f'{S}out/{p}-covered.png').convert('RGB').resize((780,1040),Image.LANCZOS).save(f'{A}customer/public/cars/{p}-covered.webp',quality=78,method=6)
        print(p,os.path.getsize(f'{A}customer/public/cars/{p}-cover.webp')//1024,'KB')
if what=='wide':
    def one(a): p,c,v=a; Image.open(f'{S}out/{p}-{c}-wide{v}.png').convert('RGB').resize((1600,900),Image.LANCZOS).save(f'{A}site/public/pictures/wide/{p}-{c}{v}.webp',quality=76,method=6)
    list(ThreadPoolExecutor(3).map(one,[(p,c,v) for p in P for c in C for v in('','-dark')]))
