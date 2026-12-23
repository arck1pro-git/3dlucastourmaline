// Mapa das ruas ate 1 km (OpenStreetMap, alinhado com a foto do drone) para o asfalto, a calcada, o meio-fio e a faixa desenhados no shader do chao.
// Mesmo padrao das ruas que ja vinham prontas perto da torre (ferramentas/pintar_chao.mjs): larguras, calcada, tracejado da avenida e faixa de pedestre.
// public/drone/ruas.webp, 2048 m de lado: R distancia ate a borda da pista (32 niveis/m, 128 = zero), G distancia ate o eixo (20 niveis/m), B pintura (0 nada, .45 tracejado, 1 faixa de pedestre).
// saida/ruas_eixos.json guarda os eixos corrigidos (usado para achar carros na foto).
import sharp from 'sharp'; import fs from 'node:fs';
const O = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/', E = O + 'maquete-tourmaline/dist/modelos/entorno/', N = 4096, M = 1024, R = N / (2 * M);
const vias = JSON.parse(fs.readFileSync(O + 'maquete-tourmaline/public/entorno/porto/vias.json')), F = await sharp(E + 'drone_largo_v3_6k.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = F.info.width, H = F.info.height;
const Q = await sharp(O + 'TourmalineUE/SourceArt/Solo/Quadras.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const foto = (x, z) => { const i = Math.floor((x + 1060) / 1950 * W), j = Math.floor((z + 1305) / 1950 * H), k = (j * W + i) * 4; return i < 0 || j < 0 || i >= W || j >= H ? null : F.data.subarray(k, k + 4); };
const pintada = (x, z) => { if (Math.max(Math.abs(x), Math.abs(z)) > 280) return false; const i = Math.floor((x + 310) / 620 * Q.info.width), j = Math.floor((z + 310) / 620 * Q.info.height); if (i < 0 || j < 0 || i >= Q.info.width || j >= Q.info.height) return false; const k = (j * Q.info.width + i) * 4; return Math.max(Q.data[k], Q.data[k + 2]) > 100; };
const E1 = JSON.parse(fs.readFileSync('dados/entorno1km.json')), predio = [...E1.galpoes, ...E1.predios].map((g) => g[1]), em = (x, y, p) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const ruas = [];
for (const [w0, pts] of vias) {
  if (w0 < 3 || !pts.some(([x, z]) => Math.abs(x) < M && Math.abs(z) < M)) continue;
  if (w0 < 5 && pts.reduce((c, q, i) => c + (i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0) < 75) continue;   // corredor de estacionamento
  const p = []; for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4)); for (let k = 0; k < n; k++) p.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } p.push(pts.at(-1));
  if (p.filter(([x, z]) => predio.some((q) => em(x, -z, q))).length > p.length * .12) continue;             // corredor de estacionamento que passa por dentro do mercado
  // desvio lateral: a faixa mais cinza e lisa da foto, media em 60 m
  const nor = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), D = []; for (let o = -4; o <= 4; o += .5) D.push(o);
  const custo = p.map(([x, z], i) => D.map((o) => { let s = 0, n = 0; for (let t = -w0 * .42; t <= w0 * .42; t += .6) { const f = foto(x + nor[i][0] * (o + t), z + nor[i][1] * (o + t)); if (!f || f[3] < 230) return null; const mx = Math.max(f[0], f[1], f[2]), mn = Math.min(f[0], f[1], f[2]), l = (f[0] + f[1] + f[2]) / 3; s += (mx - mn) / (mx + 12) * 1.6 + Math.abs(l - 122) / 200; n++; } return s / n; }));
  const des = p.map((_, i) => { const q = custo.slice(Math.max(0, i - 8), i + 9).filter((c) => c.every((v) => v !== null)); if (q.length < 4) return 0; let m = 9, mo = 0; D.forEach((o, k) => { const v = q.reduce((s, c) => s + c[k], 0) / q.length + Math.abs(o) * .006; if (v < m) { m = v; mo = o; } }); return mo; });
  // onde a rua ja estava pintada, o eixo e o da pintura; a rua nova sai dele sem degrau
  const pin = p.map(([x, z], i) => { let a = null; for (let o = -5; o <= 5; o += .25) if (pintada(x + nor[i][0] * o, z + nor[i][1] * o)) { (a = a || [o, o])[1] = o; } return a && a[1] - a[0] < 9 ? (a[0] + a[1]) / 2 : null; });
  const sua = des.map((_, i) => { if (pin[i] !== null) return pin[i]; const q = des.slice(Math.max(0, i - 7), i + 8), m = q.reduce((s, v) => s + v, 0) / q.length; for (let k = 1; k < 10; k++) for (const j of [i - k, i + k]) if (pin[j] != null) return pin[j] + (m - pin[j]) * k / 10; return m; }); let s = 0;
  ruas.push({ w: w0 >= 8.5 ? 11 : Math.max(4.6, w0), p: p.map(([x, z], i) => { const X = x + nor[i][0] * sua[i], Z = z + nor[i][1] * sua[i]; if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return [X, Z, s, pintada(X, Z) || pintada(X + 1.5, Z) || pintada(X - 1.5, Z)]; }) });
}
// esquinas: ponta de uma rua encostando em outra
const pontas = ruas.flatMap((r, i) => [r.p[0], r.p.at(-1)].map((q) => [q[0], q[1], i])), esq = [];
ruas.forEach((r, i) => r.p.forEach((q) => { for (const e of pontas) if (e[2] !== i && Math.hypot(e[0] - q[0], e[1] - q[1]) < 5) { esq.push([q[0], q[1]]); break; } }));
const cel = new Map(); for (const e of esq) { const k = Math.floor(e[0] / 20) + ',' + Math.floor(e[1] / 20); (cel.get(k) || cel.set(k, []).get(k)).push(e); }
const deEsq = (x, z) => { let d = 99; const a = Math.floor(x / 20), b = Math.floor(z / 20); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const e of cel.get(a + i + ',' + (b + j)) || []) d = Math.min(d, Math.hypot(e[0] - x, e[1] - z)); return d; };
// faixa de pedestre: na ponta da rua que chega na avenida
for (const r of ruas) { r.faixas = []; const T = r.p.at(-1)[2]; if (T > 45 && r.w < 11) for (const [q, s] of [[r.p[0], 9.5], [r.p.at(-1), T - 9.5]]) if (ruas.some((o) => o.w >= 11 && o.p.some((v) => Math.hypot(v[0] - q[0], v[1] - q[1]) < 6))) r.faixas.push(s); }
const borda = new Float32Array(N * N).fill(-9), eixo = new Float32Array(N * N).fill(9), fase = new Float32Array(N * N); let km = 0;
for (const r of ruas) for (let i = 0; i + 1 < r.p.length; i++) {
  const [a, b] = [r.p[i], r.p[i + 1]]; if (a[3] && b[3]) continue; const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2), g = r.w / 2 + 8, faixa = r.w >= 11; km += L / 1000;
  const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - g + M) * R)), x1 = Math.min(N - 1, Math.ceil((Math.max(a[0], b[0]) + g + M) * R)), z0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - g + M) * R)), z1 = Math.min(N - 1, Math.ceil((Math.max(a[1], b[1]) + g + M) * R));
  for (let j = z0; j <= z1; j++) for (let k = x0; k <= x1; k++) {
    const x = (k + .5) / R - M, z = (j + .5) / R - M, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), e = r.w / 2 - d, q = j * N + k;
    if (e > borda[q]) { borda[q] = e; const lado = Math.sign((x - a[0]) * dz - (z - a[1]) * dx) || 1; eixo[q] = d * lado; const s = a[2] + L * t; fase[q] = r.faixas.some((v) => Math.abs(v - s) < 1.45) ? 1 : faixa && s % 7.5 < 3.2 && deEsq(x, z) > 9 ? .45 : 0; }
  }
}
const o = Buffer.alloc(N * N * 3), c = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 32)));
for (let q = 0; q < N * N; q++) { o[q * 3] = c(borda[q]); o[q * 3 + 1] = borda[q] > -3 ? Math.max(0, Math.min(255, Math.round(128 + eixo[q] * 20))) : 0; o[q * 3 + 2] = borda[q] > -3 ? Math.round(fase[q] * 255) : 0; }
await sharp(o, { raw: { width: N, height: N, channels: 3 } }).webp({ lossless: true, effort: 5 }).toFile('public/drone/ruas.webp'); await sharp(o, { raw: { width: N, height: N, channels: 3 } }).resize(2048).webp({ lossless: true, effort: 5 }).toFile('public/drone/ruas_m.webp');
fs.writeFileSync('saida/ruas_eixos.json', JSON.stringify(ruas.map((r) => ({ w: r.w, p: r.p.map((q) => [+q[0].toFixed(1), +q[1].toFixed(1), q[3] ? 1 : 0]) }))));
console.log(ruas.length, 'ruas', km.toFixed(1), 'km', (fs.statSync('public/drone/ruas.webp').size / 1e6).toFixed(2), 'MB', (fs.statSync('public/drone/ruas_m.webp').size / 1e6).toFixed(2), 'MB');
