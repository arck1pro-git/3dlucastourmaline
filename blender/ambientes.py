# Renderiza um 360 (equirretangular, sem lente) de cada ambiente das unidades, direto da geometria do projeto (IFC).
# blender -b --factory-startup -P blender/ambientes.py -- [largura] [amostras] [filtro ex.: 03_sala,06] [pasta]
# A projecao cobre 360 x 180 graus exatos: nao ha emenda nem deformacao de lente. Acabamentos seguem as imagens do lancamento.
import bpy, bmesh, sys, os, math, json, time
import numpy as np
from mathutils import Vector

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); UE = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/'
arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
LARG, AM, FILTRO, PASTA = int(arg[0]) if arg else 6144, int(arg[1]) if len(arg) > 1 else 160, arg[2].split(',') if len(arg) > 2 and arg[2] != '-' else None, arg[3] if len(arg) > 3 else os.path.join(RAIZ, 'saida', 'ambientes')
PASTA = os.path.abspath(PASTA); os.makedirs(PASTA, exist_ok=True)
a = lambda x, y: (-5.295 + (x - 800) * .01966, 4.26 - (y - 800) * .01966)      # pixel da planta (tipo) -> metros
b = lambda x, y: (-11.2 + (x - 545) * .0186, 18.0 - (y - 104) * .0186)          # pixel da planta (diferenciada) -> metros
# final, ambiente: titulo, camera, para onde olha primeiro, sol (azimute, altura)
NO, SO, NE, SE = (292, 33), (262, 30), (62, 36), (120, 38)
TIPO = {
 '01_sala': ('Sala e cozinha', a(570, 1125), a(690, 1200), SO), '01_suite1': ('Suíte 1', a(455, 1075), a(330, 1040), SO), '01_suite2': ('Suíte 2', a(430, 1235), a(500, 1330), SE), '01_banho': ('Banheiro da suíte', a(350, 1240), a(310, 1250), SO), '01_varanda': ('Varanda', a(610, 1310), a(720, 1350), SE),
 '02_sala': ('Sala e cozinha', a(465, 765), a(330, 770), SO), '02_suite': ('Suíte', a(475, 920), a(340, 910), SO), '02_banho': ('Banheiro', a(578, 895), a(620, 890), SO), '02_varanda': ('Varanda', a(365, 735), a(310, 800), SO),
 '03_sala': ('Sala', a(560, 500), a(560, 200), NO), '03_cozinha': ('Cozinha e jantar', a(495, 365), a(580, 200), NO), '03_suite1': ('Suíte 1', a(425, 302), a(310, 250), SO), '03_suite2': ('Suíte 2', a(425, 562), a(310, 610), SO), '03_banho': ('Banheiro', a(355, 400), a(400, 420), SO), '03_varanda': ('Varanda', a(555, 145), a(480, 40), NO),
 '04_studio': ('Studio', a(765, 290), a(740, 100), NO), '04_cozinha': ('Cozinha', a(715, 455), a(655, 480), NO), '04_banho': ('Banheiro', a(800, 445), a(835, 450), NO), '04_varanda': ('Varanda', a(735, 115), a(760, 40), NO),
 '05_studio': ('Studio', a(985, 255), a(950, 100), NO), '05_cozinha': ('Cozinha', a(985, 455), a(1045, 480), NO), '05_banho': ('Banheiro', a(905, 450), a(865, 450), NO), '05_varanda': ('Varanda com banheira', a(985, 120), a(920, 40), NO),
 '06_sala': ('Sala', a(1140, 500), a(1140, 200), NO), '06_cozinha': ('Cozinha e jantar', a(1205, 365), a(1120, 200), NO), '06_suite1': ('Suíte 1', a(1275, 302), a(1390, 250), NE), '06_suite2': ('Suíte 2', a(1275, 562), a(1390, 610), NE), '06_banho': ('Banheiro', a(1345, 400), a(1300, 420), NE), '06_varanda': ('Varanda', a(1145, 145), a(1220, 40), NO),
 '07_sala': ('Sala e cozinha', a(1258, 770), a(1380, 780), NE), '07_suite': ('Suíte', a(1200, 935), a(1340, 920), NE), '07_banho': ('Banheiro', a(1112, 915), a(1080, 920), NE), '07_varanda': ('Varanda', a(1352, 875), a(1395, 790), NE),
}
DIF = {
 'd03_sala': ('Sala', b(612, 460), b(600, 180), NO), 'd03_cozinha': ('Cozinha e jantar', b(577, 225), b(500, 400), NO), 'd03_suite1': ('Suíte 1', b(490, 560), b(345, 540), SO), 'd03_suite2': ('Suíte 2', b(485, 800), b(335, 820), SO), 'd03_master': ('Suíte master', b(420, 925), b(480, 1000), SO), 'd03_banho': ('Banheiro da master', b(637, 905), b(680, 950), SO), 'd03_varanda': ('Varanda', b(450, 115), b(500, 40), NO),
 'd06_sala': ('Sala', b(1218, 460), b(1230, 180), NO), 'd06_cozinha': ('Cozinha e jantar', b(1255, 225), b(1330, 400), NO), 'd06_suite1': ('Suíte 1', b(1335, 625), b(1490, 640), NE), 'd06_suite2': ('Suíte 2', b(1335, 805), b(1490, 815), NE), 'd06_master': ('Suíte master', b(1300, 975), b(1490, 1010), NE), 'd06_banho': ('Banheiro da master', b(1197, 960), b(1160, 960), NE), 'd06_varanda': ('Varanda', b(1385, 115), b(1330, 40), NO),
}

def no(m, tipo, **k):
    n = m.node_tree.nodes.new(tipo)
    for c, v in k.items(): setattr(n, c, v)
    return n
def mat(nome, cor, rug=.5, foto=None, esc=1, mistura=.6, metal=0, relevo=0, brilho=None, ruido=0):
    m = bpy.data.materials.get(nome)
    if m: return m
    m = bpy.data.materials.new(nome); m.use_nodes = True; B = m.node_tree.nodes['Principled BSDF']; L = m.node_tree.links.new; B.inputs['Base Color'].default_value = (*cor, 1); B.inputs['Roughness'].default_value = rug; B.inputs['Metallic'].default_value = metal
    if foto or ruido or relevo:
        tc = no(m, 'ShaderNodeTexCoord'); mp = no(m, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / esc,) * 3; L(tc.outputs['Object'], mp.inputs['Vector'])
    if foto:
        t = no(m, 'ShaderNodeTexImage', projection='BOX', projection_blend=.1); t.image = bpy.data.images.load(foto, check_existing=True); L(mp.outputs[0], t.inputs[0])
        x = no(m, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX'); x.inputs['Factor'].default_value = mistura; x.inputs[6].default_value = (*cor, 1); L(t.outputs[0], x.inputs[7]); L(x.outputs[2], B.inputs['Base Color'])
        r = no(m, 'ShaderNodeBump'); r.inputs['Strength'].default_value = relevo or .08; r.inputs['Distance'].default_value = .004; L(t.outputs[0], r.inputs['Height']); L(r.outputs[0], B.inputs['Normal'])
    elif ruido:                                                                     # veios de pedra
        n = no(m, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.6; n.inputs['Detail'].default_value = 9; n.inputs['Distortion'].default_value = 1.8; L(mp.outputs[0], n.inputs['Vector']); r = no(m, 'ShaderNodeValToRGB')
        r.color_ramp.elements[0].position = .47; r.color_ramp.elements[0].color = (*cor, 1); r.color_ramp.elements[1].position = .5; r.color_ramp.elements[1].color = (*[c * (1 - ruido) for c in cor], 1); e = r.color_ramp.elements.new(.53); e.color = (*cor, 1); L(n.outputs[0], r.inputs[0]); L(r.outputs[0], B.inputs['Base Color'])
    elif relevo:
        n = no(m, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 60; L(mp.outputs[0], n.inputs['Vector']); r = no(m, 'ShaderNodeBump'); r.inputs['Strength'].default_value = relevo; r.inputs['Distance'].default_value = .003; L(n.outputs[0], r.inputs['Height']); L(r.outputs[0], B.inputs['Normal'])
    if brilho: B.inputs['Emission Color'].default_value = (*brilho[:3], 1); B.inputs['Emission Strength'].default_value = brilho[3]
    return m
def vidro(nome, fosco=.0):
    m = bpy.data.materials.get(nome)
    if m: return m
    m = bpy.data.materials.new(nome); m.use_nodes = True; N = m.node_tree.nodes; N.clear(); L = m.node_tree.links.new; o = no(m, 'ShaderNodeOutputMaterial'); t = no(m, 'ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.95, .97, .96, 1); g = no(m, 'ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = fosco
    f = no(m, 'ShaderNodeLayerWeight'); p5 = no(m, 'ShaderNodeMath', operation='POWER'); p5.inputs[1].default_value = 5; f1 = no(m, 'ShaderNodeMath', operation='MULTIPLY_ADD'); f1.inputs[1].default_value = .85; f1.inputs[2].default_value = .035; L(f.outputs['Facing'], p5.inputs[0]); L(p5.outputs[0], f1.inputs[0]); x = no(m, 'ShaderNodeMixShader'); L(f1.outputs[0], x.inputs[0]); L(t.outputs[0], x.inputs[1]); L(g.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs[0]); return m
def marcenaria():
    m = bpy.data.materials.get('marcenaria')
    if m: return m
    m = mat('marcenaria', (.50, .36, .24), .45, foto=MAD, esc=1.3, mistura=.45); N = m.node_tree.nodes; L = m.node_tree.links.new; B = N['Principled BSDF']; ant = B.inputs['Base Color'].links[0].from_socket; g = no(m, 'ShaderNodeNewGeometry'); sp = no(m, 'ShaderNodeSeparateXYZ'); L(g.outputs['True Normal'], sp.inputs[0]); c = no(m, 'ShaderNodeMath', operation='GREATER_THAN'); c.inputs[1].default_value = .9; L(sp.outputs[2], c.inputs[0])
    x = no(m, 'ShaderNodeMix', data_type='RGBA'); L(c.outputs[0], x.inputs['Factor']); L(ant, x.inputs[6]); x.inputs[7].default_value = (.80, .78, .75, 1); L(x.outputs[2], B.inputs['Base Color']); return m      # frentes em madeira, tampos em quartzo claro
MAD = UE + 'TourmalineUE/SourceArt/Solo/Madeira_D.jpg'
M = {
 'parede': lambda: mat('parede', (.83, .815, .785), .85, relevo=.12), 'laje': lambda: mat('porcelanato', (.66, .64, .605), .2, ruido=.12, esc=2.2), 'porta': lambda: mat('porta', (.83, .82, .79), .4), 'lamin': lambda: mat('laminado', (.80, .775, .73), .42), 'mdf': lambda: mat('madeira', (.45, .27, .15), .42, foto=MAD, esc=1.1, mistura=.75),
 'pedra': lambda: mat('quartzo', (.80, .78, .75), .16, ruido=.35, esc=1.4), 'louca': lambda: mat('louca', (.88, .88, .87), .08), 'caixilho': lambda: mat('caixilho', (.025, .025, .028), .35, metal=.6), 'inox': lambda: mat('inox', (.62, .62, .62), .25, metal=1), 'preto': lambda: mat('preto', (.02, .02, .022), .15), 'tecido': lambda: mat('linho', (.70, .655, .58), .95, relevo=.5), 'lencol': lambda: mat('lencol', (.86, .85, .82), .95, relevo=.35),
 'assento': lambda: mat('couro', (.42, .25, .13), .5, relevo=.2), 'vidro': lambda: vidro('vidro'), 'box': lambda: vidro('box'), 'poltrona': lambda: mat('bouclê', (.62, .57, .49), .95, relevo=.7), 'marc': marcenaria, 'armario': lambda: mat('armario', (.66, .56, .45), .45, foto=MAD, esc=1.4, mistura=.3), 'estofado': lambda: mat('estofado', (.66, .61, .54), .95, relevo=.6), 'eletro': lambda: mat('eletro', (.55, .55, .56), .3, metal=.9),
 'espelho': lambda: mat('espelho', (.9, .9, .9), .01, metal=1),
}
ID = {7141: 'parede', 415730: 'parede', 6846: 'laje', 837388: 'laje', 7654: 'porta', 475429: 'porta', 23011: 'lamin', 513660: 'lamin', 10195: 'mdf', 550736: 'mdf', 83101: 'lencol', 550726: 'lencol', 83164: 'armario', 540431: 'armario', 83196: 'marc', 644748: 'marc', 47588: 'mdf', 468541: 'mdf', 47598: 'pedra', 468551: 'pedra',
 108089: 'inox', 480624: 'inox', 108002: 'louca', 480537: 'louca', 8008: 'louca', 416291: 'louca', 108225: 'box', 480760: 'box', 108231: 'inox', 480766: 'inox', 9195: 'caixilho', 481953: 'caixilho', 9209: 'vidro', 481967: 'vidro', 80005: 'vidro', 546209: 'vidro', 80012: 'caixilho', 546216: 'caixilho', 80037: 'caixilho', 113766: 'vidro', 475013: 'vidro', 113771: 'caixilho', 475018: 'caixilho',
 80784: 'pedra', 546586: 'pedra', 173816: 'inox', 229817: 'preto', 229822: 'vidro', 16533: 'assento', 474887: 'assento', 16543: 'preto', 474897: 'preto', 272160: 'vidro', 229507: 'poltrona', 577456: 'poltrona', 364830: 'pedra', 843338: 'pedra', 370203: 'parede', 178009: 'laje', 548145: 'laje', 378106: 'vidro', 851786: 'vidro', 364640: 'mdf', 102860: 'mdf', 79417: 'estofado', 512806: 'estofado', 405246: 'preto', 856896: 'preto', 348370: 'eletro', 467775: 'eletro', 537586: 'preto', 661745: 'inox', 540389: 'inox', 513416: 'vidro', 824250: 'poltrona', 824258: 'poltrona'}

def abrir_vaos():
    # no IFC exportado a parede passa inteira atras de algumas janelas: recorta o vao no contorno exato de cada janela e fecha as quatro laterais
    PAR, VID = ('7141', '415730'), ('80005', '80012', '546209', '546216', '475013', '475018'); num = lambda m: m.name.split('-')[-1].split('.')[0]; bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type == 'MESH']; caixas = []; rev = []; n = 0
    for o in obs:                                                                    # cada janela = ilhas de caixilho e vidro que se tocam
        ids = [i for i, s in enumerate(o.material_slots) if s.material and num(s.material) in VID]
        if not ids: continue
        bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); visto = set()
        for f0 in bm.faces:
            if f0 in visto or f0.material_index not in ids: continue
            pilha, pts = [f0], []; visto.add(f0)
            while pilha:
                f = pilha.pop(); pts += [v.co.copy() for v in f.verts]
                for v in f.verts:
                    for g in v.link_faces:
                        if g not in visto and g.material_index in ids: visto.add(g); pilha.append(g)
            p = np.array(pts); caixas.append([p.min(0), p.max(0)])
        bm.free()
    mudou = True
    while mudou:
        mudou = False
        for i in range(len(caixas)):
            for k in range(i + 1, len(caixas)):
                A, B = caixas[i], caixas[k]
                if (A[0] <= B[1] + .02).all() and (B[0] <= A[1] + .02).all(): U = [np.minimum(A[0], B[0]), np.maximum(A[1], B[1])]
                else: continue
                if min(U[1][:2] - U[0][:2]) < .35: caixas[i] = U; caixas.pop(k); mudou = True; break
            if mudou: break
    pm = None
    for o in obs:
        ids = [i for i, s in enumerate(o.material_slots) if s.material and num(s.material) in PAR]
        if not ids: continue
        pm = pm or o.material_slots[ids[0]].material; bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); alterou = False
        for lo, hi in caixas:
            e = 0 if hi[0] - lo[0] < hi[1] - lo[1] else 1; l = 1 - e
            if hi[2] - lo[2] < .3 or hi[l] - lo[l] < .3 or hi[e] - lo[e] > .35: continue
            a0, a1, z0, z1 = lo[l] + .015, hi[l] - .015, lo[2] + .015, hi[2] - .015
            def perto():
                r = []
                for f in bm.faces:
                    if abs(f.normal[e]) < .9 or f.material_index not in ids: continue
                    c = [v.co for v in f.verts]
                    if lo[e] - .3 < c[0][e] < hi[e] + .3 and max(v[l] for v in c) > a0 + 1e-4 and min(v[l] for v in c) < a1 - 1e-4 and max(v[2] for v in c) > z0 + 1e-4 and min(v[2] for v in c) < z1 - 1e-4: r.append(f)
                return r
            if not perto(): continue
            for eixo, val in ((l, a0), (l, a1), (2, z0), (2, z1)):
                fs = perto(); nn = Vector((0, 0, 0)); nn[eixo] = 1; pc = Vector((0, 0, 0)); pc[eixo] = val; bmesh.ops.bisect_plane(bm, geom=list({*fs, *(x for f in fs for x in f.edges), *(x for f in fs for x in f.verts)}), plane_co=pc, plane_no=nn, dist=1e-5)
            fora = [f for f in perto() if all(a0 - .004 < v.co[l] < a1 + .004 and z0 - .004 < v.co[2] < z1 + .004 for v in f.verts)]      # so o que esta inteiro dentro do vao
            if not fora: continue
            prof = [f.calc_center_median()[e] for f in fora]; bmesh.ops.delete(bm, geom=fora, context='FACES'); alterou = True; n += 1; p0, p1 = min(prof), max(prof)
            if p1 - p0 < .03: continue
            P = lambda p, a, z: (p, a, z) if e == 0 else (a, p, z)
            rev += [[P(p0, a0, z0), P(p1, a0, z0), P(p1, a0, z1), P(p0, a0, z1)], [P(p0, a1, z0), P(p1, a1, z0), P(p1, a1, z1), P(p0, a1, z1)], [P(p0, a0, z0), P(p1, a0, z0), P(p1, a1, z0), P(p0, a1, z0)], [P(p0, a0, z1), P(p1, a0, z1), P(p1, a1, z1), P(p0, a1, z1)]]
        if alterou: bm.transform(o.matrix_world.inverted()); bm.to_mesh(o.data); o.data.update()
        bm.free()
    if rev: me = bpy.data.meshes.new('vaos'); me.from_pydata([v for q in rev for v in q], [], [tuple(range(i * 4, i * 4 + 4)) for i in range(len(rev))]); me.materials.append(pm); bpy.context.scene.collection.objects.link(bpy.data.objects.new('vaos', me))
    bpy.context.view_layer.update(); print('[vaos abertos]', n, 'de', len(caixas), 'esquadrias')
def montar(arq):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, 'fonte', arq)); sc = bpy.context.scene; faltou = set(); abrir_vaos()
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        for s in o.material_slots:
            if not s.material: continue
            n = s.material.name.split('-')[-1].split('.')[0]; k = ID.get(int(n)) if n.isdigit() else None
            if k: s.material = M[k]()
            elif s.material.name not in ('?',): faltou.add(n)
        if len(o.data.polygons) > 200 and not o.data.name.startswith(('7393', '6850')): o.data.shade_smooth_by_angle(angle=.6) if hasattr(o.data, 'shade_smooth_by_angle') else None
    print('[sem acabamento]', faltou)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-4.3, 5.6, 2.74)); t = bpy.context.object; t.name = 'forro'; t.scale = (22.6, 27.2, 1); t.data.materials.append(mat('forro', (.86, .85, .83), .9))
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'GPU'; c.samples = AM; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 10; c.diffuse_bounces = 6; c.transparent_max_bounces = 24; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links.new; e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(UE + 'maquete-tourmaline/dist/modelos/pano/pano_120m_8k.jpg'); tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(198)); L(tc.outputs['Generated'], mp.inputs[0]); L(mp.outputs[0], e.inputs[0]); L(e.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = 2.2
    s = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); s.data.angle = math.radians(1.2); s.data.color = (1, .92, .8); sc.collection.objects.link(s)
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'; cd.clip_start = .02; cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.resolution_percentage = 100; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 94; return sc, cam, s

def cena(sc, cam, s, nome, dado):
    titulo, (x, y), (mx, my), (az, alt) = dado; dg = bpy.context.evaluated_depsgraph_get(); varanda = 'varanda' in nome
    x0, y0 = x, y; livre = lambda px, py: all((lambda h: h[0] and h[1].z < .14)(sc.ray_cast(dg, Vector((px + i, py + j, 2.35)), Vector((0, 0, -1)))) for i, j in ((0, 0), (.33, 0), (-.33, 0), (0, .33), (0, -.33), (.24, .24), (-.24, .24), (.24, -.24), (-.24, -.24)))
    cand = sorted((math.hypot(i, j), i, j) for i in np.arange(-1.2, 1.21, .1) for j in np.arange(-1.2, 1.21, .1)); vaga = lambda px, py: min((lambda h: (h[1] - Vector((px, py, z))).length if h[0] else 3)(sc.ray_cast(dg, Vector((px, py, z)), Vector((math.cos(t), math.sin(t), 0)))) for t in np.linspace(0, 5.9, 16) for z in (.45, .9, 1.5)); achou = max(((min(vaga(x0 + i, y0 + j), .95) - .18 * dd, x0 + i, y0 + j) for dd, i, j in cand if livre(x0 + i, y0 + j) and not sc.ray_cast(dg, Vector((x0, y0, 2.45)), Vector((i, j, 0)).normalized() if abs(i) + abs(j) > 0 else Vector((0, 0, 1)), distance=max(.01, math.hypot(i, j)))[0]), default=None)
    if achou: x, y = achou[1:]
    else: print('[aviso] sem ponto livre perto de', nome)
    piso = None
    cam.location = (x, y, 1.5)
    d = lambda dx, dy, z=1.0, mx_=9: (lambda h: (h[1] - Vector((x, y, z))).length if h[0] else mx_)(sc.ray_cast(dg, Vector((x, y, z)), Vector((dx, dy, 0)).normalized()))
    folga = min(d(math.cos(t), math.sin(t), z) for t in np.linspace(0, 6.2, 24) for z in (.5, 1.0, 1.5))
    th = math.radians(30 - az); al = math.radians(alt); s.rotation_euler = Vector((math.cos(th) * math.cos(al), math.sin(th) * math.cos(al), math.sin(al))).to_track_quat('Z', 'Y').to_euler(); s.data.energy = 5.5
    luzes = []
    if any(k in nome for k in ('suite', 'master', 'studio')):                                       # piso de madeira nos dormitorios, de parede a parede
        o_ = lambda dx, dy: d(dx, dy, 2.3, 4); e, w_, n_, s_ = o_(1, 0), o_(-1, 0), o_(0, 1), o_(0, -1); bpy.ops.mesh.primitive_plane_add(size=1, location=(x + (e - w_) / 2, y + (n_ - s_) / 2, .004)); piso = bpy.context.object; piso.scale = (e + w_, n_ + s_, 1); bpy.ops.object.transform_apply(location=False, rotation=False); piso.data.materials.append(mat('assoalho', (.42, .27, .16), .35, foto=MAD, esc=1.9, mistura=.7))
    if not varanda:
        r = [d(1, 0, 2.6), d(0, 1, 2.6), d(-1, 0, 2.6), d(0, -1, 2.6)]
        for i, (dx, dy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
            px, py = x + dx * min(1.3, (r[0] if dx > 0 else r[2]) * .55), y + dy * min(1.3, (r[1] if dy > 0 else r[3]) * .55); l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.shape = 'DISK'; l.data.size = .11; l.data.energy = 9 if 'banho' in nome else 13; l.data.color = (1, .92, .82); l.location = (px, py, 2.73); sc.collection.objects.link(l); luzes.append(l)
    rx, ry = LARG, LARG // 2; sc.render.resolution_x, sc.render.resolution_y = 512, 256; sc.view_settings.exposure = 0; sc.cycles.samples = 24
    tmp = os.path.join(PASTA, '_exp.exr'); sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.filepath = tmp; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(tmp); q = np.empty(512 * 256 * 4, np.float32); im.pixels.foreach_get(q); bpy.data.images.remove(im); os.remove(tmp); q = q.reshape(256, 512, 4)[60:190, :, :3] @ np.array([.21, .72, .07])
    ex = float(np.clip(math.log2(.42 / max(np.exp(np.log(q + 1e-4).mean()), 1e-3)), -2, 4.5)); ex *= .6 if varanda and ex < 1 else .9
    sc.view_settings.exposure = ex; sc.render.resolution_x, sc.render.resolution_y = rx, ry; sc.cycles.samples = AM; sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = os.path.join(PASTA, nome + '.jpg'); t = time.time(); bpy.ops.render.render(write_still=True)
    for l in luzes: bpy.data.objects.remove(l)
    if piso: bpy.data.objects.remove(piso)
    olha = (30 - math.degrees(math.atan2(my - y, mx - x))) % 360
    print('[360]', nome, 'folga', round(folga, 2), 'exposicao', round(ex, 2), round(time.time() - t), 's', flush=True); return dict(titulo=titulo, az=round(olha))
idx = {}
for arq, lista in (('ifc_tipo02.glb', TIPO), ('ifc_tipo09.glb', DIF)):
    faz = {k: v for k, v in lista.items() if not FILTRO or any(k.startswith(f) for f in FILTRO)}
    if not faz: continue
    c = montar(arq)
    faz = {k: v for k, v in faz.items() if FILTRO or not os.path.exists(os.path.join(PASTA, k + ".jpg"))}      # retoma de onde parou
    for k, v in faz.items(): idx[k] = cena(*c, k, v)
p = os.path.join(PASTA, 'ambientes.json'); velho = json.load(open(p, encoding='utf8')) if os.path.exists(p) else {}; velho.update(idx); json.dump(velho, open(p, 'w', encoding='utf8'), ensure_ascii=False, indent=1); print('[pronto]')
