# Exportiert die eigenen Modelle aus assets-src/kolossmark-modelle.blend nach public/models/kolossmark/.
# Aufruf: blender -b assets-src/kolossmark-modelle.blend --python scripts/export-models.py
import bpy, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'models', 'kolossmark')
os.makedirs(OUT, exist_ok=True)


def export(scene_name, names, file, recenter=False):
    # Optional: KM_EXPORT_ONLY="gebaeude.glb,kolossherz.glb" exportiert nur diese Dateien
    only = os.environ.get('KM_EXPORT_ONLY')
    if only and file not in only.split(','):
        return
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
                              export_lights=False, export_cameras=False,
                              # Draco: Dateien 5-8x kleiner, Decoder liegt in public/draco/
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=14, export_draco_normal_quantization=10,
                              export_draco_texcoord_quantization=12)
    for o, loc in moved:
        o.location = loc
    print('EXPORT', file, os.path.getsize(path) // 1024, 'KB')


heart = [o.name for o in bpy.data.scenes['Kolossherz'].objects
         if o.type in ('MESH', 'CURVE') and o.name[:3] in ('KH_', 'S5_', 'S10', 'S15', 'S20', 'S25')]
export('Kolossherz', heart, 'kolossherz.glb')
for n in ('jaeger', 'lanze', 'leviathan', 'frachter', 'spaeher', 'wespe', 'rochen', 'tragwal'):
    export('Schiffe', ['SHIP_' + n], f'ship_{n}.glb', recenter=True)
# Koloss: Kopf, Schwanz, Fluke, Flossen und Flankendetails um den Rücken aus CityIso3D (REF_Body ist nur Vorlage)
koloss = [o.name for o in bpy.data.scenes['Koloss'].objects if o.type in ('MESH', 'CURVE') and o.name.startswith('KO_')]
export('Koloss', koloss, 'koloss.glb')
# Ganzer Wal in wenigen Polygonen für die 3D-Sternenkarte
export('KolossMini', ['KM_Whale'], 'koloss_mini.glb')
# Gebäude: jedes B_<name> ist ein Empty mit Teilen; S<n>_-Teile erscheinen ab Stufe n. Alle Wurzeln liegen beim Export im Ursprung.
geb = bpy.data.scenes['Gebaeude']
roots = [o for o in geb.objects if o.type == 'EMPTY' and o.name.startswith('B_')]
parts = [c.name for r in roots for c in r.children_recursive if c.type in ('MESH', 'CURVE')]
saved = [(r, r.location.copy()) for r in roots]
for r in roots:
    r.location = (0, 0, 0)
export('Gebaeude', [r.name for r in roots] + parts, 'gebaeude.glb')
for r, loc in saved:
    r.location = loc
# Herden-Mutterschiff: MS_Body plus Ausbauteile S<n>_ (sichtbar ab Mutterschiff-Stufe n)
ms = [o.name for o in bpy.data.scenes['Mutterschiff'].objects if o.type in ('MESH', 'CURVE')]
export('Mutterschiff', ms, 'mutterschiff.glb')
# Uralte: je Boss ein Empty U_<id> mit dem Kartenwal (geteiltes Mesh) und eigenen Merkmalen
ur = [o.name for o in bpy.data.scenes['Uralte'].objects]
export('Uralte', ur, 'uralte.glb')
