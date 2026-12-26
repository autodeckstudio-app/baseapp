import sys; sys.argv=['x']; src=open('/tmp/claude-0/s/562818171296/scratchpad/rc/mix.py').read(); exec(src[:src.index("if __name__")])
for p in 'punch swift city creta seltos scorpio roxx innova fronx'.split():
    a=load(f'/tmp/claude-0/s/562818171296/scratchpad/rc/stage/{p}_covered.exr'); a[...,3]=1
    i=bpy.data.images.new('t',a.shape[1],a.shape[0],alpha=True,float_buffer=True); i.pixels.foreach_set(a.ravel()); i.save_render(f'/tmp/claude-0/s/562818171296/scratchpad/rc/out/{p}-covered.png',scene=s); bpy.data.images.remove(i)
