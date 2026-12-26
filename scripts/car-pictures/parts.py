# python parts.py : the part positions of the new hero pictures (and the wide ones, once filmed) into packages/core
import json,re,os
p='/home/user/baseapp/packages/core/src/car-parts.ts'; s=open(p).read(); a,b=s.split('/** The same parts on the wide',1)
def put(t,c,d):
    row=', '.join(f"{k}: [{d[k][0]:.1f}, {d[k][1]:.1f}]" for k in('cabin','glass','engine','paint','wheels')); n=re.subn(rf'  {c}: \{{.*\}},',f'  {c}: {{ {row} }},',t); assert n[1]==1,c; return n[0]
for c in 'punch swift city creta seltos scorpio roxx innova fronx'.split():
    d=json.load(open(f'stage/{c}.json')); d=d.get('parts',d); a=put(a,c,d)
    f=f'stage/f_{c}.wide.log'
    if os.path.exists(f):
        m=re.findall(r'^PARTS (?:\w+ )?(\{.*\})',open(f).read(),re.M)
        if m: b=put(b,c,json.loads(m[-1].replace("'",'"').replace('(','[').replace(')',']')))
        else: print('no wide parts yet',c)
open(p,'w').write(a+'/** The same parts on the wide'+b)
