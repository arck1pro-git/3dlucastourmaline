// saida/ambientes/*.jpg (blender/ambientes.py) -> public/ambientes/*.webp, com a lista e para onde cada foto olha primeiro.
import sharp from 'sharp';
import fs from 'node:fs';
const D = process.argv[2] || 'saida/ambientes', P = 'public/ambientes', lista = JSON.parse(fs.readFileSync(`${D}/ambientes.json`, 'utf8')), ok = {}; fs.mkdirSync(P, { recursive: true });
// primeira vista escolhida a mao (azimute, inclinacao): bancada e box nos banheiros, janela na suite master
const OLHA = { '01_banho': [205, -20], '02_banho': [38, -20], '03_banho': [200, -14], '04_banho': [48, -20], '05_banho': [205, -20], '06_banho': [40, -14], '07_banho': [205, -20], d03_banho: [88, -14], d06_banho: [215, -20], d03_master: [205, -8] };
for (const f of fs.readdirSync(P)) fs.unlinkSync(`${P}/${f}`);
for (const k of Object.keys(lista).sort()) { if (!fs.existsSync(`${D}/${k}.jpg`)) continue; await sharp(`${D}/${k}.jpg`).webp({ quality: 82 }).toFile(`${P}/${k}.webp`); await sharp(`${D}/${k}.jpg`).resize(3072).webp({ quality: 80 }).toFile(`${P}/${k}_m.webp`); ok[k] = OLHA[k] ? { ...lista[k], az: OLHA[k][0], alt: OLHA[k][1] } : lista[k]; }
fs.writeFileSync(`${P}/ambientes.json`, JSON.stringify(ok)); console.log(Object.keys(ok).length, 'ambientes', (fs.readdirSync(P).reduce((a, f) => a + fs.statSync(`${P}/${f}`).size, 0) / 1e6).toFixed(1), 'MB');
