# Nur lesen: Gebäude, Ausbaustufen, Licht und Materialien der Szene „Gebaeude“
import bpy, re
sc = bpy.data.scenes['Gebaeude']
print('INFO engine', sc.render.engine, 'cam', sc.camera.name if sc.camera else None, 'world', sc.world.name if sc.world else None)
for o in sc.objects:
    if o.type in ('LIGHT', 'CAMERA'):
        print('INFO', o.type, o.name, o.data.type if o.type == 'LIGHT' else '', tuple(round(v, 2) for v in o.location))
for r in sorted([o for o in sc.objects if o.type == 'EMPTY' and o.name.startswith('B_') and o.parent is None], key=lambda o: o.name):
    st = sorted({int(m.group(1)) for c in r.children_recursive for m in [re.match(r'^S(\d+)_', c.name)] if m})
    print('INFO', r.name, tuple(round(v, 1) for v in r.location), 'Stufen', st)
print('INFO mats', [m.name for m in bpy.data.materials if m.name.startswith('B_')])
