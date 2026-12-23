// Troca de detalhe por distancia. Os niveis vem de ferramentas/leve.mjs, cada um com o erro maximo em metros; um nivel so entra
// quando esse erro fica menor que uma fracao de pixel na tela, entao a imagem e a mesma e a placa de video desenha bem menos.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { baixarLeve } from './rede.js';

const TOLERA = 0.6;                                                       // em pixels
const malhas = [], frotas = [], divididas = [];
export async function aliviar(url, raiz) {
  let bin; try { bin = await baixarLeve(url); } catch (e) { console.warn('sem versao leve', url, e); return raiz; }        // sem ela a maquete usa so o modelo completo
  await MeshoptDecoder.ready; const n = new DataView(bin).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), todas = [], partidas = new Map();
  raiz.traverse((o) => { if (o.isMesh) todas.push(o); });
  for (const [nome, total, niveis, caixa] of cab) {
    const base = THREE.PropertyBinding.sanitizeNodeName(nome), o = todas.find((x) => (x.name.startsWith(base) || x.parent?.name === base) && x.geometry.index?.count === total && !x.userData.niveis); if (!o) { console.warn('versao leve nao confere:', nome); continue; }
    const g = o.geometry, pequena = g.attributes.position.count < 65536; let cx, bola;
    if (caixa) cx = new THREE.Box3(new THREE.Vector3(...caixa.slice(0, 3)), new THREE.Vector3(...caixa.slice(3)));
    else { if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); cx = g.boundingBox; bola = g.boundingSphere; }
    const abrir = ([, qt, ini, tam]) => { const d = new Uint8Array(qt * 4); if (qt) MeshoptDecoder.decodeIndexBuffer(d, qt, 4, new Uint8Array(bin, 4 + n + ini, tam)); return new Uint32Array(d.buffer); };
    if (caixa) { if (!partidas.has(o)) partidas.set(o, []); partidas.get(o).push([cx, niveis.map((x) => [x[0], abrir(x)])]); continue; }
    const lista = niveis.map((x) => {
      const erro = x[0], ix = abrir(x), l = new THREE.BufferGeometry(); for (const k in g.attributes) l.setAttribute(k, g.attributes[k]);        // mesmos vertices, menos triangulos
      l.setIndex(new THREE.BufferAttribute(pequena ? Uint16Array.from(ix) : ix, 1)); l.boundingBox = cx; l.boundingSphere = bola; return [erro, l];
    });
    o.userData.niveis = [[0, g], ...lista];
  }
  // malha dividida: todos os pedacos, em todos os niveis, num indice so. Cada quadro desenha apenas os trechos que valem, sem trocar nada na placa de video
  for (const [o, pedacos] of partidas) {
    let total = 0; for (const [, l] of pedacos) for (const [, ix] of l) total += ix.length;
    const g = o.geometry, tudo = new (g.attributes.position.count < 65536 ? Uint16Array : Uint32Array)(total); let k = 0;
    o.userData.trechos = pedacos.map(([cx, l]) => ({ cx, l: l.map(([erro, ix]) => { tudo.set(ix, k); k += ix.length; return [erro, k - ix.length, ix.length]; }) }));
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox(); g.setIndex(new THREE.BufferAttribute(tudo, 1));
  }
  return raiz;
}
// malhas fixas na cena: guarda a caixa no mundo
export function vigiar(raiz) {
  raiz.updateWorldMatrix(true, true); raiz.traverse((o) => { if (o.userData.trechos) return dividida(o); if (o.userData.niveis) malhas.push([o, new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld), o.userData.niveis]); });
}
// depois que a placa de video recebe a malha, a copia na memoria do navegador e descartada (nada aqui volta a ser lido)
const vazia = function () { this.array = new this.array.constructor(0); };
export function soltar(raiz) {
  const solta = (g) => { if (!g.boundingSphere) g.computeBoundingSphere(); for (const a of [g.index, ...Object.values(g.attributes)]) if (a) (a.isInterleavedBufferAttribute ? a.data : a).onUpload(vazia); };
  raiz.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; solta(o.geometry); o.userData.niveis?.forEach((l) => solta(l[1])); });
}
function dividida(o) {
  const g = o.geometry, d = { o, ps: o.userData.trechos.map(({ cx, l }) => ({ cx: cx.clone().applyMatrix4(o.matrixWorld), l, k: 0, d: 0 })), ver: [], sol: [] }, larg = g.index.array.BYTES_PER_ELEMENT; divididas.push(d);
  // o three desenha o primeiro trecho; os outros saem logo em seguida, com o mesmo programa e os mesmos dados ja ligados
  const antes = (l) => () => { const p = d[l][0]; if (p) g.setDrawRange(p[0], p[1]); else g.setDrawRange(0, 0); };
  const resto = (l) => (r) => {
    const v = d[l], n = v.length - 1; if (n < 1) return; const gl = r.getContext(), tipo = larg === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, ext = r.extensions.get('WEBGL_multi_draw'); let t = 0;
    if (ext) { const q = new Int32Array(n), i = new Int32Array(n); for (let k = 0; k < n; k++) { i[k] = v[k + 1][0] * larg; t += q[k] = v[k + 1][1]; } ext.multiDrawElementsWEBGL(gl.TRIANGLES, q, 0, tipo, i, 0, n); }
    else for (let k = 1; k <= n; k++) { gl.drawElements(gl.TRIANGLES, v[k][1], tipo, v[k][0] * larg); t += v[k][1]; }
    r.info.render.triangles += t / 3;
  };
  o.onBeforeRender = antes('ver'); o.onAfterRender = resto('ver'); o.onBeforeShadow = antes('sol'); o.onAfterShadow = resto('sol');
}
const juntar = (ps) => { const s = []; for (const p of ps) { const [, ini, qt] = p.l[p.k], u = s[s.length - 1]; if (!qt) continue; if (u && u[0] + u[1] === ini) u[1] += qt; else s.push([ini, qt]); } return s; };
const campo = new THREE.Frustum(), mPV = new THREE.Matrix4();
// objetos repetidos (carros): cada um escolhe o proprio nivel
export function repartir(inst, niveis, grupo, escala) {                      // "escala": a do no no .glb, ja contada no erro
  let esc = 0; const n = inst.count, M = new THREE.Matrix4(), pos = Array.from({ length: n }, (_, i) => { inst.getMatrixAt(i, M); esc = Math.max(esc, M.getMaxScaleOnAxis() / escala); return new THREE.Vector3().setFromMatrixPosition(M); }), M0 = inst.instanceMatrix.array.slice(), C0 = inst.instanceColor?.array.slice();
  const partes = niveis.map(([erro, g]) => {
    const im = new THREE.InstancedMesh(g, inst.material, n); if (C0) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); } im.castShadow = inst.castShadow; im.receiveShadow = inst.receiveShadow; im.renderOrder = inst.renderOrder;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.boundingSphere = inst.boundingSphere; grupo.add(im); return [erro * esc, im, ''];
  });
  const f = { partes, pos, M0, C0, liga: true }; frotas.push(f); return f;
}
const de = new THREE.Vector3(1e9, 0, 0); let tela = 0, mudou = false;
export const ligar = (f, sim) => { if (f.liga !== sim) { f.liga = sim; mudou = true; } };
export function escolherNiveis(camera, altura) {
  const porMetro = TOLERA * 2 * Math.tan(camera.fov * Math.PI / 360) / altura, c = camera.position, nivel = (l, folga) => { let k = 0; while (k + 1 < l.length && l[k + 1][0] <= folga) k++; return k; };
  for (const [o, caixa, l] of malhas) { const k = nivel(l, caixa.distanceToPoint(c) * porMetro); if (o.geometry !== l[k][1]) o.geometry = l[k][1]; }
  camera.updateMatrixWorld(); campo.setFromProjectionMatrix(mPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const d of divididas) {
    for (const p of d.ps) { p.d = p.cx.distanceToPoint(c); p.k = nivel(p.l, p.d * porMetro); }
    d.ver = juntar(d.ps.filter((p) => campo.intersectsBox(p.cx)).sort((a, b) => a.d - b.d)); if (d.o.castShadow) d.sol = juntar(d.ps);
  }
  if (c.distanceTo(de) < 2 && tela === porMetro && !mudou) return; mudou = false; de.copy(c); tela = porMetro;
  for (const { partes, pos, M0, C0, liga } of frotas) {
    if (!liga) { partes.forEach((q) => { q[1].visible = false; }); continue; }
    const vai = partes.map(() => []); pos.forEach((p, i) => vai[nivel(partes, Math.max(0, p.distanceTo(c) - 3) * porMetro)].push(i));
    partes.forEach((q, k) => {
      const l = vai[k], chave = l.join(), im = q[1]; im.visible = l.length > 0; if (chave === q[2]) return; q[2] = chave; im.count = l.length;
      l.forEach((i, j) => { im.instanceMatrix.array.set(M0.subarray(i * 16, i * 16 + 16), j * 16); if (C0) im.instanceColor.array.set(C0.subarray(i * 3, i * 3 + 3), j * 3); });
      for (const [t, w] of [[im.instanceMatrix, 16], [C0 && im.instanceColor, 3]]) if (t) { t.clearUpdateRanges(); t.addUpdateRange(0, l.length * w); t.needsUpdate = true; }
    });
  }
}
