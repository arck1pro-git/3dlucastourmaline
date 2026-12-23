// Junta imagens numa folha de conferencia: node ferramentas/folha.mjs saida.jpg colunas lado img...
import sharp from 'sharp';
const [out, cols, lado, ...imgs] = process.argv.slice(2); const c = +cols, L = +lado;
const comp = await Promise.all(imgs.map(async (f, i) => ({ input: await sharp(f).resize(L, L, { fit: 'inside' }).toBuffer(), left: (i % c) * L, top: Math.floor(i / c) * L })));
await sharp({ create: { width: c * L, height: Math.ceil(imgs.length / c) * L, channels: 3, background: '#222' } }).composite(comp).jpeg({ quality: 85 }).toFile(out);
