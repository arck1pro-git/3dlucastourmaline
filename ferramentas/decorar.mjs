// Leva os acabamentos das imagens do lancamento para os 360 do projeto, com o gerador de imagem do Codex.
// node ferramentas/decorar.mjs visual|partes|juntar [filtro,filtro] [simultaneos]
//   visual: base do Blender (geometria) + imagem oficial (acabamento) -> saida/codex/visual/<comodo>.png
//   partes: 5 vistas retas do resultado, refinadas em alta             -> saida/codex/partes/<comodo>_<n>.png
//   juntar: devolve as vistas ao 360                                     -> saida/ambientes/<comodo>.jpg
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import sharp from 'sharp'; import { ler, vista, juntar, salvar } from './pano.mjs';
const [passo, filtro = '-', sim = '4'] = process.argv.slice(2), R = path.resolve('saida/codex'), BASE = `${R}/base47`;
const pastaBin = `${process.env.LOCALAPPDATA}/OpenAI/Codex/bin`, CODEX = fs.readdirSync(pastaBin).map(d => `${pastaBin}/${d}/codex.exe`).find(f => fs.existsSync(f));
const EST = {
  '01': ['ap01', 'light oak wood ceiling accents, white porcelain floor, off-white fluted joinery, light oak table top, beige upholstered curved chairs, small grey-white hexagonal tile on kitchen backsplash only, plants'],
  '02': ['ap02', 'sage green kitchen cabinets with white quartz tops, warm white walls with thin plaster arches moulding, walnut wood accents, cream fabrics, light oak floor, sheer curtains'],
  '03': ['ap03', 'slatted walnut wall panels, warm LED cove light, pale polished porcelain floor, off-white linen sofa, two abstract gold-framed paintings above the sofa, light grey upholstery, stone tops'],
  '04': ['st04', 'warm light oak wall panels and slatted oak ceiling accent, off-white textured stone wall behind the bed, cream linen, terracotta abstract prints, oak shelves with books and ceramics'],
  '05': ['st05', 'warm greige walls with thin mouldings, dark brown wood plank floor, black marble with white veins on the kitchen top and backsplash, greige cabinets, beige linen, hanging plants'],
  '06': ['ap06', 'taupe grey plaster walls, warm LED lines, beige travertine tops, cognac leather dining chairs with black frames, off-white sofa, natural fibre rug, hanging plants'],
  '07': ['ap07', 'white walls, light oak wall panels, white oval relief moulding with soft light, white fabrics, walnut small tables, white fluted joinery, light wood floor'],
};
export const comodos = () => fs.readdirSync(BASE).filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)).filter(k => filtro === '-' || filtro.split(',').some(f => k.startsWith(f)));
function estilo(k) {
  const [apto, onde] = k.split('_'), [ref, txt] = EST[apto.slice(-2)], quarto = /suite|master/.test(onde);
  const refs = onde === 'varanda' ? (apto === '05' ? ['st05b'] : ['ap06s', ref]) : quarto ? ['ap06q', ref] : [ref];
  const extra = onde === 'varanda' ? 'Balcony: wood plank ceiling, porcelain floor, black metal railing with clear glass, a few potted plants near the walls. Keep the outside landscape, horizon, buildings and sky exactly as in image 1. The sliding glass doors lead INSIDE the apartment: behind them show only the furnished interior, never another landscape or railing. If image 1 has a small square black frame on a wall, keep it exactly there.' + (apto === '05' ? ' The long grey block next to the opening IS THE BATHTUB: render it as a freestanding glossy white bathtub with a slim tap, same place and size, filled with nothing. Light stone porcelain floor.' : '')
    : onde === 'banho' ? 'Bathroom: large format light stone porcelain on walls and floor, vanity in the same joinery finish as the reference, backlit mirror, black or brushed metal taps, folded towels, one small plant. Do not add a bathtub. Plain white painted ceiling.'
    : quarto ? 'Bedroom: upholstered headboard, crisp white bedding with a throw and cushions, vertical wood panels on the headboard wall, light sheer curtains beside the window without covering the view, warm wood floor as in image 1, plain white painted ceiling.' : apto === '05' ? 'The grey block seen on the balcony is a freestanding white bathtub.' : '';
  const semQuadro = onde !== 'sala' && onde !== 'studio' && !(apto === '04' && onde === 'cozinha');
  return { refs, txt: `${/banho|suite|master/.test(onde) ? txt.replace(/light oak wood ceiling accents, | and slatted oak ceiling accent/, '') : txt}.${semQuadro ? ' No paintings or framed art on any wall, even if the reference shows them.' : ''} ${extra}`.replace(semQuadro ? 'two abstract gold-framed paintings above the sofa, ' : '\0', '') };
}
function codex(imgs, saida, prompt, n = 0) {
  return new Promise(ok => {
    const p = spawn(CODEX, ['exec', '--skip-git-repo-check', '-s', 'workspace-write', '-C', R, ...imgs.flatMap(i => ['-i', i]), '-'], { stdio: ['pipe', 'pipe', 'pipe'] }); let log = '';
    p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d); const t = setTimeout(() => p.kill(), 420000);
    p.on('close', async () => {
      clearTimeout(t); fs.writeFileSync(saida.replace(/\.png$/, '.log'), log); const certo = fs.existsSync(saida);
      if (!certo && /usage limit|rate limit|quota/i.test(log.slice(-1500))) { console.log('[limite do Codex]', path.basename(saida), log.trim().split('\n').slice(-2).join(' ').slice(0, 300)); process.exit(3); }
      if (!certo && n < 1) return ok(await codex(imgs, saida, prompt, n + 1));
      console.log(certo ? '[ok]' : '[falhou]', path.basename(saida)); ok(certo);
    });
    p.stdin.end(prompt);
  });
}
async function fila(tarefas) { let i = 0; await Promise.all(Array.from({ length: +sim }, async () => { while (i < tarefas.length) await tarefas[i++](); })); }
// quatro vistas no horizonte e uma do piso
export const VISTAS = [[0, 0, 106, 1536, 1024], [90, 0, 106, 1536, 1024], [180, 0, 106, 1536, 1024], [-90, 0, 106, 1536, 1024], [0, -90, 106, 1024, 1024]];
const rel = f => path.relative(R, f).replaceAll('\\', '/');

if (passo === 'visual') {
  fs.mkdirSync(`${R}/visual`, { recursive: true });
  await fila(comodos().filter(k => !fs.existsSync(`${R}/visual/${k}.png`)).map(k => () => {
    const { refs, txt } = estilo(k), out = `${R}/visual/${k}.png`;
    return codex([`${BASE}/${k}.jpg`, ...refs.map(r => `${R}/ref/${r}.jpg`)], out, `Use the built-in image_gen tool once, in edit mode, high quality, 2:1 output, then copy the result to ${rel(out)}. Do nothing else.
Image 1 is the EDIT TARGET: a 360x180 equirectangular panorama (2:1) rendered from the real architectural project. The other image(s) are STYLE REFERENCES ONLY (official renders of the same development): take finishes from them, never their layout.
Prompt: "Edit image 1 into a photorealistic equirectangular 360 interior photograph, 2:1. Keep the geometry of image 1 pixel aligned: walls, corners, ceiling line, doors, openings, window frames and every piece of furniture and fixture stay at exactly the same position, size and curvature. Mirrors reflect only plain walls. Left and right edges join seamlessly. Do not add, remove or move walls, windows, doors or furniture; a plain wall stays a wall. Keep the view through the windows as in image 1. Only change surface finishes, textiles, lighting and small decor, following the references: ${txt} Even soft natural daylight, realistic exposure, no strong sun patches, no text, no people."`);
  }));
} else if (passo === 'partes') {
  fs.mkdirSync(`${R}/partes`, { recursive: true }); const ts = [];
  for (const k of comodos()) {
    if (!fs.existsSync(`${R}/visual/${k}.png`)) continue;
    let p; for (const [n, v] of VISTAS.entries()) {
      const ent = `${R}/partes/${k}_${n}.jpg`, out = `${R}/partes/${k}_${n}.png`; if (fs.existsSync(out)) continue;
      if (!fs.existsSync(ent)) { p ??= await ler(`${R}/visual/${k}.png`); await salvar(vista(p, ...v), ent); }
      ts.push(() => codex([ent], out, `Use the built-in image_gen tool once, in edit mode, output ${v[3]}x${v[4]}, high quality, then copy the result to ${rel(out)}. Do nothing else.
Image 1 is the EDIT TARGET, a soft low resolution interior photo${n === 4 ? ' looking straight down at the floor' : ''}.
Prompt: "Restore this exact photo in crisp high resolution. Pixel aligned with the input: identical framing, composition, objects, colors, exposure and light; nothing moved, added or removed. Straight architectural lines stay straight. Only recover sharp realistic fine detail: wood grain, fabric weave, stone, floor joints, clean edges."`));
    }
  }
  await fila(ts);
} else if (passo === 'juntar') {
  fs.mkdirSync('saida/ambientes', { recursive: true });
  for (const k of comodos()) {
    const fs_ = VISTAS.map((_, n) => `${R}/partes/${k}_${n}.png`); if (!fs_.every(f => fs.existsSync(f))) continue;
    const base = await ler(`${R}/visual/${k}.png`), vs = [];
    for (const [n, [yaw, pitch, campo, w, h]] of VISTAS.entries()) {
      // cada vista volta com a cor da entrada (media e contraste por canal), para nao haver emenda de tom
      const ent = `${R}/partes/${k}_${n}.jpg`, a = await sharp(ent).stats(), b = await sharp(fs_[n]).removeAlpha().stats(), g = [0, 1, 2].map(c => Math.min(1.15, Math.max(.87, a.channels[c].stdev / Math.max(1, b.channels[c].stdev))));
      const { data } = await sharp(fs_[n]).removeAlpha().resize(w, h, { fit: 'fill' }).linear(g, [0, 1, 2].map(c => a.channels[c].mean - g[c] * b.channels[c].mean)).raw().toBuffer({ resolveWithObject: true }); vs.push({ yaw, pitch, campo, p: { d: data, w, h } });
    }
    await salvar(juntar(base, vs, 6144), `saida/ambientes/${k}.jpg`); console.log('[360]', k);
  }
  fs.copyFileSync(`${BASE}/ambientes.json`, 'saida/ambientes/ambientes.json');
}
