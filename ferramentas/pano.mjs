// Projecao entre o 360 equirretangular e vistas retas (sem lente): usado para refinar o 360 por partes e juntar de volta.
import sharp from 'sharp';
export async function ler(f) { const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; }
export const salvar = (p, f, q = 95) => sharp(Buffer.from(p.d.buffer ?? p.d, p.d.byteOffset ?? 0, p.d.length), { raw: { width: p.w, height: p.h, channels: 3 } }).jpeg({ quality: q, chromaSubsampling: '4:4:4' }).toFile(f);
function pega(p, x, y, volta, o) {                                                       // bicubica (Catmull-Rom); volta = emenda horizontal do 360
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, k = t => [(-t + 2 * t * t - t * t * t) / 2, (2 - 5 * t * t + 3 * t * t * t) / 2, (t + 4 * t * t - 3 * t * t * t) / 2, (t * t * t - t * t) / 2], a = k(fx), b = k(fy); o[0] = o[1] = o[2] = 0;
  for (let j = 0; j < 4; j++) { const yy = Math.min(p.h - 1, Math.max(0, y0 + j - 1)) * p.w; for (let i = 0; i < 4; i++) { let xx = x0 + i - 1; xx = volta ? (xx % p.w + p.w) % p.w : Math.min(p.w - 1, Math.max(0, xx)); const q = (yy + xx) * 3, m = a[i] * b[j]; o[0] += p.d[q] * m; o[1] += p.d[q + 1] * m; o[2] += p.d[q + 2] * m; } }
}
const rad = Math.PI / 180;
// vista reta: yaw/pitch em graus, campo horizontal em graus
export function vista(p, yaw, pitch, campo, w, h) {
  const d = new Uint8ClampedArray(w * h * 3), f = w / 2 / Math.tan(campo / 2 * rad), cp = Math.cos(pitch * rad), sp = Math.sin(pitch * rad), o = [0, 0, 0];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = i + .5 - w / 2, Y = h / 2 - j - .5, y = Y * cp + f * sp, z = f * cp - Y * sp, az = Math.atan2(X, z) + yaw * rad, el = Math.atan2(y, Math.hypot(X, z));
    pega(p, ((az / 2 / Math.PI + 1.5) % 1) * p.w - .5, (.5 - el / Math.PI) * p.h - .5, true, o); d.set(o, (j * w + i) * 3);
  }
  return { d, w, h };
}
// junta as vistas de volta no 360, com transicao suave e a base onde nada cobre
export function juntar(base, vistas, W) {
  const H = W / 2, d = new Uint8ClampedArray(W * H * 3), o = [0, 0, 0], V = vistas.map(v => ({ ...v, f: v.p.w / 2 / Math.tan(v.campo / 2 * rad), cp: Math.cos(v.pitch * rad), sp: Math.sin(v.pitch * rad) }));
  for (let j = 0; j < H; j++) { const el = (.5 - (j + .5) / H) * Math.PI, se = Math.sin(el), ce = Math.cos(el);
    for (let i = 0; i < W; i++) { const az = ((i + .5) / W - .5) * 2 * Math.PI; let r = 0, g = 0, b = 0, s = 0;
      for (const v of V) { const X = Math.sin(az - v.yaw * rad) * ce, z0 = Math.cos(az - v.yaw * rad) * ce, z = z0 * v.cp + se * v.sp, Y = se * v.cp - z0 * v.sp; if (z <= .05) continue; const x = X / z * v.f + v.p.w / 2, y = v.p.h / 2 - Y / z * v.f; if (x < 1 || y < 1 || x > v.p.w - 1 || y > v.p.h - 1) continue; const m = Math.min(1, Math.min(x, v.p.w - x) / (v.p.w * .1)) * Math.min(1, Math.min(y, v.p.h - y) / (v.p.h * .1)), q = m * m * (3 - 2 * m); pega(v.p, x - .5, y - .5, false, o); r += o[0] * q; g += o[1] * q; b += o[2] * q; s += q; }
      const c = Math.max(0, 1 - s); if (c > 0) { pega(base, (i + .5) / W * base.w - .5, (j + .5) / H * base.h - .5, true, o); r += o[0] * c; g += o[1] * c; b += o[2] * c; s += c; }
      const k = (j * W + i) * 3; d[k] = r / s; d[k + 1] = g / s; d[k + 2] = b / s; } }
  return { d, w: W, h: H };
}
