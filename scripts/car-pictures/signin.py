# python signin.py <model> <prefix> <spp>: the customer sign-in picture, tall and wide, in blue.
import sys,os; S='/tmp/claude-0/s/562818171296/scratchpad/rc'
car,pre,spp=sys.argv[1:4]; sys.argv=['stage.py',car,pre,spp,'']
src=open(S+'/stage.py').read(); src=src[:src.index("SC={'hero'")].replace("(max(X)+min(X))/2-.5","(max(X)+min(X))/2-CX"); CX=.5; exec(src); mode(True); paint_all(h('#1d3b8b'),'w')
for n,cam,WD,HT,wd,g,CX in(('tall',(-4.7,-8.4,1.15),780,1660,.93,.555,.52),('broad',(-4.7,-8.4,1.15),1600,1000,.45,.745,.69)):
    c=frame(cam,WD,HT,wd,g); shoot(f'{pre}_sign-{n}',c[0],c[1],c[2],k(WD),k(HT),c[3],None,int(spp))
print('OK sign',pre)
