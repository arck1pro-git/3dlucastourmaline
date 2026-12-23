// Frota vista na foto do drone: dados/entorno200.json + modelos CC0 do projeto (Mint) -> public/modelos/carros.glb e carros.json
// Os modelos sao os mesmos do projeto no Unreal, simplificados para a web. Onibus, caminhao, betoneira e lancha sao desenhados aqui.
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { mergeDocuments, prune, dedup, weld, simplify, flatten, join, reorder, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
const D = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/TourmalineUE/SourceArt/Automoveis/';
const M = { anos80: '1980s-boxy-hatchback', anos90: '1990s-compact-hatchback', suv_preto: 'black-crossover-suv', seda_preto: 'black-sedan-car', hatch_azul: 'blue-hatchback-car', suv_cinza: 'gray-crossover-suv', seda_prata: 'silver-sedan-car', cross_branco: 'white-crossover-suv', suv_branco: 'white-suv' };
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const out = new Document(); out.createExtension(EXTTextureWebP).setRequired(true); const buf = out.createBuffer(), cena = out.createScene();
function por(nome, pos, nor, uv, cor, idx, mat) {
  const p = out.createPrimitive().setMaterial(mat).setIndices(out.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf)).setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf)).setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(nor).setBuffer(buf));
  if (uv) p.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf)); if (cor) p.setAttribute('COLOR_0', out.createAccessor().setType('VEC3').setArray(cor).setBuffer(buf));
  cena.addChild(out.createNode(nome).setMesh(out.createMesh(nome).addPrimitive(p)));
}
for (const [nome, arq, razao, erro] of Object.entries(M).flatMap(([n, a]) => [[n, a, 0.17, 0.012], [n + '_l', a, 0.028, 0.06]])) {
  const d = await io.read(D + arq + '.glb'); await d.transform(flatten(), join(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: razao, error: erro }));
  const no = d.getRoot().listNodes().find((n) => n.getMesh()), W = no.getWorldMatrix(), p = no.getMesh().listPrimitives()[0], a = p.getAttribute('POSITION').getArray(), n = p.getAttribute('NORMAL').getArray();
  const pos = new Float32Array(a.length), nor = new Float32Array(a.length); let b = [1e9, 1e9, 1e9], t = [-1e9, -1e9, -1e9];
  for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { pos[i + k] = W[k] * a[i] + W[4 + k] * a[i + 1] + W[8 + k] * a[i + 2] + W[12 + k]; nor[i + k] = W[k] * n[i] + W[4 + k] * n[i + 1] + W[8 + k] * n[i + 2]; b[k] = Math.min(b[k], pos[i + k]); t[k] = Math.max(t[k], pos[i + k]); }
  const e = 1 / (t[2] - b[2]);                                                               // comprimento 1 no eixo z, rodas em y = 0; a escala vem da vaga
  for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - (b[0] + t[0]) / 2) * e; pos[i + 1] = (pos[i + 1] - b[1]) * e; pos[i + 2] = (pos[i + 2] - (b[2] + t[2]) / 2) * e; const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  const tx = d.getRoot().listMaterials()[0].getBaseColorTexture(), img = await sharp(tx.getImage()).resize(...(razao < 0.1 ? [256, 256] : [1024, 1024])).webp({ quality: 82 }).toBuffer();
  const mat = out.createMaterial('lataria_' + nome).setRoughnessFactor(0.32).setMetallicFactor(0.15).setBaseColorTexture(out.createTexture(nome).setImage(img).setMimeType('image/webp'));
  por(nome, pos, nor, p.getAttribute('TEXCOORD_0').getArray(), null, p.getIndices().getArray(), mat); console.log(nome, p.getIndices().getCount() / 3, 'tri', (t[0] - b[0]) * e, (t[1] - b[1]) * e);
}
// ---------- veiculos grandes, em metros: z = frente
const liso = out.createMaterial('pintura').setDoubleSided(true).setRoughnessFactor(0.4).setMetallicFactor(0.1);
function peca() {
  const P = [], N = [], C = [], lin = (h) => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2);
  const tri = (a, b, c, cor) => { const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; for (const p of [a, b, c]) { P.push(...p); N.push(...n.map((x) => x / l)); C.push(...cor); } };
  // prisma: secoes [z, y0, y1, meia largura embaixo, meia largura em cima]
  const casco = (S, h) => { const c = lin(h), A = S.map(([z, y0, y1, w0, w1]) => [[-w0, y0, z], [w0, y0, z], [w1, y1, z], [-w1, y1, z]]); for (let i = 0; i + 1 < A.length; i++) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; tri(A[i][j], A[i][k], A[i + 1][k], c); tri(A[i][j], A[i + 1][k], A[i + 1][j], c); } for (const [q, inv] of [[A[0], 1], [A.at(-1), 0]]) for (const t of [[0, 1, 2], [0, 2, 3]]) tri(...(inv ? t.toReversed() : t).map((i) => q[i]), c); };
  const caixa = (w, y0, y1, z0, z1, h, w1 = w) => casco([[z0, y0, y1, w / 2, w1 / 2], [z1, y0, y1, w / 2, w1 / 2]], h);
  const roda = (x, z, r, l = 0.28) => { const c = lin(0x17181a), k = lin(0x9a9da0), n = 14; for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map((q) => (q / n) * 2 * Math.PI), p = (t, s, q = r) => [x + s * l / 2, r + q * Math.sin(t), z + q * Math.cos(t)]; tri(p(a, -1), p(b, 1), p(a, 1), c); tri(p(a, -1), p(b, -1), p(b, 1), c); for (const s of [-1, 1]) { const f = [[x + s * l / 2, r, z], p(a, s), p(b, s)], g = [[x + s * (l / 2 + 0.01), r, z], p(a, s, r * 0.55), p(b, s, r * 0.55)].map((q, i) => (i ? [x + s * (l / 2 + 0.01), q[1], q[2]] : q)); if (s > 0) { f.reverse(); g.reverse(); } tri(...f, c); tri(...g, k); } } };
  const fim = (nome) => por(nome, new Float32Array(P), new Float32Array(N), null, new Float32Array(C), new Uint32Array(P.length / 3).map((_, i) => i), liso);
  return { casco, caixa, roda, fim };
}
const VID = 0x1b2329;
function cabine(q, z0, z1, h, cor) { q.casco([[z0, 0.55, h, 1.12, 1.05], [z1 - 0.35, 0.55, h, 1.12, 1.05], [z1, 0.55, h * 0.62, 1.12, 1.1]], cor); q.casco([[z1 - 0.3, h * 0.62, h - 0.12, 1.0, 0.94], [z1 - 0.02, h * 0.6, h * 0.64, 1.0, 0.98]], VID); q.caixa(2.27, h * 0.6, h - 0.35, z0 + 0.35, z1 - 0.55, VID, 2.2); q.caixa(2.2, 0.42, 0.72, z1 - 0.1, z1 + 0.08, 0x2a2c2e); for (const s of [-1, 1]) q.casco([[z1 - 0.02, 0.78, 0.98, 0.18, 0.18], [z1 + 0.04, 0.78, 0.98, 0.18, 0.18]].map((a) => a), 0xe8eaec); }
{ const q = peca(); cabine(q, 2.3, 4.05, 2.55, 0x2f62a8); q.caixa(0.9, 0.6, 0.85, -4.0, 2.4, 0x2a2c2e); q.casco([[-4.05, 0.95, 2.1, 0.7, 0.7], [-3.8, 0.85, 2.4, 1.05, 0.95], [1.85, 0.85, 2.4, 1.05, 0.95], [2.1, 0.95, 2.1, 0.7, 0.7]], 0xb4b7b8); for (const s of [-1, 1]) { q.roda(s * 0.98, 3.1, 0.48); q.roda(s * 0.95, -2.1, 0.48, 0.45); q.roda(s * 0.95, -3.1, 0.48, 0.45); } q.fim('caminhao'); }
{ const q = peca(); cabine(q, 2.95, 4.7, 2.7, 0xf0f1f1); q.caixa(0.95, 0.7, 0.98, -4.6, 3, 0xb0381f); const b = (z, y, r) => [z, y - r, y + r, r * 0.55, r * 0.55];                                                         // balao de concreto, em oito lados: dois prismas cruzados
  q.casco([b(-3.9, 2.65, 0.55), b(-2.4, 2.45, 1.12), b(0.6, 2.2, 1.18), b(2.4, 2.0, 0.6)], 0xe6e7e6); q.casco([[-3.9, 2.35, 2.95, 0.55, 0.55], [-2.4, 1.85, 3.05, 1.12, 1.12], [0.6, 1.6, 2.8, 1.18, 1.18], [2.4, 1.7, 2.3, 0.6, 0.6]], 0xdcdddc); q.casco([[-4.7, 2.2, 3.4, 0.35, 0.6], [-3.8, 2.2, 3.3, 0.35, 0.5]], 0xb0381f); for (const s of [-1, 1]) { q.roda(s * 1.0, 3.75, 0.5); for (const z of [1.6, -2.2, -3.4]) q.roda(s * 0.97, z, 0.5, 0.45); } q.fim('betoneira'); }
{ const q = peca(); q.casco([[-4.65, 0.45, 2.95, 1.22, 1.14], [4.45, 0.45, 2.95, 1.22, 1.14], [4.68, 0.5, 2.3, 1.18, 1.12]], 0xf1f1ee); q.caixa(2.46, 1.55, 2.4, -4.3, 3.9, VID, 2.38); q.casco([[4.4, 1.35, 2.75, 1.1, 1.02], [4.72, 1.35, 2.2, 1.1, 1.05]], VID); q.caixa(2.47, 0.95, 1.12, -4.62, 4.4, 0x2f5f9e, 2.46); q.caixa(1.5, 2.95, 3.15, -1.6, 0.8, 0xd9dad8); for (const s of [-1, 1]) for (const z of [3.0, -2.7]) q.roda(s * 1.08, z, 0.46); q.fim('onibus'); }
{ const q = peca(); q.casco([[-4.1, 0.75, 1.85, 0.8, 1.2], [0.5, 0.65, 1.9, 0.75, 1.3], [2.8, 0.8, 2.05, 0.4, 0.95], [4.2, 1.35, 2.2, 0.04, 0.08]], 0xf6f6f3); q.casco([[-3.8, 1.86, 1.9, 1.0, 1.0], [0.2, 1.9, 1.95, 1.05, 1.05]], 0xb9a283); q.casco([[-1.0, 1.9, 2.7, 0.75, 0.6], [0.7, 1.95, 2.62, 0.75, 0.55], [1.6, 2.02, 2.12, 0.6, 0.55]], VID); q.casco([[0.6, 1.98, 2.25, 0.85, 0.7], [3.2, 2.05, 2.2, 0.45, 0.3]], 0xf6f6f3); q.caixa(1.7, 1.95, 2.2, -3.7, -3.1, 0xe9e4da); q.caixa(0.45, 1.2, 2.35, -4.6, -4.1, 0x222426); q.caixa(0.18, 0.45, 0.6, -3.6, 5.0, 0x77797b); for (const s of [-1, 1]) q.roda(s * 0.95, -1.5, 0.33, 0.2); q.fim('lancha'); }
await out.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write('public/modelos/carros.glb', out);

// ---------- cada veiculo no chao do drone, com a inclinacao do terreno
const doc = await io.read('saida/bairro.glb').catch(() => null) ?? null; if (!doc) throw Error('falta saida/bairro.glb');
const L = 2, cel = new Map(), longe = new Map(), K = (a, b) => a * 100003 + b;
for (const no of doc.getRoot().listNodes()) if (no.getMesh() && /^(chao|regiao_perto)$/.test(no.getName())) for (const p of no.getMesh().listPrimitives()) {
  const a = p.getAttribute('POSITION').getArray(), ix = p.getIndices().getArray(), onde = no.getName() === 'chao' ? cel : longe;
  for (let i = 0; i < ix.length; i += 3) { const t = [0, 1, 2].map((k) => { const q = ix[i + k] * 3; return [a[q], a[q + 1], a[q + 2]]; }), xs = t.map((v) => v[0]), zs = t.map((v) => v[2]);
    for (let x = Math.floor(Math.min(...xs) / L); x <= Math.floor(Math.max(...xs) / L); x++) for (let z = Math.floor(Math.min(...zs) / L); z <= Math.floor(Math.max(...zs) / L); z++) { const k = K(x, z); onde.has(k) ? onde.get(k).push(t) : onde.set(k, [t]); } }
}
const alt = (x, z) => { let r = -99; for (const mapa of [cel, longe]) if (r < -90) for (const [A, B, C] of mapa.get(K(Math.floor(x / L), Math.floor(z / L))) || []) { const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]); if (!d) continue; const s = ((x - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (z - A[2])) / d, t = ((B[0] - A[0]) * (z - A[2]) - (x - A[0]) * (B[2] - A[2])) / d; if (s > -1e-6 && t > -1e-6 && s + t < 1.000001) r = Math.max(r, A[1] + s * (B[1] - A[1]) + t * (C[1] - A[1])); } return r; };
const cor = { branco: [['cross_branco', 'suv_branco', 'seda_prata', 'cross_branco'], 0xffffff], prata: [['seda_prata', 'seda_prata', 'cross_branco'], 0xc9ccd0], grafite: [['suv_cinza', 'suv_cinza', 'seda_prata'], 0xffffff], preto: [['seda_preto', 'suv_preto', 'seda_preto'], 0xffffff], vermelho: [['anos90', 'anos80'], 0xe0b8b0], azul: [['hatch_azul'], 0xffffff], verde: [['cross_branco'], 0xb9cf8e] }, tinta = { 'seda_prata|grafite': 0x70757b };
const le = (f) => JSON.parse(fs.readFileSync(f)).carros, lista = [...le('dados/entorno200.json'), ...le('dados/entorno1km.json'), ...le('dados/carros_rua.json')];
const cars = lista.map((c, i) => {
  const t = (c.ang * Math.PI) / 180 + (i * 7) % 2 * Math.PI, f = [Math.cos(t), -Math.sin(t)], l = [-f[1], f[0]], z0 = -c.y, em = (a, b) => alt(c.x + f[0] * a + l[0] * b, z0 + f[1] * a + l[1] * b), g = c.c / 2, w = c.w / 2;
  const m = (v) => v.sort((a, b) => a - b)[v.length >> 1], ponta = (s) => m([-1, 0, 1].map((q) => em(s * g * 0.75, q * w))), lado = (s) => m([-1, 0, 1].map((q) => em(q * g * 0.6, s * w)));
  const lim = (v, k) => Math.max(-k, Math.min(k, v)), a = lim((ponta(1) - ponta(-1)) / (g * 1.5), 0.2), b = lim((lado(1) - lado(-1)) / (2 * w), 0.09); let y = (ponta(1) + ponta(-1)) / 2;
  for (const s of [-0.8, -0.4, 0, 0.4, 0.8]) for (const q of [-0.8, 0, 0.8]) y = Math.max(y, Math.min(y + 0.25, em(s * g, q * w) - a * s * g - b * q * w - 0.12));
  const grande = ['caminhao', 'betoneira', 'onibus', 'lancha'].includes(c.tipo), [ops, tom] = cor[c.cor], mod = grande ? c.tipo : c.tipo === 'suv' && c.cor === 'branco' ? 'suv_branco' : c.tipo === 'suv' && c.cor === 'preto' ? 'suv_preto' : ops[i % ops.length];
  return [mod + (!grande && Math.hypot(c.x, c.y) > 330 ? '_l' : ''), +c.x.toFixed(2), +(y - 0.02).toFixed(3), +z0.toFixed(2), +t.toFixed(3), +a.toFixed(4), +b.toFixed(4), grande ? 1 : c.c, grande ? 0xffffff : tinta[mod + '|' + c.cor] ?? tom];
});
fs.writeFileSync('public/modelos/carros.json', JSON.stringify(cars)); console.log(cars.length, 'veiculos', (fs.statSync('public/modelos/carros.glb').size / 1e6).toFixed(2), 'MB', 'sem chao:', cars.filter((c) => c[2] < -40).length);
