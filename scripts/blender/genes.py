# 28 Genbilder für das Genlabor (Szene „Gene“, wird nicht ins Spiel exportiert, nur gerendert).
# Jedes Gen: dunkler Sockel mit Goldrand, Doppelhelix in der Farbe des Zweigs, davor ein Motiv für die Wirkung.
import math, bpy
exec(open(KMLIB, encoding='utf-8').read())
if 'Gene' not in bpy.data.scenes:
    bpy.data.scenes.new('Gene')
use_scene('Gene')
TAU = math.tau

BRANCH = {   # Farbe je Zweig (linear grob, Emission)
    'bergbau': (1.0, 0.55, 0.2), 'wirtschaft': (0.35, 1.0, 0.6), 'kampf': (1.0, 0.32, 0.32),
    'navigation': (0.4, 0.85, 1.0), 'technik': (0.68, 0.55, 1.0), 'verteidigung': (1.0, 0.78, 0.3),
}
GENES = {
    'bergbau': ['stoffwechsel', 'tiefbohrung', 'kristallsinn', 'plasmaader', 'asteroidenmagen'],
    'wirtschaft': ['baugedaechtnis', 'brutinstinkt', 'frachtmagen', 'brutkammern'],
    'kampf': ['panzerhaut', 'klingenkiefer', 'schildgewebe', 'titanpanzer'],
    'navigation': ['sternenstrom', 'spaehsinn', 'schwarmsinn', 'sturmhaut', 'sternensegel'],
    'technik': ['warpfeld', 'phaser', 'schildharmonik', 'replikatormatrix', 'traktorfokus', 'transwarp'],
    'verteidigung': ['bollwerk', 'stachelgift', 'wiederaufbau', 'festung'],
}
material('GN_Dark', base=(0.03, 0.035, 0.07), metal=0.4, rough=0.45)
material('GN_Plate', base=(0.55, 0.6, 0.75), metal=0.55, rough=0.3)
material('GN_Gold', base=(0.95, 0.72, 0.32), metal=1.0, rough=0.24)
material('GN_White', base=(0.9, 0.95, 1.0), emit=(0.9, 0.95, 1.0), strength=2.0)
for b, c in BRANCH.items():
    material('GN_%s' % b, base=c, emit=c, strength=3.2)
    material('GN_%s_Soft' % b, base=tuple(0.35 + 0.65 * x for x in c), metal=0.2, rough=0.25, emit=c, strength=0.6)
    material('GN_%s_Glass' % b, base=tuple(0.5 + 0.5 * x for x in c), rough=0.05, emit=c, strength=0.5, alpha=0.35)
D, PL, G, W = 'GN_Dark', 'GN_Plate', 'GN_Gold', 'GN_White'


def stage(br):
    """Sockel, Leuchtring und Doppelhelix hinter dem Motiv."""
    C = 'GN_%s' % br
    loft('base', [(0.0, 0, 0, 0.78, 0.78), (0.1, 0, 0, 0.8, 0.8), (0.16, 0, 0, 0.7, 0.7), (0.18, 0, 0, 0.6, 0.6)], D, n=40, sub=0, axis='z')
    torus('rim', 0.8, 0.03, G, loc=(0, 0, 0.1), rot=(0, 0, 0), seg=40, tseg=5)
    torus('glow', 0.66, 0.018, C, loc=(0, 0, 0.185), rot=(0, 0, 0), seg=40, tseg=4)
    # Doppelhelix hinten (y > 0), zwei Stränge mit Sprossen
    n = 14
    for i in range(n):
        t = i / (n - 1); z = 0.3 + t * 1.55; a = t * TAU * 1.25
        for k, ph in enumerate((0, math.pi)):
            x, y = math.cos(a + ph) * 0.22, 0.42 + math.sin(a + ph) * 0.22
            sphere('hx', 0.045, C if k == 0 else 'GN_%s_Soft' % br, loc=(x, y, z), seg=8, rings=5)
        if i % 2 == 0:
            x1, y1 = math.cos(a) * 0.22, 0.42 + math.sin(a) * 0.22
            x2, y2 = math.cos(a + math.pi) * 0.22, 0.42 + math.sin(a + math.pi) * 0.22
            o = box('rung', (math.hypot(x2 - x1, y2 - y1), 0.018, 0.018), PL, loc=((x1 + x2) / 2, (y1 + y2) / 2, z), rot=(0, 0, math.atan2(y2 - y1, x2 - x1)), bevel=0)


def ring(name, r, tube, mat, z, rot=(0, 0, 0), seg=32):
    return torus(name, r, tube, mat, loc=(0, -0.05, z), rot=rot, seg=seg, tseg=6)


def motif(key, br):
    C, S, GL = 'GN_%s' % br, 'GN_%s_Soft' % br, 'GN_%s_Glass' % br
    z = 0.9
    if key == 'stoffwechsel':   # pulsierendes Organ mit Adern
        sphere('m', 0.32, S, loc=(0, -0.05, z), seg=20, rings=12, scale=(1, 0.9, 1.05))
        for i in range(3): ring('v%d' % i, 0.3, 0.02, C, z, rot=(i * 1.1, 0.4 * i, 0))
        for i in range(5): a = i / 5 * TAU; sphere('b', 0.07, C, loc=(math.cos(a) * 0.36, -0.05 + math.sin(a) * 0.36 * 0.4, z + math.sin(a) * 0.3), seg=8, rings=5)
    elif key == 'tiefbohrung':  # Bohrkopf mit Windungen
        cone('m', 0.3, 0.01, 0.9, PL, loc=(0, -0.05, z), rot=(math.pi, 0, 0), seg=18)
        for i in range(4): ring('w%d' % i, 0.26 - i * 0.06, 0.03, C, z + 0.25 - i * 0.18)
        torus('cap', 0.3, 0.05, G, loc=(0, -0.05, z + 0.46), rot=(0, 0, 0), seg=24, tseg=6)
    elif key == 'kristallsinn':  # Kristallbündel
        for i, (x, h, r) in enumerate(((0, 0.9, 0.16), (-0.24, 0.6, 0.11), (0.25, 0.68, 0.12), (0.1, 0.45, 0.08))):
            loft('c%d' % i, [(z - 0.4, x, -0.05, r, r), (z - 0.4 + h * 0.75, x, -0.05, r, r), (z - 0.4 + h, x, -0.05, 0.001, 0.001)], GL, n=6, sub=0, axis='z', smooth=False)
        sphere('core', 0.08, C, loc=(0, -0.05, z + 0.05), seg=10, rings=6)
    elif key == 'plasmaader':  # Plasmatropfen mit Ader
        loft('m', [(z - 0.35, 0, -0.05, 0.001, 0.001), (z - 0.28, 0, -0.05, 0.2, 0.2), (z - 0.05, 0, -0.05, 0.3, 0.3), (z + 0.25, 0, -0.05, 0.16, 0.16), (z + 0.5, 0, -0.05, 0.001, 0.001)], C, n=18, sub=1, axis='z')
        ring('v', 0.33, 0.025, G, z - 0.05)
    elif key == 'asteroidenmagen':  # Asteroid im Ring
        sphere('m', 0.32, PL, loc=(0, -0.05, z), seg=7, rings=5, scale=(1.1, 0.9, 0.85))
        ring('r', 0.5, 0.025, C, z, rot=(1.2, 0.2, 0))
        for i in range(3): sphere('s', 0.06, S, loc=(math.cos(i * 2) * 0.5, -0.05 + math.sin(i * 2) * 0.15, z + math.sin(i * 2) * 0.45), seg=6, rings=4)
    elif key == 'baugedaechtnis':  # gestapelte Bausteine
        for i, (x, zz, s) in enumerate(((-0.17, z - 0.25, 0.3), (0.17, z - 0.25, 0.3), (0, z + 0.07, 0.3))):
            box('b%d' % i, (s, s, s), PL if i < 2 else S, loc=(x, -0.05, zz), bevel=0.03)
        box('g', (0.66, 0.34, 0.04), C, loc=(0, -0.05, z - 0.42), bevel=0)
    elif key == 'brutinstinkt':  # leuchtendes Ei
        sphere('m', 0.3, S, loc=(0, -0.05, z), seg=20, rings=12, scale=(0.82, 0.82, 1.1))
        sphere('k', 0.12, C, loc=(0, -0.05, z + 0.02), seg=12, rings=8)
        ring('r', 0.36, 0.022, G, z - 0.2)
    elif key == 'frachtmagen':  # Frachtkiste mit Band
        box('m', (0.55, 0.45, 0.45), PL, loc=(0, -0.05, z), bevel=0.04)
        box('band', (0.58, 0.48, 0.08), C, loc=(0, -0.05, z), bevel=0.01)
        box('band2', (0.08, 0.48, 0.48), G, loc=(0, -0.05, z), bevel=0.01)
    elif key == 'brutkammern':  # drei Eier im Nest
        for i, (x, zz) in enumerate(((-0.22, z - 0.12), (0.22, z - 0.12), (0, z + 0.18))):
            sphere('e%d' % i, 0.18, S, loc=(x, -0.05, zz), seg=16, rings=10, scale=(0.82, 0.82, 1.1))
        ring('n', 0.42, 0.06, D, z - 0.3)
        ring('n2', 0.42, 0.02, C, z - 0.24)
    elif key in ('panzerhaut', 'titanpanzer'):  # Sechseckpanzer (Titan: dicker, mit Goldkante)
        th = 0.12 if key == 'panzerhaut' else 0.22
        o = loft('m', [(-th / 2, 0, 0, 0.42, 0.42), (th / 2, 0, 0, 0.42, 0.42)], PL, n=6, sub=0, axis='y', smooth=False)
        o.location = (0, -0.05, z); o.rotation_euler = (0, math.pi / 6, 0)
        _bevel(o, 0.03, 2)
        o2 = loft('g', [(-th / 2 - 0.01, 0, 0, 0.3, 0.3), (-th / 2 - 0.02, 0, 0, 0.3, 0.3)], C, n=6, sub=0, axis='y', smooth=False)
        o2.location = (0, -0.05, z); o2.rotation_euler = (0, math.pi / 6, 0)
        if key == 'titanpanzer':
            t = torus('rim', 0.43, 0.04, G, loc=(0, -0.05, z), seg=6, tseg=4); t.rotation_euler = (math.pi / 2, math.pi / 6, 0)
    elif key == 'klingenkiefer':  # zwei gebogene Klingen
        for s in (1, -1):
            secs = [(z - 0.4 + t * 0.85, s * (0.28 - 0.25 * t * t), -0.05, 0.07 * (1 - t) + 0.008, 0.03) for t in [i / 6 for i in range(7)]]
            loft('k%d' % s, secs, PL, n=8, sub=0, axis='z')
        sphere('c', 0.08, C, loc=(0, -0.05, z - 0.42), seg=10, rings=6)
    elif key == 'schildgewebe':  # Schildkuppel über Kern
        sphere('m', 0.42, GL, loc=(0, -0.05, z - 0.25), seg=24, rings=12, scale=(1, 1, 1))
        sphere('k', 0.1, C, loc=(0, -0.05, z - 0.1), seg=10, rings=6)
        ring('r', 0.42, 0.025, G, z - 0.25)
    elif key == 'sternenstrom':  # Stern mit Strahlen
        sphere('m', 0.12, C, loc=(0, -0.05, z), seg=12, rings=8)
        for i in range(8):
            a = i / 8 * TAU; L = 0.45 if i % 2 == 0 else 0.28
            o = cone('r%d' % i, 0.06, 0.003, L, W if i % 2 else C, loc=(math.cos(a) * L / 2, -0.05, z + math.sin(a) * L / 2), rot=(0, math.pi / 2 - a, 0), seg=6)
    elif key == 'spaehsinn':  # Auge
        sphere('m', 0.32, W, loc=(0, -0.05, z), seg=20, rings=12, scale=(1, 0.7, 1))
        sphere('i', 0.16, C, loc=(0, -0.24, z), seg=16, rings=10, scale=(1, 0.5, 1))
        sphere('p', 0.07, D, loc=(0, -0.3, z), seg=10, rings=6, scale=(1, 0.5, 1))
        ring('lid', 0.34, 0.025, G, z, rot=(math.pi / 2, 0, 0))
    elif key == 'schwarmsinn':  # Schwarm kleiner Pfeile
        for i, (x, zz) in enumerate(((0, 0.25), (-0.25, 0.05), (0.25, 0.05), (-0.12, -0.2), (0.12, -0.2), (0, -0.38))):
            cone('a%d' % i, 0.07, 0.002, 0.22, C if i % 2 == 0 else S, loc=(x, -0.05, z + zz), seg=6)
    elif key == 'sturmhaut':  # Blitz vor Wolke
        sphere('w1', 0.2, PL, loc=(-0.12, 0.0, z + 0.3), seg=12, rings=8); sphere('w2', 0.24, PL, loc=(0.14, 0.0, z + 0.32), seg=12, rings=8)
        o = plate('bolt', [(0.04, 0.0), (0.16, 0.0), (0.06, -0.26), (0.18, -0.26), (-0.1, -0.7), (0.0, -0.36), (-0.1, -0.36)], 0.08, C, bevel=0.01)
        o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, -0.12, z + 0.25)
    elif key == 'sternensegel':  # Segel am Mast
        cone('mast', 0.02, 0.02, 1.0, G, loc=(0, -0.05, z), seg=8)
        o = plate('sail', [(0.02, 0.45), (0.42, 0.1), (0.36, -0.4), (0.02, -0.42)], 0.03, GL, bevel=0.005)
        o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, -0.05, z)
        o = plate('sail2', [(-0.02, 0.3), (-0.3, -0.1), (-0.02, -0.3)], 0.03, S, bevel=0.005)
        o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, -0.05, z)
    elif key == 'warpfeld':  # verschachtelte Warpringe
        for i in range(3): ring('w%d' % i, 0.42 - i * 0.12, 0.03, C if i != 1 else G, z, rot=(math.pi / 2 - 0.4, 0, 0.3 * i))
        sphere('k', 0.08, W, loc=(0, -0.05, z), seg=10, rings=6)
    elif key == 'phaser':  # Emitter mit Strahl
        loft('m', [(z - 0.45, 0, -0.05, 0.18, 0.18), (z - 0.1, 0, -0.05, 0.14, 0.14), (z, 0, -0.05, 0.2, 0.2), (z + 0.06, 0, -0.05, 0.08, 0.08)], PL, n=16, sub=0, axis='z')
        loft('beam', [(z + 0.06, 0, -0.05, 0.05, 0.05), (z + 0.6, 0, -0.05, 0.02, 0.02)], C, n=10, sub=0, axis='z')
        ring('r', 0.2, 0.025, G, z - 0.25, rot=(0, 0, 0))
    elif key == 'schildharmonik':  # zwei verschränkte Schildringe
        ring('a', 0.36, 0.03, C, z, rot=(math.pi / 2, 0, 0)); ring('b', 0.36, 0.03, G, z, rot=(0, math.pi / 2, 0))
        sphere('k', 0.16, GL, loc=(0, -0.05, z), seg=14, rings=8)
    elif key == 'replikatormatrix':  # Würfelgitter
        for i in range(8):
            x, y, zz = (i & 1) - 0.5, ((i >> 1) & 1) - 0.5, ((i >> 2) & 1) - 0.5
            box('c%d' % i, (0.2, 0.2, 0.2), C if i in (0, 3, 5, 6) else PL, loc=(x * 0.28, -0.05 + y * 0.28, z + zz * 0.28), bevel=0.02)
    elif key == 'traktorfokus':  # Schüssel mit Fangstrahl
        o = loft('dish', [(0.0, 0, 0, 0.05, 0.05), (0.12, 0, 0, 0.3, 0.3), (0.18, 0, 0, 0.38, 0.38)], PL, n=20, sub=0, axis='z', cap=False)
        o.location = (0, -0.05, z - 0.45)
        loft('beam', [(z - 0.27, 0, -0.05, 0.3, 0.3), (z + 0.4, 0, -0.05, 0.06, 0.06)], GL, n=16, sub=0, axis='z', cap=False)
        sphere('rock', 0.1, S, loc=(0, -0.05, z + 0.45), seg=6, rings=4)
    elif key == 'transwarp':  # Ring mit durchstoßendem Pfeil
        ring('r', 0.36, 0.04, C, z, rot=(math.pi / 2, 0, 0))
        loft('a', [(-0.5, 0, 0, 0.05, 0.05), (0.25, 0, 0, 0.05, 0.05), (0.26, 0, 0, 0.14, 0.14), (0.5, 0, 0, 0.001, 0.001)], W, n=10, sub=0, axis='z')
        a = bpy.data.objects['a']; a.rotation_euler = (math.pi / 2, 0, 0); a.location = (0, -0.05, z)
    elif key == 'bollwerk':  # Turm mit Zinnen
        loft('m', [(z - 0.45, 0, -0.05, 0.3, 0.3), (z + 0.25, 0, -0.05, 0.26, 0.26), (z + 0.3, 0, -0.05, 0.32, 0.32)], PL, n=16, sub=0, axis='z')
        for i in range(6):
            a = i / 6 * TAU; box('z%d' % i, (0.12, 0.12, 0.14), PL, loc=(math.cos(a) * 0.27, -0.05 + math.sin(a) * 0.27, z + 0.37), rot=(0, 0, a), bevel=0.01)
        box('door', (0.14, 0.04, 0.22), C, loc=(0, -0.33, z - 0.3), bevel=0)
    elif key == 'stachelgift':  # Stachel mit Gifttropfen
        cone('m', 0.16, 0.004, 0.9, PL, loc=(0, -0.05, z + 0.05), seg=12)
        sphere('d', 0.1, C, loc=(0.0, -0.05, z - 0.5), seg=12, rings=8, scale=(1, 1, 1.3))
        ring('r', 0.18, 0.025, G, z - 0.35)
    elif key == 'wiederaufbau':  # Kreispfeile um ein Zahnrad
        ring('r', 0.4, 0.035, C, z, rot=(math.pi / 2, 0, 0))
        for a in (0.3, 0.3 + math.pi):
            cone('p', 0.09, 0.003, 0.2, C, loc=(math.cos(a) * 0.4, -0.05, z + math.sin(a) * 0.4), rot=(0, -a, 0), seg=6)
        cyl = loft('gear', [(-0.06, 0, 0, 0.2, 0.2), (0.06, 0, 0, 0.2, 0.2)], PL, n=12, sub=0, axis='y', smooth=False); cyl.location = (0, -0.05, z)
        for i in range(8):
            a = i / 8 * TAU; box('t%d' % i, (0.07, 0.12, 0.07), PL, loc=(math.cos(a) * 0.23, -0.05, z + math.sin(a) * 0.23), rot=(0, -a, 0), bevel=0)
    elif key == 'festung':  # Mauerbogen mit Türmen
        for i in range(5):
            a = math.pi * (0.15 + 0.7 * i / 4)
            box('w%d' % i, (0.22, 0.12, 0.42), PL, loc=(math.cos(a) * 0.4, -0.05 - math.sin(a) * 0.18 + 0.1, z - 0.2), rot=(0, 0, -a + math.pi / 2), bevel=0.015)
        for x in (-0.42, 0.42):
            loft('t', [(z - 0.45, x, -0.0, 0.11, 0.11), (z + 0.15, x, 0.0, 0.11, 0.11), (z + 0.32, x, 0.0, 0.001, 0.001)], S, n=10, sub=0, axis='z')
        box('g', (0.5, 0.04, 0.05), C, loc=(0, -0.15, z - 0.05), bevel=0)


x0 = 0
for br, keys in GENES.items():
    for key in keys:
        old = bpy.data.objects.get('GN_' + key)
        if old: m = old.data; bpy.data.objects.remove(old); bpy.data.meshes.remove(m) if m and m.users == 0 else None
        try:
            stage(br); motif(key, br)
            bake('GN_' + key, at=(x0, 0, 0))
        except Exception:
            import traceback; traceback.print_exc()
            for t in list(TEMP):
                d = t.data; bpy.data.objects.remove(t)
                if d and d.users == 0: bpy.data.meshes.remove(d)
            TEMP.clear(); raise
        x0 += 2.5
