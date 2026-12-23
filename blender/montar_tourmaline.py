# Monta o Tourmaline Tower no Blender a partir de fonte/ e exporta os GLB para saida/.
# blender -b --factory-startup --python blender/montar_tourmaline.py
#
# Eixos do Blender: X leste, Y norte, Z altura. A torre, os pavimentos e as unidades sao modelados e exportados nos
# eixos do predio, com o centro da torre em (0,0); no .blend (e no site) o conjunto gira 60 graus e vai para o lote.
import bpy, bmesh, json, math, os, re, unicodedata
import numpy as np
from collections import defaultdict
from mathutils import Matrix, Vector

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE, SAIDA = os.path.join(RAIZ, 'fonte'), os.path.join(RAIZ, 'saida')
os.makedirs(SAIDA, exist_ok=True)

CENTRO = Vector((42.2, 50.9, 0))                       # centro da torre no SketchUp (CENTRO_MODELO do app)
LOTE = Vector((7.1, 0.2, 0))                           # centro do lote no mundo (CENTRO_LOTE do app)
GIRO = math.radians(60)
COLOCAR = Matrix.Translation(LOTE) @ Matrix.Rotation(GIRO, 4, 'Z')
CORTE = 1.55                                           # altura em que os pavimentos sao cortados

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene


# ---------------------------------------------------------------- utilidades
def colecao(nome):
    c = bpy.data.collections.new(nome); cena.collection.children.link(c); return c

def lin(h):
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(f(((h >> s) & 255) / 255) for s in (16, 8, 0)) + (1.0,)

def bsdf(m): return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)

def material(nome, cor, rug=0.85, met=0.0, alfa=1.0):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = bsdf(m)
    b.inputs['Base Color'].default_value = lin(cor) if isinstance(cor, int) else (*cor[:3], 1)
    b.inputs['Roughness'].default_value = rug; b.inputs['Metallic'].default_value = met
    b.inputs['Alpha'].default_value = alfa
    if alfa < 1: m.surface_render_method = 'BLENDED'
    return m

def importar(arq):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(FONTE, arq))
    bpy.context.view_layer.update()
    return [o for o in bpy.data.objects if o not in antes]

def apagar(obs):
    bpy.data.batch_remove(list(obs))

def ntri(me): return sum(len(p.vertices) - 2 for p in me.polygons)

def caixa(me):
    c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c)
    c = c.reshape(-1, 3); return c.min(0), c.max(0)

def enxugar(me, alvo=None, plano=True):
    """Solda os vertices repetidos do glTF, dissolve faces coplanares e, com alvo, reduz ate esse numero de triangulos."""
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    if plano and len(bm.faces) > 60:
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.5), verts=bm.verts, edges=bm.edges,
                                 delimit={'MATERIAL', 'UV'} if len(me.uv_layers) else {'MATERIAL'})
    bmesh.ops.triangulate(bm, faces=bm.faces)
    novo = bpy.data.meshes.new(me.name + '_leve'); bm.to_mesh(novo); bm.free()
    for m in me.materials: novo.materials.append(m)
    if alvo and len(novo.polygons) > alvo:
        o = bpy.data.objects.new('tmp', novo); cena.collection.objects.link(o)
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = alvo / len(novo.polygons)
        bpy.context.view_layer.update()
        res = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o); novo = res
        bm = bmesh.new(); bm.from_mesh(novo); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(novo); bm.free()
    return novo

CUBO_V = np.array([[x, y, z] for x in (0, 1) for y in (0, 1) for z in (0, 1)], float)
CUBO_F = np.array([[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]])

class Junta:
    """Acumula triangulos por material e devolve um objeto por material (poucas chamadas de desenho no navegador)."""
    def __init__(self): self.p = defaultdict(list)
    def por(self, mat, v, f, uv=None):
        self.p[mat].append((v, f, uv if uv is not None else np.zeros((len(f), 3, 2))))
    def malha(self, me, M, troca=None):
        M = np.array(M); nv, nf = len(me.vertices), len(me.polygons)
        if not nf: return
        v = np.empty(nv * 3); me.vertices.foreach_get('co', v)
        v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        f = np.empty(nf * 3, np.int64); me.loops.foreach_get('vertex_index', f); f = f.reshape(-1, 3)
        uv = np.zeros(nf * 6)
        if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 3, 2)
        if np.linalg.det(M[:3, :3]) < 0: f, uv = f[:, ::-1], uv[:, ::-1]
        mi = np.empty(nf, np.int64); me.polygons.foreach_get('material_index', mi)
        for i in np.unique(mi):
            mat = me.materials[i] if i < len(me.materials) else None
            mat = troca(mat) if troca else (mat or SEM)
            s = f[mi == i]; usados, inv = np.unique(s, return_inverse=True)
            self.por(mat, v[usados], inv.reshape(-1, 3), uv[mi == i])
    def objetos(self, prefixo, col, angulo=35):
        out = []
        for mat, ps in self.p.items():
            base, vs, fs, us = 0, [], [], []
            for v, f, uv in ps: vs.append(v); fs.append(f + base); us.append(uv); base += len(v)
            v, f, uv = np.concatenate(vs), np.concatenate(fs), np.concatenate(us)
            me = bpy.data.meshes.new(f'{prefixo}_{mat.name}')
            me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel())
            me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
            me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
            if any(n.type == 'TEX_IMAGE' for n in mat.node_tree.nodes):
                me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel())
            me.materials.append(mat); me.validate(); me.update()
            me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(angulo))
            o = bpy.data.objects.new(me.name, me); col.objects.link(o); out.append(o)
        return out

SEM = material('sem_material', (0.62, 0.62, 0.60), 0.85)
CENTRAR = Matrix.Translation(-CENTRO)


# ---------------------------------------------------------------- materiais da fachada (regra acabarFachada do app)
sem_acento = lambda s: unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()

def acabar(m):
    n = sem_acento(m.name); b = bsdf(m)
    if not b: return
    tex = next((x for x in m.node_tree.nodes if x.type == 'TEX_IMAGE'), None)
    cor, rug, met = b.inputs['Base Color'], b.inputs['Roughness'], b.inputs['Metallic']
    if re.search(r'vidro|reflecta|glass|^palettematerial001', n):
        for l in list(cor.links): m.node_tree.links.remove(l)
        for l in list(b.inputs['Alpha'].links): m.node_tree.links.remove(l)
        if tex: m.node_tree.nodes.remove(tex)
        cor.default_value = lin(0x3f5f73); rug.default_value = 0.1; met.default_value = 0
        guarda = n.startswith('palette'); b.inputs['Alpha'].default_value = 0.55 if guarda else 1
        if guarda: m.surface_render_method = 'BLENDED'
        m.name = 'vidro_guarda' if guarda else 'vidro_fachada'; return
    fixos = {'torre_parede_escura': (0x3b404c, 0.9), 'terraco_agua': (0x3b8fb0, 0.08), 'torre_led': (0xd8d8d4, 0.6)}
    if m.name in fixos: cor.default_value = lin(fixos[m.name][0]); rug.default_value = fixos[m.name][1]; return
    if re.search(r'metal|aluminio|(^|[^a-z])aco([^a-z]|$)|inox', n):
        met.default_value = 0.85; rug.default_value = 0.36; return
    if m.name.startswith('podio_'): return
    rug.default_value = 0.85; met.default_value = 0
    if cor.links:
        orig = cor.links[0].from_socket; mx = m.node_tree.nodes.new('ShaderNodeMix')
        mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        mx.inputs[7].default_value = (0.8, 0.8, 0.8, 1)
        m.node_tree.links.new(orig, mx.inputs[6]); m.node_tree.links.new(mx.outputs[2], cor)
    else:
        c = cor.default_value; k = max(c[:3])
        if k > 0.76: cor.default_value = [v * 0.76 / k for v in c[:3]] + [1]


# ---------------------------------------------------------------- torre
def torre():
    col = colecao('Torre'); J = Junta(); champ_led = None
    for arq in ['predio.glb', 'predio_podio_v3.glb', 'predio_podio_lados_v1.glb', 'predio_torre_pele_v1.glb',
                'predio_torre_led_v1.glb', 'predio_terracos_v2.glb', 'terraco_hc_aerea_v1.glb']:
        novos = importar(arq); grupos = defaultdict(list)
        for o in novos:
            # pecas que o app esconde: a volumetria ja traz palmeiras e plantas, e o LED certo vem em arquivo proprio
            if o.type == 'MESH' and not re.match(r'podio_(palmeira|plantas|faixa_curva|led)', o.name): grupos[o.data.name].append(o)
        sumiu = caixas = 0
        for nome, obs in grupos.items():
            me = obs[0].data; lo, hi = caixa(me); t = ntri(me)
            dim = max(obs[0].dimensions)
            if dim < 0.13 and len(novos) > 1000: sumiu += t * len(obs); continue
            if t > 60 and len(obs) > 40 and dim < 1.2:                      # brises e perfis repetidos viram caixas
                mat = me.materials[0] if me.materials and me.materials[0] else SEM
                for o in obs:
                    M = np.array(CENTRAR @ o.matrix_world); v = (lo + CUBO_V * np.maximum(hi - lo, 0.002)) @ M[:3, :3].T + M[:3, 3]
                    J.por(mat, v, CUBO_F if np.linalg.det(M[:3, :3]) > 0 else CUBO_F[:, ::-1])
                caixas += len(obs); continue
            alvo = 9000 if 'flha' in [m.name for m in me.materials if m] else (400 if dim < 1.2 and t > 400 else None)
            leve = enxugar(me, alvo)
            troca = None
            if arq == 'predio.glb' and dim > 80 and any(m and 'CHAMP' in m.name for m in me.materials):   # fio que acende a noite
                champ_led = champ_led or me.materials[0].copy(); champ_led.name = 'champagne_led'; troca = lambda m, c=champ_led: c
            for o in obs: J.malha(leve, CENTRAR @ o.matrix_world, troca)
        print(f'[torre] {arq}: {caixas} pecas viraram caixas, {sumiu} tri minusculos fora')
        apagar(novos)
    obs = J.objetos('torre', col)
    for m in {o.data.materials[0] for o in obs}: acabar(m)
    for o in obs:                                                            # piso externo so dentro do lote
        if '00_INTERTRAVADO' in o.name: recortar_lote(o.data)
    return obs

U, V = Vector((0.857167, -0.515038, 0)), Vector((-0.515038, -0.857167, 0))    # eixos do lote no mundo
LIM = [(U, -12.55, 1), (U, 24.3, -1), (V, -22.0, 1), (V, 14.29, -1)]
def no_lote(x, y, folga=0.0):
    u, v = U.x * x + U.y * y, V.x * x + V.y * y
    return (u > -12.55 - folga) & (u < 24.3 + folga) & (v > -22 - folga) & (v < 14.29 + folga)
def recortar_lote(me):
    inv = COLOCAR.inverted(); bm = bmesh.new(); bm.from_mesh(me)
    for n, d, s in LIM:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=inv @ (n * d),
                               plane_no=inv.to_3x3() @ (n * -s), clear_outer=True)
    bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()


# ---------------------------------------------------------------- pavimentos (IFC cortado a 1,55 m, com tampa escura)
PAV = json.load(open(os.path.join(FONTE, 'pavimentos.json'), encoding='utf8')); EIX = PAV['eixos']
MI = {'parede': material('int_parede', 0xe9e4da, 0.9), 'piso': material('int_piso', 0xb99b78, 0.6), 'corte': material('int_corte', 0x2b2e33, 0.9),
      'louca': material('int_louca', 0xf4f3f0, 0.3), 'madeira': material('int_madeira', 0x8a6242, 0.7), 'escuro': material('int_escuro', 0x3a3c40, 0.6),
      'metal': material('int_metal', 0x9da1a5, 0.4, 0.5), 'vidro': material('int_vidro', 0x9fc4d4, 0.08, 0, 0.35)}

def classe(m):
    b = bsdf(m) if m else None
    if not b: return MI['parede']
    r, g, bl = b.inputs['Base Color'].default_value[:3]
    if b.inputs['Alpha'].default_value < 0.7: return MI['vidro']
    mx, mn = max(r, g, bl), min(r, g, bl)
    if mx < 0.25: return MI['escuro']
    if bl > r + 0.2 or (r > 0.3 and g < 0.05): return MI['parede']            # cores de marcacao do IFC
    if r - bl > 0.12 and r < 0.93: return MI['madeira']
    return MI['parede'] if mx > 0.8 else MI['metal']

MOB = {}
def mob_mat(m): return MOB.setdefault(m.name.split('.')[0], m) if m else SEM

def pintar_piso(me):
    """Faces de piso (viradas para cima, na cota zero) ganham madeira dentro das unidades e porcelanato fora."""
    n = len(me.polygons); nm = np.empty(n * 3, np.float32); c = nm.copy()
    me.polygons.foreach_get('normal', nm); me.polygons.foreach_get('center', c); nm, c = nm.reshape(-1, 3), c.reshape(-1, 3)
    piso = (nm[:, 2] > .9) & (c[:, 2] > -.12) & (c[:, 2] < .06)
    me.materials.append(MI['piso']); mi = np.zeros(n, np.int32); mi[piso] = 1
    me.polygons.foreach_set('material_index', mi); me.update()

def pavimento(arq, nome, col):
    J = Junta(); novos = importar(arq); grupos = defaultdict(list)
    desl = Matrix.Translation(Vector((EIX['dx'], -EIX['dz'], 0)) - CENTRO)
    for o in novos:
        if o.type == 'MESH': grupos[o.data.name].append(o)
    for obs in grupos.values():
        me = obs[0].data; t = ntri(me); dim = max(obs[0].dimensions)
        if dim < 0.09: continue
        leve = enxugar(me, 260 if dim < 1.5 and t > 260 else (3500 if t > 7000 else None))
        for o in obs:
            M = desl @ o.matrix_world
            z = [(M @ v.co).z for v in leve.vertices]
            if min(z) >= CORTE: continue
            if max(z) <= CORTE:
                J.malha(leve, M, classe); continue
            bm = bmesh.new(); bm.from_mesh(leve); bm.transform(M)
            if M.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, CORTE), plane_no=(0, 0, 1), clear_outer=True)
            ed = [e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            antes = set(bm.faces)
            try: bmesh.ops.triangle_fill(bm, use_beauty=True, edges=ed, normal=(0, 0, 1))
            except Exception: pass
            tampa = [f for f in bm.faces if f not in antes]
            idx = len(leve.materials)
            for f in tampa: f.material_index = idx
            bmesh.ops.triangulate(bm, faces=bm.faces)
            tmp = bpy.data.meshes.new('tmp'); bm.to_mesh(tmp); bm.free()
            for m in leve.materials: tmp.materials.append(m)
            tmp.materials.append(MI['corte'])
            J.malha(tmp, Matrix(), lambda m: m if m is MI['corte'] else classe(m)); bpy.data.meshes.remove(tmp)
    apagar(novos)
    # mobilia leve do app, gravada na cota do 30o andar
    moveis = ['mobilia_studio4.glb', 'mobilia_studio5.glb'] + (['mobilia_apto02.glb'] if '02' in arq else [])
    for mob in moveis:
        novos = importar(mob); d = Matrix.Translation(-CENTRO - Vector((0, 0, 94.315 + EIX['dy'])))
        for o in novos:
            if o.type == 'MESH': J.malha(enxugar(o.data), d @ o.matrix_world, mob_mat)
        apagar(novos)
    obs = J.objetos(nome, col)
    for o in obs:
        if o.data.materials[0] is MI['parede']: pintar_piso(o.data)
    print(f'[{nome}]', sum(len(o.data.polygons) for o in obs), 'tri em', len(obs), 'malhas')
    return obs


# ---------------------------------------------------------------- unidades (volumes para filtro e espelho de vendas)
UN = [('01', '2 dorm', 64.40, (31.25, 40.0, -47.8, -40.3), 'Sudoeste/Sudeste', None),
      ('02', '1 dorm', 42.59, (31.25, 38.7, -54.7, -47.8), 'Sudoeste', 'some'),
      ('03', '2 dorm', 79.95, (31.25, 37.9, -66.7, -54.7), 'Noroeste/Sudoeste', ('3 dorm', 121.97, (31.25, 37.9, -66.7, -47.8))),
      ('04', 'Studio', 43.37, (37.9, 42.25, -66.75, -55.3), 'Noroeste', None),
      ('05', 'Studio', 43.79, (42.25, 46.6, -66.75, -55.3), 'Noroeste', None),
      ('06', '2 dorm', 79.95, (46.6, 53.25, -66.7, -54.2), 'Noroeste/Nordeste', ('3 dorm', 128.22, (46.6, 53.25, -66.7, -47.2))),
      ('07', '1 dorm', 47.18, (46.6, 53.25, -54.2, -47.2), 'Nordeste', 'some')]

def unidades():
    col = colecao('Unidades'); mat = material('unidade', 0xc9a46a, 0.6, 0, 0.5); obs = []
    for n in PAV['niveis']:
        if n['classe'] != 'tipo': continue
        dif = 'tipo09' in n['glb']; z0 = n['base'] + EIX['dy']
        for final, tip, area, cx, face, d in UN:
            if dif and d == 'some': continue
            if dif and d: tip, area, cx = d
            x0, x1, a, b = cx; lo = np.array([x0 - CENTRO.x + .05, -b - CENTRO.y + .05, z0 + .05]); hi = np.array([x1 - CENTRO.x - .05, -a - CENTRO.y - .05, z0 + n['altura'] - .25])
            me = bpy.data.meshes.new(f"U{n['numero']:02d}{final}"); me.from_pydata((lo + CUBO_V * (hi - lo)).tolist(), [], CUBO_F.tolist())
            me.materials.append(mat); o = bpy.data.objects.new(me.name, me); col.objects.link(o)
            for k, v in dict(andar=n['numero'], final=final, tipologia=tip, area=area, face=face).items(): o[k] = v
            obs.append(o)
    print('[unidades]', len(obs)); return obs


# ---------------------------------------------------------------- montagem, exportacao e cena
def exportar(nome, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(SAIDA, nome), export_format='GLB', use_selection=True, export_extras=True,
                              export_image_format='AUTO', export_vertex_color='MATERIAL', export_animations=False, export_yup=True)
    t = sum(ntri(o.data) for o in obs); print(f'[exportado] {nome}: {t} tri, {len(obs)} malhas, {os.path.getsize(os.path.join(SAIDA, nome)) / 1e6:.1f} MB')

T = torre(); exportar('torre.glb', T)
cp = colecao('Pavimentos')
P2 = pavimento('ifc_tipo02.glb', 'tipo', cp); exportar('pavimento_tipo.glb', P2)
P9 = pavimento('ifc_tipo09.glb', 'dif', cp); exportar('pavimento_dif.glb', P9)
UNS = unidades(); exportar('unidades.glb', UNS)
viz = os.path.join(RAIZ, 'blender', 'vizinhanca.blend')                    # feita por montar_vizinhanca.py
if os.path.exists(viz):
    with bpy.data.libraries.load(viz, link=False) as (a, b): b.collections = ['Bairro']
    cena.collection.children.link(b.collections[0])

# no .blend: predio no lote e cada pavimento repetido (malha compartilhada) na sua cota
for o in T + UNS: o.matrix_world = COLOCAR
for n in PAV['niveis']:
    if n['classe'] != 'tipo': continue
    for o in (P9 if 'tipo09' in n['glb'] else P2):
        c = o.copy(); c.name = f"{n['id']}_{o.name}"; cp.objects.link(c)
        c.matrix_world = COLOCAR @ Matrix.Translation((0, 0, n['base'] + EIX['dy']))
apagar(P2 + P9)
bpy.data.collections['Unidades'].hide_render = True; bpy.data.collections['Unidades'].hide_viewport = True

sol = bpy.data.objects.new('Sol', bpy.data.lights.new('Sol', 'SUN')); sol.data.energy = 4; sol.data.angle = .01
sol.rotation_euler = (math.radians(52), 0, math.radians(-120)); cena.collection.objects.link(sol)
w = bpy.data.worlds.new('Ceu'); cena.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.45, .6, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); cam.data.clip_end = 3000; cena.collection.objects.link(cam); cena.camera = cam
cena.view_settings.view_transform = 'AgX'
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(RAIZ, 'blender', 'tourmaline.blend'), compress=True)
print('[pronto]')
