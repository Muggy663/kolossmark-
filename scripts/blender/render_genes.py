# Rendert die 28 Genbilder aus der Szene „Gene“ (je ein Objekt GN_<gen>).
# Aufruf: blender -b <kopie>.blend --python scripts/blender/render_genes.py -- <ausgabeordner>
import bpy, sys, os
from mathutils import Vector
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'render_units.py'), encoding='utf-8').read().split('done = 0')[0])
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else os.path.abspath('public/img/g')
os.makedirs(OUT, exist_ok=True)
sc = bpy.data.scenes['Gene']
cam = setup_scene(sc)
for o in sc.objects:
    if o.type in ('MESH', 'CURVE', 'EMPTY'): o.hide_render = True
sc.view_layers[0].update()
n = 0
for o in [o for o in sc.objects if o.name.startswith('GN_')]:
    o.hide_render = False
    frame(cam, o, Vector((0.35, -1.0, 0.42)), 0.84)
    sc.render.filepath = os.path.join(OUT, o.name[3:] + '.png')
    bpy.ops.render.render(write_still=True, scene=sc.name)
    o.hide_render = True; n += 1
print('GENE FERTIG', n)
