# Rendert Bilder der Gebäude für das Baumenü: je Gebäude Stufe 1 und jede Ausbaustufe (S<n>_-Teile).
# Aufruf: blender -b <kopie>.blend --python scripts/blender/render_icons.py -- <ausgabeordner> [nur=erzbohrer,lager]
# Die Farben folgen der Akzentfarbe des Gebäudes wie in der Stadt (src/city3d/models.ts).
# Seit 0.92: hellere Umgebung, Gegenlicht in der Gebäudefarbe, Kamera etwas näher.
import bpy, re, sys, math, os
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(args[0] if args else 'public/img/b')
ONLY = set(args[1].split('=')[1].split(',')) if len(args) > 1 and args[1].startswith('nur=') else None
SIZE = 256
os.makedirs(OUT, exist_ok=True)

ACCENT = {
    'erzbohrer': 0xffb36a, 'kristallsieb': 0x7fe3ff, 'plasmazapfer': 0xff8ae0, 'lager': 0x9fb4ff, 'nervenzentrum': 0xffd76a,
    'genlabor': 0x7dffb0, 'heilnest': 0x8dffcf, 'werft': 0xa6f0ff, 'sonar': 0xffe39a, 'hangar': 0xd6b48a,
    'replikator': 0xb9a8ff, 'traktor': 0x6affd8, 'warpkern': 0x5ab8ff, 'subraum': 0xc6ff7a, 'deflektor': 0x8f9bff, 'holokammer': 0xffcf5a,
    'tresor': 0xff9f7a,
}
def lin(c):
    c = c / 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def rgb(h):
    return (lin((h >> 16) & 255), lin((h >> 8) & 255), lin(h & 255))
def bsdf(m):
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.use_nodes else None

def tint(accent):
    """Spielfarben: Akzent, Leuchten, Glas und Kristall in der Gebäudefarbe, Rumpf und Platten wie im Spiel."""
    a = rgb(accent)
    fixed = {'B_Hull': (rgb(0x48557c), 0.3, 0.48), 'B_Panel': (rgb(0xc3cadf), 0.25, 0.4), 'B_Gold': (rgb(0xffc766), 0.95, 0.28), 'B_Dark': (rgb(0x07080f), 0.0, 0.7)}
    for name, (col, met, rough) in fixed.items():
        b = bsdf(bpy.data.materials.get(name))
        if b: b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = met; b.inputs['Roughness'].default_value = rough
    for name, strength in (('B_Accent', 0.18), ('B_Glow', 1.6), ('B_Crystal', 1.4), ('B_Glass', 0.45)):
        m = bpy.data.materials.get(name); b = bsdf(m)
        if not b: continue
        base = a if name != 'B_Glass' else tuple(x + (1 - x) * 0.45 for x in a)
        b.inputs['Base Color'].default_value = (*base, 1)
        b.inputs['Emission Color'].default_value = (*a, 1)
        b.inputs['Emission Strength'].default_value = strength

def setup_scene(sc):
    if bpy.context.window: bpy.context.window.scene = sc
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else sc.render.engine
    sc.render.resolution_x = sc.render.resolution_y = SIZE * 2
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    try: sc.eevee.taa_render_samples = 48
    except Exception: pass
    try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
    except Exception:
        try: sc.view_settings.view_transform = 'Filmic'
        except Exception: pass
    # Welt: dunkles Blau als Umgebungslicht (unsichtbar dank transparentem Film)
    w = bpy.data.worlds.new('IconWorld'); w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.08, 0.1, 0.2, 1); bg.inputs[1].default_value = 0.9
    sc.world = w
    # Licht: warme Sonne von vorn links, kühles Gegenlicht von hinten, weiches Fülllicht
    for o in [o for o in sc.objects if o.type == 'LIGHT']: o.hide_render = True
    def light(name, kind, energy, color, rot, loc=(0, 0, 10), size=None):
        d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
        if size is not None and hasattr(d, 'angle'): d.angle = size
        o = bpy.data.objects.new(name, d); o.rotation_euler = rot; o.location = loc; sc.collection.objects.link(o); return o
    light('IconKey', 'SUN', 5.4, (1.0, 0.93, 0.82), (math.radians(52), 0, math.radians(-35)), size=math.radians(6))
    light('IconRim', 'SUN', 5.5, (0.55, 0.75, 1.0), (math.radians(-60), 0, math.radians(160)), size=math.radians(10))
    light('IconFill', 'SUN', 0.9, (0.75, 0.7, 1.0), (math.radians(70), 0, math.radians(80)), size=math.radians(30))
    cd = bpy.data.cameras.new('IconCam'); cd.lens = 60
    cam = bpy.data.objects.new('IconCam', cd); sc.collection.objects.link(cam); sc.camera = cam
    return cam

DIR = Vector((0.62, -1.0, 0.82)).normalized()   # schräg von vorn rechts oben, wie in der Stadt
def frame(cam, objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type in ('MESH', 'CURVE') and not o.hide_render for c in o.bound_box]
    if not pts: return
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    mid = (lo + hi) / 2; r = (hi - lo).length / 2
    dist = r / math.tan(cam.data.angle / 2) * 0.8
    cam.location = mid + DIR * dist
    cam.rotation_euler = (-DIR).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_end = dist * 4

def show_stage(root, lv, prefix_ok=lambda n: True):
    for c in root.children_recursive:
        m = re.match(r'^S(\d+)_', c.name)
        vis = (int(m.group(1)) <= lv) if m else True
        c.hide_render = not vis; c.hide_viewport = not vis

def render(sc, path):
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=sc.name)

done = 0
# ── Gebäude ──
geb = bpy.data.scenes['Gebaeude']
cam = setup_scene(geb)
roots = [o for o in geb.objects if o.type == 'EMPTY' and o.name.startswith('B_') and o.parent is None and o.name[2:] in ACCENT]
for r in roots:
    key = r.name[2:]
    if ONLY and key not in ONLY: continue
    # Alles ausblenden, was nicht zu diesem Gebäude gehört (auch Sehenswürdigkeiten wie Dock und Basar)
    mine = set([r] + list(r.children_recursive))
    for o in geb.objects:
        if o.type in ('MESH', 'CURVE', 'EMPTY'): o.hide_render = o not in mine
    stages = sorted({int(m.group(1)) for c in r.children_recursive for m in [re.match(r'^S(\d+)_', c.name)] if m})
    tint(ACCENT[key])
    rl = geb.objects.get('IconRim')
    if rl: rl.data.color = tuple(0.4 + 0.6 * x for x in rgb(ACCENT[key]))
    for lv in [1] + stages:
        show_stage(r, lv)
        geb.view_layers[0].update() if 'geb' in dir() else None
        frame(cam, [r] + list(r.children_recursive))
        render(geb, os.path.join(OUT, f'{key}-{lv}.png')); done += 1
    print('ICON', key, [1] + stages)

# ── Kolossherz (eigene Szene, Ausbauteile S5_ bis S25_) ──
if not ONLY or 'nervenzentrum' in ONLY:
    kh = bpy.data.scenes['Kolossherz']
    cam = setup_scene(kh)
    parts = [o for o in kh.objects if o.type in ('MESH', 'CURVE') and o.name[:3] in ('KH_', 'S5_', 'S10', 'S15', 'S20', 'S25')]
    for o in kh.objects:
        if o.type in ('MESH', 'CURVE') and o not in parts: o.hide_render = True
    for lv in (1, 5, 10, 15, 20, 25):
        for o in parts:
            m = re.match(r'^S(\d+)_', o.name)
            vis = (int(m.group(1)) <= lv) if m else True
            if o.name == 'KH_CrystalSmall': vis = lv < 25
            o.hide_render = not vis; o.hide_viewport = not vis
        geb.view_layers[0].update() if 'geb' in dir() else None
        frame(cam, parts)
        render(kh, os.path.join(OUT, f'nervenzentrum-{lv}.png')); done += 1
    print('ICON nervenzentrum', [1, 5, 10, 15, 20, 25])
print('ICONS FERTIG', done)
