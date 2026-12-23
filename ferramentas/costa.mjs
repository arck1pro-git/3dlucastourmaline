// Mapa da costa para o mar (src/mar.js): distancia de cada ponto da agua ate a areia, medida na propria malha do terreno.
// saida/bairro.glb -> public/drone/costa.webp   R = distancia no entorno (2900 m), G = distancia na regiao (18 km), B = quanto o lugar e mar aberto (rio e canal ficam perto de zero)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const N = 1024, COTA = -19.38, doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('saida/bairro.glb');
function alturas(x0, z0, lado, nomes) {
  const h = new Float32Array(N * N).fill(-1e3), e = N / lado;
  for (const no of doc.getRoot().listNodes()) {
    if (!no.getMesh() || !nomes.some((n) => no.getName().startsWith(n))) continue; const M = no.getWorldMatrix();
    for (const p of no.getMesh().listPrimitives()) {
      const a = p.getAttribute('POSITION').getArray(), ix = p.getIndices().getArray(), v = [[], [], []];
      for (let i = 0; i < ix.length; i += 3) {
        for (let k = 0; k < 3; k++) { const q = ix[i + k] * 3, X = a[q], Y = a[q + 1], Z = a[q + 2]; v[k] = [(M[0] * X + M[4] * Y + M[8] * Z + M[12] - x0) * e, M[1] * X + M[5] * Y + M[9] * Z + M[13], (M[2] * X + M[6] * Y + M[10] * Z + M[14] - z0) * e]; }
        const [A, B, C] = v, d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]); if (Math.abs(d) < 1e-9) continue;
        const lx = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), hx = Math.min(N - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), lz = Math.max(0, Math.floor(Math.min(A[2], B[2], C[2]))), hz = Math.min(N - 1, Math.ceil(Math.max(A[2], B[2], C[2])));
        for (let z = lz; z <= hz; z++) for (let x = lx; x <= hx; x++) {
          const px = x + 0.5 - A[0], pz = z + 0.5 - A[2], s = (px * (C[2] - A[2]) - (C[0] - A[0]) * pz) / d, t = ((B[0] - A[0]) * pz - px * (B[2] - A[2])) / d;
          if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) continue; const y = A[1] + s * (B[1] - A[1]) + t * (C[1] - A[1]), o = z * N + x; if (y > h[o]) h[o] = y;
        }
      }
    }
  }
  return h;
}
// distancia euclidiana exata (Felzenszwalb) ate a terra
function distancia(terra, m) {
  const g = Float64Array.from(terra, (t) => (t ? 0 : 1e12)), f = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (const [passo, salto] of [[1, N], [N, 1]]) for (let l = 0; l < N; l++) {
    for (let q = 0; q < N; q++) f[q] = g[l * salto + q * passo];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < N; q++) { let s; while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--; k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
    k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; g[l * salto + q * passo] = (q - v[k]) ** 2 + f[v[k]]; }
  }
  return g.map((x) => Math.sqrt(x) * m);
}
// tira ilhotas de ruido do levantamento: so vale como terra a mancha com mais de "min" pontos
function limpar(t, min) {
  const visto = new Uint8Array(N * N); let fora = 0;
  for (let i = 0; i < N * N; i++) { if (!t[i] || visto[i]) continue; const p = [i]; visto[i] = 1; for (let k = 0; k < p.length; k++) { const c = p[k], x = c % N; for (const o of [x ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (o >= 0 && o < N * N && t[o] && !visto[o]) { visto[o] = 1; p.push(o); } } if (p.length < min) { fora++; for (const c of p) t[c] = 0; } }
  return fora;
}
const perto = alturas(-1450, -1450, 2900, ['regiao_perto', 'regiao_longe', 'chao']), tp = Uint8Array.from(perto, (y) => +(y > COTA)); console.log('ilhotas', limpar(tp, 60));
const largo = alturas(-11000, -8000, 18000, ['regiao_perto', 'regiao_longe', 'chao']), tl = Uint8Array.from(largo, (y) => +(y > COTA)), dp = distancia(tp, 2900 / N), dl = distancia(tl, 18000 / N);
// fracao de agua em 260 m em volta, para separar a praia do rio
const S = new Float64Array((N + 1) * (N + 1)); for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) S[(z + 1) * (N + 1) + x + 1] = 1 - tp[z * N + x] + S[z * (N + 1) + x + 1] + S[(z + 1) * (N + 1) + x] - S[z * (N + 1) + x];
const R = 92, out = Buffer.alloc(N * N * 3);
for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
  const i = z * N + x, a = Math.max(0, x - R), b = Math.min(N, x + R), c = Math.max(0, z - R), d = Math.min(N, z + R), ag = (S[d * (N + 1) + b] - S[c * (N + 1) + b] - S[d * (N + 1) + a] + S[c * (N + 1) + a]) / ((b - a) * (d - c));
  out[i * 3] = Math.min(255, Math.sqrt(dp[i] / 600) * 255); out[i * 3 + 1] = Math.min(255, Math.sqrt(dl[i] / 5000) * 255); out[i * 3 + 2] = Math.max(0, Math.min(255, (ag - 0.2) / 0.2 * 255));
}
await sharp(out, { raw: { width: N, height: N, channels: 3 } }).blur(0.8).webp({ lossless: true }).toFile('public/drone/costa.webp'); console.log('[costa] agua no entorno', (100 * (1 - tp.reduce((a, b) => a + b) / N / N)).toFixed(1), '%');
