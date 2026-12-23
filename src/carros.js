// Carros, caminhoes e lanchas nos lugares em que aparecem na foto do drone (ferramentas/carros.mjs), em instancias por modelo.
import * as THREE from 'three';
import { aliviar, repartir } from './leve.js';

export async function estacionar(leitor, base, cena, recuarAcessos = false) {
  const [g, todos] = await Promise.all([leitor.loadAsync(`${base}modelos/carros.glb`), fetch(`${base}modelos/carros.json`).then((r) => r.json())]);
  // Dois veículos da foto ocupam os acessos. Filtrar também as sombras só para a R30.
  const lista = recuarAcessos ? todos.filter(([n,x,,z]) => !(
    (n === 'seda_prata' && x === -11.96 && z === -3.69) ||
    (n === 'cross_branco' && x === -9.03 && z === -8.49))) : todos;
  await aliviar(`${base}modelos/carros.lod`, g.scene);
  g.scene.updateMatrixWorld(true); const grupo = new THREE.Group(); grupo.name = 'carros';
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m = new THREE.Matrix4(), cor = new THREE.Color();
  g.scene.traverse((o) => {
    if (!o.isMesh) return; let no = o; while (no.parent !== g.scene) no = no.parent;
    const daqui = lista.filter((c) => c[0] === no.name); if (!daqui.length) return;
    const mat = o.material; mat.envMapIntensity = 1.15; if (mat.map) mat.map.anisotropy = 8;
    const inst = new THREE.InstancedMesh(o.geometry, mat, daqui.length); inst.castShadow = inst.receiveShadow = true;
    daqui.forEach(([, x, y, z, giro, sobe, tomba, esc, tom], i) => {
      Z.set(Math.cos(giro), sobe, -Math.sin(giro)).normalize(); X.set(-Math.sin(giro), -tomba, -Math.cos(giro)); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z);
      m.makeBasis(X, Y, Z).scale(new THREE.Vector3(esc, esc, esc)).setPosition(x, y, z).multiply(o.matrixWorld);
      inst.setMatrixAt(i, m); inst.setColorAt(i, cor.setHex(tom));
    });
    inst.computeBoundingSphere(); if (o.userData.niveis) repartir(inst, o.userData.niveis, grupo, o.scale.x); else grupo.add(inst);
  });
  // sombra de contato: a sombra do sol nao alcanca o vao entre o pneu e o chao
  const t = document.createElement('canvas'); t.width = 64; t.height = 128; const c = t.getContext('2d'); c.filter = 'blur(7px)'; c.fillStyle = '#000'; c.fillRect(13, 13, 38, 102);
  const pe = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(t), transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), lista.length);
  const G = { caminhao: [2.5, 8.2], betoneira: [2.6, 9.6], onibus: [2.6, 9.4], lancha: [2.2, 7.5] };
  lista.forEach(([n, x, y, z, giro, sobe, tomba, esc], i) => {
    const [w, l] = G[n] || [esc * 0.46, esc]; Z.set(Math.cos(giro), sobe, -Math.sin(giro)).normalize(); X.set(-Math.sin(giro), -tomba, -Math.cos(giro)); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z);
    pe.setMatrixAt(i, m.makeBasis(X, Y, Z).scale(new THREE.Vector3(w * 1.5, 1, l * 1.16)).setPosition(x, y + 0.03, z));
  });
  pe.computeBoundingSphere(); pe.renderOrder = 2; grupo.add(pe);
  cena.add(grupo); return grupo;
}
