// Comprime a torre R30 recebida da arquitetura, sem tirar pecas: posicoes a 0,5 mm, meshopt sem perda e texturas em WebP na mesma resolucao.
// As posicoes continuam em metros (sem quantizar o no), porque src/torreR30.js usa a altura da fachada nas luzes.
// Uso: node ferramentas/torre_r30.mjs recebido.glb public/modelos/torre-r30.glb
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { weld, reorder } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'node:fs';
const [de, para] = process.argv.slice(2); await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), doc = await io.read(de), raiz = doc.getRoot();
const conta = () => { let t = 0, v = 0; for (const m of raiz.listMeshes()) for (const p of m.listPrimitives()) { t += p.getIndices().getCount() / 3; v += p.getAttribute('POSITION').getCount(); } return { triangulos: t, vertices: v, materiais: raiz.listMaterials().length }; }, antes = conta();
const feito = new Set(); for (const m of raiz.listMeshes()) for (const p of m.listPrimitives()) for (const [s, g] of [['POSITION', 2048], ['TEXCOORD_0', 4096]]) { const a = p.getAttribute(s); if (!a || feito.has(a)) continue; feito.add(a); const x = a.getArray().slice(); for (let i = 0; i < x.length; i++) x[i] = Math.round(x[i] * g) / g; a.setArray(x); }
await doc.transform(weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }));
for (const t of raiz.listTextures()) { const b = await sharp(Buffer.from(t.getImage())).webp({ quality: 90 }).toBuffer(); if (b.length < t.getImage().length) t.setImage(new Uint8Array(b)).setMimeType('image/webp'); }
doc.createExtension(EXTTextureWebP).setRequired(true); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(para, doc); console.log(para, antes, conta(), (fs.statSync(de).size / 1e6).toFixed(1), '->', (fs.statSync(para).size / 1e6).toFixed(1), 'MB');
