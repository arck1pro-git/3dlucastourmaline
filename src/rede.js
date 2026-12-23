// Downloads: modelos comprimidos na versao publicada (vite.config.js gera os .gzip) e imagens abertas fora da linha principal, para a tela nao travar.
import * as THREE from 'three';

const GZIP = 'DecompressionStream' in globalThis;
const abrir = (corpo) => corpo.pipeThrough(new DecompressionStream('gzip'));
async function comprimido(url) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(url);
  const [a, b] = r.body.tee(), l = a.getReader(), { value } = await l.read(); l.cancel(); const ok = value?.[0] === 0x1f && value[1] === 0x8b;
  if (!ok) { b.cancel(); throw new Error('sem gzip: ' + url); } return abrir(b);
}
// baixa um arquivo grande; "conta" recebe os bytes ja abertos, para a barra de carregamento
export async function baixar(url, conta) {
  let fluxo; if (import.meta.env.PROD && GZIP) try { fluxo = await comprimido(url + '.gzip'); } catch { /* servidor sem a versao comprimida: usa a normal */ }
  if (!fluxo) { const r = await fetch(url); if (!r.ok) throw new Error(url); fluxo = r.body; }
  const partes = [], l = fluxo.getReader(); let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; partes.push(value); n += value.length; conta?.(n); }
  return new Blob(partes).arrayBuffer();
}
export const baixarLeve = async (url) => new Response(await comprimido(url)).arrayBuffer();

const abrirImagem = (blob) => createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
// textura com a primeira linha em cima (como flipY = false)
export const guardar = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); });
export async function textura(url) {
  const t = new THREE.Texture(await abrirImagem(typeof url === 'string' ? await guardar(url) : url)); t.flipY = false; t.needsUpdate = true; return t;
}
// manda as texturas para a placa de video uma por vez e descarta logo a imagem aberta: tudo junto travava a abertura e ocupava centenas de MB em dobro
const folga = () => new Promise((r) => setTimeout(r));
export async function enviar(renderer, texturas) {
  const fontes = new Map(); let px = 0;
  for (const t of new Set(texturas)) if (t?.isTexture && t.image instanceof ImageBitmap && t.image.width) { const l = fontes.get(t.source); if (l) l.push(t); else fontes.set(t.source, [t]); }
  for (const l of fontes.values()) {
    const img = l[0].image; px += img.width * img.height; for (const t of l) renderer.initTexture(t); img.close();
    if (px > 4e6) { px = 0; await folga(); }
  }
}
export const texturasDe = (raiz) => { const l = []; raiz.traverse((o) => { for (const m of [o.material].flat()) if (m) l.push(...Object.values(m).filter((v) => v?.isTexture)); }); return l; };
// fotos 360: o arquivo fica guardado, entao trocar de comodo nao espera a internet
const guardadas = new Map();
export function adiantar(url) {
  if (!guardadas.has(url)) guardadas.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).catch((e) => { guardadas.delete(url); throw e; }));
  return guardadas.get(url);
}
export async function foto360(url) {
  const t = new THREE.Texture(await abrirImagem(await adiantar(url))); t.flipY = false; t.repeat.y = -1; t.offset.y = 1; t.needsUpdate = true;
  t.onUpdate = () => { t.image.close?.(); t.onUpdate = null; }; return t;          // ja esta na placa de video, libera a memoria
}
