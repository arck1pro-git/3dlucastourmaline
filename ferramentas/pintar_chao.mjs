// Pinta o chao em volta da torre com a mesma receita do material de terreno do projeto Unreal (ruas, calcadas, faixas, grama),
// misturada com a foto do drone. Saida: saida/chao.png (620 m) e saida/chao_perto.png (156 m em volta da torre).
import sharp from 'sharp';
const UE = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/TourmalineUE/SourceArt/';
sharp.cache(false);
const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
const srgb = (v) => { v = v < 0 ? 0 : v > 1 ? 1 : v; return (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255; };
const mix = (a, b, t) => a + (b - a) * t, sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), ss = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ladrilho = async (nome, lado) => { const r = await sharp(UE + nome).removeAlpha().resize(lado, lado, { fit: 'fill' }).raw().toBuffer(); return { r, l: lado }; };
async function pintar(meio, N, saida, foto) {
  const px = 2 * meio / N, lados = (m) => Math.max(8, Math.round(m / px));
  const recorte = async (arq, metade, cx = 0, cz = 0, alt = metade) => {      // recorta a area pintada de um mapa que cobre (cx,cz) +- metade
    const m = await sharp(arq).metadata(), e = m.width / (2 * metade), ez = m.height / (2 * alt);
    const l = Math.round((-meio - cx + metade) * e), t = Math.round((-meio - cz + alt) * ez), w = Math.round(2 * meio * e), h = Math.round(2 * meio * ez);
    return sharp(arq).ensureAlpha().extract({ left: Math.max(0, l), top: Math.max(0, t), width: Math.min(w, m.width), height: Math.min(h, m.height) }).resize(N, N, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer();
  };
  const [M, T, B, F, O] = [await recorte(UE + 'Solo/Quadras.png', 310), await recorte(UE + 'Solo/TintaVia.png', 310), await recorte(UE + 'Superficies/Bosque.png', 310.5), await recorte(UE + 'Solo/Faixa.png', 3800, -800, -800, 2600), await recorte(foto, 310)];
  const G = await ladrilho('Solo/Grama_D.jpg', lados(3.2)), D = await ladrilho('Solo/Terra_D.jpg', lados(4.6)), C = await ladrilho('Solo/Calcada_D.jpg', lados(2.55)), W = await ladrilho('Solo/Concreto_D.jpg', lados(10.37)), V = await ladrilho('Superficies/Herbaceas_D.png', lados(2.93));
  const Rw = lados(3.14), Rh = lados(1.89), Rr = await sharp(UE + 'Solo/Basalto_D.png').removeAlpha().resize(Rw, Rh, { fit: 'fill' }).raw().toBuffer();
  const am = (t, x, y, m, a) => { const c = Math.cos(a), s = Math.sin(a), u = (x * c + y * s) / m, v = (y * c - x * s) / m; return (((v - Math.floor(v)) * t.l | 0) * t.l + ((u - Math.floor(u)) * t.l | 0)) * 3; };
  const out = Buffer.alloc(N * N * 4), cor = [0, 0, 0];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -meio + (i + .5) * px, y = -meio + (j + .5) * px, k = (j * N + i) * 4;
    const g = am(G, x, y, 3.2, 0), d = am(D, x, y, 4.6, .83), c = am(C, x, y, 2.55, .5409), w = am(W, x, y, 10.37, 0), v = am(V, x, y, 2.93, .37);
    const ru = (x * .8571673 + y * .5150381) / 3.14, rv = (y * .8571673 - x * .5150381) / 1.89, r = (((rv - Math.floor(rv)) * Rh | 0) * Rw + ((ru - Math.floor(ru)) * Rw | 0)) * 3;
    const road = sat((M[k] + M[k + 2]) / 255), calc = M[k + 1] / 255, borda = T[k + 2] / 255, ambar = T[k] / 255, branca = T[k + 1] / 255, mata = ss(.012, .29, B[k] / 255), wear = lin[W.r[w + 1]];
    const patch = Math.sin(x * .29 + y * .12) * Math.sin(y * .24) + .38 * Math.sin(x * 1.27 + y * .3), dirt = sat(F[k] / 255 * .52 + .09 * patch), vr = sat(.3 + patch * .17 + (wear - .24) * 1.6) * .75;
    const stain = Math.max(-.36, Math.min(.3, (wear - .23) * 1.42)), capa = sat(ambar + branca), chip = sat(.72 + (lin[Rr[r + 1]] - .135) * 2.38 + (wear - .22) * .52), rim = ss(.17, .62, borda);
    for (let q = 0; q < 3; q++) {
      const cal = lin[C.r[c + q]], foto1 = lin[O[k + q]];
      let e = lin[G.r[g + q]] * [.53, .94, .69][q] * (.87 + patch * .105);
      e = mix(e, lin[V.r[v + q]] * [.4, .62, .45][q], vr); e = mix(e, lin[D.r[d + q]] * .91, dirt); e = mix(e, lin[V.r[v + q]] * [.17, .27, .15][q], mata * .6);
      e = mix(e, foto1 * (.8 + .9 * lin[G.r[g + 1]]), O[k + 3] / 255 * .62);          // cor real do drone
      e = mix(e, mix(cal * .89, foto1, .3), calc);
      let s = lin[Rr[r + q]] * (1 - .35 * borda); s = mix(s, mix(cal * .63, s, .39), rim * .64); e = mix(e, s, road);
      e = mix(e, mix([.88, .484, .044][q], [.85, .83, .74][q], branca / Math.max(.001, capa)), capa * chip);
      cor[q] = e * (1 + stain * road); out[k + q] = srgb(cor[q]);
    }
    out[k + 3] = 255 * sat((309 - Math.max(Math.abs(x), Math.abs(y))) / 26);
  }
  await sharp(out, { raw: { width: N, height: N, channels: 4 } }).png({ compressionLevel: 3 }).toFile(saida); console.log(saida);
}
const foto = 'fonte/entorno/chao3d_foto_v3_4k.webp';
await pintar(310, 4096, 'saida/chao.png', foto); await pintar(78, 4096, 'saida/chao_perto.png', foto);
