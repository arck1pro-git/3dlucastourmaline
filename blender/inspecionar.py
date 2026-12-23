# Inspeciona os GLB de fonte/: objetos, malhas unicas, triangulos e materiais. Uso:
# blender -b --factory-startup --python blender/inspecionar.py -- arquivo1.glb arquivo2.glb
import bpy, sys, os
from collections import Counter

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def tri(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)

for arq in args:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, 'fonte', arq))
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    usos = Counter(o.data.name for o in obs)
    total = sum(tri(o.data) for o in obs)
    unicos = sum(tri(bpy.data.meshes[n]) for n in usos)
    print(f'\n=== {arq}: {len(obs)} objetos, {len(usos)} malhas unicas, {total} tri desenhados, {unicos} tri unicos')
    mins = [min((o.matrix_world @ v.co)[i] for o in obs for v in o.data.vertices[:1]) for i in range(3)] if obs else []
    # por material: triangulos desenhados
    pm = Counter()
    for o in obs:
        me = o.data
        for p in me.polygons:
            m = me.materials[p.material_index].name if me.materials else '-'
            pm[m] += len(p.vertices) - 2
    for m, n in pm.most_common(40):
        mat = bpy.data.materials.get(m)
        cor = ''
        if mat and mat.node_tree:
            b = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if b:
                c = b.inputs['Base Color'].default_value
                cor = f'cor=({c[0]:.2f},{c[1]:.2f},{c[2]:.2f}) a={b.inputs["Alpha"].default_value:.2f} r={b.inputs["Roughness"].default_value:.2f} m={b.inputs["Metallic"].default_value:.2f} tex={any(l.from_node.type=="TEX_IMAGE" for l in mat.node_tree.links)}'
        print(f'   {n:>9}  {m[:40]:40} {cor}')
    # malhas mais repetidas
    for n, k in usos.most_common(8):
        if k > 1: print(f'   repetida {k}x: {n} ({tri(bpy.data.meshes[n])} tri)')
    # caixa geral (coordenadas do Blender: x leste, y norte, z altura)
    import mathutils
    lo = mathutils.Vector((1e9,)*3); hi = -lo
    for o in obs:
        for c in o.bound_box:
            w = o.matrix_world @ mathutils.Vector(c)
            lo = mathutils.Vector(map(min, lo, w)); hi = mathutils.Vector(map(max, hi, w))
    print(f'   caixa min {tuple(round(v,2) for v in lo)} max {tuple(round(v,2) for v in hi)}')
