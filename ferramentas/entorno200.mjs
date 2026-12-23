// Leitura manual da foto do drone (16/11/2026), quadro a quadro, num raio de 200 m do Tourmaline: carros vistos de cima e
// areas abertas (estacionamentos, patios, rua) onde nao existe muro. Cada quadro tem 82 m e 1400 px; ang = eixo do carro, em graus a partir do leste.
// Saida: dados/entorno200.json (x leste, y norte, metros)
import fs from 'node:fs';
const E = 1400 / 82, m = (cx, cy, x, y) => [+(cx - 41 + x / E).toFixed(2), +(cy + 41 - y / E).toFixed(2)];
const Q = {
  '-163,80': [[528,1015,65,'grafite'],[290,1128,-28,'branco'],[613,1222,-30,'preto','suv'],[598,1280,-30,'grafite'],[1130,680,88,'preto','suv'],[1163,688,85,'branco','suv'],[1122,855,-35,'branco','suv'],[1160,1213,62,'branco'],[998,1315,-28,'prata'],[967,1353,-28,'vermelho'],[120,1175,-32,'branco','onibus']],
  '-163,0': [[540,12,-25,'azul'],[945,23,-28,'branco'],[885,148,-28,'prata'],[685,513,-30,'azul','suv'],[637,587,-28,'prata'],[617,632,-28,'grafite'],[927,550,70,'branco'],[767,823,65,'vermelho'],[427,985,-30,'grafite'],[400,1030,-28,'branco'],[362,1110,-28,'branco'],[925,1163,-25,'azul','caminhao'],[980,640,-8,'branco','suv'],[68,597,-30,'branco']],
  '-163,-80': [[188,65,-28,'branco'],[163,98,-28,'branco'],[112,185,-28,'branco','suv'],[382,123,65,'preto'],[77,385,65,'preto'],[285,490,60,'preto','suv'],[405,513,-30,'preto','suv'],[290,710,-30,'preto'],[883,1213,68,'branco'],[1000,880,60,'branco'],[985,965,60,'branco'],[797,1265,65,'branco'],[1378,160,-30,'branco']],
  '-83,160': [[1165,40,-25,'prata'],[1120,112,-25,'prata'],[1078,338,70,'branco'],[950,397,-25,'branco'],[965,538,75,'vermelho'],[933,872,65,'branco','suv'],[958,1067,-28,'preto'],[930,1105,-28,'preto'],[907,1148,-25,'branco','suv'],[825,675,70,'azul'],[1295,370,65,'preto']],
  '-83,80': [[605,230,-50,'vermelho'],[702,393,72,'prata'],[547,640,60,'branco'],[195,1352,-30,'vermelho'],[1158,1075,72,'preto'],[950,990,-15,'vermelho'],[1040,835,-35,'branco'],[1090,1000,65,'branco','lancha'],[1388,185,-15,'branco']],
  '-83,0': [[858,227,65,'preto'],[643,595,65,'verde'],[530,805,65,'vermelho'],[458,948,65,'grafite','suv'],[362,1108,65,'prata'],[252,1297,65,'branco'],[830,692,-30,'branco'],[490,1210,72,'branco','lancha']],
  '-83,-80': [[43,308,72,'branco'],[395,1103,-30,'branco'],[640,1152,70,'branco'],[990,1055,68,'branco'],[1055,875,-10,'branco'],[1152,213,-20,'preto'],[1235,190,-25,'azul'],[1325,1145,88,'verde','suv'],[1052,665,63,'branco','betoneira'],[1245,410,62,'branco','suv']],
  '-83,-160': [[598,197,65,'branco'],[475,408,70,'preto'],[353,622,62,'vermelho'],[262,772,65,'preto'],[150,985,60,'azul'],[1165,965,-30,'vermelho'],[1278,1028,-25,'prata']],
  '-163,-160': [[765,55,65,'branco'],[505,502,70,'branco'],[165,425,-30,'branco'],[590,1085,-35,'azul','caminhao'],[1295,1355,65,'preto']],
  '-3,160': [[846,350,78,'branco'],[1230,400,-10,'branco'],[715,807,70,'prata'],[428,1307,65,'branco'],[360,388,-10,'preto']],
  '-3,80': [[1187,818,80,'branco'],[1385,405,68,'vermelho'],[1390,520,70,'branco'],[310,1100,-25,'preto'],[145,1258,60,'azul','suv'],[1018,1180,75,'preto'],[1375,640,-35,'preto']],
  '-3,0': [[597,555,68,'branco'],[547,637,62,'grafite'],[183,1262,68,'prata']],
  '-3,-80': [[185,80,-8,'preto'],[362,660,-30,'preto'],[1390,375,-22,'vermelho']],
  '-3,-160': [[407,1128,70,'branco'],[295,1350,68,'branco','suv'],[260,1130,55,'branco'],[115,1310,65,'branco'],[650,308,-5,'prata','suv']],
  '77,160': [[673,547,50,'branco'],[603,657,65,'preto'],[425,800,-30,'preto'],[232,1032,-30,'azul'],[222,1095,-30,'branco'],[68,1245,-25,'prata'],[52,1297,-30,'branco']],
  '77,80': [[410,718,60,'branco'],[1178,825,70,'preto']],
  '77,0': [[183,312,-60,'azul'],[122,385,-35,'preto'],[190,435,-35,'branco'],[290,507,-35,'preto','suv'],[347,570,-32,'prata'],[563,672,-25,'azul'],[921,510,70,'preto'],[876,587,65,'branco'],[832,668,65,'branco'],[685,925,68,'branco'],[457,1082,-5,'branco'],[63,1150,-30,'prata'],[143,1318,75,'branco']],
  '77,-80': [[285,240,60,'prata']],
};
const Z = {      // [nome, pontos em px]: ali nenhum muro, portao ou grade
  '-163,0': [['vagas do mercado azul', [560,330],[610,350],[800,430],[570,850],[370,765],[470,650],[590,430]], ['vagas do norte', [530,30],[700,170],[760,160],[830,0],[900,-150],[1100,-160],[1060,20],[870,300],[700,230]], ['vagas da praca', [420,850],[540,880],[330,1200],[120,1640],[-30,1640],[180,1230]]],
  '-163,80': [['patio do galpao', [1200,830],[1245,850],[1105,1100],[1055,1085]], ['carro na parede do anexo', [200,1070],[240,1050],[395,1160],[370,1190]], ['fundos do campo', [545,690],[565,700],[520,780],[500,770]]],
  '-163,-80': [['esquina aberta', [280,460],[340,480],[210,730],[140,720]]],
  '-83,160': [['frente com vagas', [900,920],[1000,960],[900,1280],[725,1290]], ['loja', [860,460],[905,480],[830,635],[780,610]], ['telhado do ginasio', [520,585],[700,570],[740,705],[520,620]]],
  '-83,80': [['calcada da loja', [580,320],[640,320],[960,500],[940,560],[590,370]], ['garagem aberta', [420,600],[480,610],[600,690],[570,720],[430,650]]],
  '-83,0': [['telhados na mata', [1150,205],[1330,300],[1320,330],[1140,245]]],
  '-83,-160': [['patio e casas', [615,420],[915,580],[900,610],[615,450]], ['laje', [585,480],[605,490],[555,580],[535,570]], ['patio', [145,380],[250,400],[300,530],[190,500],[140,480]]],
  '-3,-80': [['patio do carro', [385,590],[425,610],[355,740],[310,720]]],
  '-3,80': [['obra', [730,560],[980,680],[970,710],[725,600]]],
  '77,160': [['vagas do predio', [345,985],[320,960],[180,1180],[60,1390],[100,1410],[230,1205]]],
  '77,0': [['fim da rua', [990,-20],[1080,-20],[1080,250],[940,250],[960,100]]],
  '77,80': [['muros fora do lote', [115,760],[315,760],[320,1030],[115,1030]]],
};
const L = { suv: [4.5, 1.85], caminhao: [8.2, 2.4], betoneira: [9.6, 2.6], onibus: [9.4, 2.5], lancha: [8.6, 2.7] }, carros = [], zonas = [];
for (const [q, l] of Object.entries(Q)) for (const [x, y, ang, cor, tipo = 'carro'] of l) {
  const [a, b] = m(...q.split(',').map(Number), x, y); if (carros.some((c) => Math.hypot(c.x - a, c.y - b) < 1.6)) continue;
  const [c, w] = L[tipo] || [4.05, 1.75]; carros.push({ x: a, y: b, ang, cor, tipo, c, w });
}
for (const [q, l] of Object.entries(Z)) for (const [nome, ...p] of l) zonas.push({ nome, p: p.map(([x, y]) => m(...q.split(',').map(Number), x, y)) });
fs.writeFileSync('dados/entorno200.json', JSON.stringify({ carros, zonas })); console.log(carros.length, 'veiculos', zonas.length, 'areas abertas');
