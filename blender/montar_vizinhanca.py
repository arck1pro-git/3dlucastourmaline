# Junta a vizinhanca feita no Blender (Vila Nova) e no Unreal (TourmalineUE) numa versao leve para o navegador.
# blender -b --factory-startup --python blender/montar_vizinhanca.py   (antes: node ferramentas/pintar_chao.mjs)
# So le os arquivos originais. Eixos: X leste, Y norte, Z altura; a cota da frente do lote (19,80 m) vira zero.
import bpy, bmesh, json, math, os
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE, SAIDA = os.path.join(RAIZ, 'fonte', 'entorno'), os.path.join(RAIZ, 'saida')
ORIG = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/'
UE, VILA = ORIG + 'TourmalineUE/SourceArt/', ORIG + 'Vila Nova/Perequezinho-Tourmaline.blend'
COTA, TORRE = 19.8, np.array([7.1, .2])

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
col = bpy.data.collections.new('Bairro'); cena.collection.children.link(col)
U, V = np.array([.857167, -.515038]), np.array([-.515038, -.857167])
def no_lote(p, folga=0.0):
    u, v = p[:, :2] @ U, p[:, :2] @ V
    return (u > -12.55 - folga) & (u < 24.3 + folga) & (v > -22 - folga) & (v < 14.29 + folga)


# ---------------------------------------------------------------- leitura
MEDIA = {'TX_017.jpg': (.36, .33, .29), 'TX_018.jpg': (.62, .59, .53), 'TX_019.jpg': (.42, .2, .12), 'TX_020.jpg': (.5, .48, .44)}
def ler(o, dg=None):
    """Devolve vertices (mundo), triangulos, cor por vertice e o nome do material de cada triangulo."""
    ev = o.evaluated_get(dg) if dg else o; me = ev.to_mesh() if dg else o.data
    me.calc_loop_triangles(); nt = len(me.loop_triangles)
    if not nt: return None
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); M = np.array(o.matrix_world); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    f = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); f = f.reshape(-1, 3)
    mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    ca = me.color_attributes.get('Pigmento') or (me.color_attributes[0] if len(me.color_attributes) else None)
    c = np.full((len(v), 3), .6, np.float32)
    if ca:
        k = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', k); k = k.reshape(-1, 4)[:, :3]
        if ca.domain == 'POINT': c = k
        else: li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); c[li] = k
    nomes = np.array([m.name.split('.')[0] if m else '-' for m in me.materials] or ['-'])
    if dg: ev.to_mesh_clear()
    return v.astype(np.float32), f, c, nomes[np.clip(mi, 0, len(nomes) - 1)]

def gltf(arq):
    antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=UE + arq + '.gltf'); bpy.context.view_layer.update()
    novos = [o for o in bpy.data.objects if o not in antes]; fator = {}
    for o in novos:
        for m in (o.data.materials if o.type == 'MESH' else []):
            if not m: continue
            t = next((n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
            if t: fator[m.name.split('.')[0]] = next((q for k, q in MEDIA.items() if k[:6] in t.image.name), (.6, .6, .6))
    r = [ler(o) for o in novos if o.type == 'MESH']; bpy.data.batch_remove(novos)
    for v, f, c, n in r:
        for k, q in fator.items():
            s = np.unique(f[n == k])
            if len(s): c[s] = c[s] * q if c[s].mean() > .75 else c[s] * (np.array(q) / max(q)) ** .5
    return [x for x in r if x]


# ---------------------------------------------------------------- pecas e detalhe por distancia
def pecas(v, f):
    """Numero da peca solta de cada triangulo (componentes ligados pelos vertices de mesma posicao)."""
    _, inv = np.unique(np.rint(v * 500).astype(np.int64) @ np.array([1, 40000003, 1600000240000009], np.int64), return_inverse=True)
    g = inv.reshape(-1)[f]; r = np.arange(g.max() + 1)
    while True:
        m = r[g].min(1); n = r.copy()
        for k in range(3): np.minimum.at(n, g[:, k], m)
        n = n[n]
        if (n == r).all(): break
        r = n
    return np.unique(r[g[:, 0]], return_inverse=True)[1].reshape(-1)

# acabamento de cada triangulo: 0 parede, 1 telhado (a foto decide), 2 telha canal, 3 fibrocimento, 4 madeira, 5 tijolo, 6 concreto, 7 piso, 8 folha, 9 liso (esquadria, metal)
ACAB = {'M_Bairro_000_1': 7, 'M_Bairro_000_6': 5, 'M_Bairro_000_7': 6, 'M_Bairro_001_1': 4, 'M_Bairro_001_3': 6, 'M_Bairro_001_7': 9, 'M_Bairro_001_20': 7, 'M_Bairro_001_22': 3, 'M_Bairro_001_23': 2, 'M_Bairro_001_24': 3,
        'M_Vila_Telha': 2, 'M_Vila_Madeira': 4, 'M_Vila_Tijolo': 5, 'M_Vila_Concreto': 6, 'M_Vila_Pedra': 6, 'M_Vila_Piso': 7, 'M_Vila_Metal': 9, 'M_Vila_Folha': 8, 'M_Vila_Grama': 8}
def acabar(nome, mat, nz, cc):
    k = np.where(nz > .5, 1, 0); marrom = (cc[:, 0] > cc[:, 2] * 1.7) & (cc[:, 0] > cc[:, 1] * 1.2)
    if nome.startswith('vila: '):
        n = nome[6:]
        if n == 'Janelas': k[:] = 9
        elif n.startswith('Muros'): k = np.where(marrom & (nz < .5), 5, 6)
        elif n.startswith('Port') and 'ferragens' in n: k = np.where(marrom, 4, 9)
        elif n.startswith('Portas'): k = np.where(marrom, 4, 6)
        elif n == 'Jardins': k[:] = 8
        elif n != 'Coberturas': k[:] = np.where(nz > .5, 6, 0)
    elif nome == 'passeios': k[:] = 7
    elif nome == 'postes': k[:] = 9
    for m, q in ACAB.items(): k[mat == m] = q
    return k
P = {'vila': [], 'vila_longe': [], 'casa_vidro': [], 'casa_vidro_longe': [], 'casa_agua': []}; conta = {}
def somar(nome, dado, faixas, tira=None):
    """faixas: [(raio, menor tamanho aceito)]; o tamanho e o segundo maior lado da peca, entao grades e frisos somem primeiro."""
    v, f, c, mat = dado
    if tira is not None: ok = ~np.isin(mat, tira); f, mat = f[ok], mat[ok]
    if not len(f): return
    p = pecas(v, f); n = p.max() + 1; lo, hi = np.full((n, 3), 1e9), np.full((n, 3), -1e9)
    for k in range(3): np.minimum.at(lo, p, v[f[:, k]]); np.maximum.at(hi, p, v[f[:, k]])
    meio, lado = (lo + hi) / 2, np.sort(hi - lo, 1)[:, 1]; d = np.hypot(*(meio[:, :2] - TORRE).T)
    fica = np.zeros(n, bool); antes = 0
    for r, t in faixas: fica |= (d >= antes) & (d < r) & (lado >= t); antes = r
    fica &= ~(no_lote(meio, -.3) & no_lote(lo, .6) & no_lote(hi, .6))                 # o lote e da torre
    s = fica[p]; f, mat = f[s], mat[s]; conta[nome] = conta.get(nome, 0) + len(f)
    if not len(f): return
    a, b, e = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; nz = np.cross(b - a, e - a); nz = np.abs(nz[:, 2]) / (np.linalg.norm(nz, axis=1) + 1e-9)
    cc = c[f].mean(1); lum = cc @ np.array([.3, .6, .1])
    vid = np.char.endswith(mat.astype(str), 'Vidro') | ((lum < .06) & (cc[:, 2] >= cc[:, 0] * .98) & (nz < .4)); ag = np.char.endswith(mat.astype(str), 'Agua')
    lg = (d[p] > 230)[s]; ac = acabar(nome, mat.astype(str), nz, cc)
    for k, q in (('casa_agua', ag), ('casa_vidro', vid & ~ag & ~lg), ('casa_vidro_longe', vid & ~ag & lg), ('vila', ~vid & ~ag & ~lg), ('vila_longe', ~vid & ~ag & lg)):
        if q.any(): us, inv = np.unique(f[q], return_inverse=True); P[k].append((v[us], inv.reshape(-1, 3), c[us], ac[q]))

PALETA = [(.86, .84, .79), (.80, .74, .62), (.90, .89, .87), (.60, .59, .57), (.76, .66, .50), (.84, .84, .83), (.62, .46, .36), (.66, .70, .66)]
DESTAQUE = [(.16, .17, .18), (.34, .21, .13), (.30, .31, .32), (.88, .87, .84), (.24, .28, .30), (.46, .33, .22), (.12, .15, .19), (.55, .53, .50)]
def abrir_janelas(v, f, c, mat):
    """Casas e predios do levantamento que vieram como caixa lisa ganham janelas com moldura e peitoril, portas e beiral, ate 1100 m.
    Predios (mais de 8,5 m) ganham fachada composta ate 1700 m: prumadas de sacada, faixas de laje, cor de destaque, base e coroamento."""
    c, mat, todos = c.copy(), mat.astype('U40'), f
    a, b, e = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; n = np.cross(b - a, e - a).astype(float); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    q = np.hypot(*(a[:, :2] - TORRE).T) < 1700; onde = np.flatnonzero(q); f, n = f[q], n[q]
    if not len(f): return v, todos, c, mat
    p = pecas(v, f); np_ = p.max() + 1; T = v[f]; lo, hi = np.full((np_, 3), 1e9), np.full((np_, 3), -1e9)
    for k in range(3): np.minimum.at(lo, p, T[:, k]); np.maximum.at(hi, p, T[:, k])
    inclinado = np.zeros(np_, bool); inclinado[p[(np.abs(n[:, 2]) > .3) & (np.abs(n[:, 2]) < .985)]] = True
    w = (np.abs(n[:, 2]) < .08) & (np.linalg.norm(n, axis=1) > .5); onde, f, n, p, a = onde[w], f[w], n[w], p[w], v[f[w][:, 0]]
    alto = (hi - lo)[:, 2] > 8.5; torre_ = (hi - lo)[:, 2] > 15; longe_ = np.hypot(*(((lo + hi) / 2)[:, :2] - TORRE).T) > 1090
    for k_ in np.flatnonzero(torre_ | (alto & (np.arange(np_) % 3 == 0))):                      # reboco claro ou cinza no lugar da cor sorteada pelo levantamento
        c[f[p == k_].ravel()] = np.array(PALETA[(k_ * 7 + 3) % 8]) * (.94 + .06 * ((k_ * 13) % 7) / 6)
    mat[onde[(alto & longe_)[p]]] = 'M_Bairro_000_7'                                          # estes tem janela de verdade: o desenho no shader nao entra
    m = T[w].mean(1); fora = (((m - (lo + hi)[p] / 2) * n).sum(1) < 0); n[fora] *= -1
    ch = np.c_[p, np.rint(n[:, :2] * 12), np.rint((a[:, :2] * n[:, :2]).sum(1) * 4)].astype(np.int64); _, g = np.unique(ch, axis=0, return_inverse=True); g = g.reshape(-1); ordem = np.argsort(g, kind='stable'); cortes = np.flatnonzero(np.diff(g[ordem])) + 1
    sorte = np.random.default_rng(7); vid, pec = ([], []), ([], [], [], [])
    def quad(L, pts, cor=None, ac=0):
        b0 = len(L[0]); L[0].extend(pts); L[1].extend([(b0, b0 + 1, b0 + 2), (b0, b0 + 2, b0 + 3)])
        if cor is not None: L[2].extend([cor] * 4); L[3].extend([ac] * 2)
    com_porta = set(); pe_ = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])[:, 2]; planta = np.bincount(pecas(v, todos[q]), np.where(pe_ > 0, pe_ / 2, 0), np_); comercio = (planta > 420) & ((hi - lo)[:, 2] < 18)
    for t in np.split(ordem, cortes):
        nn = n[t[0]]; nn = nn / np.linalg.norm(nn); tg = np.array([-nn[1], nn[0], 0]); pts = v[f[t]].reshape(-1, 3); u = pts @ tg; L = u.max() - u.min(); z0, z1 = pts[:, 2].min(), pts[:, 2].max(); pc = p[t[0]]
        if L < 2.4 or z1 - z0 < 2.4: continue
        dist = np.hypot(*(pts[0, :2] - TORRE))
        if comercio[pc]:
            b_ = nn * (pts[0] @ nn); b_[2] = 0; parede_comercial(quad, vid, pec, lambda s, z, d_: tuple(b_ + tg * s + nn * d_ + np.array([0, 0, z])), u.min(), u.max(), z0 + 1, z1, L > 14 and pc not in com_porta, tuple(np.clip(np.array(c[f[t[0], 0]]) * .5 + .4, 0, .88)), DESTAQUE[(pc * 7) % 8], int(pc)); com_porta.add(pc); continue
        if alto[pc] and L > 4.5 and z1 - z0 > 8: fachada(quad, vid, pec, pts, u, nn, tg, z0, z1, pc, dist, c[f[t[0], 0]], torre_[pc]); continue
        if dist > 1100: continue
        perto = np.hypot(*(pts[0, :2] - TORRE)) < 900; base = nn * (pts[0] @ nn); base[2] = 0
        P3 = lambda s, z, d: tuple(base + tg * s + nn * d + np.array([0, 0, z]))
        topo = u[pts[:, 2] > z1 - .12]; reto = topo.max() - topo.min() > L * .92; zt = z1 if reto else pts[:, 2][(pts[:, 2] > z0 + 1.5)].min() if (pts[:, 2] > z0 + 1.5).any() else z1
        cp = c[f[t[0], 0]]
        if perto and reto and z1 - z0 < 14:                                                     # beiral nos telhados inclinados, pingadeira nas lajes
            av, es, k0 = (.5, .1, 1) if inclinado[pc] else (.07, .22, 6); s0, s1 = u.min() - av * .8, u.max() + av * .8; cr = tuple(cp * .9 if inclinado[pc] else np.clip(cp * .5 + .4, 0, .85))
            zb = z1 + (.02 if inclinado[pc] else .06)
            quad(pec, [P3(s0, zb, -.05), P3(s1, zb, -.05), P3(s1, zb - av * .3 * inclinado[pc], av), P3(s0, zb - av * .3 * inclinado[pc], av)], cr, k0)
            ze = zb - av * .3 * inclinado[pc]; quad(pec, [P3(s0, ze, av), P3(s1, ze, av), P3(s1, ze - es, av), P3(s0, ze - es, av)], (.72, .7, .66), 9); quad(pec, [P3(s0, ze - es, av), P3(s1, ze - es, av), P3(s1, ze - es, 0), P3(s0, ze - es, 0)], (.55, .53, .5), 9)
        k = max(1, int(L // 3.1)); passo = L / k; larg = min(1.5, passo * .52) * sorte.uniform(.8, 1.1); zc = zt - 1.35; alu = [(.86, .86, .84), (.2, .2, .21), (.62, .63, .64), (.3, .18, .1)][int(sorte.choice(4, p=[.5, .2, .2, .1]))]
        porta = -1
        if perto and pc not in com_porta and L > 4: porta = int(sorte.integers(k)); com_porta.add(pc)
        while zc > z0 + 1.6:
            for i in range(k):
                cx = u.min() + passo * (i + .5)
                if i == porta and zc - 2.95 <= z0 + 1.6:
                    garagem = passo > 2.9 and sorte.random() < .5; w = 1.2 if garagem else .5; zp = z0 + 1; hh = 2.3 if garagem else 2.15
                    quad(pec, [P3(cx - w - .08, zp, .02), P3(cx + w + .08, zp, .02), P3(cx + w + .08, zp + hh + .08, .02), P3(cx - w - .08, zp + hh + .08, .02)], (.8, .79, .75), 9)
                    quad(pec, [P3(cx - w, zp, .035), P3(cx + w, zp, .035), P3(cx + w, zp + hh, .035), P3(cx - w, zp + hh, .035)], (.62, .62, .6) if garagem else (.3, .16, .08), 9 if garagem else 4); continue
                if sorte.random() < .14: continue
                h = .62 if sorte.random() < .85 else .3; w = larg / 2; ret = lambda x0, x1, y0, y1, d: [P3(x0, y0, d), P3(x1, y0, d), P3(x1, y1, d), P3(x0, y1, d)]
                quad(vid, ret(cx - w, cx + w, zc - h, zc + h, .035))
                if perto:
                    quad(pec, ret(cx - w - .07, cx + w + .07, zc - h - .07, zc + h + .07, .02), alu, 9); quad(pec, ret(cx - .025, cx + .025, zc - h, zc + h, .05), alu, 9)
                    zs = zc - h - .07; quad(pec, [P3(cx - w - .15, zs, 0), P3(cx + w + .15, zs, 0), P3(cx + w + .15, zs - .02, .14), P3(cx - w - .15, zs - .02, .14)], (.7, .68, .64), 6); quad(pec, ret(cx - w - .15, cx + w + .15, zs - .09, zs - .02, .14), (.6, .58, .54), 6)
            zc -= 2.95
    for k_ in np.flatnonzero(alto & ~inclinado & ((hi - lo)[:, 2] > 11)):
        qf = np.flatnonzero(p == k_)
        if len(qf): coroar(quad, pec, lo[k_], hi[k_], k_, tuple(c[f[qf[0], 0]]))
    print('[predios]', int(alto.sum()), 'de', np_)
    vi, fi = np.array(vid[0], np.float32), np.array(vid[1], np.int32); P['casa_vidro_longe'].append((vi, fi, np.full((len(vi), 3), .05, np.float32), np.full(len(fi), 9)))
    if pec[0]: P['vila_longe'].append((np.array(pec[0], np.float32), np.array(pec[1], np.int32), np.array(pec[2], np.float32), np.array(pec[3])))
    print('[janelas]', len(fi) // 2, 'pecas', len(pec[1]) // 2)
    return v, todos, c, mat
def fachada(quad, vid, pec, pts, u, nn, tg, z0, z1, pc, dist, cp, torre):
    rg = np.random.default_rng(int(pc) * 31 + 5); est, dq = int(rg.integers(4)), DESTAQUE[int(rg.integers(8))]; clara = tuple(np.clip(np.array(cp) * .4 + .52, 0, .9)); L = u.max() - u.min(); fino = dist < 900
    base = nn * (pts[0] @ nn); base[2] = 0; u0 = u.min(); P3 = lambda s, z, d: tuple(base + tg * s + nn * d + np.array([0, 0, z])); ret = lambda x0, x1, y0, y1, d: [P3(x0, y0, d), P3(x1, y0, d), P3(x1, y1, d), P3(x0, y1, d)]
    def lamina(x0, x1, zt, esp, prof, cor, k=9):                                              # prateleira: tampo, testa, fundo e pontas
        quad(pec, [P3(x0, zt, 0), P3(x1, zt, 0), P3(x1, zt, prof), P3(x0, zt, prof)], cor, k); quad(pec, ret(x0, x1, zt - esp, zt, prof), cor, k); quad(pec, [P3(x0, zt - esp, prof), P3(x1, zt - esp, prof), P3(x1, zt - esp, 0), P3(x0, zt - esp, 0)], tuple(np.array(cor) * .8), k)
        if fino:
            for x in (x0, x1): quad(pec, [P3(x, zt - esp, 0), P3(x, zt - esp, prof), P3(x, zt, prof), P3(x, zt, 0)], cor, k)
    alt = 2.95 if not torre else 3.05; nd = max(2, int((z1 - z0 - 1.0) // alt)); k = max(1, int(round(L / 3.3))); passo = L / k; h0 = z1 - .75 - nd * alt; larga = L > 7
    # composicao por coluna, simetrica: S sacada, J janela, E janela estreita, V pele de vidro
    seq = [('S', 'J', 'J', 'E'), ('J', 'S', 'E', 'J'), ('S', 'E', 'J', 'S'), ('J', 'V', 'J', 'S')][est]; tipos = [seq[min(i, k - 1 - i) % 4] if larga else ('J', 'E')[i % 2] for i in range(k)]
    if not torre: tipos = ['J' if t == 'V' else t for t in tipos]
    for i, t in enumerate(tipos):                                                              # prumada na cor de destaque
        cx = u0 + passo * (i + .5)
        if t == 'V': quad(vid, ret(cx - passo * .46, cx + passo * .46, h0 + .3, z1 - .5, .05))
        if t in 'SV' and est != 2: quad(pec, ret(cx - passo * .5, cx + passo * .5, h0, z1 - .15, .015), dq, 9)
        if t == 'V':
            for q in range(nd + 1): quad(pec, ret(cx - passo * .46, cx + passo * .46, h0 + q * alt + .2, h0 + q * alt + .32, .07), (.12, .13, .14), 9)
    if est in (0, 3) and torre and k >= 4:                                                    # frisos verticais que sobem ate o topo
        for x in (u0 + passo * (k // 2), u0 + .25, u0 + L - .25): quad(pec, ret(x - .22, x + .22, z0, z1 + .5, .16), clara, 0); [quad(pec, [P3(x + s, z0, 0), P3(x + s, z0, .16), P3(x + s, z1 + .5, .16), P3(x + s, z1 + .5, 0)], clara, 0) for s in (-.22, .22)]
    for q in range(nd):
        zf = h0 + q * alt
        if est != 0 or q == 0: quad(pec, ret(u0, u0 + L, zf - .16, zf + .1, .05), clara, 0)   # faixa de laje
        for i, t in enumerate(tipos):
            cx = u0 + passo * (i + .5)
            if t == 'S':
                w = min(passo * .47, 2.1); quad(vid, ret(cx - w + .25, cx + w - .25, zf + .12, zf + 2.3, .035))
                if dist < 700: quad(pec, ret(cx - .04, cx + .04, zf + .12, zf + 2.3, .05), (.1, .1, .11), 9)
                lamina(cx - w, cx + w, zf + .08, .2, 1.25, clara); gx = est in (1, 3)
                if gx: quad(vid, ret(cx - w, cx + w, zf + .12, zf + 1.05, 1.22)); quad(pec, ret(cx - w, cx + w, zf + 1.05, zf + 1.12, 1.24), (.7, .71, .72), 9)
                else: quad(pec, ret(cx - w, cx + w, zf + .08, zf + 1.05, 1.24), clara if est == 0 else dq, 9)
                if fino:
                    for x in (cx - w, cx + w): quad(vid if gx else pec, [P3(x, zf + .08, 0), P3(x, zf + .08, 1.24), P3(x, zf + 1.05, 1.24), P3(x, zf + 1.05, 0)], *(() if gx else (clara if est == 0 else dq, 9)))
            elif t != 'V':
                w, a, b = (passo * .3, zf + 1.0, zf + 2.25) if t == 'J' else (.3, zf + 1.5, zf + 2.25); w = min(w, 1.15)
                quad(vid, ret(cx - w, cx + w, a, b, .035))
                if fino:
                    quad(pec, ret(cx - w - .06, cx + w + .06, a - .06, b + .06, .02), (.12, .12, .13) if est % 2 else (.85, .85, .83), 9)
                    if t == 'J': quad(pec, ret(cx - .025, cx + .025, a, b, .05), (.12, .12, .13) if est % 2 else (.85, .85, .83), 9)
                    lamina(cx - w - .12, cx + w + .12, a - .06, .07, .13, (.7, .68, .64), 6)
    if h0 - z0 > 1.2: quad(pec, ret(u0, u0 + L, z0, h0 - .16, .03), dq if torre else tuple(np.array(cp) * .72), 6)
    if h0 - z0 > 2.6 and larga: quad(vid, ret(u0 + .8, u0 + L - .8, z0 + .9, h0 - .5, .05))    # terreo envidracado
    lamina(u0 - .12, u0 + L + .12, z1 + .1, .3, .14, clara)                                    # pingadeira da platibanda
def coroar(quad, pec, lo, hi, pc, cp):
    """Topo dos predios: volume do elevador e da caixa d'agua, recuado, com laje de arremate."""
    rg = np.random.default_rng(int(pc) * 17 + 1); s = hi - lo; m = (lo + hi) / 2; z = hi[2]
    baixo = s[2] < 20                                                                          # predinho: so a caixa d'agua, pequena e num canto
    if baixo and rg.random() < .35: return
    for k, (fx, fy, h) in enumerate([(0, 0, 1.7)] if baixo else [(.36, .34, 3.4), (.17, .2, 5.2)]):
        a, b = max(2.4, min(s[0] * fx, 9)) / 2, max(2.4, min(s[1] * fy, 9)) / 2; x, y = m[0] + ((rg.random() - .5) * .35 if baixo else k * .1 - .02) * s[0], m[1] + (rg.random() - .5) * (.35 if baixo else .1) * s[1]; q = [(x - a, y - b), (x + a, y - b), (x + a, y + b), (x - a, y + b)]
        if min(s[0], s[1]) < 7: break
        for i in range(4): (x0, y0), (x1, y1) = q[i], q[(i + 1) % 4]; quad(pec, [(x0, y0, z - .3), (x1, y1, z - .3), (x1, y1, z + h), (x0, y0, z + h)], cp, 0)
        e = .2; quad(pec, [(x - a - e, y - b - e, z + h + .02), (x + a + e, y - b - e, z + h + .02), (x + a + e, y + b + e, z + h + .02), (x - a - e, y + b + e, z + h + .02)], (.66, .65, .63), 6)
        for i in range(4): (x0, y0), (x1, y1) = [(x + (X - x) * (1 + e / a), y + (Y - y) * (1 + e / b)) for X, Y in (q[i], q[(i + 1) % 4])]; quad(pec, [(x0, y0, z + h - .22), (x1, y1, z + h - .22), (x1, y1, z + h + .02), (x0, y0, z + h + .02)], (.8, .79, .77), 9)
        if h > 5 and s[2] < 24: break
exec(compile(open(os.path.join(RAIZ, 'blender', 'ajustes_1km.py'), encoding='utf-8').read(), 'ajustes_1km.py', 'exec'), globals())
PERTO = [(105, 0), (170, .2), (250, .4), (1e9, .7)]
for arq, tira in [('Entorno_000', ['M_Bairro_000_1']), ('Estavel/Coberturas/Corrigido_Entorno_001', None)] + [('Casas/' + n, None) for n in ('Casas_Transversal', 'Casa_Esquina', 'Casa_Madeira', 'Casa_Piscina', 'Casa_Varanda', 'Lote_Abrigo')]:
    for d in gltf(arq): d = limpar(d); somar(arq.split('/')[-1], d, PERTO if 'Casa' not in arq else [(1e9, 0)], tira)
CHAO1K = []
for arq in ('Estavel/Coberturas/Corrigido_Ajuste_Cidade_000', 'Estavel/Coberturas/Corrigido_Cidade_001'):
    for d in gltf(arq): d = ajustar(limpar(d)) if 'Ajuste_Cidade' in arq else limpar(d); d = abrir_janelas(*d); CHAO1K.append(d) if 'Ajuste_Cidade' in arq else None; somar(arq.split('/')[-1], d, [(300, .3), (700, 1), (1800, 2), (1e9, 5)])
_p, _n, _T, _lo, _hi = limites(*CHAO1K[0][:2]); _m = (_lo + _hi)[:, :2] / 2; erguer_galpoes(lambda q: float(np.median(_lo[np.argsort(np.hypot(*(_m - q).T))[:8], 2])) + 1.0); del CHAO1K
for d in gltf('Quadras/Vias/HastesCentroV3') + gltf('Quadras/Vias/LampadasCentroV3'): somar('postes', d, [(150, 0), (320, .2)])
def reduzir(o, alvo):
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, alvo / len(o.data.polygons)); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); return me
for v, f, c, n in gltf('Quadras/Vias/PasseiosCentroV3'):                          # calcadas: trechos retos perdem as divisoes
    _, i, inv = np.unique(np.rint(v * 500).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    me = bpy.data.meshes.new('p'); me.from_pydata(v[i].tolist(), [], inv.reshape(-1)[f].tolist()); me.validate(); o = bpy.data.objects.new('p', me); cena.collection.objects.link(o)
    o.data = reduzir(o, 62000); w, f, _, n = ler(o); somar('passeios', (w, f, np.tile(c.mean(0), (len(w), 1)), n), [(1e9, 0)]); bpy.data.objects.remove(o)

# ---------------------------------------------------------------- muros conferidos com a foto do drone (dados/entorno200.json)
# muro, portao e grade saem de cima dos carros, das vagas e patios abertos, do meio da rua e de dentro dos telhados; o trecho restante ganha arremate na ponta
E200 = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dados', 'entorno200.json'), encoding='utf-8')); RES = .2; NG = int(620 / RES)
def pintar(M, p, val=True):
    p = (np.asarray(p, float) + 310) / RES; a, b = np.floor(p.min(0)).astype(int).clip(0, NG - 1), np.ceil(p.max(0)).astype(int).clip(0, NG - 1)
    X, Y = np.meshgrid(np.arange(a[0], b[0] + 1) + .5, np.arange(a[1], b[1] + 1) + .5); d = np.zeros(X.shape, bool); j = len(p) - 1
    for i in range(len(p)):
        (x0, y0), (x1, y1) = p[i], p[j]; j = i
        if y0 != y1: d ^= ((y0 > Y) != (y1 > Y)) & (X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0)
    q = M[a[1]:b[1] + 1, a[0]:b[0] + 1]
    if val is True: q |= d
    else: q[d] = np.maximum(q[d], val)
def encolher(M, r):
    M = M.copy()
    for _ in range(int(round(r / RES))): M[1:-1, 1:-1] &= M[:-2, 1:-1] & M[2:, 1:-1] & M[1:-1, :-2] & M[1:-1, 2:]
    return M
ABERTO = np.zeros((NG, NG), bool); TELHA = np.full((NG, NG), -99., np.float32)
for k in E200['carros']:
    t = math.radians(k['ang']); u, w = np.array([math.cos(t), math.sin(t)]) * (k['c'] / 2 + .25), np.array([-math.sin(t), math.cos(t)]) * (k['w'] / 2 + .25); m = np.array([k['x'], k['y']]); pintar(ABERTO, [m + u + w, m + u - w, m - u - w, m - u + w])
for z in E200['zonas']: pintar(ABERTO, z['p'])
_q = bpy.data.images.load(UE + 'Solo/Quadras.png'); _q.colorspace_settings.name = 'Non-Color'; _w, _h = _q.size; _x = np.empty(_w * _h * 4, np.float32); _q.pixels.foreach_get(_x); _x = _x.reshape(_h, _w, 4)
_i = (np.arange(NG) + .5) / NG; RUA = (np.maximum(_x[..., 0], _x[..., 2]) > .5)[(_i * _h).astype(int)][:, (_i * _w).astype(int)]; RUA = encolher(RUA, .8); print('[muros] rua', round(float(RUA.mean()), 3))
def telhados(v, f):
    T = v[f]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); q = (np.abs(n[:, 2]) > .5 * np.linalg.norm(n, axis=1)) & (np.abs(n[:, 2]) > .3) & (np.abs(T[:, :, :2]).max((1, 2)) < 240)
    for t in T[q]: pintar(TELHA, t[:, :2], float(t[:, 2].mean()))
def cortar(T, C, u, a, b):
    """fica com a parte dos triangulos entre a e b ao longo de u"""
    for s, l in ((1, a), (-1, -b)):
        ot, oc = [], []
        for t, c in zip(T, C):
            d = s * (t[:, :2] @ u) - l
            if (d >= 0).all(): ot.append(t); oc.append(c); continue
            if (d <= 0).all(): continue
            p, r = [], []
            for i in range(3):
                j = (i + 1) % 3
                if d[i] >= 0: p.append(t[i]); r.append(c[i])
                if (d[i] >= 0) != (d[j] >= 0): k = d[i] / (d[i] - d[j]); p.append(t[i] + (t[j] - t[i]) * k); r.append(c[i] + (c[j] - c[i]) * k)
            for i in range(1, len(p) - 1): ot.append(np.array([p[0], p[i], p[i + 1]])); oc.append(np.array([r[0], r[i], r[i + 1]]))
        T, C = ot, oc
    return T, C
CORTES = {}
def conferir(nome, dado):
    v, f, c, mt = dado; p = pecas(v, f); T = v[f]; m = T.mean((0, 1)) if len(f) else 0; ordem = np.argsort(p, kind='stable'); grupos = np.split(ordem, np.flatnonzero(np.diff(p[ordem])) + 1); nt, nc, nm = [], [], []; fora = np.zeros(len(f), bool)
    for g in grupos:
        t = T[g]; q = t.reshape(-1, 3); lo, hi = q.min(0), q.max(0)
        if np.hypot(*((lo + hi)[:2] / 2 - TORRE)) > 235: continue
        o = q[:, :2].mean(0); w, V = np.linalg.eigh(np.cov((q[:, :2] - o).T) + np.eye(2) * 1e-9); u = V[:, 1]; s = q[:, :2] @ u; a, b = s.min(), s.max(); k = max(1, int((b - a) / .2)); x = a + (np.arange(k) + .5) * (b - a) / k; e = V[:, 0]; mid = ((q[:, :2] @ e).min() + (q[:, :2] @ e).max()) / 2
        P2 = x[:, None] * u + mid * e; i, j = ((P2 + 310) / RES).astype(int).clip(0, NG - 1).T; ruim = ABERTO[j, i] | RUA[j, i] | (DENTRO[j, i] & (TELHA[j, i] > lo[2] + 1.2))
        if not ruim.any(): continue
        CORTES[nome] = CORTES.get(nome, 0) + float(ruim.mean() * (b - a)); fora[g] = True
        if ruim.mean() > .8 or b - a < .8: continue
        bordas = np.flatnonzero(np.diff(np.r_[True, ruim, True].astype(int))); passo = (b - a) / k
        for i0, i1 in zip(bordas[::2], bordas[1::2]):
            if (i1 - i0) * passo < .8: continue
            s0, s1 = a + i0 * passo - (1e-3 if i0 == 0 else 0), a + i1 * passo + (1e-3 if i1 == k else 0); tt, cc = cortar(t, c[f[g]], u, s0, s1)
            nt += tt; nc += cc; nm += [mt[g[0]]] * len(tt)
            for se, ponta in ((s0, i0 > 0), (s1, i1 < k)):                                # arremate da ponta cortada
                if not ponta or not tt: continue
                r = np.concatenate(tt); r = r[np.abs(r[:, :2] @ u - se) < 2e-3]
                if len(r) < 3: continue
                w0, w1, z0, z1 = (r[:, :2] @ e).min(), (r[:, :2] @ e).max(), r[:, 2].min(), r[:, 2].max(); K4 = [np.r_[u * se + e * a_, z_] for a_, z_ in ((w0, z0), (w1, z0), (w1, z1), (w0, z1))]; cor = np.tile(c[f[g]].mean((0, 1)), (3, 1))
                nt += [np.array([K4[0], K4[1], K4[2]]), np.array([K4[0], K4[2], K4[3]])]; nc += [cor, cor]; nm += [mt[g[0]]] * 2
    ok = ~fora
    if not nt: return v, f[ok], c, mt[ok]
    return np.concatenate([v, np.concatenate(nt)]).astype(np.float32), np.concatenate([f[ok], np.arange(len(nt) * 3).reshape(-1, 3) + len(v)]), np.concatenate([c, np.concatenate(nc)]), np.concatenate([mt[ok], np.array(nm)])
FECHOS = ('Muros', 'Portões', 'Retornos', 'Suportes', 'Frentes', 'Bases', 'Encontros', 'Apoios')

with bpy.data.libraries.load(VILA, link=False) as (a, b): b.scenes = a.scenes[:1]
vila = b.scenes[0]; bpy.context.window.scene = vila; dg = bpy.context.evaluated_depsgraph_get(); lista = [o for o in vila.objects if o.type == 'MESH' and o.get('exportar')]
dados = [(o.name.split('•')[-1].strip().rstrip('0123456789. '), ler(o, dg)) for o in lista]
for v, f, c, k in P['vila']: telhados(v, f)
for n, d in dados:
    if d is not None and n in ('Coberturas', 'Edificações de referência'): telhados(d[0], d[1])
DENTRO = encolher(TELHA > -90, .8)
# pedaco curto de muro que nao encosta em outro muro nem em casa: sobra solta no meio do lote
trechos, dono = [], []
for n, d in dados:
    if d is None or not n.startswith(FECHOS): continue
    pp = pecas(d[0], d[1]); od = np.argsort(pp, kind='stable')
    for g in np.split(od, np.flatnonzero(np.diff(pp[od])) + 1):
        q = d[0][d[1][g]].reshape(-1, 3); xy = q[:, :2]; o = xy.mean(0)
        if np.hypot(*(o - TORRE)) > 235 or np.ptp(xy, 0).max() < .7: continue
        w, W2 = np.linalg.eigh(np.cov((xy - o).T) + np.eye(2) * 1e-9); u, e = W2[:, 1], W2[:, 0]; a, b = (xy @ u).min(), (xy @ u).max(); m = ((xy @ e).min() + (xy @ e).max()) / 2; trechos.append((*(a * u + m * e), *(b * u + m * e), b - a)); dono.append(n)
S = np.array(trechos); soltos = 0; CASA = TELHA > -90
def perto(p, i):
    a, b = S[:, :2], S[:, 2:4]; t = np.clip(((p - a) * (b - a)).sum(1) / (S[:, 4] ** 2), 0, 1)[:, None]; d = np.hypot(*(a + (b - a) * t - p).T); mesmo = np.hypot(*((a + b) / 2 - (S[i, :2] + S[i, 2:4]) / 2).T) < max(.6, S[i, 4] * .45)
    x, y = ((p + 310) / RES).astype(int); return ((d < .7) & ~mesmo).any() or CASA[max(0, y - 5):y + 6, max(0, x - 5):x + 6].any()
for i in np.flatnonzero(S[:, 4] < 4.5):
    a, b = S[i, :2], S[i, 2:4]
    if perto(a, i) or perto(b, i): continue
    u = (b - a) / S[i, 4] * .3; w = np.array([-u[1], u[0]]); pintar(ABERTO, [a - u + w, a - u - w, b + u - w, b + u + w]); soltos += 1
# emenda em paralelo, na frente de um muro que ja existe: painel repetido
for i in np.flatnonzero([n.startswith(('Retornos', 'Encontros')) for n in dono]):
    a, b = S[i, :2], S[i, 2:4]; u = (b - a) / S[i, 4]; w = np.array([-u[1], u[0]]); L = S[:, 4]; UU = (S[:, 2:4] - S[:, :2]) / L[:, None]; m = (a + b) / 2 - (S[:, :2] + S[:, 2:4]) / 2
    if ((np.abs(UU @ u) > .97) & (np.abs((m * UU).sum(1)) < L / 2) & (L > S[i, 4] * .9) & ((d := np.abs(m[:, 0] * UU[:, 1] - m[:, 1] * UU[:, 0])) > .22) & (d < 1.6)).any(): pintar(ABERTO, [a - u * .1 + w * .1, a - u * .1 - w * .1, b + u * .1 - w * .1, b + u * .1 + w * .1]); soltos += 1
print('[muros] pedacos soltos e repetidos', soltos)
for n, d in dados:
    if d is None: continue
    d = limpar(d)
    if n.startswith(FECHOS): d = so_na_rua(conferir(n, d))
    if not len(d[1]): continue
    fino = [(75, 0), (110, .14), (190, .42), (380, .95)]
    somar('vila: ' + n, d, {'Janelas': fino, 'Portas e escadas': fino, 'Portões e ferragens': [(75, 0), (130, .2), (260, .7)], 'Coberturas': [(110, 0), (250, .4), (1e9, 1)]}.get(n, [(80, 0), (150, .3), (300, .8), (460, 1.5)]))
print('[muros] metros retirados', {k: round(q) for k, q in CORTES.items()})
bpy.context.window.scene = cena; bpy.data.scenes.remove(vila)
for o in [o for o in bpy.data.objects if not o.users_collection or o.name not in cena.objects]: bpy.data.objects.remove(o)
for k, q in conta.items(): print(f'  {k}: {q} tri')


# ---------------------------------------------------------------- malhas e materiais
def bsdf(m): return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def material(nome, cor=(1, 1, 1), rug=1.0, foto=None, alfa=False, vert=False):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = bsdf(m); b.inputs['Base Color'].default_value = (*cor, 1); b.inputs['Roughness'].default_value = rug
    if foto:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(foto); m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alfa: m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
    if vert: a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Cor'; m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    return m
def malha(nome, v, f, mat, c=None, uv=None, liso=False):
    me = bpy.data.meshes.new(nome); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    if c is not None: me.color_attributes.new('Cor', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel())
    if uv is not None: me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[f.ravel()].astype(np.float32).ravel())
    me.materials.append(mat); me.update(); me.polygons.foreach_set('use_smooth', np.full(len(f), liso)); o = bpy.data.objects.new(nome, me); col.objects.link(o); return o

fora_ue = lambda v: np.c_[v[:, :2], v[:, 2] - COTA]
BLOCOS = []
for nome, cor, rug in (('vila', None, .9), ('vila_longe', None, .9), ('casa_vidro', (.035, .055, .075), .12), ('casa_vidro_longe', (.035, .055, .075), .12), ('casa_agua', (.05, .35, .42), .08)):
    base, vs, fs, cs, ks = 0, [], [], [], []
    for v, f, c, k in P[nome]: vs.append(v); fs.append(f + base); cs.append(c); ks.append(k); base += len(v)
    v, f, c, k = np.concatenate(vs), np.concatenate(fs), np.clip(np.concatenate(cs), 0, 1), np.concatenate(ks).astype(np.int64); mt = material(nome, cor or (1, 1, 1), rug, vert=cor is None)
    T = v[f]; n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]).astype(np.float64); ar = np.linalg.norm(n, axis=1); q = ar > 1e-6; f, k, n, T = f[q], k[q], n[q] / ar[q][:, None], T[q]
    if cor is None:                                                                  # solda o que tem mesma posicao, cor, acabamento e direcao de face
        q = np.rint(n * 60).astype(np.int64); q = (q[:, 0] + 60) * 14641 + (q[:, 1] + 60) * 121 + q[:, 2] + 60; ex = np.repeat(q * 10 + k, 3)
    else: ex = np.zeros(len(f) * 3, np.int64)
    cel = np.floor(T.mean(1)[:, :2] / (250 if 'longe' in nome else 120)).astype(np.int64); cid = cel[:, 0] * 1000 + cel[:, 1]; fl = f.ravel(); mat = mt
    for z in np.unique(cid):
        s = np.repeat(cid == z, 3); i = fl[s]; ch = np.c_[np.rint(v[i] * 1000), np.rint(c[i] * 255) if cor is None else np.zeros((len(i), 3)), ex[s]].astype(np.int64)
        _, a, inv = np.unique(ch, axis=0, return_index=True, return_inverse=True); ff = inv.reshape(-1, 3); vv = v[i][a]
        o = malha(f'{nome}_{z}', fora_ue(vv), ff, mt, c[i][a] if cor is None else None, uv=np.c_[(ex[s][a] % 10) / 10 + .02, np.ones(len(a))] if cor is None else None)
        if cor is None: BLOCOS.append((o, np.repeat(n, 3, 0)[s][a]))
    print('[malha]', nome, len(f), 'tri', len(np.unique(cid)), 'blocos')


# ---------------------------------------------------------------- chao: relevo do drone, serra e baia
def juntar(arqs):
    vs, fs, base = [], [], 0
    for a in arqs:
        for v, f, c, n in gltf(a): vs.append(v); fs.append(f + base); base += len(v)
    v, f = np.concatenate(vs), np.concatenate(fs); _, i, inv = np.unique(np.rint(v * 200).astype(np.int64), axis=0, return_index=True, return_inverse=True); return v[i], inv.reshape(-1)[f]
v, f = juntar(['Mata/Cotas/Drone5_000', 'Mata/Cotas/Drone5_001']); v = fora_ue(v)
# picos falsos do levantamento (copas lidas como chao): abertura morfologica numa grade de 1 m, so onde passa de 2,2 m
from mathutils.bvhtree import BVHTree
from mathutils import Vector
arv = BVHTree.FromPolygons(v.tolist(), f.tolist()); G = np.array([[(arv.ray_cast(Vector((x, y, 400)), Vector((0, 0, -1)))[0] or Vector((0, 0, -99))).z for x in range(-310, 311)] for y in range(-310, 311)])
def janela(A, r, op):
    for ax in (0, 1):
        B = np.pad(A, [(r, r) if k == ax else (0, 0) for k in (0, 1)], mode='edge'); A = op.reduce([np.take(B, range(k, k + A.shape[ax]), ax) for k in range(2 * r + 1)])
    return A
AB = janela(janela(G, 9, np.minimum), 9, np.maximum); ex = np.clip(G - AB - 1.2, 0, None) * (G - AB > 2.2)
for _ in range(3): ex = (ex * 4 + np.roll(ex, 1, 0) + np.roll(ex, -1, 0) + np.roll(ex, 1, 1) + np.roll(ex, -1, 1)) / 8
ex = np.minimum(ex, np.clip(G - AB, 0, None)); ex.astype('<f4').tofile(os.path.join(SAIDA, 'chao_baixou.bin'))
i, j = np.clip(v[:, 0] + 310, 0, 619.99), np.clip(v[:, 1] + 310, 0, 619.99); a, b, i, j = i % 1, j % 1, i.astype(int), j.astype(int)
v[:, 2] -= (ex[j, i] * (1 - a) + ex[j, i + 1] * a) * (1 - b) + (ex[j + 1, i] * (1 - a) + ex[j + 1, i + 1] * a) * b; print('[chao] picos rebaixados em', int((ex > .5).sum()), 'm2, maior', ex.max().round(1), 'm')
q = no_lote(v, .4); v[q, 2] = np.minimum(v[q, 2], -.18)
o = malha('tmp', v, f, material('chao', foto=os.path.join(SAIDA, 'chao.png'), alfa=True)); me = reduzir(o, 110000); bpy.data.objects.remove(o)
bm = bmesh.new(); bm.from_mesh(me); K = 78.0
for no, s in (((1, 0, 0), K), ((1, 0, 0), -K), ((0, 1, 0), K), ((0, 1, 0), -K)): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=[n * s for n in no], plane_no=no)
bmesh.ops.triangulate(bm, faces=bm.faces); uv = bm.loops.layers.uv.new('UVMap'); me.materials.append(material('chao_perto', foto=os.path.join(SAIDA, 'chao_perto.png')))
for fc in bm.faces:
    p = fc.calc_center_median(); k = K if abs(p.x) < K and abs(p.y) < K else 310.0; fc.material_index = int(k == K); fc.smooth = True
    for l in fc.loops: l[uv].uv = ((l.vert.co.x + k) / (2 * k), (l.vert.co.y + k) / (2 * k))
bm.to_mesh(me); bm.free(); me.name = 'chao'; col.objects.link(bpy.data.objects.new('chao', me)); print('[malha] chao', len(me.polygons))

v, f = juntar(['Mata/Cotas/Relevo1_000']); v = fora_ue(v); v[:, 2] -= .5 * (np.abs(v[:, :2]).max(1) < 330)
f = f[~(np.abs(v[f][:, :, :2]).max(2) < 282).all(1)]; o = malha('tmp', v, f, material('regiao_perto', foto=os.path.join(FONTE, 'foto_miolo.webp'))); me = reduzir(o, 70000); bpy.data.objects.remove(o)
c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
(me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')).data.foreach_set('uv', ((c[li][:, :2] + 1450) / 2900).astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.name = 'regiao_perto'
col.objects.link(bpy.data.objects.new('regiao_perto', me)); print('[malha] regiao_perto', len(me.polygons))

meta = {n['nome']: n for n in json.load(open(os.path.join(FONTE, 'meta.json'), encoding='utf-8-sig'))['niveis']}['perto']
img = bpy.data.images.load(os.path.join(FONTE, 'perto.png')); img.colorspace_settings.name = 'Non-Color'; PW, PH = img.size; px = np.empty(PW * PH * 4, np.float32); img.pixels.foreach_get(px)
px = np.rint(px.reshape(PH, PW, 4)[::-1] * 255).astype(np.float64); R = px[..., 0] * 256 + px[..., 1] + px[..., 2] / 256 - 32768; bpy.data.images.remove(img)
LAT, LON, RT = -27.1604413, -48.5617404, 6371008.8 * math.pi / 180; KX = RT * math.cos(math.radians(LAT))
def pix(x, y):
    la = np.radians(LAT + np.asarray(y) / RT); N = 2 ** meta['z']
    return ((LON + np.asarray(x) / KX + 180) / 360 * N - meta['x0']) * 256, ((1 - np.log(np.tan(la) + 1 / np.cos(la)) / math.pi) / 2 * N - meta['y0']) * 256
M0, e = 1440.0, 60.0; g = np.linspace(-M0, M0, 49); gx = np.r_[np.arange(-10800, -M0, e), g, np.arange(M0 + e, 4500, e)]; gy = np.r_[np.arange(-5900, -M0, e), g, np.arange(M0 + e, 6850, e)]
X, Y = np.meshgrid(gx, gy); a, b = pix(X, Y); i, j = np.clip(a - .5, 0, PW - 2).astype(int), np.clip(b - .5, 0, PH - 2).astype(int); Z = np.maximum(R[j, i], 0) - COTA
idx = np.arange(X.size).reshape(X.shape); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4); q = q[~(np.maximum(np.abs(X), np.abs(Y)) < M0 - 1).ravel()[q].all(1)]
f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); malha('regiao_longe', np.stack([X, Y, Z], -1).reshape(-1, 3), f, material('regiao_longe', foto=os.path.join(FONTE, 'foto_perto.webp')), uv=np.stack([a / PW, 1 - b / PH], -1).reshape(-1, 2), liso=True)

# ---------------------------------------------------------------- sombra de contato (Cycles): nas casas por vertice, no chao em imagem
pc = bpy.context.preferences.addons['cycles'].preferences; pc.compute_device_type = 'OPTIX'; pc.get_devices()
for d in pc.devices: d.use = d.type == 'OPTIX'
cena.render.engine = 'CYCLES'; cena.cycles.device = 'GPU'; cena.world = bpy.data.worlds.new('w'); cena.world.light_settings.distance = 7
O = bpy.data.objects
def so(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
for n in ('regiao_perto', 'regiao_longe'): O[n].hide_render = True
cena.cycles.samples = 40; cena.render.bake.target = 'VERTEX_COLORS'
# em cada vertice um triangulo minusculo, 6 cm fora da face, mede a sombra; a face pode estar virada, entao vale o lado mais claro
pos = []; 
for o, n in BLOCOS: c = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', c); pos.append(c.reshape(-1, 3))
ini = np.cumsum([0] + [len(x) for x in pos]); pos, nor = np.concatenate(pos), np.concatenate([n for _, n in BLOCOS]).astype(np.float32); cen = np.concatenate([np.repeat(pos[a:b].mean(0)[None], b - a, 0) for a, b in zip(ini, ini[1:])])
t1 = np.cross(nor, np.where(np.abs(nor[:, 2:3]) > .9, [[1, 0, 0]], [[0, 0, 1]])); t1 /= np.linalg.norm(t1, axis=1)[:, None]; t2 = np.cross(nor, t1); ao = np.zeros(len(pos), np.float32)
for lado in (1, -1):
    w = np.stack([pos + nor * .06 * lado + t1 * .004, pos + nor * .06 * lado + t2 * .004 * lado, pos + nor * .06 * lado - t1 * .004], 1).reshape(-1, 3); o = malha('sonda', w, np.arange(len(w), dtype=np.int32).reshape(-1, 3), material('sonda'), np.ones((len(w), 3)))
    me = o.data; so(o); bpy.ops.object.bake(type='AO'); k = np.empty(len(w) * 4, np.float32); me.color_attributes['Cor'].data.foreach_get('color', k); ao = np.maximum(ao, k.reshape(-1, 3, 4)[:, :, 0].mean(1)); bpy.data.objects.remove(o)
print('[sombra] casas', np.percentile(ao, [5, 25, 50, 95]).round(2))
for (o, _), a, b in zip(BLOCOS, ini, ini[1:]):
    li = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', li); u = np.empty(len(li) * 2, np.float32); d = o.data.uv_layers[0].data; d.foreach_get('uv', u); u = u.reshape(-1, 2); u[:, 1] = 1 - ao[a:b][li]; d.foreach_set('uv', u.ravel())
def assar(alvo, arq, x0, y0, lado, px):
    me = O[alvo].data; velho = me.uv_layers[0].name; uv = me.uv_layers.new(name='Ao'); c = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
    uv.data.foreach_set('uv', ((c[li][:, :2] - (x0, y0)) / lado).astype(np.float32).ravel()); me.uv_layers.active = me.uv_layers['Ao']; img = bpy.data.images.new(arq, px, px); img.colorspace_settings.name = 'Non-Color'; img.generated_color = (1, 1, 1, 1)
    for m in me.materials: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; t.name = 'Ao'; m.node_tree.nodes.active = t
    O[alvo].hide_render = False; cena.render.bake.use_clear = False; cena.render.bake.target = 'IMAGE_TEXTURES'; cena.cycles.samples = 64; so(O[alvo]); bpy.ops.object.bake(type='AO', margin=2)
    img.filepath_raw = os.path.join(SAIDA, arq + '.png'); img.file_format = 'PNG'; img.save(); me.uv_layers.remove(me.uv_layers['Ao']); me.uv_layers[velho].active_render = True
    for m in me.materials: m.node_tree.nodes.remove(m.node_tree.nodes['Ao'])
    bpy.data.images.remove(img); print('[sombra]', alvo)
assar('chao', 'sombra', -310, -310, 620, 4096); O['chao'].hide_render = True; assar('regiao_perto', 'sombra_larga', -1060, -645, 1950, 4096)
for n in ('chao', 'regiao_longe'): O[n].hide_render = False

bpy.ops.object.select_all(action='DESELECT')
for o in col.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(SAIDA, 'bairro.glb'), export_format='GLB', use_selection=True, export_vertex_color='MATERIAL', export_normals=True, export_animations=False)
print('[exportado] bairro.glb', round(os.path.getsize(os.path.join(SAIDA, 'bairro.glb')) / 1e6, 1), 'MB', sum(len(o.data.polygons) for o in col.objects), 'tri')
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(RAIZ, 'blender', 'vizinhanca.blend'), compress=True); print('[pronto]')
