// Encaixe R30. A rotação do lote continua no grupo predio, em main.js.
// Plantas, volumes selecionáveis, panoramas e dados comerciais continuam com o Lucas.
const parametros = new URLSearchParams(location.search);
export const anterior = parametros.get('modelo') === 'anterior';
export const detalhe = parametros.get('modelo') === 'detalhe';
export const arquivo = detalhe ? 'torre-r30-detalhe' : 'torre-r30';
export const vistaInicial = parametros.get('vista');
export async function carregarEdificio(carregar, comLeve) {
  if (!anterior) {
    try {
      const [torre, encontro] = await Promise.all([carregar(arquivo), carregar('encontro')]);
      encontro.name = 'Encontro do passeio';
      torre.add(encontro);
      torre.position.set(4.362, 0.290, 3.718);
      torre.rotation.y = Math.PI;
      torre.name = 'Tourmaline Tower | R30';
      torre.userData.revisao = 'R30';
      document.documentElement.dataset.torre = detalhe ? 'R30-detalhe' : 'R30';
      return torre;
    } catch (erro) {
      console.error('Falha ao carregar a R30. Exibindo o modelo anterior.', erro);
      const aviso = document.createElement('div');
      aviso.setAttribute('role', 'alert');
      aviso.style.cssText = 'position:fixed;right:12px;top:12px;background:#461b0c;color:white;padding:12px 18px;font:14px sans-serif;z-index:1000;border-radius:8px';
      aviso.textContent = 'R30 indisponível. Modelo anterior em exibição.';
      document.body.appendChild(aviso);
    }
  }
  document.documentElement.dataset.torre = 'anterior';
  return comLeve('torre');
}

export function materiaisEdificio(torre, noite, janelas) {
  if (torre.userData.revisao !== 'R30') return;
  const vistos = new Set();
  torre.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, id = m.userData.materialR30;
    if (m.transparent) o.castShadow = false;
    if (vistos.has(m)) return;
    vistos.add(m);
    luzDeFachada(m, id, noite);
    if (m.transparent) {
      m.depthWrite = false;
      m.forceSinglePass = true;
      m.envMapIntensity = id === 16 ? 1.45 : 0.88;
    }
    if (id === 2409) {
      janelas(m, 3.6, 3.24, 19.6, 0.5);
      m.emissive.set(0xffc27a);
      noite.push([m, 1.4]);
    }
    if ([14, 2300, 2310, 2428, 2439].includes(id)) {
      if (id === 2310) m.emissive.set(0xffe4ba);
      noite.push([m, id === 2300 ? 2.2 : 3.1, 0.24]);
    }
  });
}


// As luzes simuladas seguem o horário escolhido. Coordenadas locais da fachada em metros.
// A contribuição de luz se limita aos materiais da torre e preserva o céu e o bairro.
function luzDeFachada(m, id, noite) {
  const painel = id === 2309, marmo = id === 17, ripas = id === 2279;
  if (!painel && !marmo && !ripas) return;
  m.emissive.set(painel ? 0xffb65e : 0xffd599);
  noite.push([m, painel ? 1.42 : 0.72]);
  m.customProgramCacheKey = () => 'fachada-R30-' + id;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR30;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvR30 = position;');
    const atenuar = painel
      ? `float base = max(0.,vR30.y-6.04);
         float faixa = max(0.,vR30.y-10.18);
         float topo = step(10.18,vR30.y)*exp(-faixa*1.6)*step(5.2,abs(vR30.x-4.3));
         float acm = 0.07 + 0.9*exp(-base*1.43) + topo;
         totalEmissiveRadiance *= vR30.y > 100.0 ? 0.65 : vR30.y < 5.98 ? 0.09 : acm;`
      : marmo
      ? `float queda=clamp(3.38-vR30.y,0.,3.);
         float facho=abs(fract((vR30.x-0.4)/1.62)-0.5);
         float cone = 1.0-smoothstep(0.,0.06+queda*.23,facho);
         totalEmissiveRadiance *= step(17.48,vR30.z)*step(vR30.y,3.39)*exp(-queda*.92)*(.08+cone);`
      : `float distBorda=min(abs(vR30.y-3.65),abs(vR30.y-5.66));
         totalEmissiveRadiance *= step(18.9,vR30.z)*step(3.55,vR30.y)*step(vR30.y,5.72)*(.09+.63*exp(-distBorda*3.8));`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR30;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + atenuar);
  };
}
