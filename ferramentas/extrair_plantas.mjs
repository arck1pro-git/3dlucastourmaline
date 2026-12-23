// Le (sem alterar) a vegetacao do projeto Unreal e grava saida/plantas.json: posicao, tamanho e cor de cada arvore e arbusto.
// Eixos de saida: x leste, y altura sobre o mar, z sul, em metros.
import fs from 'node:fs';
const UE = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/TourmalineUE/SourceArt/';
const N = { VEC2: 2, VEC3: 3, VEC4: 4, SCALAR: 1 };
function leitor(arq) {
  const g = JSON.parse(fs.readFileSync(UE + arq)), b = fs.readFileSync(UE + arq.slice(0, arq.lastIndexOf('/') + 1) + g.buffers[0].uri);
  return [g, (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], o = b.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    return new T(b.buffer.slice(o, o + a.count * N[a.type] * T.BYTES_PER_ELEMENT)); }];
}
const arvores = [], alcance = 1100;
const nomes = [...fs.readdirSync(UE).filter((f) => /^MataLocal_\d+\.gltf$/.test(f)), ...fs.readdirSync(UE).filter((f) => /^MataRegional_\d+\.gltf$/.test(f))];
for (const f of nomes) {
  const [g, ler] = leitor(f);
  for (const p of g.meshes[0].primitives) {
    const esp = +g.images[g.textures[g.materials[p.material].pbrMetallicRoughness.baseColorTexture.index].source].uri.match(/_0(\d+)/)[1];
    const P = ler(p.attributes.POSITION), U = ler(p.attributes.TEXCOORD_0), C = ler(p.attributes.COLOR_0), n = P.length / 3, nc = C.length / n, k = C instanceof Float32Array ? 1 : 255;
    // cada arvore: o cartao frontal inteiro ocupa a coluna 3 da linha 0 do atlas; os cantos dao largura, giro e altura
    let a = null;
    for (let i = 0; i < n; i++) {
      const u = U[i * 2], v = U[i * 2 + 1];
      if (v > .335) continue;
      const col = Math.floor(u * 4 - 1e-6), cu = u * 4 - col; if (col !== 3 && col !== 1) continue;   // 3 = copa inteira; 1 = fatia do meio das copas detalhadas
      const dir = cu < .006 ? 'e' : cu > .994 ? 'd' : 0; if (!dir) continue;
      if (v < .0015) { if (dir === 'e') a = { e: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], c: [C[i * nc] / k, C[i * nc + 1] / k, C[i * nc + 2] / k] }; else if (a) a.d = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; }
      if (v > .331 && a?.d) {
        const x = (a.e[0] + a.d[0]) / 2, z = (a.e[2] + a.d[2]) / 2, L = Math.hypot(a.d[0] - a.e[0], a.d[2] - a.e[2]), y = P[i * 3 + 1];
        if (Math.hypot(x, z) < alcance && L > .5) arvores.push([esp, x, y, z, L, a.e[1] - y, Math.atan2(-(a.d[2] - a.e[2]), a.d[0] - a.e[0]), ...a.c].map((q, j) => (j ? +q.toFixed(3) : q)));
        a = null;
      }
    }
  }
}
// as copas detalhadas do Unreal repetem as regionais: fica uma por lugar
const vistas = new Set(), total = arvores.length, unicas = arvores.filter((t) => { const k = `${Math.round(t[1] * 2)},${Math.round(t[3] * 2)}`; return !vistas.has(k) && vistas.add(k); });
arvores.length = 0; for (const t of unicas) arvores.push(t); console.log('arvores', arvores.length, 'de', total);
for (const r of [60, 120, 250, 500, 1100]) console.log(' ate', r, 'm:', arvores.filter((t) => Math.hypot(t[1], t[3]) < r).length);
console.log(arvores.slice(0, 4));
const T = JSON.parse(fs.readFileSync(UE + 'Bosque/Inventario.json')).plantList, b = fs.readFileSync(UE + 'Quadras/Arbustos.dat'), moitas = [];
for (let i = 0; i + 18 <= b.length; i += 18) {
  const x = b.readInt32LE(i) / 100, z = b.readInt32LE(i + 4) / 100, y = b.readInt32LE(i + 8) / 100, s = b.readUInt16LE(i + 12) / 1000, rot = b.readUInt16LE(i + 14);
  moitas.push([T[b[i + 16]], x, y, z, s, +((rot * .01) * Math.PI / 180).toFixed(3), +(s * (.89 + .21 * (rot % 151) / 150)).toFixed(3)]);
}
console.log('arbustos', moitas.length, moitas[0]);
fs.writeFileSync('saida/plantas.json', JSON.stringify({ arvores, moitas }));
