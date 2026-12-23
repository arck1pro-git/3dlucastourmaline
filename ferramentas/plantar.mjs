// saida/plantas.json + modelos de planta do Unreal -> public/modelos/plantas.glb, plantas.bin e public/vegetacao/copaNN.webp
// Muito detalhe perto da torre; longe ficam so as copas.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { mergeDocuments, unpartition, dedup, prune, weld, meshopt, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
const UE = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/TourmalineUE/SourceArt/', COTA = 19.8, TX = 7.1, TZ = -0.2;
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); fs.mkdirSync('public/vegetacao', { recursive: true });
const { arvores, moitas } = JSON.parse(fs.readFileSync('saida/plantas.json'));
let semente = 9; const sorte = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647; };
const dist = (x, z) => Math.hypot(x - TX, z - TZ), noLote = (x, z, f) => { const u = .857167 * x + .515038 * z, v = -.515038 * x + .857167 * z; return u > -12.55 - f && u < 24.3 + f && v > -22 - f && v < 14.29 + f; };

// o chao da pagina perdeu os picos falsos do levantamento: as plantas descem junto
const baixou = fs.readFileSync('saida/chao_baixou.bin'), desce = (x, z) => { const i = Math.round(x + 310), j = Math.round(310 - z); return i < 0 || j < 0 || i > 620 || j > 620 ? 0 : baixou.readFloatLE((j * 621 + i) * 4); };
for (const t of arvores) t[2] -= desce(t[1], t[3]);
for (const t of moitas) t[2] -= desce(t[1], t[3]);
// nada nasce em cima dos carros nem nas vagas e patios vistos na foto do drone
const E200 = JSON.parse(fs.readFileSync('dados/entorno200.json')), E1K = JSON.parse(fs.readFileSync('dados/entorno1km.json')); E200.carros.push(...E1K.carros); for (const p of E1K.vagas) E200.zonas.push({ p }); for (const q of [...E1K.predios, ...E1K.galpoes]) E200.zonas.push({ p: q[1] });
// arvore so onde a foto mostra copa, e nunca no asfalto
const FL = await sharp('C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/maquete-tourmaline/dist/modelos/entorno/drone_largo_v3_3k.webp').ensureAlpha().resize(1950, 1950).blur(1.1).raw().toBuffer(), RV = await sharp('public/drone/ruas.webp').removeAlpha().raw().toBuffer();
const semCopa = (x, z) => { const a = Math.floor((x + 1024) * 2), b = Math.floor((z + 1024) * 2); if (a >= 0 && b >= 0 && a < 4096 && b < 4096 && RV[(b * 4096 + a) * 3] > 134) return true; const i = Math.floor(x + 1060), j = Math.floor(z + 1305); if (i < 1 || j < 1 || i > 1948 || j > 1948) return false; const o = (j * 1950 + i) * 4; if (FL[o + 3] < 240) return false; let v = 0; for (const [p, q] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = o + (q * 1950 + p) * 4, [R, G, B] = [FL[k], FL[k + 1], FL[k + 2]]; if (G > R * 1.0 && G > B * 1.1) v++; } return v < 3; };
const dentro = (p, x, y) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const naVaga = (x, z, f) => E200.carros.some((c) => { const t = c.ang * Math.PI / 180, a = x - c.x, b = -z - c.y; return Math.abs(a * Math.cos(t) + b * Math.sin(t)) < c.c / 2 + f && Math.abs(b * Math.cos(t) - a * Math.sin(t)) < c.w / 2 + f; }) || E200.zonas.some((q) => dentro(q.p, x, -z));
// planta baixa so onde a foto e verde: terra batida, areia, laje e calcamento ficam limpos
const foto = await sharp('C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/maquete-tourmaline/dist/modelos/entorno/chao3d_foto_v3_8k.webp').resize(1240, 1240).blur(1.2).removeAlpha().raw().toBuffer();
const verde = (x, z) => { const i = Math.round((x + 310) * 2), j = Math.round((z + 310) * 2); if (i < 0 || j < 0 || i > 1239 || j > 1239) return true; const o = (j * 1240 + i) * 3, [r, g, b] = [foto[o], foto[o + 1], foto[o + 2]]; return g > r * 1.01 && g > b * 1.12 && r + g + b < 480; };
const LISTA = ['Moita', 'Aroeirinha', 'Taquara', 'Samambaias', 'Junco', 'Jardineira', 'Touceira', 'Jeriva', 'Sombra', 'CopaLarga', 'JerivaLonge'];
const grupos = LISTA.map(() => []);
for (const [n, x, y, z, s, g, sy] of moitas) {
  const r = dist(x, z), arv = /Jeriva|Sombra|Copa/.test(n); if (noLote(x, z, arv ? 1.5 : 0) || naVaga(x, z, arv ? 1.2 : .5) || (arv && dist(x, z) > 60 && semCopa(x, z))) continue;
  if (arv) { if (r > 420) continue; if (n !== 'Jeriva' && r > 150) { arvores.push([n === 'Sombra' ? 40 : 42, x, y, z, 6.2 * s, 6.5 * sy, g, .62, .75, .5]); continue; } grupos[n === 'Jeriva' && r > 110 ? 10 : LISTA.indexOf(n)].push([x, y - COTA, z, s, sy, g]); continue; }
  if (r > 16 && (n === 'Jardineira' || !verde(x, z))) continue;                       // jardineira e so a do predio
  if (sorte() < (r < 65 ? 1 : r < 125 ? .4 : r < 230 ? .05 : 0)) grupos[LISTA.indexOf(n)].push([x, y - COTA, z, s, sy, g]);
}
const copas = { 40: [], 41: [], 42: [] };
for (const [e, x, y, z, L, h, g, r, v, b] of arvores) { const d = dist(x, z); if (noLote(x, z, L * .3) || naVaga(x, z, Math.min(L * .25, 1.6)) || semCopa(x, z)) continue; copas[e].push([x, y - COTA, z, L, h, g, r, v, b, d]); }
// binario: cabecalho JSON + por instancia Int16 x*25, y*100, z*25, largura*100, altura*100, giro*5000 + RGB
const cab = { plantas: [], copas: [] }, partes = [];
const por = (l, cor) => { const b = Buffer.alloc(l.length * 16); l.forEach((t, i) => { const o = i * 16; [t[0] * 25, t[1] * 100, t[2] * 25, t[3] * 100, t[4] * 100, Math.atan2(Math.sin(t[5]), Math.cos(t[5])) * 5000].forEach((q, k) => b.writeInt16LE(Math.round(q), o + k * 2)); (cor ? t.slice(6, 9) : [1, 1, 1]).forEach((q, k) => { b[o + 12 + k] = Math.min(255, q * 255); }); }); partes.push(b); };
LISTA.forEach((n, i) => { cab.plantas.push([n, grupos[i].length]); por(grupos[i]); });
for (const e of [40, 41, 42]) { copas[e].sort((a, b) => a[9] - b[9]); cab.copas.push([e, copas[e].length, copas[e].filter((t) => t[9] < 330).length]); por(copas[e], true); }   // perto primeiro: so estas fazem sombra
let h = Buffer.from(JSON.stringify(cab)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const t = Buffer.alloc(4); t.writeUInt32LE(h.length);
fs.writeFileSync('public/modelos/plantas.bin', Buffer.concat([t, h, ...partes])); console.log(JSON.stringify(cab));

// a cor das folhas e espalhada para dentro das partes transparentes, senao o preto escondido ali escurece a borda de cada folha
async function sangrar(arq) {
  const { data: d, info: { width: w, height: h } } = await sharp(arq).ensureAlpha().resize(1024, 1024, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const cheio = Buffer.alloc(w * h * 4); for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 140) { d.copy(cheio, i, i, i + 3); cheio[i + 3] = 255; }
  const out = Buffer.from(d); let falta = new Uint8Array(w * h).fill(1);
  for (const s of [1.5, 5, 18, 70]) {
    const b = await sharp(cheio, { raw: { width: w, height: h, channels: 4 } }).blur(s).raw().toBuffer();       // sharp ja borra com alfa pre-multiplicado
    for (let i = 0, k = 0; i < d.length; i += 4, k++) if (falta[k] && (d[i + 3] > 140 || b[i + 3] > 6)) { if (d[i + 3] <= 140) b.copy(out, i, i, i + 3); falta[k] = 0; }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } });
}
for (const e of [40, 41, 42]) await (await sangrar(`${UE}Superficies/Copa${e}_D.png`)).webp({ quality: 80, alphaQuality: 90, exact: true }).toFile(`public/vegetacao/copa${e}.webp`);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), doc = new Document(); let tri = {};
for (const n of LISTA) {
  const d = await io.read(`${UE}Mata/${n.replace('Longe', '')}.gltf`); if (n.endsWith('Longe')) await d.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: .3, error: .05 }));
  d.getRoot().listNodes().forEach((x) => x.setName(n)); d.getRoot().listMeshes().forEach((x) => { x.setName(n); tri[n] = x.listPrimitives().reduce((a, p) => a + (p.getIndices()?.getCount() || p.getAttribute('POSITION').getCount()) / 3, 0); });
  mergeDocuments(doc, d);
}
const cena = doc.getRoot().listScenes()[0]; for (const s of doc.getRoot().listScenes().slice(1)) { s.listChildren().forEach((c) => cena.addChild(c)); s.dispose(); }
const tinta = { Ramo: [.86, 1.07, .78], Composta: [.83, .98, .79], Lanceolada: [.65, .93, .74] }, tx = {};
for (const n of Object.keys(tinta)) tx[n] = doc.createTexture(n).setMimeType('image/webp').setImage(new Uint8Array(await sharp(`${UE}Superficies/${n}_D.png`).resize(512, 512, { fit: 'fill' }).webp({ quality: 82 }).toBuffer()));
doc.createExtension(EXTTextureWebP).setRequired(true);
for (const m of doc.getRoot().listMaterials()) { const n = m.getName().replace('M_Plantio_', ''); m.setName('planta_' + n).setRoughnessFactor(.85).setMetallicFactor(0).setDoubleSided(true); if (tx[n]) m.setBaseColorTexture(tx[n]).setBaseColorFactor([...tinta[n].map((v) => Math.min(1, v)), 1]).setAlphaMode('MASK').setAlphaCutoff(.4); }
await doc.transform(unpartition(), dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeTexcoord: 14 })); await io.write('public/modelos/plantas.glb', doc);
console.log(tri, (fs.statSync('public/modelos/plantas.glb').size / 1e6).toFixed(2), 'MB', (fs.statSync('public/modelos/plantas.bin').size / 1e6).toFixed(2), 'MB');
