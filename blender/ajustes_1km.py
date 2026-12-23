# Correcoes ate 1 km a partir da foto do drone (dados/entorno1km.json): tira casa que nao existe, acerta altura, poe os predios que faltavam, faz mercado e galpao com cara de comercio.
# Executado por montar_vizinhanca.py, no mesmo espaco de nomes.
E1K = json.load(open(os.path.join(RAIZ, 'dados', 'entorno1km.json'), encoding='utf-8'))
_im = bpy.data.images.load(ORIG + 'maquete-tourmaline/dist/modelos/entorno/drone_largo_v3_3k.webp'); _im.colorspace_settings.name = 'Non-Color'; FW, FH = _im.size; FOTO1K = np.empty(FW * FH * 4, np.float32); _im.pixels.foreach_get(FOTO1K); FOTO1K = FOTO1K.reshape(FH, FW, 4)
def cor_foto(x, y): return FOTO1K[np.clip((y + 645) / 1950 * FH, 0, FH - 1).astype(int), np.clip((x + 1060) / 1950 * FW, 0, FW - 1).astype(int)]
def dentro(P2, poli, folga=0.0):
    q = np.asarray(poli, float); m = q.mean(0); q = m + (q - m) * (1 + folga / (np.hypot(*(q - m).T).mean() + 1e-6)); d = np.zeros(len(P2), bool); j = len(q) - 1
    for i in range(len(q)):
        (x0, y0), (x1, y1) = q[i], q[j]; j = i
        if y0 != y1: d ^= ((y0 > P2[:, 1]) != (y1 > P2[:, 1])) & (P2[:, 0] < (x1 - x0) * (P2[:, 1] - y0) / (y1 - y0) + x0)
    return d
def limites(v, f):
    p = pecas(v, f); n = p.max() + 1; T = v[f]; lo, hi = np.full((n, 3), 1e9), np.full((n, 3), -1e9)
    for k in range(3): np.minimum.at(lo, p, T[:, k]); np.maximum.at(hi, p, T[:, k])
    return p, n, T, lo, hi
def limpar(dado):
    """tira do modelo tudo que esta dentro do campo, dos lotes vazios e no lugar das construcoes refeitas"""
    v, f, c, mat = dado
    if not len(f): return dado
    p, n, T, lo, hi = limites(v, f); m = ((lo + hi) / 2)[:, :2]; sai = np.zeros(n, bool)
    for _, q in E1K['tirar']: sai |= dentro(m, q, 1.5)
    for _, q, *_r in E1K['predios']: sai |= dentro(m, q, 2)
    for _, q, *_r in E1K['galpoes']: sai |= dentro(m, q, 1.6)
    ok = ~sai[p]; return v, f[ok], c, mat[ok]
def ajustar(dado):
    """levantamento antigo: some a casa onde a foto mostra mato, baixa a casa que veio com tres andares e junta os predios novos"""
    v, f, c, mat = dado; v = v.copy(); p, n, T, lo, hi = limites(v, f); m = ((lo + hi) / 2)[:, :2]
    nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); up = np.where(nn[:, 2] > 0, nn[:, 2] / 2, 0); area = np.bincount(p, up, n); q = np.flatnonzero(up > .5); rg = np.random.default_rng(3); K = 14
    r1, r2 = rg.random((2, len(q), K)); s = np.sqrt(r1)[..., None]; t = T[q][:, None]; pt = t[:, :, 0] * (1 - s) + t[:, :, 1] * s * (1 - r2[..., None]) + t[:, :, 2] * s * r2[..., None]; co = cor_foto(pt[..., 0], pt[..., 1]); w = up[q][:, None] * (co[..., 3] > .9); W = np.bincount(p[q], w.sum(1), n) + 1e-6
    R, G, B = co[..., 0], co[..., 1], co[..., 2]; frac = lambda k: np.bincount(p[q], (w * k).sum(1), n) / W; verde, telha, alt = frac((G > R * 1.02) & (G > B * 1.22)), frac(R > G * 1.28), (hi - lo)[:, 2] - 1; foto = W > area * .6
    perto_ = np.hypot(*(m - TORRE).T) < 1250; mato = foto & perto_ & (verde > .62) & (alt < 16); baixa = perto_ & (area < 330) & (alt > 6.2) & (alt < 15)
    novo = alt.copy(); sr = rg.random(n); novo = np.where(baixa & foto & (telha > .4), 3.5 + 2.9 * (sr > .45) + .5 * sr, np.where(baixa, np.where(sr < .3, 3.9 + sr * 2, np.where(sr < .8, 6.5 + .7 * sr, alt)), alt)); novo = np.minimum(novo, alt)
    vp = np.zeros(len(v), np.int64); vp[f.ravel()] = np.repeat(p, 3); cima = v[:, 2] > lo[vp][:, 2] + 1.6; v[cima, 2] -= (alt - novo)[vp][cima]; f, mat, ok = f, mat, ~mato[p]; print('[1km] casas tiradas do mato', int(mato.sum()), 'rebaixadas', int((novo < alt - .3).sum()), 'de', n)
    f, mat = f[ok], mat[ok].astype('U40'); V, F, Cc = [v], [f], [c]; b0 = len(v)
    for k, (nome, pol, h) in enumerate(E1K['predios']):
        a = np.array(pol, float)
        if ((a[:, 0] * np.roll(a[:, 1], -1) - np.roll(a[:, 0], -1) * a[:, 1]).sum()) < 0: a = a[::-1]
        z = float(np.median(lo[np.argsort(np.hypot(*(m - a.mean(0)).T))[:8], 2])); N = len(a); cor = np.array(PALETA[(k * 5 + 2) % 8]); vv = np.r_[np.c_[a, np.full(N, z)], np.c_[a, np.full(N, z + 1 + h)]]
        ff = [t for i in range(N) for t in ((i, (i + 1) % N, N + (i + 1) % N), (i, N + (i + 1) % N, N + i))] + [(N, N + i, N + i + 1) for i in range(1, N - 1)]; V.append(vv); F.append(np.array(ff) + b0); Cc.append(np.tile(cor, (2 * N, 1))); b0 += 2 * N; mat = np.r_[mat, np.full(len(ff), 'M_Predio1km')]
    return np.concatenate(V).astype(np.float32), np.concatenate(F).astype(np.int32), np.concatenate(Cc).astype(np.float32), mat
def parede_comercial(quad, vid, pec, P3, s0, s1, z0, z1, frente, cor, faixa, semente):
    """parede de mercado, galpao ou loja: rodape, chapas, pilares, faixa colorida; na frente vitrine, marquise e painel; atras portao de enrolar e janela alta"""
    rg = np.random.default_rng(semente); L, h = s1 - s0, z1 - z0; ret_ = lambda x0, x1, y0, y1, d: [P3(x0, y0, d), P3(x1, y0, d), P3(x1, y1, d), P3(x0, y1, d)]; claro = tuple(np.clip(np.array(cor) * 1.08, 0, .92))
    def caixa(x0, x1, y0, y1, d0, d1, k, ac=9):
        quad(pec, ret_(x0, x1, y0, y1, d1), k, ac); quad(pec, [P3(x0, y1, d0), P3(x0, y1, d1), P3(x1, y1, d1), P3(x1, y1, d0)], k, ac); quad(pec, [P3(x0, y0, d0), P3(x1, y0, d0), P3(x1, y0, d1), P3(x0, y0, d1)], tuple(np.array(k) * .75), ac)
        for x in (x0, x1): quad(pec, [P3(x, y0, d0), P3(x, y0, d1), P3(x, y1, d1), P3(x, y1, d0)], k, ac)
    quad(pec, ret_(s0, s1, z0, z0 + .7, .04), (.5, .49, .47), 6); fx = min(1.7, h * .24) if frente else min(.75, h * .14); caixa(s0 - .1, s1 + .1, z1 - fx, z1 + .25, 0, .22, faixa if frente else claro); caixa(s0 - .14, s1 + .14, z1 + .25, z1 + .34, -.25, .28, (.8, .8, .79))
    k = max(1, int(round(L / 5.6))); passo = L / k
    for i in range(k + 1): x = s0 + i * passo; caixa(max(s0, x - .17), min(s1, x + .17), z0, z1 - fx, 0, .16, claro, 6)
    if frente and L > 7:
        vt = min(3.3, h - fx - .5); a, b = (1, k - 1) if k > 5 else (0, k)
        for i in range(a, b):
            x0, x1 = s0 + i * passo + .25, s0 + (i + 1) * passo - .25; quad(vid, ret_(x0, x1, z0 + .12, z0 + vt, .06))
            for j in range(4): x = x0 + (x1 - x0) * j / 3; quad(pec, ret_(x - .035, x + .035, z0 + .1, z0 + vt, .09), (.12, .13, .14), 9)
            quad(pec, ret_(x0, x1, z0 + vt * .72, z0 + vt * .72 + .06, .09), (.12, .13, .14), 9); quad(pec, ret_(x0, x1, z0 + .1, z0 + .3, .085), (.2, .2, .2), 9)
        caixa(s0 + a * passo, s0 + b * passo, z0 + vt + .1, z0 + vt + .42, .1, 2.7, claro)
        for i in range(a, b + 1): x = s0 + i * passo; caixa(x - .09, x + .09, z0, z0 + vt + .1, 2.35, 2.53, (.75, .75, .74))
        mx, pl = (s0 + s1) / 2, min(L * .3, 9) / 2; caixa(mx - pl, mx + pl, z1 - fx - .1, z1 + .9, .22, .34, (.9, .9, .89)); caixa(mx - pl + .25, mx + pl - .25, z1 - fx * .55, z1 + .45, .34, .37, faixa)
        return
    for i in range(k):
        x0, x1 = s0 + i * passo, s0 + (i + 1) * passo; mx = (x0 + x1) / 2
        if passo > 3.8 and h > 4.4 and rg.random() < .22:
            quad(pec, ret_(mx - 1.75, mx + 1.75, z0, z0 + 3.5, .05), (.45, .46, .47), 9)
            for j in range(1, 12): quad(pec, ret_(mx - 1.65, mx + 1.65, z0 + j * .29, z0 + j * .29 + .035, .065), (.3, .31, .32), 9)
        elif h > 4: quad(vid, ret_(x0 + .6, x1 - .6, z1 - fx - 1.15, z1 - fx - .4, .05)); quad(pec, ret_(x0 + .5, x1 - .5, z1 - fx - 1.25, z1 - fx - 1.15, .09), (.7, .7, .68), 9); quad(pec, ret_(mx - .03, mx + .03, z1 - fx - 1.15, z1 - fx - .4, .07), (.75, .75, .74), 9)
def erguer_galpoes(chao_z):
    vid, pec = ([], []), ([], [], [], [])
    def quad(L, pts, cor=None, ac=0):
        b0 = len(L[0]); L[0].extend(pts); L[1].extend([(b0, b0 + 1, b0 + 2), (b0, b0 + 2, b0 + 3)])
        if cor is not None: L[2].extend([tuple(cor)] * 4); L[3].extend([ac] * 2)
    for g, (nome, pol, h, frente, cor, faixa) in enumerate(E1K['galpoes']):
        a = np.array(pol, float); N = len(a); sinal = np.sign((a[:, 0] * np.roll(a[:, 1], -1) - np.roll(a[:, 0], -1) * a[:, 1]).sum()); z = chao_z(a.mean(0)); zt = z + h
        for i in range(N):
            p0, p1 = a[i], a[(i + 1) % N]; L = np.hypot(*(p1 - p0)); t = (p1 - p0) / L; nn = np.array([t[1], -t[0]]) * sinal; P3 = lambda s, zz, d, p0=p0, t=t, nn=nn: (*(p0 + t * s + nn * d), zz)
            quad(pec, [P3(0, z - 1, 0), P3(L, z - 1, 0), P3(L, zt, 0), P3(0, zt, 0)], cor, 0); parede_comercial(quad, vid, pec, P3, 0, L, z, zt, i in frente, cor, faixa, g * 10 + i)
        # telhado em duas aguas baixas, cor da foto, com cumeeira ao longo do lado maior
        k = int(np.hypot(*(a[1] - a[0])) < np.hypot(*(a[2] - a[1]))); q = np.roll(a, -k, 0); m0, m1 = (q[0] + q[3]) / 2, (q[1] + q[2]) / 2; zr, cu = zt - .1, zt + .75
        quad(pec, [(*q[0], zr), (*q[1], zr), (*m1, cu), (*m0, cu)], (.7, .7, .69), 1); quad(pec, [(*m0, cu), (*m1, cu), (*q[2], zr), (*q[3], zr)], (.7, .7, .69), 1)
        for A_, B_, M_ in ((q[0], q[3], m0), (q[1], q[2], m1)): b0 = len(pec[0]); pec[0].extend([(*A_, zr), (*B_, zr), (*M_, cu)]); pec[1].append((b0, b0 + 1, b0 + 2)); pec[2].extend([tuple(cor)] * 3); pec[3].append(0)
        if 'mercado' in nome:                                                                 # maquinas de ar no telhado
            rg = np.random.default_rng(g)
            for _ in range(5):
                s, t = rg.uniform(.15, .85), rg.uniform(.25, .75); c0 = (q[0] * (1 - s) + q[1] * s) * (1 - t) + (q[3] * (1 - s) + q[2] * s) * t; u = (q[1] - q[0]) / np.hypot(*(q[1] - q[0])); w = np.array([-u[1], u[0]]); z0 = zr + .85 * (1 - abs(t - .5) * 2)
                cs = [c0 + u * i * 1.1 + w * j * .7 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; quad(pec, [(*x, z0 + 1.2) for x in cs], (.55, .56, .57), 9)
                for i in range(4): quad(pec, [(*cs[i], z0 - .3), (*cs[(i + 1) % 4], z0 - .3), (*cs[(i + 1) % 4], z0 + 1.2), (*cs[i], z0 + 1.2)], (.72, .73, .73), 9)
    vi, fi = np.array(vid[0], np.float32), np.array(vid[1], np.int32); P['casa_vidro'].append((vi, fi, np.full((len(vi), 3), .05, np.float32), np.full(len(fi), 9))); P['vila'].append((np.array(pec[0], np.float32), np.array(pec[1], np.int32), np.array(pec[2], np.float32), np.array(pec[3]))); print('[1km] galpoes', len(E1K['galpoes']), 'tri', len(pec[1]))
# muros so na rua do Tourmaline
EIXO = np.array([(-81.4, -118), (-17, 0), (6.9, 39.4), (22.3, 70.3), (29, 89), (51.4, 120)])
def na_rua(P2, larg=30.0):
    d = np.full(len(P2), 1e9)
    for a, b in zip(EIXO[:-1], EIXO[1:]): t = np.clip(((P2 - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)[:, None]; d = np.minimum(d, np.hypot(*(a + (b - a) * t - P2).T))
    return d < larg
def so_na_rua(dado):
    v, f, c, mat = dado
    if not len(f): return dado
    p, n, T, lo, hi = limites(v, f); ok = na_rua(((lo + hi) / 2)[:, :2])[p]; return v, f[ok], c, mat[ok]
