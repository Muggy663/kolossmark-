# Rendert die 28 Genbilder aus der Szene „Gene“ (je ein Objekt GN_<gen>).
# Aufruf: blender -b <kopie>.blend --python scripts/blender/render_genes.py -- <ausgabeordner>
# Seit 0.92: kräftige Zweigfarben (AgX bleicht helle Emission sonst zu Weiß), Gegenlicht in der Zweigfarbe,
# Kamera näher am Motiv.
import bpy, sys, os
from mathutils import Vector
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'render_units.py'), encoding='utf-8').read().split('done = 0')[0])
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else os.path.abspath('public/img/g')
os.makedirs(OUT, exist_ok=True)
BRANCH = {
    'bergbau': (1.0, 0.42, 0.08), 'wirtschaft': (0.12, 1.0, 0.42), 'kampf': (1.0, 0.12, 0.16),
    'navigation': (0.1, 0.62, 1.0), 'technik': (0.5, 0.25, 1.0), 'verteidigung': (1.0, 0.68, 0.08),
}
def setmat(name, base, emit, strength, rough=None):
    b = bsdf(bpy.data.materials.get(name))
    if not b: return
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Emission Color'].default_value = (*emit, 1)
    b.inputs['Emission Strength'].default_value = strength
    if rough is not None: b.inputs['Roughness'].default_value = rough
for br, c in BRANCH.items():
    setmat('GN_%s' % br, c, c, 1.6)
    setmat('GN_%s_Soft' % br, tuple(0.08 + 0.8 * x for x in c), c, 0.3, 0.3)
    setmat('GN_%s_Glass' % br, tuple(0.3 + 0.7 * x for x in c), c, 0.4)
sc = bpy.data.scenes['Gene']
cam = setup_scene(sc)
try: sc.view_settings.look = 'AgX - Punchy'
except Exception: pass
rim = sc.objects.get('IconRim')
for o in sc.objects:
    if o.type in ('MESH', 'CURVE', 'EMPTY'): o.hide_render = True
sc.view_layers[0].update()
n = 0
for o in [o for o in sc.objects if o.name.startswith('GN_')]:
    br = next((s.material.name[3:] for s in o.material_slots if s.material and s.material.name[3:] in BRANCH), None)
    if rim and br: rim.data.color = tuple(0.35 + 0.65 * x for x in BRANCH[br]); rim.data.energy = 5.0
    o.hide_render = False
    frame(cam, o, Vector((0.35, -1.0, 0.36)), 0.74)
    sc.render.filepath = os.path.join(OUT, o.name[3:] + '.png')
    bpy.ops.render.render(write_still=True, scene=sc.name)
    o.hide_render = True; n += 1
print('GENE FERTIG', n)
