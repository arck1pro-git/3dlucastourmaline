// Versoes leves da malha para ver de longe (public/modelos/*.lod). So guarda listas de triangulos: os vertices sao os mesmos do .glb,
// entao o modelo completo continua intacto e vale de perto. Cada nivel tem um erro maximo em metros; src/leve.js so troca quando ele fica menor que um pixel.
// Rode depois de ferramentas/otimizar.mjs ou carros.mjs:  node ferramentas/leve.mjs [bairro|bairro_longe|torre|carros|plantas]
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as S, MeshoptDecoder as D, MeshoptEncoder as En } from 'meshoptimizer-novo';
await Promise.all([S.ready, D.ready, En.ready]);
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, TA = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const CFG = { bairro: [0.06, 0.12, 0.3, 0.7], bairro_longe: [0.3, 0.7, 1.6], torre: [0.03, 0.08, 0.2], carros: [0.004, 0.008, 0.016, 0.035, 0.08], plantas: [0.02, 0.05, 0.12] };
// quarteiroes e terreno sao divididos em pedacos (lado em metros), para so o que esta mesmo perto ficar no detalhe maximo
const LADO = { vila: 64, casa_vidro: 64, chao: 110, chao_perto: 110, regiao_perto: 240, regiao_longe: 900 };
const FORA = /vidro_guarda|flha|GRAMA|agua/;                                       // finos ou recortados: ficam sempre completos
// casas inteiras ficam no mesmo pedaco (partes que se tocam); terreno e cortado em quadrados e a borda fica travada, entao nao abre fresta
function dividir(ix, pos, n, lado, chao) {
  const pai = Uint32Array.from({ length: n }, (_, i) => i), raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, grupos = new Map();
  if (!chao) { const vis = new Map(); for (let i = 0; i < n; i++) { const k = pos[i * 3] + ',' + pos[i * 3 + 1] + ',' + pos[i * 3 + 2]; if (vis.has(k)) pai[raiz(i)] = raiz(vis.get(k)); else vis.set(k, i); } for (let t = 0; t < ix.length; t += 3) { pai[raiz(ix[t])] = raiz(ix[t + 1]); pai[raiz(ix[t])] = raiz(ix[t + 2]); } }
  for (let t = 0; t < ix.length; t += 3) {
    const c = (k) => (chao ? (pos[ix[t] * 3 + k] + pos[ix[t + 1] * 3 + k] + pos[ix[t + 2] * 3 + k]) / 3 : pos[raiz(ix[t]) * 3 + k]), k = Math.floor(c(0) / lado) + ',' + Math.floor(c(2) / lado);
    let g = grupos.get(k); if (!g) grupos.set(k, g = []); g.push(ix[t], ix[t + 1], ix[t + 2]);
  }
  return [...grupos.values()].map((g) => Uint32Array.from(g));
}
for (const arq of process.argv[2] ? [process.argv[2]] : Object.keys(CFG).filter((k) => CFG[k].length)) {
  const b = fs.readFileSync(`public/modelos/${arq}.glb`), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l)), bin = b.subarray(28 + l), mem = {};
  const vista = (i) => { if (mem[i]) return mem[i]; const v = j.bufferViews[i], e = v.extensions?.EXT_meshopt_compression; if (!e) return mem[i] = new Uint8Array(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
    const o = new Uint8Array(e.count * e.byteStride); D.decodeGltfBuffer(o, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter); return mem[i] = o; };
  const ler = (i) => { const a = j.accessors[i], v = vista(a.bufferView), n = N[a.type], T = TA[a.componentType], w = T.BYTES_PER_ELEMENT, s = (j.bufferViews[a.bufferView].byteStride || n * w) / w, f = (a.byteOffset || 0) / w, t = new T(v.buffer, 0, Math.floor(v.byteLength / w)), o = new Float32Array(a.count * n), d = a.normalized ? NM[a.componentType] : 1;
    for (let k = 0; k < a.count; k++) for (let q = 0; q < n; q++) o[k * n + q] = t[f + k * s + q] / d; return o; };
  const itens = [], partes = []; let tam = 0; const soma = {};
  for (const no of j.nodes) if (no.mesh != null) for (const p of j.meshes[no.mesh].primitives) {
    const mat = j.materials[p.material].name, A = p.attributes; if (FORA.test(mat)) continue;
    const pos = ler(A.POSITION), s = no.scale || [1, 1, 1], n = pos.length / 3, ix = Uint32Array.from(ler(p.indices)); for (let i = 0; i < pos.length; i++) pos[i] *= s[i % 3];
    if (ix.length < 300) continue;
    // atributos que a simplificacao precisa respeitar: normal, cor, tipo de acabamento
    const at = [], pesos = []; const por = (k, c, w) => { if (A[k] == null) return; const v = ler(A[k]), d = v.length / n; at.push([v, d, c]); pesos.push(...Array(c).fill(w)); };
    por('NORMAL', 3, arq === 'torre' ? 0.1 : 0.15); por('COLOR_0', 3, 0.4); if (/^(vila|lataria)/.test(mat)) por('TEXCOORD_0', 2, 0.9);
    const C = pesos.length, junto = new Float32Array(n * C); at.reduce((o, [v, d, c]) => { for (let i = 0; i < n; i++) for (let q = 0; q < c; q++) junto[i * C + o + q] = v[i * d + q]; return o + c; }, 0);
    const chao = /^chao|^regiao/.test(mat), ops = ['ErrorAbsolute', ...(chao ? ['LockBorder'] : ['Prune', 'Permissive'])], lado = arq === 'bairro' && LADO[mat];
    const guardar = (r) => { const c = r.length ? En.encodeIndexBuffer(new Uint8Array(r.buffer, r.byteOffset, r.byteLength), r.length, 4) : new Uint8Array(), v = [r.length, tam, c.length]; partes.push(c); tam += c.length; return v; };
    const pedacos = lado ? dividir(ix, pos, n, lado, chao) : [ix];
    for (const t of pedacos) {
      const niveis = lado ? [[0, ...guardar(t)]] : []; let antes = t.length, caixa;
      if (lado) { const a = [1e9, 1e9, 1e9], z = [-1e9, -1e9, -1e9]; for (const i of t) for (let k = 0; k < 3; k++) { const p = pos[i * 3 + k] / s[k]; a[k] = Math.min(a[k], p); z[k] = Math.max(z[k], p); } caixa = [...a, ...z].map((x) => +x.toFixed(5)); }
      for (const e of CFG[arq]) {
        const op = t.length < ix.length ? [...ops, 'Sparse'] : ops;
        const [r] = C ? S.simplifyWithAttributes(t, pos, 3, junto, C, pesos, null, 0, e, op) : S.simplify(t, pos, 3, 0, e, op);
        (soma[e] ??= [0])[0] += r.length / 3; if (r.length > antes * 0.85) continue; antes = r.length; niveis.push([e, ...guardar(r)]);
      }
      if (niveis.length) itens.push([no.name, ix.length, niveis, caixa]);
    }
  }
  const cab = Buffer.from(JSON.stringify(itens)), h = Buffer.alloc(4); h.writeUInt32LE(cab.length); fs.writeFileSync(`public/modelos/${arq}.lod`, gzipSync(Buffer.concat([h, cab, ...partes]), { level: 9 }));
  console.log(arq, itens.length, 'malhas', (fs.statSync(`public/modelos/${arq}.lod`).size / 1e6).toFixed(2), 'MB', Object.entries(soma).map(([e, v]) => `${e}m:${v[0]}`).join(' '));
}
