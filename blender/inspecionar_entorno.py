import bpy, os, json
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, 'fonte', 'entorno', 'edificacoes_drone_v3.glb'))
obs = [o for o in bpy.data.objects if o.type == 'MESH']
print('objetos', len(obs))
for o in obs[:12]:
    me = o.data
    print(o.name, 'tri', sum(len(p.vertices) - 2 for p in me.polygons), 'mats', [m.name for m in me.materials],
          'uv', [u.name for u in me.uv_layers], 'cores', [(c.name, c.domain, c.data_type) for c in me.color_attributes],
          'loc', tuple(round(v, 2) for v in o.location), 'esc', tuple(round(v, 3) for v in o.scale), 'parent', o.parent.name if o.parent else None)
    if len(me.uv_layers) > 1:
        uv = me.uv_layers[1].data
        print('   uv1 amostras', [tuple(round(x, 2) for x in uv[i].uv) for i in range(0, min(len(uv), 3000), 600)])
    vs = me.vertices
    print('   z local min/max', round(min(v.co.z for v in vs), 2), round(max(v.co.z for v in vs), 2))
j = json.load(open(os.path.join(RAIZ, 'fonte', 'entorno', 'arvores_drone_v3.json')))
print('arvores', len(j['arvores']), 'campos', str(j['campos'])[:300])
img = bpy.data.images.load(os.path.join(RAIZ, 'fonte', 'entorno', 'chao3d_relevo_v3.png'))
print('relevo', img.size[:], img.channels, img.depth, img.colorspace_settings.name)
img2 = bpy.data.images.load(os.path.join(RAIZ, 'fonte', 'entorno', 'chao3d_foto_v3_4k.webp'))
print('foto', img2.size[:], img2.channels)
