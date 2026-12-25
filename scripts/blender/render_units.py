# Rendert Bilder aller Einheiten für die Werft: Schiffe aus der Szene „Schiffe“, Türme aus „Tuerme“.
# Aufruf: blender -b <kopie>.blend --python scripts/blender/render_units.py -- <ausgabeordner>
import bpy, sys, math, os
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(args[0] if args else 'public/img/u')
SIZE = 256
os.makedirs(OUT, exist_ok=True)
PAINT = (0.95, 0.52, 0.26)   # warme Lackfarbe für die Bilder (im Kampf: Seitenfarbe)

def bsdf(m):
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.node_tree else None

def setup_scene(sc, energy=1.0):
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = sc.render.resolution_y = SIZE * 2
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    try: sc.eevee.taa_render_samples = 48
    except Exception: pass
    try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception: pass
    w = bpy.data.worlds.new('IconWorld'); w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.05, 0.07, 0.16, 1); bg.inputs[1].default_value = 0.55
    sc.world = w
    for o in [o for o in sc.objects if o.type == 'LIGHT']: o.hide_render = True
    def light(name, energy_, color, rot, size):
        d = bpy.data.lights.new(name, 'SUN'); d.energy = energy_ * energy; d.color = color; d.angle = size
        o = bpy.data.objects.new(name, d); o.rotation_euler = rot; sc.collection.objects.link(o)
    light('IconKey', 4.6, (1.0, 0.93, 0.82), (math.radians(52), 0, math.radians(-35)), math.radians(6))
    light('IconRim', 4.0, (0.55, 0.75, 1.0), (math.radians(-60), 0, math.radians(160)), math.radians(10))
    light('IconFill', 0.45, (0.75, 0.7, 1.0), (math.radians(70), 0, math.radians(80)), math.radians(30))
    cd = bpy.data.cameras.new('IconCam'); cd.lens = 60
    cam = bpy.data.objects.new('IconCam', cd); sc.collection.objects.link(cam); sc.camera = cam
    return cam

def frame(cam, o, direction, fill=0.86):
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    mid = (lo + hi) / 2; r = (hi - lo).length / 2
    d = direction.normalized(); dist = r / math.tan(cam.data.angle / 2) * fill
    cam.location = mid + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_end = dist * 4

def shoot(sc, cam, objs, prefix, direction, fill):
    for o in sc.objects:
        if o.type in ('MESH', 'CURVE', 'EMPTY'): o.hide_render = True
    n = 0
    sc.view_layers[0].update()   # im Hintergrundmodus sind die Weltpositionen sonst veraltet
    for o in objs:
        o.hide_render = False
        frame(cam, o, direction, fill)
        sc.render.filepath = os.path.join(OUT, o.name.split('_', 1)[1] + '.png')
        bpy.ops.render.render(write_still=True, scene=sc.name)
        o.hide_render = True; n += 1
    return n

done = 0
# Schiffe: Lackfarbe setzen, schräg von vorn rechts oben (Nase zeigt nach +y)
b = bsdf(bpy.data.materials.get('SH_Paint'))
if b: b.inputs['Base Color'].default_value = (*PAINT, 1)
sh = bpy.data.scenes['Schiffe']; cam = setup_scene(sh, 1.2)
sh.view_settings.look = 'AgX - Punchy'   # seit 0.92 kräftiger und heller
done += shoot(sh, cam, [o for o in sh.objects if o.name.startswith('SHIP_')], 'SHIP_', Vector((1.0, 0.75, 0.62)), 1.02)
# Türme: wie die Gebäude schräg von vorn
tw = bpy.data.scenes['Tuerme']; cam = setup_scene(tw, 1.2)
tw.view_settings.look = 'AgX - Punchy'
done += shoot(tw, cam, [o for o in tw.objects if o.name.startswith('TW_')], 'TW_', Vector((0.62, -1.0, 0.7)), 0.82)
print('UNITS FERTIG', done)
