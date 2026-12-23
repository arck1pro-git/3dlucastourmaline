// Texturas de acabamento das casas (as mesmas do projeto no Unreal) numa tira so: cor relativa a media + relevo. -> public/drone/acab_{cor,relevo}.webp
import sharp from 'sharp'; import fs from 'node:fs';
const U = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/TourmalineUE/SourceArt/', L = 1024;
// ordem = numero da camada em src/realismo.js
const C = [['Superficies/Cal_D.png', 'Superficies/Cal_N.png'], ['Superficies/Pintura_D.png', 'Superficies/Pintura_N.png'], ['Solo/Ceramica_D.jpg', 'Solo/Ceramica_N.png'], ['Solo/Concreto_D.jpg', 'onda'],
  ['Solo/Madeira_D.jpg', 'Solo/Madeira_N.png'], ['Solo/Tijolo_D.jpg', 'Solo/Tijolo_N.png'], ['Solo/Concreto_D.jpg', 'Solo/Concreto_N.png'], ['Superficies/Laje_D.png', 'Superficies/Laje_N.png']];
const ler = (a) => sharp(U + a).removeAlpha().toColourspace('srgb').resize(L, L, { fit: 'fill' }).raw().toBuffer();
const cor = Buffer.alloc(L * L * 3 * C.length), rel = Buffer.alloc(L * L * 3 * C.length);
for (const [k, [d, n]] of C.entries()) {
  const a = await ler(d), base = k * L * L * 3, m = [0, 0, 0]; for (let i = 0; i < a.length; i++) m[i % 3] += a[i] / (L * L);
  for (let i = 0; i < a.length; i++) cor[base + i] = Math.min(255, a[i] / m[i % 3] * 128);
  if (n === 'onda') for (let i = 0; i < L * L; i++) { const f = (i % L) / L * 20 * 2 * Math.PI, x = -Math.cos(f) * .55; rel[base + i * 3] = 128 + x * 127; rel[base + i * 3 + 1] = 128; rel[base + i * 3 + 2] = 128 + Math.sin(f) * 100; }
  else (await ler(n)).copy(rel, base);
  console.log(k, d, m.map(Math.round).join(','));
}
const raw = { raw: { width: L, height: L * C.length, channels: 3 } };
for (const [s, l] of [['', L], ['_m', 512]]) {
  await sharp(cor, raw).resize(l, l * C.length).webp({ quality: 80 }).toFile(`public/drone/acab_cor${s}.webp`);
  await sharp(rel, raw).resize(l, l * C.length).webp({ quality: 84 }).toFile(`public/drone/acab_relevo${s}.webp`);
}

// piso das ruas: paralelepipedo, calcada e manchas, com a cor original
for (const [s, l] of [['', L], ['_m', 512]]) { const v = await Promise.all(['Basalto_D.png', 'Calcada_D.jpg', 'Concreto_D.jpg'].map((f) => sharp(U + 'Solo/' + f).removeAlpha().resize(l, l, { fit: 'fill' }).png().toBuffer())); await sharp({ create: { width: l, height: l * 3, channels: 3, background: '#000' } }).composite(v.map((input, k) => ({ input, left: 0, top: k * l }))).webp({ quality: 84 }).toFile(`public/drone/via${s}.webp`); }
