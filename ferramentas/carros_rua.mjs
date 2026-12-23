// Procura na foto do drone os carros parados e andando nas ruas ate 1 km (fora do que ja foi lido a mao). Saida: dados/carros_rua.json
import sharp from 'sharp'; import fs from 'node:fs';
const E = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/maquete-tourmaline/dist/modelos/entorno/drone_largo_v3_6k.webp', { data: F, info: { width: W, height: H } } = await sharp(E).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const px = (x, z) => { const i = Math.floor((x + 1060) / 1950 * W), j = Math.floor((z + 1305) / 1950 * H), k = (j * W + i) * 4; return i < 0 || j < 0 || i >= W || j >= H || F[k + 3] < 235 ? null : [F[k], F[k + 1], F[k + 2]]; };
const ja = ['dados/entorno200.json', 'dados/entorno1km.json'].flatMap((f) => JSON.parse(fs.readFileSync(f)).carros), achados = [];
const dif = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3, med = (l) => [0, 1, 2].map((k) => { const v = l.map((c) => c[k]).sort((a, b) => a - b); return v[v.length >> 1]; });
for (const r of JSON.parse(fs.readFileSync('saida/ruas_eixos.json'))) for (let i = 1; i + 1 < r.p.length; i++) {
  const a = r.p[i - 1], b = r.p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]], P = (s, o) => px(r.p[i][0] + t[0] * s + n[0] * o, r.p[i][1] + t[1] * s + n[1] * o);
  const via = []; for (let s = -10; s <= 10; s += 1) for (let o = -r.w * .4; o <= r.w * .4; o += .8) { const c = P(s, o); if (c) via.push(c); } if (via.length < 80) continue; const asf = med(via);
  for (let s0 = -2; s0 < 2; s0 += 1) for (let o0 = -r.w / 2 - .4; o0 <= r.w / 2 + .4; o0 += .5) {
    const d = [], volta = []; for (let s = -1.7; s <= 1.7; s += .4) for (let o = -.6; o <= .6; o += .4) { const c = P(s0 + s, o0 + o); if (c) d.push(c); }
    for (const s of [-3.1, -2.8, 2.8, 3.1]) for (const o of [-.5, 0, .5]) { const c = P(s0 + s, o0 + o); if (c) volta.push(c); } for (let s = -1.5; s <= 1.5; s += .75) for (const o of [-1.55, 1.55]) { const c = P(s0 + s, o0 + o); if (c) volta.push(c); }
    if (d.length < 24 || volta.length < 20) continue; const cor = med(d), cheio = d.filter((c) => dif(c, asf) > 26).length / d.length, livre = volta.filter((c) => dif(c, asf) < 24).length / volta.length;
    if (cheio > .8 && livre > .77 && dif(cor, asf) > 36 && !(dif(cor, asf) < 60 && (cor[0] + cor[1] + cor[2]) > (asf[0] + asf[1] + asf[2]) && Math.max(...cor) - Math.min(...cor) < 25)) achados.push({ x: r.p[i][0] + t[0] * s0 + n[0] * o0, z: r.p[i][1] + t[1] * s0 + n[1] * o0, ang: -Math.atan2(t[1], t[0]) * 180 / Math.PI, cor, nota: cheio + livre + Math.min(1, dif(cor, asf) / 90) });
  }
}
achados.sort((a, b) => b.nota - a.nota); const carros = [];
for (const c of achados) {
  const y = -c.z; if ([...ja, ...carros].some((q) => Math.hypot(q.x - c.x, q.y - y) < 4.4) || Math.hypot(c.x, y) > 1000 || Math.max(Math.abs(c.x), Math.abs(y)) < 185) continue; const [R, G, B] = c.cor, l = (R + G + B) / 3; if (G > R * 1.06 && G > B * 1.06) continue;
  const cor = R > G * 1.35 && R > B * 1.3 ? 'vermelho' : B > R * 1.25 ? 'azul' : l > 175 ? 'branco' : l > 135 ? 'prata' : l > 75 ? 'grafite' : 'preto'; carros.push({ x: +c.x.toFixed(1), y: +y.toFixed(1), ang: +c.ang.toFixed(1), cor, tipo: 'carro', c: 4.05, w: 1.75 });
}
fs.writeFileSync('dados/carros_rua.json', JSON.stringify({ carros })); console.log(achados.length, 'candidatos', carros.length, 'carros'); const k = {}; for (const c of carros) k[c.cor] = (k[c.cor] || 0) + 1; console.log(k);
const [cx, cy, h] = [-330, 200, 230], N = 1400, q = N / (2 * h), e = W / 1950; let g = ''; for (const [l, s] of [[carros, '#f0f'], [ja, '#0f0']]) for (const c of l) g += `<g transform="translate(${(c.x - cx + h) * q},${(cy + h - c.y) * q}) rotate(${-c.ang})"><rect x="${-c.c / 2 * q}" y="${-c.w / 2 * q}" width="${c.c * q}" height="${c.w * q}" fill="none" stroke="${s}" stroke-width="2"/></g>`;
if (process.argv[2]) await sharp(await sharp(E).flatten().extract({ left: Math.round((cx - h + 1060) * e), top: Math.round((1305 - cy - h) * e), width: Math.round(2 * h * e), height: Math.round(2 * h * e) }).resize(N, N).toBuffer()).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}">${g}</svg>`) }]).jpeg().toFile(process.argv[2]);
