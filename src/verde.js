// Vegetacao em instancias: plantas modeladas perto da torre e copas em fatias (levantamento do drone) no resto.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RUIDO, fotosProntas } from './realismo.js';
import { textura } from './rede.js';
import CONTORNO from './contorno.js';
import { aliviar, repartir, ligar } from './leve.js';

const especies = [];
const TINTA = { 40: [0.74, 0.76, 0.86], 41: [0.74, 0.76, 0.86], 42: [0.8, 0.78, 0.82] };

// Uma copa: tres fatias de frente, tres de lado e tres de cima, no recorte certo do atlas. Cada cartao segue o contorno do desenho, sem a parte vazia.
function copa(especie) {
  const pos = [], uv = [], nor = [], idx = [], p = 0.425, N = new THREE.Vector3(), L = THREE.MathUtils.lerp;
  const cartao = (cantos, c, r) => {
    const u0 = c / 4 + 0.001, u1 = c / 4 + 0.249, v0 = r / 3 + 0.001, v1 = r / 3 + 0.332, ns = cantos.map(([x, y, z]) => N.set(x, (y - 0.35) * 0.9 + 0.35, z).normalize().toArray());
    const em = (q, s, t, k) => L(L(q[0][k], q[1][k], s), L(q[2][k], q[3][k], s), t);
    for (const pol of CONTORNO[especie][r][c].l) {
      const b = pos.length / 3; for (const [s, t] of pol) { for (const k of [0, 1, 2]) { pos.push(em(cantos, s, t, k)); nor.push(em(ns, s, t, k)); } uv.push(L(u0, u1, s), L(v0, v1, t)); }
      for (let i = 1; i < pol.length - 1; i++) idx.push(b, b + i + 1, b + i);
    }
  };
  for (const c of [0, 1, 2]) {
    const k = c - 1, z = k * 0.284, x = k * 0.334, y = 0.5 + k * 0.333;
    cartao([[-0.5, 1, z], [0.5, 1, z], [-0.5, 0, z], [0.5, 0, z]], c, 0);
    cartao([[x, 1, p], [x, 1, -p], [x, 0, p], [x, 0, -p]], c, 1);
    cartao([[-0.5, y, -p], [0.5, y, -p], [-0.5, y, p], [0.5, y, p]], c, 2);
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  for (const [n, a, t] of [['position', pos, 3], ['uv', uv, 2], ['normal', nor, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, t));
  return g;
}
// Miolo da copa: volume fechado e irregular. De perto fica dentro dos recortes de folha; de longe e a arvore inteira (barato e sem cintilar).
function miolo(detalhe, raio, semente) {
  let g = new THREE.IcosahedronGeometry(1, detalhe); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const b = 1 + 0.2 * Math.sin(v.x * 4.1 + semente) * Math.sin(v.z * 3.7 + semente * 2) + 0.14 * Math.sin(v.y * 5 + v.x * 3 + semente);
    p.setXYZ(i, v.x * 0.5 * raio * b, 0.61 + v.y * (v.y > 0 ? 0.36 : 0.3) * raio * b, v.z * 0.46 * raio * b);
  }
  g.computeVertexNormals(); return g;
}
export const NOITE = { value: 0 };                                   // 0 de dia, 1 com o sol abaixo do horizonte: a mata perde cor e escurece
// cor de cada arvore = foto do drone no pe dela, misturada com a tinta da especie
function mata(m, solida) {
  m.customProgramCacheKey = () => 'mata' + solida;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, fotosProntas, { noite: NOITE });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform sampler2D fPerto, fLargo; varying vec4 vFoto; varying vec3 vMundo; varying float vAlto;`).replace('#include <project_vertex>', `#include <project_vertex>
      vMundo=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vAlto=position.y; vec2 pe=instanceMatrix[3].xz;
      vFoto=pe.x>-1060.&&pe.x<890.&&pe.y>-1305.&&pe.y<645.?textureLod(fLargo,(pe+vec2(1060.,1305.))/1950.,2.5):vec4(0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float noite; varying vec4 vFoto; varying vec3 vMundo; varying float vAlto;${RUIDO}`).replace('#include <color_fragment>', `
      vec3 tom=vColor.rgb; float lt=dot(tom,vec3(.3,.6,.1)), lf=dot(vFoto.rgb,vec3(.3,.6,.1));
      float eVerde=smoothstep(-.004,.02,vFoto.g-max(vFoto.r,vFoto.b))*vFoto.a; vec3 real=vFoto.rgb*clamp(.075/max(lf,.02),.8,1.9);
      ${solida ? `
      vec3 folhaCor=mix(vec3(.05,.088,.026)*(.6+tom*.9),real,eVerde*.72); float dl=length(cameraPosition-vMundo);
      float r1=ruido(vMundo*1.15), k=1.-smoothstep(120.,420.,dl), folhas=r1;
      if(k>0.) folhas=mix(r1,r1*.45+ruido(vMundo*3.7)*.35+ruido(vMundo*9.)*.2,k); diffuseColor.rgb=folhaCor*(.2+1.6*folhas*folhas+.35*folhas)*(.42+.72*smoothstep(.3,.95,vAlto));`
      : `diffuseColor.rgb*=mix(tom,real*9.5,eVerde*.55)*(.55+.5*smoothstep(.25,.95,vAlto));`}
      diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(.42,.50,.56),noite*.85);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);' + (solida ? `
      { float dn=length(cameraPosition-vMundo), a=1.-smoothstep(150.,700.,dn); if(a>0.){ vec3 e=vec3(.35,0.,0.), q=vMundo*1.5; float n0=ruido(q);
        vec3 gr=vec3(ruido(q+e.xyy)-n0,ruido(q+e.yxy)-n0,ruido(q+e.yyx)-n0); normal=normalize(normal-(viewMatrix*vec4(gr,0.)).xyz*1.7*a); } }` : ''));
    if (!solida) s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `
      { vec2 t=vMapUv*vec2(textureSize(map,0)); vec2 dx=dFdx(t), dy=dFdy(t); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
        diffuseColor.a=clamp((diffuseColor.a*(1.+mip*.3)-.36)/max(fwidth(diffuseColor.a),.001)+.5,0.,1.); if(diffuseColor.a<.05) discard; }`);
  };
  return m;
}
// a luz de folha nao inverte no verso do cartao
const folha = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );'); }; return m; };

export async function plantar(leitor, base, cena, celular) {
  const [bin, g, ...fotos] = await Promise.all([
    fetch(`${base}modelos/plantas.bin`).then((r) => { if (!r.ok) throw new Error('plantas'); return r.arrayBuffer(); }), leitor.loadAsync(`${base}modelos/plantas.glb`),
    ...[40, 41, 42].map((e) => textura(`${base}vegetacao/copa${e}.webp`))]);
  await aliviar(`${base}modelos/plantas.lod`, g.scene);
  const n = new DataView(bin).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), dv = new DataView(bin); let o = 4 + n;
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4(), C = new THREE.Color();
  const instanciar = (geo, mat, ini, qt, copas, tinta) => {
    const im = new THREE.InstancedMesh(geo, mat, qt);
    for (let i = 0; i < qt; i++) {
      const a = o + (ini + i) * 16, w = (k) => dv.getInt16(a + k * 2, true), s = w(3) / 100;
      M.compose(P.set(w(0) / 25, w(1) / 100, w(2) / 25), q.setFromAxisAngle(Y, w(5) / 5000), S.set(s, w(4) / 100, s)); im.setMatrixAt(i, M);
      if (copas) im.setColorAt(i, C.setRGB(dv.getUint8(a + 12) / 255 * tinta[0], dv.getUint8(a + 13) / 255 * tinta[1], dv.getUint8(a + 14) / 255 * tinta[2]));
    }
    im.receiveShadow = true; im.castShadow = false; im.renderOrder = 2; im.computeBoundingSphere(); cena.add(im); return im;
  };
  const modelos = {}, miudas = []; g.scene.updateMatrixWorld(true);
  g.scene.traverse((x) => { if (x.isMesh) { let k = x; while (k && !(cab.plantas.some(([m]) => m === k.name))) k = k.parent; if (k) (modelos[k.name] ??= []).push(x); } });
  for (const [nome, qt] of cab.plantas) {
    const arvore = /Jeriva|Sombra|Copa/.test(nome), usa = celular && !arvore ? qt >> 1 : qt;
    if (qt) for (const x of modelos[nome] || []) {
      if (!x.material.userData.ok) { folha(x.material); x.material.userData.ok = 1; }
      const geo = x.geometry.clone().applyMatrix4(x.matrixWorld), im = instanciar(geo, x.material, 0, usa); im.castShadow = arvore;
      const niveis = x.userData.niveis?.map(([erro, l], i) => { if (!i) return [0, geo]; const y = geo.clone(); y.attributes = geo.attributes; y.setIndex(l.index); return [erro, y]; });
      if (!niveis) { if (!arvore) miudas.push(im); continue; } im.removeFromParent(); const f = repartir(im, niveis, cena, 1); if (!arvore) miudas.push(f);
    }
    o += qt * 16;
  }
  // copas em quadras de 50 m. Cada quadro junta so as que aparecem na tela, da mais perto para a mais longe, num desenho por nivel de detalhe
  const recorte = cab.copas.map(([e]) => copa(e)), casca = mata(new THREE.MeshLambertMaterial(), 1), cheias = [miolo(2, 0.7, 2), miolo(1, 0.76, 2), miolo(1, 1.04, 2), miolo(0, 1.1, 2)], quadras = new Map(); let total = 0;
  cab.copas.forEach(([e, qt], i) => {
    const t = fotos[i]; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const folhas = mata(new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.3, side: THREE.DoubleSide }), 0); folhas.alphaToCoverage = true;
    for (let j = 0; j < qt; j++) {
      const a = o + j * 16, x = dv.getInt16(a, true) / 25, z = dv.getInt16(a + 4, true) / 25, dx = x - 7.1, dz = z + 0.2, lx = dx * 0.5 - dz * 0.866, lz = dx * 0.866 + dz * 0.5, ch = Math.floor(x / 50) + ',' + Math.floor(z / 50);
      if (lx > -24 && lx < 24 && lz > -80 && lz < -15) continue;                              // recuo da frente do lote livre, como nas imagens do lancamento
      let b = quadras.get(ch); if (!b) quadras.set(ch, b = { e: recorte.map(() => ({ m: [], c: [] })), cx: new THREE.Box3() });
      const w = (k) => dv.getInt16(a + k * 2, true), s = w(3) / 100, h = w(4) / 100, T = TINTA[e], y = w(1) / 100; total++;
      M.compose(P.set(x, y, z), q.setFromAxisAngle(Y, w(5) / 5000), S.set(s, h, s)).toArray(b.e[i].m, b.e[i].m.length); C.setRGB(dv.getUint8(a + 12) / 255 * T[0], dv.getUint8(a + 13) / 255 * T[1], dv.getUint8(a + 14) / 255 * T[2]).toArray(b.e[i].c, b.e[i].c.length);
      b.cx.expandByPoint(P.set(x - s * 0.75, y, z - s * 0.75)).expandByPoint(P.set(x + s * 0.75, y + h * 1.15, z + s * 0.75));
    }
    o += qt * 16; especies.push(folhas);
  });
  const lista = [...quadras.values()].map((b) => ({ cx: b.cx, k: 0, n: b.e.reduce((s, t) => s + t.m.length / 16, 0), e: b.e.map((t) => [new Float32Array(t.m), new Float32Array(t.c)]) }));
  const juntar = (geo, mat, ordem) => {
    const im = new THREE.InstancedMesh(geo, mat, total); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = ordem; im.count = 0; cena.add(im); return { im, chave: '' };
  };
  const encher = (g, qs, tipos) => {                                                          // so manda para a placa de video quando a lista muda
    const chave = qs.map((b) => b.id).join(); if (chave === g.chave) return; g.chave = chave; const { instanceMatrix: m, instanceColor: c } = g.im; let n = 0;
    for (const b of qs) for (const i of tipos) { m.array.set(b.e[i][0], n * 16); c.array.set(b.e[i][1], n * 3); n += b.e[i][1].length / 3; }
    g.im.count = n; g.im.visible = n > 0; for (const [t, l] of [[m, 16], [c, 3]]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * l); t.needsUpdate = true; }
  };
  lista.forEach((b, i) => { b.id = i; }); const tipos = recorte.map((_, i) => i), corpos = cheias.map((g) => juntar(g, casca, 1)), ramos = especies.map((m, i) => juntar(recorte[i], m, 3));
  // a sombra precisa tambem das arvores fora da tela: uma lista propria, desenhada so no mapa de sombra
  const escura = juntar(cheias[1], casca, 1); let nSombra = 0; escura.im.castShadow = true; escura.im.onBeforeShadow = () => { escura.im.count = nSombra; }; escura.im.onAfterShadow = () => { escura.im.count = 0; };
  const campo = new THREE.Frustum(), PV = new THREE.Matrix4();
  return { ajustar: (camera, d, luz) => {
    for (const m of miudas) if (m.partes) ligar(m, d < 260); else m.visible = d < 260;
    camera.updateMatrixWorld(); campo.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const vis = lista.filter((b) => campo.intersectsBox(b.cx)); for (const b of vis) b.k = b.cx.distanceToPoint(camera.position); vis.sort((a, b) => a.k - b.k);
    const [l0, l1, l2, lf] = celular ? [25, 150, 290, 150] : [150, 510, 890, 510], faixa = (a, b) => vis.filter((x) => x.k >= a && x.k < b);
    [[-1, l0], [l0, l1], [l1, l2], [l2, 1e9]].forEach(([a, b], i) => encher(corpos[i], faixa(a, b), tipos)); const perto = faixa(-1, lf); ramos.forEach((g, i) => encher(g, perto, [i]));
    if (luz) { luz.updateMatrixWorld(); luz.target.updateMatrixWorld(); luz.shadow.updateMatrices(luz); const f = luz.shadow.getFrustum(); encher(escura, lista.filter((b) => f.intersectsBox(b.cx)), tipos); nSombra = escura.im.count || nSombra; escura.im.count = 0; escura.im.visible = true; }
  } };
}
