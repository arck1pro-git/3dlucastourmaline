// saida/*.glb (Blender) -> public/modelos/*.glb: solda, quantiza, comprime com meshopt e passa as texturas para WebP.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';

const FONTE = 'fonte/', PANO = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/maquete-tourmaline/dist/modelos/pano/';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const texturas = (lado) => async (doc) => {
  for (const t of doc.getRoot().listTextures()) {
    const b = await sharp(Buffer.from(t.getImage())).resize(lado, lado, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    t.setImage(new Uint8Array(b)).setMimeType('image/webp');
  }
  if (doc.getRoot().listTextures().length) doc.createExtension(EXTTextureWebP).setRequired(true);
};
for (const d of ['public/modelos', 'public/vista', 'public/unidades']) fs.mkdirSync(d, { recursive: true });
for (const arq of ['torre', 'pavimento_tipo', 'pavimento_dif', 'unidades', 'bairro', 'bairro_longe']) {
  if (process.argv[2] && !arq.startsWith(process.argv[2])) continue;
  const doc = await io.read(`saida/${arq.replace('_longe', '')}.glb`), bairro = arq.startsWith('bairro');
  // o que esta a mais de 400 m do lote vai num arquivo a parte, carregado depois que a maquete ja apareceu
  if (bairro) for (const n of doc.getRoot().listNodes()) { const m = /_longe_(-?\d+)$/.exec(n.getName()); let fora = false; if (m) { const c = +m[1], y = ((c % 1000) + 1500) % 1000 - 500, x = (c - y) / 1000; fora = Math.hypot(x * 250 + 125, y * 250 + 125) > 400; } if (fora !== (arq === 'bairro_longe')) { n.getMesh()?.dispose(); n.dispose(); } }
  if (bairro) for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {            // cor, acabamento e sombra em inteiros
    const n = p.getMaterial().getName(), v = p.getAttribute('COLOR_0'), u = p.getAttribute('TEXCOORD_0'); if (/^casa/.test(n)) { p.setAttribute('NORMAL', null); p.setAttribute('TEXCOORD_0', null); } if (!v) continue;
    const c = new Uint8Array(v.getCount() * 4).fill(255), t = new Uint16Array(v.getCount() * 2), e = [];
    for (let i = 0; i < v.getCount(); i++) { v.getElement(i, e); for (let k = 0; k < 3; k++) c[i * 4 + k] = Math.round(Math.min(1, e[k]) * 255); u.getElement(i, e); t[i * 2] = Math.round(e[0] * 65535); t[i * 2 + 1] = Math.round(e[1] * 63) / 63 * 65535; }
    p.setAttribute('COLOR_0', v.clone().setType('VEC4').setArray(c).setNormalized(true)); p.setAttribute('TEXCOORD_0', u.clone().setArray(t).setNormalized(true));
  }
  const passos = arq === 'unidades' ? [prune()] : [dedup(), weld(), prune({ keepAttributes: true }),
    texturas(bairro ? 4096 : 1024),
    meshopt({ encoder: MeshoptEncoder, level: bairro ? 'high' : 'medium', quantizePosition: 16, quantizeTexcoord: 14 })];
  await doc.transform(...passos); await io.write(`public/modelos/${arq}.glb`, doc);
  console.log(arq.padEnd(16), (fs.statSync(`saida/${arq.replace('_longe', '')}.glb`).size / 1e6).toFixed(1), '->', (fs.statSync(`public/modelos/${arq}.glb`).size / 1e6).toFixed(2), 'MB');
}
if (process.argv[2]) process.exit();
for (const f of ['01', '02', '03', '04', '05', '06', '07']) fs.copyFileSync(`${FONTE}unidade_final${f}_v1.jpg`, `public/unidades/${f}.jpg`);
for (const [a, b] of [['pano_120m_8k', 'alto'], ['pano_23m_8k', 'baixo']]) await sharp(PANO + a + '.jpg').resize(6144).webp({ quality: 76 }).toFile(`public/vista/${b}.webp`);
fs.copyFileSync(`${FONTE}pavimentos.json`, 'public/modelos/pavimentos.json');
