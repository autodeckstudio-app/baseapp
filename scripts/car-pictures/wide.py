# python wide.py <model> <prefix> <spp>: the website's wide studio scene of one real car, lit and dark, in white and in black paint.
import sys,os; S='/tmp/claude-0/s/562818171296/scratchpad/rc'
car,pre,spp=sys.argv[1:4]; sys.argv=['stage.py',car,pre,spp,'']
src=open(S+'/stage.py').read(); src=src[:src.index("SC={'hero'")]
src=src.replace("(max(X)+min(X))/2-.5","(max(X)+min(X))/2-CX"); CX=.66; exec(src)
WD,HT=1600,900; c=frame((-4.7,-8.4,1.15),WD,HT,.5,.77)
for m in os.environ.get('MODES','lit,dark').split(','):
    mode(m=='lit')
    for tag,col in (('w',(1,1,1,1)),('b',(0,0,0,1)))[:int(os.environ.get('TAGS','2'))]:
        paint_all(col,tag); shoot(f'{pre}_wide-{m}_{tag}',c[0],c[1],c[2],k(WD),k(HT),c[3],None,int(spp) if m=='lit' else int(int(spp)*.75))
s.render.resolution_x=WD; s.render.resolution_y=HT; bpy.context.view_layer.update()
T={'cabin':(-W/2,.25,H*.76),'glass':(-.05,-L*.17,H*.78),'engine':(.25,-L*.36,H*.57),'paint':(-W/2*.98,-L*.1,H*.45),'wheels':(-W/2,-L*.31,H*.2)}
print('PARTS',pre,json.dumps({a:[round(wv(s,s.camera,Vector(p)).x*100,1),round(100-wv(s,s.camera,Vector(p)).y*100,1)] for a,p in T.items()}),c[4])
