# Tresorkammer (B_tresor): gepanzerter Achteck-Tresor mit runder Tresortür und Drehrad.
# Aufruf in Blender: exec(open(<diese Datei>).read(), {'KMLIB': <Pfad zu kmlib.py>, '__name__': 'x'})
# Teile: B_tresor_Body (fest), tresor_Rad (dreht sich), tresor_Kern (pulsiert), S<n>_-Ausbauten ab Stufe n.
import bpy, math
exec(open(KMLIB, encoding='utf-8').read(), globals())

use_scene('Gebaeude')
globals()['BEVEL_SEG'] = 1
ROOT_AT = (9.0, 12.0, 0.0)
PI = math.pi

# Alte Fassung entfernen
old = bpy.data.objects.get('B_tresor')
if old is not None:
    for c in list(old.children_recursive):
        me = c.data if c.type == 'MESH' else None
        bpy.data.objects.remove(c)
        if me is not None and me.users == 0: bpy.data.meshes.remove(me)
    bpy.data.objects.remove(old)

root = bpy.data.objects.new('B_tresor', None)
SCENE.collection.objects.link(root)
root.location = ROOT_AT


def attach(o):
    o.parent = root
    o.matrix_parent_inverse.identity()
    return o


def octa(name, secs, mat, sub=0):
    """Achteckiges Prisma entlang z, eine flache Seite zeigt nach vorn (−y)."""
    o = loft(name, secs, mat, n=8, sub=sub, axis='z')
    o.rotation_euler = (0, 0, PI / 8)
    return o


DOOR_Z, DOOR_Y, R = 0.56, -0.73, 0.79   # Türmitte, Vorderfläche, Eckradius des Achtecks
AP = R * math.cos(PI / 8)                 # Abstand Mitte → flache Seite

# ── Sockel: Plattform mit Goldkante und Leuchtring wie bei den anderen Gebäuden ──
loft('t_base', [(0.0, 0, 0, 1.02, 1.02), (0.1, 0, 0, 1.02, 1.02), (0.13, 0, 0, 0.97, 0.97), (0.14, 0, 0, 0.9, 0.9)], 'B_Hull', n=40, sub=0, axis='z')
torus('t_rim', 1.02, 0.028, 'B_Gold', loc=(0, 0, 0.1), rot=(0, 0, 0), seg=40, tseg=4)
torus('t_glowring', 0.93, 0.012, 'B_Glow', loc=(0, 0, 0.142), rot=(0, 0, 0), seg=40, tseg=3)
# Rampe zur Tür
box('t_ramp', (0.62, 0.34, 0.05), 'B_Panel', loc=(0, -0.86, 0.15), bevel=0.012)
for sx in (-1, 1):
    box(f't_ramprail{sx}', (0.04, 0.34, 0.03), 'B_Glow', loc=(sx * 0.3, -0.86, 0.18), bevel=0)

# ── Tresorkörper: Achteck, nach oben leicht eingezogen, schräges Dach ──
octa('t_body', [(0.14, 0, 0, R + 0.03, R + 0.03), (0.22, 0, 0, R, R), (0.92, 0, 0, R - 0.04, R - 0.04), (1.0, 0, 0, R - 0.12, R - 0.12), (1.06, 0, 0, R - 0.34, R - 0.34)], 'B_Hull')
_bevel(bpy.data.objects['t_body'], 0.025, 2)
# Panzerbänder in Gebäudefarbe
for i, z in enumerate((0.26, 0.86)):
    o = octa(f't_band{i}', [(z - 0.035, 0, 0, R + 0.025, R + 0.025), (z + 0.035, 0, 0, R + 0.025, R + 0.025)], 'B_Accent')
    _bevel(o, 0.012, 1)
# Helle Panzerplatten auf den sieben übrigen Seiten (vorn sitzt die Tür)
for k in range(1, 8):
    a = -PI / 2 + k * PI / 4
    cx, cy = math.cos(a) * (AP + 0.012), math.sin(a) * (AP + 0.012)
    box(f't_plate{k}', (0.42, 0.03, 0.46), 'B_Panel', loc=(cx, cy, 0.56), rot=(0, 0, a + PI / 2), bevel=0.012)
    # Leuchtschlitz in jeder Platte
    box(f't_slot{k}', (0.24, 0.012, 0.028), 'B_Glow', loc=(math.cos(a) * (AP + 0.03), math.sin(a) * (AP + 0.03), 0.68), rot=(0, 0, a + PI / 2), bevel=0)
# Leuchtkanten an den Ecken
for k in range(8):
    a = -PI / 2 + PI / 8 + k * PI / 4
    box(f't_edge{k}', (0.026, 0.026, 0.5), 'B_Glow', loc=(math.cos(a) * (R - 0.005), math.sin(a) * (R - 0.005), 0.56), rot=(0, 0, a), bevel=0)

# ── Tresortür vorn: dicker Goldrahmen, Türblatt, Scharniere ──
torus('t_doorframe', 0.34, 0.05, 'B_Gold', loc=(0, DOOR_Y - 0.01, DOOR_Z), rot=(PI / 2, 0, 0), seg=32, tseg=6)
loft('t_doorleaf', [(DOOR_Y + 0.02, 0, DOOR_Z, 0.31, 0.31), (DOOR_Y - 0.04, 0, DOOR_Z, 0.31, 0.31), (DOOR_Y - 0.06, 0, DOOR_Z, 0.27, 0.27)], 'B_Panel', n=32, sub=0)
torus('t_doorglow', 0.24, 0.012, 'B_Glow', loc=(0, DOOR_Y - 0.06, DOOR_Z), rot=(PI / 2, 0, 0), seg=32, tseg=3)
for z in (DOOR_Z - 0.2, DOOR_Z + 0.2):
    loft(f't_hinge{z:.2f}', [(z - 0.06, 0.36, DOOR_Y - 0.02, 0.045, 0.045), (z + 0.06, 0.36, DOOR_Y - 0.02, 0.045, 0.045)], 'B_Gold', n=12, sub=0, axis='z')
# Dach: dunkle Kuppel mit Goldkragen (darauf sitzt der leuchtende Kern)
loft('t_roof', [(1.05, 0, 0, 0.46, 0.46), (1.1, 0, 0, 0.4, 0.4), (1.14, 0, 0, 0.22, 0.22)], 'B_Dark', n=32, sub=0, axis='z')
torus('t_collar', 0.22, 0.03, 'B_Gold', loc=(0, 0, 1.14), rot=(0, 0, 0), seg=32, tseg=6)
bake('B_tresor_Body')
attach(bpy.data.objects['B_tresor_Body'])

# ── Drehrad an der Tür (eigenes Teil, dreht sich im Spiel um die Türachse) ──
torus('w_ring', 0.17, 0.022, 'B_Gold', loc=(0, 0, 0), rot=(PI / 2, 0, 0), seg=24, tseg=4)
sphere('w_hub', 0.06, 'B_Gold', loc=(0, -0.01, 0), seg=12, rings=6, scale=(1, 0.6, 1))
for k in range(3):
    a = k * PI / 3
    box(f'w_spoke{k}', (0.36, 0.022, 0.026), 'B_Gold', loc=(0, 0, 0), rot=(0, a, 0), bevel=0.006)
for k in range(6):
    a = k * PI / 3
    sphere(f'w_knob{k}', 0.026, 'B_Glow', loc=(math.cos(a) * 0.19, -0.005, math.sin(a) * 0.19), seg=8, rings=5)
bake('tresor_Rad', at=(0, DOOR_Y - 0.09, DOOR_Z))
attach(bpy.data.objects['tresor_Rad'])

# ── Kern auf dem Dach: leuchtender Kristall, der im Spiel pulsiert ──
loft('k_core', [(-0.16, 0, 0, 0.001, 0.001), (0.0, 0, 0, 0.12, 0.12), (0.2, 0, 0, 0.001, 0.001)], 'B_Crystal', n=6, sub=0, axis='z', smooth=False)
bake('tresor_Kern', at=(0, 0, 1.3))
attach(bpy.data.objects['tresor_Kern'])

# ── Ausbaustufen ──
# Stufe 3: Sperrriegel greifen seitlich aus der Tür
for sx in (-1, 1):
    box(f'r_bolt{sx}', (0.2, 0.07, 0.07), 'B_Gold', loc=(sx * 0.47, DOOR_Y - 0.03, DOOR_Z), bevel=0.012)
    box(f'r_cap{sx}', (0.035, 0.09, 0.09), 'B_Glow', loc=(sx * 0.58, DOOR_Y - 0.03, DOOR_Z), bevel=0)
bake('S3_tresor_Riegel'); attach(bpy.data.objects['S3_tresor_Riegel'])
# Stufe 6: vier Wachpoller mit Lichtern auf dem Sockel
for k in range(4):
    a = PI / 4 + k * PI / 2
    x, y = math.cos(a) * 0.9, math.sin(a) * 0.9
    cone(f'p_post{k}', 0.07, 0.05, 0.26, 'B_Hull', loc=(x, y, 0.27))
    torus(f'p_band{k}', 0.062, 0.012, 'B_Accent', loc=(x, y, 0.33), rot=(0, 0, 0), seg=12, tseg=3)
    sphere(f'p_light{k}', 0.045, 'B_Glow', loc=(x, y, 0.43), seg=8, rings=5)
bake('S6_tresor_Poller'); attach(bpy.data.objects['S6_tresor_Poller'])
# Stufe 10: Nebenkammer hinten mit eigener kleiner Tür
box('n_box', (0.76, 0.42, 0.42), 'B_Hull', loc=(0, 0.74, 0.35), bevel=0.03)
box('n_band', (0.8, 0.44, 0.05), 'B_Accent', loc=(0, 0.74, 0.5), bevel=0.01)
box('n_lid', (0.62, 0.34, 0.05), 'B_Panel', loc=(0, 0.74, 0.585), bevel=0.012)
for sx in (-1, 1):
    torus(f'n_door{sx}', 0.08, 0.016, 'B_Gold', loc=(sx * 0.41, 0.74, 0.33), rot=(0, PI / 2, 0), seg=20, tseg=4)
bake('S10_tresor_Kammer'); attach(bpy.data.objects['S10_tresor_Kammer'])
# Stufe 15: goldene Krone mit Zacken um den Kern
torus('c_ring', 0.36, 0.026, 'B_Gold', loc=(0, 0, 1.13), rot=(0, 0, 0), seg=32, tseg=4)
for k in range(8):
    a = k * PI / 4
    cone(f'c_spike{k}', 0.045, 0.0, 0.2, 'B_Gold', loc=(math.cos(a) * 0.36, math.sin(a) * 0.36, 1.24), seg=6)
bake('S15_tresor_Krone'); attach(bpy.data.objects['S15_tresor_Krone'])

tris = sum(sum(len(p.vertices) - 2 for p in c.data.polygons) for c in root.children if c.type == 'MESH')
print('B_tresor fertig', tris, 'Dreiecke', [c.name for c in root.children])
