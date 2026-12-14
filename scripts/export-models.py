# Exportiert die eigenen Modelle aus assets-src/kolossmark-modelle.blend nach public/models/kolossmark/.
# Aufruf: blender -b assets-src/kolossmark-modelle.blend --python scripts/export-models.py
import bpy, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models', 'kolossmark')
os.makedirs(OUT, exist_ok=True)


def export(scene_name, names, file, recenter=False):
    sc = bpy.data.scenes[scene_name]
    bpy.context.window.scene = sc
    vl = sc.view_layers[0]
    for other in bpy.data.scenes:
        for layer in other.view_layers:
            for o in layer.objects:
                o.select_set(False, view_layer=layer)
    moved = []
    for n in names:
        o = bpy.data.objects[n]
        o.select_set(True, view_layer=vl)
        if recenter:
            moved.append((o, o.location.copy()))
            o.location = (0, 0, 0)
    path = os.path.join(OUT, file)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True,
                              export_lights=False, export_cameras=False)
    for o, loc in moved:
        o.location = loc
    print('EXPORT', file, os.path.getsize(path) // 1024, 'KB')


heart = [o.name for o in bpy.data.scenes['Kolossherz'].objects
         if o.type in ('MESH', 'CURVE') and o.name[:3] in ('KH_', 'S5_', 'S10', 'S15', 'S20', 'S25')]
export('Kolossherz', heart, 'kolossherz.glb')
for n in ('jaeger', 'lanze', 'leviathan'):
    export('Schiffe', ['SHIP_' + n], f'ship_{n}.glb', recenter=True)
# Koloss: Kopf, Schwanz, Fluke, Flossen und Flankendetails um den Rücken aus CityIso3D (REF_Body ist nur Vorlage)
koloss = [o.name for o in bpy.data.scenes['Koloss'].objects if o.type in ('MESH', 'CURVE') and o.name.startswith('KO_')]
export('Koloss', koloss, 'koloss.glb')
