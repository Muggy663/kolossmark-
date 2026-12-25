# Neuer Kartenwal (KM_Whale): durchgehender Körper statt Oval mit Kopfklotz. Kopf bei +x, oben +z.
# Das Mesh teilen sich die Wale der Sternenkarte und alle Uralten; die Geometrie wird an Ort und Stelle ersetzt.
import math, bpy, bmesh
exec(open(KMLIB, encoding='utf-8').read())
use_scene('KolossMini')
S, E = 'KO_Skin', 'KO_Eye'

# Längsprofil: (x, cy, cz, Halbbreite, Halbhöhe, Exponent)
PROF = [(21.6, 0, 0.0, 0.6, 0.5), (21.0, 0, 0.1, 4.2, 2.6), (19.6, 0, 0.3, 7.0, 3.8), (16.5, 0, 0.45, 9.2, 4.5), (11.0, 0, 0.5, 10.4, 4.7),
        (4.0, 0, 0.45, 10.5, 4.6), (-3.0, 0, 0.35, 9.4, 4.1), (-10.0, 0, 0.25, 7.2, 3.3), (-16.0, 0, 0.15, 4.6, 2.4),
        (-21.0, 0, 0.05, 2.5, 1.55), (-24.5, 0, 0.0, 1.45, 1.05), (-26.6, 0, 0.0, 0.95, 0.8), (-27.4, 0, 0.0, 0.3, 0.3)]


def at(x):
    """Halbbreite, Halbhöhe und Mitte des Körpers an der Stelle x (linear zwischen den Profilen)."""
    for a, b in zip(PROF, PROF[1:]):
        if b[0] <= x <= a[0]:
            k = (x - b[0]) / (a[0] - b[0])
            return tuple(b[i] + (a[i] - b[i]) * k for i in (3, 4, 2))
    return (0.5, 0.5, 0)


loft('w_body', [(p[0], p[1], p[2], p[3], p[4], 2.25) for p in PROF], S, n=32, sub=1, axis='x')
# Fluke als Halbmond (Umriss in x/y, beidseitig), glatt per Subdivision
fl = [(-26.6, 0.0), (-27.4, 1.6), (-28.8, 4.2), (-31.0, 7.4), (-33.2, 9.4), (-32.4, 8.0), (-31.4, 5.6), (-31.0, 3.2), (-31.6, 1.2), (-32.2, 0.0),
      (-31.6, -1.2), (-31.0, -3.2), (-31.4, -5.6), (-32.4, -8.0), (-33.2, -9.4), (-31.0, -7.4), (-28.8, -4.2), (-27.4, -1.6)]
plate('w_fluke', fl, 0.75, S, z=0.0, bevel=0.3)   # taper/dihedral gelten nur für x > 0
# Brustflossen: lang und geschwungen wie beim Buckelwal. Loft entlang der Spannweite mit linsenförmigem
# Querschnitt (Mitte dick, Kanten rund), damit sie nicht wie ein flaches Blatt wirken.
# (y, Mitte x, halbe Profiltiefe, halbe Dicke)
FIN = [(8.6, 9.6, 2.8, 0.62), (9.6, 9.3, 2.7, 0.6), (12.3, 7.2, 2.4, 0.5), (14.9, 4.0, 2.0, 0.38), (16.2, 1.8, 1.2, 0.22), (16.75, 0.7, 0.3, 0.07)]
for s in (1, -1):
    f = loft('w_fin%d' % s, [(y * s, x, -1.2, hc, ht, 2.4) for (y, x, hc, ht) in FIN], S, n=16, sub=1, axis='y')
    f.rotation_euler = (math.radians(-10 * s), 0, 0)
    # Höcker an der Vorderkante (Tuberkel wie beim Buckelwal)
    a = math.radians(-10 * s)
    for (y, x, hc, ht) in FIN[1:5]:
        yy, zz = y * s, -1.2
        sphere('w_tb', ht * 0.6, S, loc=(x + hc * 0.9, yy * math.cos(a) - zz * math.sin(a), yy * math.sin(a) + zz * math.cos(a)), seg=8, rings=5, scale=(1, 1.4, 0.8))
# Rückenkamm: nach hinten geneigte Stacheln, zum Schwanz kleiner
for i, x in enumerate([12, 9, 6, 3, 0, -3, -6, -9, -12, -15, -18]):
    w, h, cz = at(x)
    hgt = 2.2 * (1 - abs(x - 4) / 26) + 0.5
    cone('w_sp%d' % i, 0.55 * hgt / 2.2 + 0.2, 0.02, hgt, S, loc=(x, 0, cz + h - 0.15 + hgt / 2 * 0.8), rot=(0, math.radians(-28), 0), seg=8, sub=0)
# Kehlfurchen wie bei einem Furchenwal: erhabene Rippen am Bauch, von der Schnauze bis zur Körpermitte
def surf(x, ang, k=2.25):
    w, h, cz = at(x)
    c, sn = math.cos(ang), math.sin(ang)
    return (w * math.copysign(abs(c) ** (2 / k), c), cz + h * math.copysign(abs(sn) ** (2 / k), sn))
for s in (1, -1):
    for j, ang in enumerate([-0.62, -0.84, -1.06, -1.28]):
        secs = []
        for x in [19.2 - 1.9 * i for i in range(10)]:
            yy, zz = surf(x, ang)
            secs.append((x, yy * s * 0.992, zz * 0.992, 0.2, 0.17))
        loft('w_pleat%d_%d' % (s, j), secs, S, n=8, sub=0, axis='x')
# Kiele am Schwanzstiel (oben und unten)
for sgn in (1, -1):
    secs = []
    for x in [-11.0, -14.0, -17.0, -20.0, -23.0, -26.0]:
        w, h, cz = at(x)
        secs.append((x, 0, cz + sgn * h * 0.97, 0.13 + 0.12 * (x + 27) / 16, 0.3 + 0.28 * (x + 27) / 16))
    loft('w_keel%d' % sgn, secs, S, n=8, sub=0, axis='x')
# Maulnaht: dünne leuchtende Linie entlang der Kieferkante
for s in (1, -1):
    secs = []
    for x in [21.0, 20.2, 19.0, 17.6, 16.0, 14.4]:
        yy, zz = surf(x, -0.2)
        secs.append((x, yy * s * 0.985, zz - 0.1, 0.09, 0.09))
    loft('w_mouth%d' % s, secs, E, n=6, sub=0, axis='x')
# Brauenwülste über den Augen und Höcker an der Schnauze (wie beim Buckelwal)
for s in (1, -1):
    w, h, cz = at(17.6)
    sphere('w_brow%d' % s, 1.15, S, loc=(17.9, (w - 0.1) * s, cz + 1.35), seg=10, rings=6, scale=(1.5, 0.7, 0.45))
for i, (x, y) in enumerate([(21.0, 0.0), (20.3, 1.5), (20.3, -1.5), (19.5, 2.8), (19.5, -2.8), (19.6, 0.0), (18.6, 1.4), (18.6, -1.4)]):
    w, h, cz = at(x)
    sphere('w_tub%d' % i, 0.34, S, loc=(x, y, cz + h * 0.88), seg=8, rings=5, scale=(1, 1, 0.7))
# Rückenfinne
w, h, cz = at(-14)
f = plate('w_dfin', [(-11.0, 0.0), (-15.5, 0.0), (-17.6, 2.6), (-14.2, 2.1)], 0.5, S, bevel=0.18)
f.rotation_euler = (math.radians(90), 0, 0)
f.location = (0, 0, cz + h - 0.5)
# Augen
for s in (1, -1):
    w, h, cz = at(17.6)
    sphere('w_eye%d' % s, 0.85, E, loc=(17.6, (w - 0.25) * s, cz + 0.6), seg=14, rings=10)
# Leuchtlaternen: zwei Reihen an jeder Flanke, folgen der Körperform
for s in (1, -1):
    for row, (fz, fy) in enumerate(((0.15, 0.98), (-0.45, 0.9))):
        for i in range(14 if row == 0 else 11):
            x = 14 - i * (2.6 if row == 0 else 3.0) - row * 1.3
            w, h, cz = at(x)
            r = 0.45 if row == 0 else 0.32
            sphere('w_lamp', r, E, loc=(x, (w * fy) * s, cz + h * fz), seg=8, rings=6)
# Seepocken am Kopf (Hautmaterial)
for (x, y, z, r) in ((19.0, 3.0, 3.6, 0.5), (18.4, -2.6, 3.8, 0.45), (17.2, 4.6, 3.9, 0.4), (16.0, -4.8, 4.2, 0.38), (19.8, 0.4, 3.0, 0.42)):
    sphere('w_barn', r, S, loc=(x, y, z), seg=8, rings=6, scale=(1, 1, 0.6))

new = bake('KM_new')
# In das geteilte Mesh übertragen: Materialreihenfolge KO_Skin, KO_Eye wie bisher
old = bpy.data.meshes['KM_Whale']
order = [m.name for m in old.materials]
bm = bmesh.new(); bm.from_mesh(new.data)
names = [m.name for m in new.data.materials]
for fc in bm.faces: fc.material_index = order.index(names[fc.material_index])
bm.to_mesh(old); bm.free()
for p in old.polygons: p.use_smooth = True
d = new.data; bpy.data.objects.remove(new); bpy.data.meshes.remove(d)
print('KM_Whale', sum(len(p.vertices) - 2 for p in old.polygons), 'Dreiecke, Nutzer', old.users)
