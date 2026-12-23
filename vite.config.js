import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { port: 3000, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/fonte/**', '**/saida/**', '**/blender/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
