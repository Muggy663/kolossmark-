# Türme für die Bilder in der Werft (eigene Szene „Tuerme“, wird nicht ins Spiel exportiert).
# Gleiche Formensprache wie die Türme der Kampfansicht (src/battle3d.ts): Wurzelwulst, Knochen, leuchtende Organe. Oben ist +z.
import math, bpy
exec(open(KMLIB, encoding='utf-8').read())
if 'Tuerme' not in bpy.data.scenes:
    bpy.data.scenes.new('Tuerme')
use_scene('Tuerme')
material('TW_Flesh', base=(0.1, 0.22, 0.24), metal=0.05, rough=0.55)
material('TW_Bone', base=(0.86, 0.8, 0.68), metal=0.0, rough=0.42)
material('TW_Cyan', base=(0.2, 0.7, 0.9), emit=(0.45, 0.9, 1.0), strength=3.0)
material('TW_Mint', base=(0.3, 0.9, 0.6), emit=(0.5, 1.0, 0.7), strength=2.6)
material('TW_Pink', base=(1.0, 0.45, 0.85), emit=(1.0, 0.55, 0.88), strength=3.0)
material('TW_Spore', base=(0.5, 0.95, 0.4), emit=(0.62, 1.0, 0.55), strength=2.4)
material('TW_Membrane', base=(0.3, 1.0, 0.7), rough=0.08, emit=(0.16, 0.85, 0.55), strength=0.8, alpha=0.32)
F, B = 'TW_Flesh', 'TW_Bone'
R90 = math.pi / 2


def root(name, s=1.0):
    """Wurzelwulst mit Wülsten am Rand."""
    loft(name, [(0.0, 0, 0, 0.62 * s, 0.62 * s), (0.12, 0, 0, 0.6 * s, 0.6 * s), (0.26, 0, 0, 0.42 * s, 0.42 * s), (0.32, 0, 0, 0.2 * s, 0.2 * s)], F, n=20, sub=1, axis='z')
    for i in range(6):
        a = i / 6 * math.tau + 0.3
        sphere(name + 'n%d' % i, 0.13 * s, F, loc=(math.cos(a) * 0.58 * s, math.sin(a) * 0.58 * s, 0.05), seg=10, rings=6, scale=(1.4, 1, 0.7))


def stachel():
    root('st_root')
    # Gebogenes Knochenhorn aus Ringabschnitten, oben eine Leuchtspitze
    secs, n = [], 9
    for i in range(n):
        t = i / (n - 1)
        secs.append((0.25 + t * 2.0, -0.28 * t * t, 0, 0.28 * (1 - t) + 0.03, 0.28 * (1 - t) + 0.03))
    loft('st_horn', secs, B, n=14, sub=1, axis='z')
    torus('st_collar', 0.33, 0.07, F, loc=(0, 0, 0.5), rot=(0, 0, 0), seg=20, tseg=6)
    for i in range(3):
        a = i / 3 * math.tau
        cone('st_thorn%d' % i, 0.07, 0.005, 0.38, B, loc=(math.cos(a) * 0.36, math.sin(a) * 0.36, 0.72), rot=(math.sin(a) * 0.9, -math.cos(a) * 0.9, 0), seg=8)
    sphere('st_tip', 0.11, 'TW_Cyan', loc=(-0.28, 0, 2.3), seg=12, rings=8)
    return bake('TW_stachel', at=(0, 0, 0))


def nessel():
    root('ne_root', 1.15)
    # Büschel aus gebogenen Fäden mit Leuchtknospen
    for i in range(11):
        a = i / 11 * math.tau + (i % 2) * 0.3
        r = 0.12 + (i % 3) * 0.12
        h = 0.9 + (i % 3) * 0.28
        lean = 0.35
        x0, y0 = math.cos(a) * r, math.sin(a) * r
        secs = []
        for k in range(6):
            t = k / 5
            secs.append((0.25 + t * h, x0 + math.cos(a) * lean * t * t, y0 + math.sin(a) * lean * t * t, 0.045 * (1 - t) + 0.018, 0.045 * (1 - t) + 0.018))
        # Loft entlang z mit wandernder Mitte: (z, cx, cy, rx, ry)
        loft('ne_fil%d' % i, [(z, cx, cy, rx, ry) for (z, cx, cy, rx, ry) in secs], F, n=8, sub=0, axis='z')
        tz, tx, ty = secs[-1][0], secs[-1][1], secs[-1][2]
        sphere('ne_bulb%d' % i, 0.07, 'TW_Mint' if i % 2 else 'TW_Cyan', loc=(tx, ty, tz + 0.04), seg=10, rings=6)
    return bake('TW_nessel', at=(3, 0, 0))


def plasmawerfer():
    root('pw_root', 1.1)
    loft('pw_pod', [(0.25, 0, 0, 0.36, 0.36), (0.6, 0, 0, 0.42, 0.42), (1.0, 0, 0, 0.36, 0.36), (1.25, 0, 0, 0.2, 0.2), (1.32, 0, 0, 0.05, 0.05)], B, n=18, sub=1, axis='z')
    torus('pw_coil1', 0.45, 0.05, F, loc=(0, 0, 0.5), rot=(0, 0, 0), seg=20, tseg=6)
    torus('pw_coil2', 0.36, 0.045, F, loc=(0, 0, 0.88), rot=(0, 0, 0), seg=20, tseg=6)
    sphere('pw_core', 0.2, 'TW_Pink', loc=(0, 0, 1.32), seg=14, rings=8)
    # Kurzer Lauf schräg nach vorn
    loft('pw_barrel', [(0.0, 0, 0, 0.11, 0.11), (0.55, 0, 0, 0.09, 0.09), (0.62, 0, 0, 0.12, 0.12), (0.66, 0, 0, 0.12, 0.12)], B, n=12, sub=0, axis='z')
    b = bpy.data.objects['pw_barrel']; b.rotation_euler = (math.radians(-62), 0, 0); b.location = (0, 0.25, 0.95)
    sphere('pw_muzzle', 0.07, 'TW_Pink', loc=(0, 0.83, 1.28), seg=10, rings=6)
    return bake('TW_plasmawerfer', at=(6, 0, 0))


def sporenkanone():
    # Breiter Mörserkörper, gerippter Lauf schräg nach oben, Sporensack dahinter
    loft('sk_mortar', [(0.0, 0, 0, 0.75, 0.7), (0.2, 0, 0, 0.72, 0.68), (0.5, 0, 0, 0.55, 0.52), (0.7, 0, 0, 0.35, 0.33), (0.76, 0, 0, 0.1, 0.1)], B, n=20, sub=1, axis='z')
    for i in range(5):
        a = i / 5 * math.tau
        sphere('sk_knob%d' % i, 0.14, F, loc=(math.cos(a) * 0.68, math.sin(a) * 0.64, 0.08), seg=10, rings=6, scale=(1.2, 1.2, 0.7))
    sphere('sk_sack', 0.36, 'TW_Spore', loc=(0, -0.5, 0.65), seg=16, rings=10, scale=(1, 1, 0.82))
    loft('sk_barrel', [(0.0, 0, 0, 0.2, 0.2), (1.2, 0, 0, 0.17, 0.17), (1.45, 0, 0, 0.24, 0.24), (1.52, 0, 0, 0.22, 0.22)], B, n=14, sub=0, axis='z')
    for i in range(3):
        torus('sk_rib%d' % i, 0.2, 0.04, F, loc=(0, 0, 0.35 + i * 0.35), rot=(0, 0, 0), seg=16, tseg=6)
    sphere('sk_flare', 0.15, 'TW_Spore', loc=(0, 0, 1.52), seg=12, rings=8, scale=(1, 1, 0.5))
    grp = [bpy.data.objects[n] for n in ('sk_barrel', 'sk_rib0', 'sk_rib1', 'sk_rib2', 'sk_flare')]
    for o in grp:
        # Lauf um die x-Achse nach vorn kippen, Fuß auf dem Mörser
        m = o.location.copy(); ang = math.radians(-48)
        o.location = (m.x, 0.1 - math.sin(ang) * m.z, 0.62 + math.cos(ang) * m.z)
        o.rotation_euler = (ang, 0, 0)
    return bake('TW_sporenkanone', at=(9, 0, 0))


def membran():
    root('me_root', 0.9)
    sphere('me_cell', 0.75, 'TW_Membrane', loc=(0, 0, 0.95), seg=28, rings=16, scale=(1, 1, 1.1))
    sphere('me_nuc', 0.24, 'TW_Mint', loc=(0, 0, 0.95), seg=16, rings=10)
    torus('me_halo1', 0.48, 0.02, 'TW_Mint', loc=(0, 0, 0.95), rot=(0.4, 0, 0), seg=28, tseg=4)
    torus('me_halo2', 0.42, 0.02, 'TW_Cyan', loc=(0, 0, 0.95), rot=(0.5, 0.9, 0.3), seg=28, tseg=4)
    return bake('TW_membran', at=(12, 0, 0))


for f in (stachel, nessel, plasmawerfer, sporenkanone, membran):
    try:
        f()
    except Exception:
        import traceback; traceback.print_exc()
        for t in list(TEMP):
            d = t.data; bpy.data.objects.remove(t)
            if d and d.users == 0: bpy.data.meshes.remove(d)
        TEMP.clear()
        raise
