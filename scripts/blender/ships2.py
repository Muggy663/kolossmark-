# Fünf weitere Schiffe: Frachtlarve, Späherdrohne, Plasmawespe, Stachelrochen, Tragwal.
# Gleicher Stil und gleiche Materialien wie ships.py. Nase zeigt nach +y, oben ist +z. SH_Paint wird im Spiel durch die Seitenfarbe ersetzt.
# Leichte Schiffe fliegen zu Hunderten: wenig Dreiecke (Fasen mit 1 Segment).
import math
exec(open(KMLIB, encoding='utf-8').read())
use_scene('Schiffe')
P, H, PL, G, GL, V, GS = 'SH_Paint', 'KH_Hull', 'KH_Plate', 'KH_Gold', 'KH_Glow', 'KH_Vein', 'SH_Glass'
R90 = math.pi / 2


def frachter():
    global BEVEL_SEG
    BEVEL_SEG = 1
    # Gegliederter Larvenleib: drei Wülste, vorne ein Sensorauge
    loft('f_body', [(-1.0, 0, 0, 0.2, 0.17), (-0.82, 0, 0.0, 0.33, 0.28), (-0.56, 0, 0, 0.29, 0.25), (-0.3, 0, 0.01, 0.37, 0.32), (-0.04, 0, 0.01, 0.32, 0.27),
                    (0.22, 0, 0.01, 0.35, 0.3), (0.5, 0, 0, 0.28, 0.23), (0.74, 0, -0.01, 0.18, 0.15), (0.9, 0, -0.02, 0.05, 0.05)], P, n=14, sub=1, e=2.2)
    loft('f_belly', [(-0.85, 0, -0.16, 0.22, 0.1), (0.2, 0, -0.18, 0.26, 0.11), (0.68, 0, -0.1, 0.1, 0.06), (0.8, 0, -0.06, 0.01, 0.01)], H, n=12, sub=1)
    for y, r in ((-0.56, 0.3), (-0.04, 0.33), (0.5, 0.29)):
        torus('f_band%.2f' % y, r * 0.9, 0.02, G, loc=(0, y, 0.0), seg=16, tseg=4, scale=(1, 1, 0.86))
    # Frachtkisten auf dem Rücken mit Leuchtschlitz
    for i, y in enumerate((-0.72, -0.2, 0.32)):
        box('f_crate%d' % i, (0.32, 0.3, 0.13), H, loc=(0, y, 0.25), bevel=0.02)
        box('f_cglow%d' % i, (0.24, 0.02, 0.02), GL, loc=(0, y + 0.151, 0.26), bevel=0)
    sphere('f_eye', 0.09, GS, loc=(0, 0.82, 0.04), seg=12, rings=8, scale=(1.4, 0.8, 1))
    # Stummelflossen und zwei Düsen
    mirror(plate('f_fin', [(0.28, -0.55), (0.55, -0.75), (0.6, -0.95), (0.28, -0.9)], 0.05, PL, z=-0.04, bevel=0.01, taper=0.5, dihedral=-10))
    for s in (1, -1):
        nozzle('f_noz%d' % s, -1.0, 0.13 * s, 0.0, 0.08, 0.12, n=10)
    loft('f_vein', [(-0.8, 0, -0.27, 0.01, 0.008), (0.5, 0, -0.27, 0.01, 0.008)], V, n=6, sub=0)
    return bake('SHIP_frachter', at=(-7, 0, 0))


def spaeher():
    global BEVEL_SEG
    BEVEL_SEG = 1
    # Kugeldrohne mit großem Linsenauge vorne und Leuchtring
    sphere('s_core', 0.3, H, loc=(0, 0, 0), seg=16, rings=10, scale=(1, 1.15, 0.78))
    sphere('s_cap', 0.31, P, loc=(0, -0.02, 0.05), seg=16, rings=8, scale=(0.96, 1.05, 0.62))
    loft('s_lens', [(0.18, 0, 0.02, 0.16, 0.13), (0.3, 0, 0.02, 0.17, 0.14), (0.36, 0, 0.02, 0.12, 0.1)], G, n=16, sub=0)
    sphere('s_eye', 0.12, GS, loc=(0, 0.34, 0.02), seg=14, rings=8, scale=(1, 0.6, 0.85))
    sphere('s_pupil', 0.05, GL, loc=(0, 0.4, 0.02), seg=10, rings=6)
    torus('s_ring', 0.44, 0.022, GL, loc=(0, -0.02, 0.0), rot=(0, 0, 0), seg=24, tseg=4)
    # Antennen nach hinten und zwei kleine Seitenflossen
    for s in (1, -1):
        a, h, base = 0.75, 0.34, (0.1 * s, -0.12, 0.2)
        cone('s_ant%d' % s, 0.018, 0.005, h, PL, loc=(base[0], base[1] - math.sin(a) * h / 2, base[2] + math.cos(a) * h / 2), rot=(a, 0, 0), seg=6)
        sphere('s_tip%d' % s, 0.024, GL, loc=(base[0], base[1] - math.sin(a) * h, base[2] + math.cos(a) * h), seg=8, rings=5)
    mirror(plate('s_fin', [(0.26, 0.05), (0.52, -0.2), (0.55, -0.32), (0.26, -0.22)], 0.03, P, z=-0.02, bevel=0.006, dihedral=-8))
    nozzle('s_jet', -0.3, 0, -0.02, 0.08, 0.1, n=10)
    return bake('SHIP_spaeher', at=(-10, 0, 0))


def wespe():
    global BEVEL_SEG
    BEVEL_SEG = 1
    # Kopf und Brust vorne, dünne Taille, gestreifter Hinterleib mit Leuchtstachel
    loft('w_thorax', [(0.12, 0, 0.0, 0.1, 0.09), (0.3, 0, 0.02, 0.2, 0.16), (0.55, 0, 0.03, 0.18, 0.15), (0.78, 0, 0.02, 0.12, 0.1), (0.95, 0, 0.0, 0.04, 0.04)], P, n=14, sub=1)
    loft('w_waist', [(-0.02, 0, 0.0, 0.07, 0.06), (0.14, 0, 0.0, 0.08, 0.07)], H, n=10, sub=1)
    loft('w_abdomen', [(-1.15, 0, -0.06, 0.03, 0.03), (-1.0, 0, -0.04, 0.12, 0.11), (-0.7, 0, -0.02, 0.22, 0.19), (-0.35, 0, 0.0, 0.21, 0.18), (-0.08, 0, 0.0, 0.09, 0.08)], P, n=14, sub=1)
    for y, r in ((-0.85, 0.18), (-0.6, 0.225), (-0.35, 0.215)):
        torus('w_stripe%.2f' % y, r * 0.9, 0.022, H, loc=(0, y, -0.02), seg=14, tseg=4, scale=(1, 1, 0.88))
    cone('w_sting', 0.035, 0.002, 0.28, GL, loc=(0, -1.28, -0.07), rot=(R90, 0, 0), seg=8)
    sphere('w_eyes', 0.07, GS, loc=(0.09, 0.78, 0.07), seg=10, rings=6, scale=(1, 1, 0.8))
    sphere('w_eyes2', 0.07, GS, loc=(-0.09, 0.78, 0.07), seg=10, rings=6, scale=(1, 1, 0.8))
    # Plasmazangen am Kopf
    for s in (1, -1):
        cone('w_mand%d' % s, 0.028, 0.008, 0.2, G, loc=(0.07 * s, 0.98, -0.03), rot=(-R90, 0, 0), seg=8)
        sphere('w_plasma%d' % s, 0.028, GL, loc=(0.07 * s, 1.09, -0.03), seg=8, rings=5)
    # Zwei Glasflügelpaare, leicht angehoben
    mirror(plate('w_wing1', [(0.12, 0.5), (0.45, 0.58), (0.85, 0.46), (0.9, 0.36), (0.5, 0.26), (0.12, 0.3)], 0.02, GS, z=0.12, bevel=0.004, taper=0.6, dihedral=16))
    mirror(plate('w_wing2', [(0.12, 0.22), (0.4, 0.14), (0.66, 0.0), (0.64, -0.08), (0.36, -0.02), (0.12, 0.08)], 0.02, GS, z=0.1, bevel=0.004, taper=0.6, dihedral=12))
    # Kleine Antriebe an der Taille
    for s in (1, -1):
        loft('w_jet%d' % s, [(-0.08, 0.13 * s, -0.04, 0.045, 0.045), (0.1, 0.13 * s, -0.04, 0.05, 0.05), (0.18, 0.12 * s, -0.04, 0.02, 0.02)], H, n=10, sub=0)
        loft('w_jg%d' % s, [(-0.07, 0.13 * s, -0.04, 0.038, 0.038), (-0.1, 0.13 * s, -0.04, 0.02, 0.02)], GL, n=10, sub=0)
    return bake('SHIP_wespe', at=(8, 0, 0))


def rochen():
    global BEVEL_SEG
    BEVEL_SEG = 2
    # Flacher Manta-Leib: breite Schwingen in Seitenfarbe, dunkler Mittelgrat
    mirror(plate('r_wing', [(0.0, 1.05), (0.34, 0.86), (0.85, 0.38), (1.5, -0.05), (1.58, -0.22), (1.1, -0.34), (0.55, -0.55), (0.24, -0.86), (0.0, -0.92)], 0.2, P, z=0.0, bevel=0.03, taper=0.25))
    loft('r_ridge', [(-0.95, 0, 0.06, 0.16, 0.1), (-0.4, 0, 0.12, 0.24, 0.16), (0.3, 0, 0.13, 0.22, 0.15), (0.85, 0, 0.08, 0.12, 0.08), (1.08, 0, 0.03, 0.02, 0.02)], H, n=14, sub=1, e=2.4)
    loft('r_canopy', [(0.32, 0, 0.2, 0.07, 0.04), (0.55, 0, 0.24, 0.1, 0.06), (0.78, 0, 0.18, 0.05, 0.03)], GS, n=12, sub=1)
    # Goldkante an der Vorderkante der Schwingen
    mirror(plate('r_edge', [(0.36, 0.88), (0.88, 0.4), (1.52, -0.03), (1.5, -0.08), (0.86, 0.34), (0.34, 0.82)], 0.205, G, z=0.0, bevel=0.006, taper=0.25))
    # Sporenbomben unter den Schwingen (leuchtend rosa)
    for x, y in ((0.55, 0.05), (0.95, -0.08), (-0.55, 0.05), (-0.95, -0.08)):
        sphere('r_bomb', 0.1, V, loc=(x, y, -0.13), seg=12, rings=8, scale=(1, 1.3, 0.9))
        torus('r_clamp', 0.1, 0.014, G, loc=(x, y, -0.1), rot=(0, 0, 0), seg=14, tseg=4)
    # Langer Stachelschwanz mit leuchtender Spitze und kleinen Flossen
    loft('r_tail', [(-0.85, 0, 0.04, 0.09, 0.07), (-1.6, 0, 0.0, 0.05, 0.04), (-2.35, 0, -0.03, 0.025, 0.02), (-2.6, 0, -0.04, 0.008, 0.008)], H, n=10, sub=1)
    cone('r_spike', 0.045, 0.002, 0.32, GL, loc=(0, -2.7, -0.04), rot=(R90, 0, 0), seg=8)
    mirror(plate('r_tfin', [(0.04, -1.3), (0.24, -1.5), (0.26, -1.62), (0.04, -1.55)], 0.03, P, z=0.0, bevel=0.006))
    # Zwei Triebwerke im Mittelgrat
    for s in (1, -1):
        nozzle('r_noz%d' % s, -0.82, 0.22 * s, 0.05, 0.1, 0.18, n=12)
    for s in (1, -1):
        loft('r_vein%d' % s, [(-0.8, 0.165 * s, 0.1, 0.012, 0.012), (0.2, 0.225 * s, 0.17, 0.012, 0.012), (0.8, 0.125 * s, 0.11, 0.008, 0.008)], V, n=6, sub=0)
    return bake('SHIP_rochen', at=(12, 0, 0))


def tragwal():
    global BEVEL_SEG
    BEVEL_SEG = 2
    # Dicker Lastenwal: runder Rumpf, Frachtbuchten an den Flanken, Schwanzflosse
    loft('t_body', [(-2.0, 0, 0.12, 0.2, 0.18), (-1.6, 0, 0.06, 0.55, 0.46), (-0.8, 0, 0.0, 0.86, 0.72), (0.3, 0, 0.0, 0.92, 0.78),
                    (1.2, 0, -0.03, 0.76, 0.66), (1.75, 0, -0.06, 0.46, 0.42), (2.02, 0, -0.08, 0.14, 0.13)], P, n=20, sub=1, e=2.1)
    loft('t_belly', [(-1.5, 0, -0.32, 0.45, 0.2), (-0.4, 0, -0.5, 0.74, 0.3), (0.9, 0, -0.42, 0.62, 0.26), (1.6, 0, -0.25, 0.26, 0.12), (1.8, 0, -0.18, 0.02, 0.02)], H, n=16, sub=1)
    # Leuchtende Frachtbuchten mit Goldrahmen (drei je Seite)
    for s in (1, -1):
        for i, y in enumerate((-0.75, 0.05, 0.85)):
            r = 0.88 if i < 2 else 0.8
            b = box('t_bay', (0.06, 0.42, 0.3), GL, loc=(r * s, y, -0.02), bevel=0)
            f = box('t_frame', (0.05, 0.5, 0.38), G, loc=((r - 0.02) * s, y, -0.02), bevel=0.01)
    # Rückenluken und Goldband
    for y in (-0.6, 0.2, 0.95):
        box('t_hatch', (0.55, 0.36, 0.08), PL, loc=(0, y, 0.74 - abs(y) * 0.08), bevel=0.02)
    for y, r in ((-1.2, 0.72), (1.5, 0.62)):
        torus('t_band', r * 0.9, 0.028, G, loc=(0, y, -0.02), seg=24, tseg=4, scale=(1, 1, 0.85))
    # Augen, Maul mit Frachtschleuse
    for s in (1, -1):
        sphere('t_eye', 0.09, GS, loc=(0.42 * s, 1.72, 0.12), seg=12, rings=8, scale=(1, 0.6, 0.8))
    loft('t_maw', [(1.55, 0, -0.32, 0.32, 0.04), (1.9, 0, -0.2, 0.14, 0.03)], GL, n=12, sub=1)
    # Brustflossen und waagrechte Schwanzflosse
    mirror(plate('t_pfin', [(0.7, 0.4), (1.25, 0.05), (1.45, -0.35), (1.3, -0.45), (0.75, -0.25)], 0.08, P, z=-0.35, bevel=0.015, taper=0.4, dihedral=-14))
    mirror(plate('t_fluke', [(0.0, -1.85), (0.45, -2.15), (1.05, -2.35), (1.1, -2.5), (0.55, -2.45), (0.0, -2.25)], 0.08, P, z=0.12, bevel=0.015, taper=0.4))
    mirror(plate('t_fglow', [(1.05, -2.36), (1.1, -2.5), (1.06, -2.5), (1.0, -2.38)], 0.04, GL, z=0.12, bevel=0.004))
    # Zwei Triebwerke am Schwanzansatz
    for s in (1, -1):
        nozzle('t_noz%d' % s, -1.7, 0.34 * s, -0.18, 0.15, 0.24, n=14)
    for s in (1, -1):
        loft('t_vein%d' % s, [(-1.4, 0.5 * s, 0.4, 0.012, 0.018), (-0.3, 0.76 * s, 0.42, 0.012, 0.018), (0.9, 0.66 * s, 0.38, 0.012, 0.018), (1.6, 0.36 * s, 0.2, 0.006, 0.01)], V, n=6, sub=1)
    return bake('SHIP_tragwal', at=(17, 0, 0))


import bpy
for f in (frachter, spaeher, wespe, rochen, tragwal):
    try:
        f()
    except Exception:
        import traceback; traceback.print_exc()
        for t in list(TEMP):
            d = t.data; bpy.data.objects.remove(t)
            if d and d.users == 0: bpy.data.meshes.remove(d)
        TEMP.clear()
        raise
