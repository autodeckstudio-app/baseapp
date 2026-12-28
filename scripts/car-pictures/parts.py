# python parts.py : the part positions of the new hero pictures into packages/core
import json,re
p='/home/user/baseapp/packages/core/src/car-parts.ts'; s=open(p).read()
def put(t,c,d):
    row=', '.join(f"{k}: [{d[k][0]:.1f}, {d[k][1]:.1f}]" for k in('cabin','glass','engine','paint','wheels')); n=re.subn(rf'  {c}: \{{.*\}},',f'  {c}: {{ {row} }},',t); assert n[1]==1,c; return n[0]
for c in 'punch swift city creta seltos scorpio roxx innova fronx'.split():
    d=json.load(open(f'stage/{c}.json')); d=d.get('parts',d); s=put(s,c,d)
open(p,'w').write(s)
