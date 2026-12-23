import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
// na versao publicada, os modelos ganham uma copia comprimida (src/rede.js usa essa e cai na normal se faltar)
let saida; const gz = promisify(gzip);
const comprimir = { name: 'comprimir-modelos', apply: 'build', configResolved(c) { saida = path.resolve(c.root, c.build.outDir, 'modelos'); }, async closeBundle() {
  await Promise.all(fs.readdirSync(saida).filter((f) => f.endsWith('.glb')).map(async (f) => fs.writeFileSync(path.join(saida, f + '.gzip'), await gz(fs.readFileSync(path.join(saida, f)), { level: 9 }))));
} };
export default defineConfig({
  base: './',
  plugins: [comprimir],
  server: { port: 3000, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/fonte/**', '**/saida/**', '**/blender/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
