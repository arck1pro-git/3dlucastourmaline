# Onde esta o peso: malhas por (repeticoes x triangulos), com material e tamanho. Uso:
# blender -b --factory-startup --python blender/inspecionar_peso.py -- arquivo.glb
import bpy, sys, os, mathutils
from collections import defaultdict

arq = sys.argv[sys.argv.index('--') + 1]
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, 'fonte', arq))

def tri(me): return sum(len(p.vertices) - 2 for p in me.polygons)
grupos = defaultdict(list)
for o in bpy.data.objects:
    if o.type == 'MESH': grupos[o.data.name].append(o)
linhas = []
for nome, obs in grupos.items():
    me = obs[0].data; t = tri(me)
    d = obs[0].dimensions
    mats = ','.join(sorted({m.name[:22] for m in me.materials if m})) or '-'
    linhas.append((t * len(obs), len(obs), t, tuple(round(v, 2) for v in d), mats, nome))
linhas.sort(reverse=True)
print(f'\n=== {arq}')
for l in linhas[:45]:
    print(f'{l[0]:>9} = {l[1]:>5} x {l[2]:>6}  dims {str(l[3]):24} {l[4][:50]:50} {l[5]}')

# classes por forma (para o IFC): parede, laje, resto
cls = defaultdict(int)
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    d = o.dimensions; t = tri(o.data)
    h = d.z; a = min(d.x, d.y); b = max(d.x, d.y)
    if h > 2.0 and a < 0.45: c = 'parede'
    elif h < 0.5 and a * b > 3: c = 'laje/forro'
    elif max(d) < 0.6: c = 'pequeno<0.6'
    elif max(d) < 1.5: c = 'medio<1.5'
    else: c = 'grande'
    cls[c] += t
print('classes:', dict(cls))
