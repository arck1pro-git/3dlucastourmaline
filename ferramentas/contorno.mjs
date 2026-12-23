// Contorno das folhas dentro de cada quadro do atlas (public/vegetacao/copa*.webp): a placa de video deixa de calcular a parte vazia do cartao.
// Escreve src/contorno.js: [especie][linha][coluna] = { l: contorno unico, p: contorno em faixas }, em fracoes do quadro. Rode de novo se o atlas mudar:  node ferramentas/contorno.mjs
import fs from 'node:fs';
import sharp from 'sharp';
const FOLGA = 7, saida = {};                                               // folga em pixels, para a borda suavizada caber
// corta o retangulo pelas quatro diagonais que encostam no desenho
function octogono(pts, y0, y1, W, H) {
  if (!pts.length) return null; const f = (k) => { let a = 1e9, b = -1e9; for (const [x, y] of pts) { const v = k(x, y); if (v < a) a = v; if (v > b) b = v; } return [a, b]; };
  const e = FOLGA, [xa, xb] = f((x) => x), [ya, yb] = f((x, y) => y), [sa, sb] = f((x, y) => x + y), [da, db] = f((x, y) => x - y);
  let pol = [[Math.max(0, xa - e), Math.max(y0, ya - e)], [Math.min(W, xb + 1 + e), Math.max(y0, ya - e)], [Math.min(W, xb + 1 + e), Math.min(y1, yb + 1 + e)], [Math.max(0, xa - e), Math.min(y1, yb + 1 + e)]];
  const corta = (g) => { const r = []; pol.forEach((p, i) => { const q = pol[(i + 1) % pol.length], a = g(p), b = g(q); if (a >= 0) r.push(p); if (a * b < 0) { const t = a / (a - b); r.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); pol = r; };
  const d = e * 1.42; corta(([x, y]) => x + y - (sa - d)); corta(([x, y]) => sb + 2 + d - x - y); corta(([x, y]) => x - y - (da - 1 - d)); corta(([x, y]) => db + 1 + d - x + y);
  return pol.filter((p, i) => { const q = pol[(i + 1) % pol.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5; }).map(([x, y]) => [+(x / W).toFixed(4), +(y / H).toFixed(4)]);
}
const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
for (const e of [40, 41, 42]) {
  const { data, info } = await sharp(`public/vegetacao/copa${e}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width / 4, H = info.height / 3; let um = 0, fx = 0;
  saida[e] = [0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => {
    const pts = [], y0 = Math.round(r * H); for (let y = 0; y < Math.floor(H); y++) for (let x = 0; x < W; x++) if (data[((y0 + y) * info.width + c * W + x) * 4 + 3] > 12) pts.push([x, y]);
    const l = octogono(pts, 0, H, W, H), p = []; const N = 5;
    for (let i = 0; i < N; i++) { const a = H * i / N, b = H * (i + 1) / N, q = octogono(pts.filter(([, y]) => y >= a - FOLGA && y < b + FOLGA), a, b, W, H); if (q?.length > 2) p.push(q); }
    if (c < 3) { um += l ? area(l) : 0; fx += p.reduce((s, q) => s + area(q), 0); } return { l: l ? [l] : [], p };
  }));
  console.log(e, 'area pintada: contorno', (um / 9).toFixed(2), 'faixas', (fx / 9).toFixed(2));
}
fs.writeFileSync('src/contorno.js', '// gerado por ferramentas/contorno.mjs\nexport default ' + JSON.stringify(saida) + ';\n');
