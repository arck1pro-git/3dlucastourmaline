// Miniaturas dos angulos prontos, recortadas das fotos do lancamento no Drive (so leitura).
import sharp from 'sharp'; import fs from 'node:fs';
const D = process.argv[2]; fs.mkdirSync('public/angulos', { recursive: true });
const L = { frente: 'F01-_DIURNA_FRONTAL', noite: 'F01-_NOTURNA_LATERAL', base: 'F03-_EMBASAMENTO', serra: 'IN_-_02_-_FRONTAL', cidade: 'IN_-_01-_LATERAL_ESQUERDA', baia: 'IN_-_03_-_LATERAL_DIREITA', topo: 'IN_-_TORRE_DIA', tarde: '01-_TORRE_B', rooftop: 'IN_-_03-_ROOFTOP' };
for (const [k, n] of Object.entries(L)) await sharp(`${D}/Fachada_${n}.png`).resize(260, 195, { fit: 'cover', position: k === 'frente' || k === 'noite' ? 'centre' : 'attention' }).jpeg({ quality: 78 }).toFile(`public/angulos/${k}.jpg`);
