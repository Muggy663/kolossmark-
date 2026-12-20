# Kleine Modellier-Bibliothek für Kolossmark (in Blender per exec geladen).
# Rümpfe entstehen als Loft aus Superellipsen-Querschnitten (glatt per Subdivision),
# Flügel als gefaste Platten, dazu Ringe, Düsen und Stacheln. bake() wendet alle Modifikatoren an
# und fügt die Teile zu einem Objekt zusammen, die Materialnamen bleiben erhalten (das Spiel tauscht nach Namen).
import bpy, bmesh, math
from mathutils import Vector, Matrix

SCENE = None
TEMP = []
BEVEL_SEG = 2   # Fasen-Segmente (1 für Schiffe, die zu Hunderten fliegen)


def use_scene(name):
    global SCENE
    SCENE = bpy.data.scenes[name]
    return SCENE


def material(name, base=None, metal=None, rough=None, emit=None, strength=None, alpha=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
        out = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
        m.node_tree.links.new(b.outputs[0], out.inputs[0])
    if base is not None: b.inputs['Base Color'].default_value = (*base, 1)
    if metal is not None: b.inputs['Metallic'].default_value = metal
    if rough is not None: b.inputs['Roughness'].default_value = rough
    if emit is not None: b.inputs['Emission Color'].default_value = (*emit, 1)
    if strength is not None: b.inputs['Emission Strength'].default_value = strength
    if alpha is not None:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    return m


def _obj(name, bm, mat, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    me.materials.append(bpy.data.materials[mat])
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    SCENE.collection.objects.link(o)
    TEMP.append(o)
    return o


def _subsurf(o, lv):
    if lv:
        m = o.modifiers.new('sub', 'SUBSURF'); m.levels = lv; m.render_levels = lv
    return o


def _bevel(o, w=0.02, seg=None):
    m = o.modifiers.new('bev', 'BEVEL'); m.width = w; m.segments = min(seg or 9, BEVEL_SEG); m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(35); m.harden_normals = True
    return o


def ring_pts(cx, cz, rx, rz, n, e=2.0, rot=0.0):
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n + rot
        c, s = math.cos(a), math.sin(a)
        pts.append((cx + rx * math.copysign(abs(c) ** (2 / e), c), cz + rz * math.copysign(abs(s) ** (2 / e), s)))
    return pts


def loft(name, sections, mat, n=16, sub=1, e=2.0, axis='y', cap=True, smooth=True):
    """sections: (t, cx, cz, rx, rz[, e]) entlang der Achse (y: Längsachse, Nase bei +y)."""
    bm = bmesh.new()
    rings = []
    for s in sections:
        t, cx, cz, rx, rz = s[:5]
        ee = s[5] if len(s) > 5 else e
        ring = []
        for (a, b) in ring_pts(cx, cz, max(rx, 1e-4), max(rz, 1e-4), n, ee):
            co = (a, t, b) if axis == 'y' else (t, a, b) if axis == 'x' else (a, b, t)
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]))
    if cap:
        for r in (rings[0], rings[-1]):
            bm.faces.new(r)
    o = _obj(name, bm, mat, smooth)
    return _subsurf(o, sub)


def plate(name, outline, thick, mat, z=0.0, bevel=0.015, taper=1.0, dihedral=0.0, mirror_x=False, sub=0):
    """Platte aus einem Umriss in der x/y-Ebene. taper < 1 macht die Außenkante dünner."""
    bm = bmesh.new()
    xs = [p[0] for p in outline]; x0, x1 = min(xs), max(xs)
    top, bot = [], []
    for (x, y) in outline:
        k = 1 - (1 - taper) * ((abs(x) - abs(x0)) / max(1e-6, abs(x1) - abs(x0)) if x1 != x0 else 0)
        h = thick * k / 2
        dz = math.tan(math.radians(dihedral)) * (abs(x) - abs(x0))
        top.append(bm.verts.new((x, y, z + dz + h)))
        bot.append(bm.verts.new((x, y, z + dz - h)))
    n = len(outline)
    bm.faces.new(top); bm.faces.new(list(reversed(bot)))
    for i in range(n):
        bm.faces.new((top[i], bot[i], bot[(i + 1) % n], top[(i + 1) % n]))
    o = _obj(name, bm, mat, True)
    if sub: _subsurf(o, sub)
    elif bevel: _bevel(o, bevel)
    if mirror_x:
        m = o.modifiers.new('mir', 'MIRROR'); m.use_axis[0] = True
        o.modifiers.move(len(o.modifiers) - 1, 0)
    return o


def mirror(o):
    m = o.modifiers.new('mir', 'MIRROR'); m.use_axis[0] = True
    o.modifiers.move(len(o.modifiers) - 1, 0)
    return o


def torus(name, r, tube, mat, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0), seg=24, tseg=8, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=False, radius=1, segments=seg)
    bm.free()
    bm = bmesh.new()
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for j in range(tseg):
            b = 2 * math.pi * j / tseg
            rr = r + tube * math.cos(b)
            bm.verts.new((rr * math.cos(a), rr * math.sin(a), tube * math.sin(b)))
    bm.verts.ensure_lookup_table()
    for i in range(seg):
        for j in range(tseg):
            v = lambda a, b: bm.verts[(a % seg) * tseg + (b % tseg)]
            bm.faces.new((v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)))
    o = _obj(name, bm, mat, True)
    o.location = loc; o.rotation_euler = rot; o.scale = scale
    return o


def cone(name, r0, r1, h, mat, loc=(0, 0, 0), rot=(0, 0, 0), seg=10, sub=0, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r0, radius2=r1, depth=h)
    o = _obj(name, bm, mat, True)
    o.location = loc; o.rotation_euler = rot; o.scale = scale
    if sub: _subsurf(o, sub)
    else: _bevel(o, min(r0, h) * 0.08 + 0.002, 1)
    return o


def box(name, size, mat, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.01):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    o = _obj(name, bm, mat, True)
    o.location = loc; o.rotation_euler = rot
    if bevel: _bevel(o, bevel, 2)
    return o


def sphere(name, r, mat, loc=(0, 0, 0), seg=12, rings=8, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    o = _obj(name, bm, mat, True)
    o.location = loc; o.scale = scale
    return o


def nozzle(name, y, x, z, r, length, mats=('KH_Plate', 'KH_Gold', 'KH_Glow'), n=16):
    """Triebwerk nach hinten (−y): Gehäuse, Goldring, leuchtende Düse."""
    parts = [loft(name + '_house', [(y + length, x, z, r * 0.75, r * 0.75), (y + length * 0.4, x, z, r, r), (y, x, z, r * 0.92, r * 0.92)], mats[0], n=n, sub=1)]
    parts.append(torus(name + '_ring', r * 0.86, r * 0.1, mats[1], loc=(x, y, z), seg=n, tseg=6))
    parts.append(loft(name + '_glow', [(y + 0.02, x, z, r * 0.78, r * 0.78), (y - 0.01, x, z, r * 0.7, r * 0.7), (y - 0.03, x, z, r * 0.35, r * 0.35)], mats[2], n=n, sub=0))
    return parts


def bake(name, objs=None, at=(0, 0, 0)):
    """Modifikatoren anwenden, alles zu einem Objekt vereinen, Materialien nach Namen zusammenführen."""
    # Blenders eigene Operatoren behalten die gehärteten Normalen der Fasen (bmesh würde sie verwerfen)
    objs = objs if objs is not None else list(TEMP)
    win = bpy.context.window
    win.scene = SCENE
    vl = SCENE.view_layers[0]
    for o in vl.objects: o.select_set(False, view_layer=vl)
    for o in objs: o.select_set(True, view_layer=vl)
    vl.objects.active = objs[0]
    with bpy.context.temp_override(window=win, scene=SCENE, view_layer=vl, active_object=objs[0], object=objs[0],
                                   selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.convert(target='MESH')
        bpy.ops.object.join()
    o = vl.objects.active
    old = bpy.data.objects.get(name)
    if old is not None and old != o:
        om = old.data
        bpy.data.objects.remove(old)
        if om and om.users == 0: bpy.data.meshes.remove(om)
    # Ursprung auf den Nullpunkt, Transformation einbacken
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    o.name = name; o.data.name = name
    # doppelte Materialplätze zusammenlegen
    names = []
    remap = []
    for m in o.data.materials:
        if m.name not in names: names.append(m.name)
        remap.append(names.index(m.name))
    if len(names) != len(o.data.materials):
        for p in o.data.polygons: p.material_index = remap[p.material_index]
        keep = [bpy.data.materials[n] for n in names]
        o.data.materials.clear()
        for m in keep: o.data.materials.append(m)
    o.location = at
    o.select_set(False, view_layer=vl)
    TEMP.clear()
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('BAKE', name, tris, 'Dreiecke', names, tuple(round(v, 2) for v in o.dimensions))
    return o
