# Neue Schiffe für Kolossmark: Jäger (Pfeil-Jäger), Lanze (Lanzenkreuzer) und Leviathan (Schlachtträger).
# Nase zeigt nach +y, oben ist +z. SH_Paint wird im Spiel durch die Seitenfarbe ersetzt.
import math
exec(open(KMLIB, encoding='utf-8').read())
use_scene('Schiffe')

# Materialien: dunkles Metall, hellere Panzerplatten, Goldkanten, cyan Leuchten, Glaskuppel, rosa Adern
material('KH_Hull', base=(0.07, 0.08, 0.13), metal=0.6, rough=0.32)
material('KH_Plate', base=(0.24, 0.27, 0.38), metal=0.45, rough=0.36)
material('KH_Gold', base=(0.95, 0.72, 0.32), metal=1.0, rough=0.22)
material('KH_Glow', base=(0.05, 0.5, 0.7), metal=0.0, rough=0.2, emit=(0.25, 0.88, 1.0), strength=3.0)
material('KH_Vein', base=(1.0, 0.4, 0.6), metal=0.0, rough=0.5, emit=(1.0, 0.35, 0.65), strength=3.0)
material('SH_Paint', base=(0.95, 0.55, 0.3), metal=0.35, rough=0.3)
material('SH_Glass', base=(0.04, 0.16, 0.24), metal=0.2, rough=0.06, emit=(0.35, 0.85, 1.0), strength=0.7)
P, H, PL, G, GL, V, GS = 'SH_Paint', 'KH_Hull', 'KH_Plate', 'KH_Gold', 'KH_Glow', 'KH_Vein', 'SH_Glass'


def jaeger():
    global BEVEL_SEG
    BEVEL_SEG = 1
    # Rumpf: schlanker Tropfen, hinten breit für die Triebwerke
    loft('j_hull', [(-0.95, 0, 0.0, 0.17, 0.11), (-0.8, 0, 0.0, 0.25, 0.15), (-0.35, 0, 0.02, 0.27, 0.17), (0.1, 0, 0.03, 0.21, 0.15),
                    (0.5, 0, 0.02, 0.13, 0.1), (0.85, 0, 0.0, 0.05, 0.04), (1.0, 0, -0.01, 0.006, 0.006)], P, n=16, sub=1, e=2.2)
    # Bauchkiel in Dunkelmetall
    loft('j_belly', [(-0.85, 0, -0.07, 0.16, 0.08), (-0.2, 0, -0.08, 0.17, 0.09), (0.45, 0, -0.05, 0.08, 0.05), (0.7, 0, -0.03, 0.01, 0.01)], H, n=12, sub=1)
    # Kanzel
    loft('j_canopy', [(-0.05, 0, 0.12, 0.05, 0.03), (0.12, 0, 0.16, 0.1, 0.075), (0.38, 0, 0.13, 0.075, 0.05), (0.55, 0, 0.08, 0.01, 0.01)], GS, n=14, sub=1)
    # Flügel: geschwungene Pfeilform mit Knick, außen dünner
    wing = [(0.16, 0.3), (0.42, 0.02), (0.82, -0.38), (1.08, -0.58), (1.12, -0.7), (1.05, -0.86), (0.72, -0.78), (0.4, -0.66), (0.16, -0.58)]
    mirror(plate('j_wing', wing, 0.07, PL, z=-0.01, bevel=0.012, taper=0.45, dihedral=-6))
    # Leuchtkante an der Flügelhinterkante und Goldsaum vorne
    mirror(plate('j_wglow', [(0.42, -0.69), (0.72, -0.8), (1.02, -0.87), (1.02, -0.83), (0.72, -0.76), (0.42, -0.65)], 0.035, GL, z=-0.035, bevel=0.004, dihedral=-6))
    mirror(plate('j_wgold', [(0.2, 0.28), (0.44, 0.04), (0.84, -0.36), (1.08, -0.56), (1.06, -0.6), (0.82, -0.4), (0.42, 0.0), (0.18, 0.22)], 0.08, G, z=-0.01, bevel=0.006, dihedral=-6))
    # Flügelspitzen-Finnen (Platte um −90° um y gedreht: Umriss-x wird zur Höhe)
    for s in (1, -1):
        t = plate('j_tip%d' % s, [(0, -0.56), (0, -0.88), (0.2, -0.94), (0.15, -0.68)], 0.03, P, bevel=0.006)
        t.rotation_euler = (0, math.radians(-90), 0); t.location = (1.1 * s, 0, -0.11)
    # Triebwerke
    for s in (1, -1):
        loft('j_nac%d' % s, [(-0.98, 0.27 * s, 0.0, 0.085, 0.085), (-0.7, 0.27 * s, 0.0, 0.1, 0.1), (-0.3, 0.25 * s, 0.0, 0.085, 0.08), (-0.05, 0.22 * s, 0.0, 0.03, 0.03)], H, n=12, sub=1)
        torus('j_ring%d' % s, 0.082, 0.014, G, loc=(0.27 * s, -0.98, 0.0), seg=14, tseg=6)
        loft('j_jet%d' % s, [(-0.97, 0.27 * s, 0, 0.068, 0.068), (-1.0, 0.27 * s, 0, 0.05, 0.05), (-1.01, 0.27 * s, 0, 0.02, 0.02)], GL, n=12, sub=0)
    # Bordkanonen an den Flügelwurzeln
    for s in (1, -1):
        cone('j_gun%d' % s, 0.024, 0.016, 0.3, H, loc=(0.34 * s, 0.12, -0.04), rot=(math.pi / 2, 0, 0), seg=8)
        sphere('j_muz%d' % s, 0.02, GL, loc=(0.34 * s, 0.27, -0.04), seg=8, rings=6)
    # Rückenfinne und Ader
    f = plate('j_fin', [(0, -0.9), (0, -0.4), (0.12, -0.55), (0.28, -0.88), (0.24, -0.98)], 0.035, P, bevel=0.008)
    f.rotation_euler = (0, math.radians(-90), 0); f.location = (0, 0, 0.12)
    loft('j_vein', [(-0.62, 0, 0.168, 0.012, 0.006), (-0.1, 0, 0.185, 0.012, 0.006), (-0.04, 0, 0.18, 0.004, 0.003)], V, n=6, sub=0)
    return bake('SHIP_jaeger', at=(-3, 0, 0))


def lanze():
    global BEVEL_SEG
    BEVEL_SEG = 2
    # Langer, kantiger Rumpf (Superellipse) mit Rückenpanzer
    loft('l_hull', [(-1.55, 0, 0, 0.2, 0.17), (-1.35, 0, 0, 0.3, 0.23), (-0.6, 0, 0.01, 0.33, 0.25), (0.2, 0, 0.01, 0.27, 0.2),
                    (0.8, 0, 0.0, 0.17, 0.13), (1.15, 0, 0.0, 0.1, 0.08), (1.25, 0, 0, 0.07, 0.06)], H, n=16, sub=1, e=2.8)
    loft('l_armor', [(-1.3, 0, 0.12, 0.24, 0.14), (-0.5, 0, 0.14, 0.27, 0.15), (0.4, 0, 0.12, 0.2, 0.11), (0.95, 0, 0.07, 0.09, 0.06), (1.1, 0, 0.04, 0.01, 0.01)], P, n=14, sub=1, e=2.4)
    # Panzersegmente quer (Goldbänder)
    for y, r in ((-1.0, 0.33), (-0.35, 0.34), (0.35, 0.27)):
        loft('l_band%.1f' % y, [(y - 0.04, 0, 0.01, r * 1.02, r * 0.79), (y, 0, 0.01, r * 1.05, r * 0.82), (y + 0.04, 0, 0.01, r * 1.02, r * 0.79)], G, n=16, sub=0, e=2.8, cap=False)
    # Brücke
    loft('l_bridge', [(-0.75, 0, 0.24, 0.07, 0.05), (-0.55, 0, 0.3, 0.11, 0.08), (-0.3, 0, 0.29, 0.09, 0.06), (-0.15, 0, 0.25, 0.01, 0.01)], GS, n=12, sub=1)
    # Lanze: zwei Schienen mit Spulen und Emitter
    for s in (1, -1):
        box('l_rail%d' % s, (0.035, 0.85, 0.05), PL, loc=(0.065 * s, 1.55, 0.0), bevel=0.008)
    for i, y in enumerate((1.3, 1.5, 1.7)):
        torus('l_coil%d' % i, 0.11, 0.022, GL, loc=(0, y, 0.0), seg=16, tseg=6)
    sphere('l_tip', 0.055, GL, loc=(0, 1.98, 0.0), seg=12, rings=8)
    cone('l_spike', 0.05, 0.004, 0.22, G, loc=(0, 2.1, 0.0), rot=(-math.pi / 2, 0, 0), seg=10)
    # Seitenflossen nach hinten gepfeilt mit Leuchtkante
    fin = [(0.28, -0.1), (0.62, -0.62), (0.86, -1.1), (0.84, -1.42), (0.62, -1.3), (0.3, -1.0)]
    mirror(plate('l_fin', fin, 0.06, P, z=-0.02, bevel=0.01, taper=0.5, dihedral=-4))
    mirror(plate('l_fglow', [(0.62, -1.3), (0.84, -1.42), (0.85, -1.38), (0.64, -1.26)], 0.03, GL, z=-0.04, bevel=0.004, dihedral=-4))
    # Kleine Steuerflügel vorne
    mirror(plate('l_canard', [(0.12, 0.85), (0.3, 0.7), (0.34, 0.6), (0.12, 0.62)], 0.035, PL, z=0.0, bevel=0.006))
    # Triebwerke: großes Haupttriebwerk und zwei Seitengondeln
    nozzle('l_main', -1.58, 0, 0, 0.17, 0.3)
    for s in (1, -1):
        loft('l_pod%d' % s, [(-1.45, 0.42 * s, -0.03, 0.08, 0.08), (-1.2, 0.44 * s, -0.03, 0.1, 0.1), (-0.7, 0.42 * s, -0.03, 0.08, 0.08), (-0.45, 0.36 * s, -0.03, 0.02, 0.02)], H, n=12, sub=1)
        torus('l_pring%d' % s, 0.075, 0.014, G, loc=(0.42 * s, -1.46, -0.03), seg=14, tseg=6)
        loft('l_pjet%d' % s, [(-1.45, 0.42 * s, -0.03, 0.065, 0.065), (-1.48, 0.42 * s, -0.03, 0.045, 0.045), (-1.49, 0.42 * s, -0.03, 0.02, 0.02)], GL, n=12, sub=0)
    # Adern entlang der Flanken
    for s in (1, -1):
        loft('l_vein%d' % s, [(-1.2, 0.3 * s, 0.03, 0.008, 0.012), (-0.2, 0.31 * s, 0.03, 0.008, 0.012), (0.7, 0.19 * s, 0.02, 0.006, 0.01)], V, n=6, sub=0)
    return bake('SHIP_lanze', at=(0, 0, 0))


def leviathan():
    global BEVEL_SEG
    BEVEL_SEG = 2
    # Flacher, breiter Schlachtträger: kantiger Rumpf, Kommandoturm, seitliche Hangargondeln, große Heckflügel
    loft('v_hull', [(-1.85, 0, 0, 0.55, 0.36, 2.8), (-1.6, 0, 0, 0.85, 0.5, 2.8), (-0.8, 0, 0.02, 0.98, 0.58, 2.7), (0.2, 0, 0.02, 0.92, 0.55, 2.5),
                    (0.9, 0, 0.0, 0.7, 0.45, 2.3), (1.45, 0, -0.05, 0.42, 0.3, 2.1), (1.85, 0, -0.1, 0.1, 0.08, 2.0)], H, n=20, sub=1)
    # Panzerdeck oben (Seitenfarbe) und Kommandoturm
    loft('v_deck', [(-1.72, 0, 0.3, 0.5, 0.1, 3), (-1.55, 0, 0.42, 0.7, 0.18, 3), (-0.6, 0, 0.5, 0.82, 0.21, 3), (0.5, 0, 0.47, 0.72, 0.19, 3), (1.2, 0, 0.34, 0.42, 0.14, 2.6), (1.6, 0, 0.18, 0.06, 0.04)], P, n=16, sub=1)
    loft('v_tower', [(-1.25, 0, 0.52, 0.3, 0.12, 3), (-0.95, 0, 0.72, 0.34, 0.2, 3), (-0.45, 0, 0.78, 0.3, 0.2, 3), (-0.1, 0, 0.7, 0.2, 0.14, 2.6), (0.1, 0, 0.6, 0.04, 0.04)], PL, n=14, sub=1)
    loft('v_bridge', [(-0.4, 0, 0.84, 0.18, 0.05), (-0.2, 0, 0.82, 0.16, 0.05), (-0.05, 0, 0.74, 0.03, 0.02)], GS, n=12, sub=1)
    torus('v_radar', 0.16, 0.018, G, loc=(0, -0.8, 1.02), rot=(0, 0, 0), seg=16, tseg=6)
    cone('v_mast', 0.03, 0.01, 0.3, PL, loc=(0, -0.8, 0.92), seg=8)
    # Goldkanten am Deck
    for s_ in (1, -1):
        loft('v_trim%d' % s_, [(-1.55, 0.71 * s_, 0.42, 0.022, 0.022), (-0.6, 0.83 * s_, 0.5, 0.022, 0.022), (0.5, 0.73 * s_, 0.47, 0.022, 0.022), (1.2, 0.43 * s_, 0.34, 0.016, 0.016)], G, n=6, sub=1)
    # Hangargondeln an den Flanken mit Leuchtschlitz
    for s_ in (1, -1):
        loft('v_pod%d' % s_, [(-1.45, 1.0 * s_, -0.1, 0.12, 0.14), (-1.2, 1.05 * s_, -0.1, 0.2, 0.22), (0.3, 1.02 * s_, -0.1, 0.2, 0.22), (0.85, 0.92 * s_, -0.12, 0.12, 0.14), (1.05, 0.85 * s_, -0.13, 0.02, 0.02)], PL, n=14, sub=1, e=2.6)
        loft('v_slit%d' % s_, [(-1.0, 1.21 * s_, -0.1, 0.012, 0.05), (0.2, 1.21 * s_, -0.1, 0.012, 0.05)], GL, n=8, sub=0)
        nozzle('v_pn%d' % s_, -1.5, 1.0 * s_, -0.1, 0.11, 0.15)
    # Bug: Rammsporn und leuchtender Hangarmund unten
    cone('v_ram', 0.12, 0.01, 0.55, G, loc=(0, 2.05, -0.1), rot=(-math.pi / 2, 0, 0), seg=10)
    loft('v_mouth', [(1.0, 0, -0.42, 0.42, 0.05), (1.5, 0, -0.3, 0.26, 0.04), (1.7, 0, -0.22, 0.08, 0.02)], GL, n=12, sub=1)
    for s_ in (1, -1):
        sphere('v_eye%d' % s_, 0.08, GS, loc=(0.36 * s_, 1.5, 0.1), seg=12, rings=8, scale=(1, 0.6, 0.7))
    # Geschütztürme auf dem Deck
    for (x, y) in ((0.45, 0.55), (-0.45, 0.55), (0.5, -0.4), (-0.5, -0.4)):
        z = 0.64 if y > 0 else 0.69
        sphere('v_tur', 0.11, PL, loc=(x, y, z), seg=12, rings=6, scale=(1, 1, 0.55))
        for k in (-1, 1):
            cone('v_bar', 0.02, 0.014, 0.34, H, loc=(x + k * 0.035, y + 0.2, z + 0.03), rot=(math.pi / 2, 0, 0), seg=8)
    # Große Heckflügel mit Leuchtkante
    mirror(plate('v_wing', [(0.9, -0.4), (1.55, -0.95), (1.75, -1.45), (1.55, -1.55), (0.9, -1.4)], 0.09, P, z=0.05, bevel=0.014, taper=0.45, dihedral=6))
    mirror(plate('v_wglow', [(1.55, -1.55), (1.75, -1.45), (1.77, -1.41), (1.57, -1.5)], 0.045, GL, z=0.05, bevel=0.005, dihedral=6))
    # Vier Haupttriebwerke
    for (x, z) in ((0.36, 0.16), (-0.36, 0.16), (0.36, -0.2), (-0.36, -0.2)):
        nozzle('v_noz', -1.82, x, z, 0.17, 0.26)
    # Rosa Adern an den Flanken
    for s_ in (1, -1):
        loft('v_vein%d' % s_, [(-1.5, 0.84 * s_, 0.12, 0.01, 0.016), (-0.6, 0.97 * s_, 0.12, 0.01, 0.016), (0.3, 0.92 * s_, 0.12, 0.01, 0.016), (1.1, 0.68 * s_, 0.08, 0.01, 0.016), (1.5, 0.42 * s_, 0.0, 0.005, 0.008)], V, n=6, sub=1)
    return bake('SHIP_leviathan', at=(4, 0, 0))


import bpy
for f in (jaeger, lanze, leviathan):
    try:
        f()
    except Exception as e:
        import traceback; traceback.print_exc()
        for t in list(TEMP):
            d = t.data; bpy.data.objects.remove(t)
            if d and d.users == 0: bpy.data.meshes.remove(d)
        TEMP.clear()
        raise
