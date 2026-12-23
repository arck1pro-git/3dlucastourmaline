// Fotos do drone (16/11/2026) que dao a cor real de telhados, terreno e mata, e a sombra de contato do chao. Mapas vistos de cima.
import sharp from 'sharp'; import fs from 'node:fs';
const E = 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/outputs/maquete-tourmaline/dist/modelos/entorno/';
fs.mkdirSync('public/drone', { recursive: true });
for (const [a, b] of [['drone_perto_v3_6k', 'perto'], ['drone_largo_v3_6k', 'largo']]) for (const [suf, l] of [['', b === 'largo' ? 6144 : 4096], ['_m', 2048]])
  await sharp(E + a + '.webp').resize(l, l, { kernel: 'lanczos3' }).webp({ quality: l > 2048 ? 80 : 76, alphaQuality: 60 }).toFile(`public/drone/${b}${suf}.webp`);
for (const n of ['sombra', 'sombra_larga']) await sharp(`saida/${n}.png`).resize(n === 'sombra' ? 2048 : 4096).greyscale().webp({ quality: 80 }).toFile(`public/drone/${n}.webp`);
for (const f of fs.readdirSync('public/drone')) console.log(f, (fs.statSync('public/drone/' + f).size / 1e6).toFixed(2), 'MB');
