// Copia os arquivos do Tourmaline da maquete do Codex (Three.js/Unreal) para fonte/, tirando a compressao
// meshopt e a quantizacao, que o importador de glTF do Blender nao le. Uso: npm run fonte [pasta-dos-modelos]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const PADRAO = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/maquete-tourmaline/dist/modelos';
const ORIGEM = process.argv[2] || PADRAO;
const DESTINO = path.resolve('fonte');

const GLB = [
  'predio.glb',                    // volumetria do SketchUp (TOURMALINE - VOLUMETRIA.skp)
  'predio_podio_v3.glb',           // frente do podio: trelica champanhe, letreiro, portas (K80)
  'predio_podio_lados_v1.glb',     // laterais e fundos do podio (K78)
  'predio_torre_pele_v1.glb',      // paredes cinza-azuladas da torre (K58)
  'predio_torre_led_v1.glb',       // fitas de LED das faixas (K60)
  'predio_terracos_v2.glb',        // piscinas, deck e grama do podio e do rooftop (K63)
  'terraco_hc_aerea_v1.glb',       // terraco do Home Club (K79)
  'ifc_tipo02.glb',                // pavimento tipo (IFC REV02)
  'ifc_tipo09.glb',                // pavimento diferenciado (15, 18, 21, 24, 27, 30)
  'mobilia_apto02.glb', 'mobilia_studio4.glb', 'mobilia_studio5.glb',
  'entorno/edificacoes_drone_v3.glb',
];
const COPIAS = [
  'pavimentos.json', 'entorno/chao3d_relevo_v3.png', 'entorno/chao3d_foto_v3_4k.webp', 'entorno/arvores_drone_v3.json',
  ...['01', '02', '03', '04', '05', '06', '07'].map((f) => `unidade_final${f}_v1.jpg`),
];

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(path.join(DESTINO, 'entorno'), { recursive: true });

for (const arq of GLB) {
  const doc = await io.read(path.join(ORIGEM, arq));
  await doc.transform(dequantize());
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (['EXT_meshopt_compression', 'KHR_mesh_quantization'].includes(ext.extensionName)) ext.dispose();
  }
  await io.write(path.join(DESTINO, arq), doc);
  const kb = (fs.statSync(path.join(DESTINO, arq)).size / 1024).toFixed(0);
  console.log('glb ', arq.padEnd(36), kb.padStart(7), 'KB');
}
// relevo e foto aerea da regiao (levantamento de SC 2010-2012)
const EXTRA = path.resolve(ORIGEM, '..', 'entorno');
COPIAS.push('entorno/foto_perto.webp', 'entorno/foto_miolo.webp');
fs.copyFileSync(path.join(EXTRA, 'meta.json'), path.join(DESTINO, 'entorno/meta.json'));
fs.copyFileSync(path.join(EXTRA, 'dem/perto.png'), path.join(DESTINO, 'entorno/perto.png'));
for (const arq of COPIAS) {
  fs.copyFileSync(path.join(ORIGEM, arq), path.join(DESTINO, arq));
  console.log('copia', arq);
}
