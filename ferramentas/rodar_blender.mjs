// Roda um script da pasta blender/ sem abrir a janela. Uso: node ferramentas/rodar_blender.mjs [montar_tourmaline|montar_vizinhanca|ambientes] [argumentos]
// Outro Blender: defina a variavel BLENDER com o caminho do executavel.
import { spawnSync } from 'node:child_process';
const B = process.env.BLENDER || 'C:/Users/Arck1Pro/Documents/Codex/2026-12-14/eae/work/Blender/blender-4.5.18-windows-x64/blender.exe', [nome = 'montar_tourmaline', ...resto] = process.argv.slice(2);
process.exit(spawnSync(B, ['-b', '--factory-startup', '-P', `blender/${nome}.py`, ...(resto.length ? ['--', ...resto] : [])], { stdio: 'inherit' }).status ?? 1);
