// Posicao do sol em Porto Belo (formulas de Spencer, erro abaixo de meio grau). Hora local UTC-3; azimute a partir do norte.
const LAT = -27.1604413, LON = -48.5617404, R = Math.PI / 180;
export function sol(dia, hora) {
  const g = 2 * Math.PI / 365 * (dia - 1 + (hora - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const d = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const h = ((hora * 60 + eq + 4 * LON + 180) / 4 - 180) * R, f = LAT * R;
  const alt = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h) * Math.cos(d), Math.sin(d) * Math.cos(f) - Math.cos(d) * Math.sin(f) * Math.cos(h));
  return { alt, az: (az / R + 360) % 360, dir: [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)] };
}

// azimute para onde cada face do predio olha (giro de 60 graus conferido com a prancha de implantacao)
export const FACES = { Noroeste: 300, Nordeste: 30, Sudeste: 120, Sudoeste: 210 };
export const bate = (s, face) => s.alt > 0.02 && Math.cos((s.az - FACES[face]) * R) > 0.06;
export const relogio = (h) => {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}h${String(m % 60).padStart(2, '0')}`;
};
export function textoSol(dia, face) {
  const trechos = []; let a = null;
  for (let i = 48; i <= 252; i++) {
    const h = i / 12, b = bate(sol(dia, h), face);
    if (b && a === null) a = h;
    if (!b && a !== null) { trechos.push(`${relogio(a)} às ${relogio(h)}`); a = null; }
  }
  return trechos.join(' e ') || 'sem sol direto';
}
