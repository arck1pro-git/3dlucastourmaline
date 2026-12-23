import { ajustarEncontro } from './encontro.js';
import { anterior, detalhe, arquivo, vistaInicial, carregarEdificio, materiaisEdificio } from './torreR30.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { plantar, NOITE } from './verde.js';
import { estacionar } from './carros.js';
import { carregarFotos, realce, RUIDO } from './realismo.js';
import { criarMar } from './mar.js';
import { criarVidro } from './vidro.js';
import { criarPlaca } from './placa.js';
import { baixar, adiantar, foto360, enviar, texturasDe } from './rede.js';
import { aliviar, vigiar, soltar, escolherNiveis } from './leve.js';
import { criarRitmo } from './ritmo.js';
import { sol, FACES, bate, relogio, textoSol } from './sol.js';

const $ = (s) => document.querySelector(s), BASE = import.meta.env.BASE_URL, V3 = THREE.Vector3;
const celular = matchMedia('(max-width:760px)'), calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const num = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const COR = { livre: 0x7fb894, reservada: 0xe0b04f, vendida: 0xb5564a };
const NOME = { livre: 'Disponível', reservada: 'Reservada', vendida: 'Vendida' };
const hex = (st) => '#' + COR[st].toString(16);

// ---------------------------------------------------------------- cena
const renderer = new THREE.WebGLRenderer({ canvas: $('#cena'), antialias: true, stencil: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, celular.matches ? 1.5 : 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.localClippingEnabled = true;
// ordem de pintura (renderOrder): predios 0, copas 1, terreno 2, folhas 3, mar 4 e ceu 5. O que tampa vem antes, e a placa de video nem calcula o que fica escondido
renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());            // se o sistema derrubar a placa de video, abre de novo
const cena = new THREE.Scene(); cena.matrixWorldAutoUpdate = false; cena.fog = new THREE.Fog(0xb9cbd4, 900, 9500);
const camera = new THREE.PerspectiveCamera(36, 1, 2, 24000);
// a camera fica parada no angulo escolhido: arrastar so vira o olhar, a roda aproxima com a lente
const ctl = { target: new V3(), centro: new V3(), giro: 0, alt: 0, quer: null, solto: true };
const luz = new THREE.DirectionalLight(0xffffff, 3);
luz.castShadow = true; luz.shadow.mapSize.setScalar(celular.matches ? 2048 : 4096);
Object.assign(luz.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 10, far: 1300 });
luz.shadow.bias = -0.0004; luz.shadow.normalBias = 0.12;
luz.target.position.set(0, 25, 0);
const rebatida = new THREE.HemisphereLight(0xfff3e0, 0x8a7c68, 0.5); cena.add(luz, luz.target, rebatida);

const ceu = new THREE.Mesh(new THREE.SphereGeometry(12000, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { alto: { value: new THREE.Color() }, baixo: { value: new THREE.Color() }, brilho: { value: new THREE.Color() }, sol: { value: new V3() } },
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 alto,baixo,brilho,sol; varying vec3 d; ${RUIDO}
    float nuvem(vec2 p){ float f=0.,a=.5; for(int i=0;i<5;i++){ f+=a*ruido(vec3(p,float(i)*7.)); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return f; }
    void main(){
      vec3 n=normalize(d); vec3 c=mix(baixo,alto,pow(clamp(n.y,0.,1.),.5)); float s=max(dot(n,sol),0.);
      if(n.y>0.){ vec2 q=n.xz/(n.y+.11); float w=nuvem(q*vec2(.55,.9)+3.), v=nuvem(q*vec2(1.5,3.2)+w*1.6); float dens=smoothstep(.47,.80,w*.62+v*.42)*smoothstep(.015,.16,n.y);
        vec3 cn=baixo*.92+brilho*(.10+.35*pow(s,3.))+alto*.08; c=mix(c,cn,dens*.62); }                    // nuvens altas e finas
      c+=brilho*(pow(s,7.)*.3+pow(s,1400.)*5.); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
ceu.renderOrder = 5; cena.add(ceu);
// o reflexo dos vidros vem do proprio ceu, recalculado quando o sol muda
const pmrem = new THREE.PMREMGenerator(renderer), cenaCeu = new THREE.Scene(); let ambiente;
const chaoCeu = new THREE.Mesh(new THREE.CircleGeometry(9000, 32).rotateX(-Math.PI / 2).translate(0, -200, 0), new THREE.MeshBasicMaterial());

const predio = new THREE.Group(); predio.position.set(7.1, 0, -0.2); predio.rotation.y = Math.PI / 3;
cena.add(predio); predio.updateMatrixWorld();
let mar;
const plano = new THREE.Plane(new V3(0, -1, 0), 1e4);      // corta a torre no andar escolhido

// ---------------------------------------------------------------- estado
const diaDoAno = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
const HOJE = diaDoAno(new Date());
const E = { modo: 'predio', aba: 'modo', dia: HOJE, hora: 16, andar: 14, abrir: 0, un: null, pano: null };
// luz da demonstracao: sol a 7 graus no fim da tarde. No verao e 18h30; no inverno, quando 18h30 ja e noite, a hora recua e a luz continua igual
const FIM = '7'; E.hora = horaDe(FIM);
const fimDoDia = () => { const h = horaDe(FIM); if (Math.abs(E.hora - h) > 0.01) { E.hora = h; aplicarSol(); } };
let dados, niveis = [], torre, modelos = {}, unidades = [], sujo = true, anim = null, verde, planta = false, pronto = false;
const noite = [];
const pedir = () => { sujo = true; };
const sombra = () => { renderer.shadowMap.needsUpdate = true; pedir(); };
const nivelDe = (a) => niveis.find((n) => n.numero === a), nivel = () => nivelDe(E.andar);

// ---------------------------------------------------------------- carga
const leitor = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), prog = {};
let passou = 0; const andamento = (v) => { v = passou = Math.max(passou, v); $('#carga .espera b').style.transform = `scaleX(${v / 100})`; $('#carga .espera output').textContent = Math.round(v) + '%'; };
const carregar = (n) => baixar(`${BASE}modelos/${n}.glb`, (lidos) => {
  prog[n] = lidos; andamento(Math.min(90, ((prog[arquivo] || prog.torre || 0) + (prog.bairro || 0)) / (anterior ? 3.72e5 : detalhe ? 5.9e5 : 4.95e5)));                       // os 10% finais sao a montagem da cena
}).then((b) => leitor.parseAsync(b, '')).then((g) => g.scene);
const comLeve = (n) => carregar(n).then((g) => aliviar(`${BASE}modelos/${n}.lod`, g));
// o que entra na cena fica parado: a posicao e calculada uma vez so
const assentar = (o) => { cena.add(o); cena.updateMatrixWorld(true); vigiar(o); soltar(o); mar?.marcar(cena); };

const ACENDE = {
  vidro_fachada: [0xffc27a, 0.5], champagne_led: [0xffd08a, 3], torre_led: [0xffe2b0, 3.2], podio_letras: [0xffd9a0, 2.2],
  podio_arandela: [0xffd9a0, 3], casa_vidro: [0xffbd70, 0.9], casa_vidro_longe: [0xffbd70, 0.9], terraco_agua: [0x2aa6c8, 0.5],
};
function preparar(raiz) {
  raiz.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, n = m.name; o.castShadow = o.receiveShadow = true;
    if (m.map) m.map.anisotropy = 8;
    if (n.startsWith('vidro_')) m.envMapIntensity = 1.7;
    if (n === 'vidro_fachada') janelas(m, 3.6, 3.24, 19.6, 0.5); if (n.startsWith('casa_vidro')) janelas(m, 2.6, 2.9, -30, 0.62);
    if (/^regiao|^chao_/.test(n)) o.renderOrder = 2; if (/^regiao|^chao/.test(n)) realce(m, /^regiao/.test(n) ? 'terreno' : 'chao');
    if (/GRAMA/.test(n)) { m.map = null; m.color.set(0x4c6632); }                  // jardineiras do embasamento
    if (n === 'terraco_agua' || n === 'terraco_deck') piso(m, n === 'terraco_agua');
    if (n.startsWith('vila')) realce(m, 'casa');
    if (n === 'vidro_guarda') { o.castShadow = false; m.depthWrite = false; }
    if (ACENDE[n]) { m.emissive = new THREE.Color(ACENDE[n][0]); m.emissiveMap = null; m.emissiveIntensity = 0; noite.push([m, ACENDE[n][1]]); }
    else if (n.startsWith('podio_')) m.emissiveIntensity = 0;
  });
  return raiz;
}
// piscina com pastilha e agua em movimento congelado; deck em reguas (nos eixos do predio)
function piso(m, agua) {
  m.roughness = agua ? 0.06 : 0.75; m.metalness = 0; m.color.set(0xffffff); m.customProgramCacheKey = () => 'piso' + agua;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <project_vertex>', '#include <project_vertex>\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMundo;${RUIDO}\nfloat onda(vec2 p){return ruido(vec3(p*1.7,1.))*.6+ruido(vec3(p*4.3,5.))*.3+ruido(vec3(p*9.,9.))*.1;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q=vMundo.xz-vec2(7.1,-.2); q=vec2(q.x*.5-q.y*.866,q.x*.866+q.y*.5); ` + (agua
        ? `vec2 z=q+(vec2(onda(q),onda(q+7.))-.5)*.35, w=fwidth(z*5.)+.02, g=abs(fract(z*5.)-.5); float junta=max(smoothstep(.46-w.x,.46+w.x,g.x),smoothstep(.46-w.y,.46+w.y,g.y))*(1.-smoothstep(.3,.9,max(w.x,w.y)));
        float caco=ruido(vec3(floor(z*5.)*3.7,2.)), luzes=pow(1.-abs(onda(q*1.3+3.)-.5)*2.,9.); diffuseColor.rgb=mix(vec3(.02,.21,.25),vec3(.05,.36,.38),caco)*(1.-junta*.25)+vec3(.10,.2,.19)*luzes;`
        : `float t=q.x/.14, v=ruido(vec3(q.x*26.,q.y*1.3,floor(t))), j=smoothstep(.44,.5,abs(fract(t)-.5))*(1.-smoothstep(.3,.9,fwidth(t))); diffuseColor.rgb=mix(vec3(.25,.135,.07),vec3(.40,.235,.13),v*.7+.3*ruido(vec3(floor(t)*5.3)))*(1.-.6*j);`));
    if (agua) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'if(abs((inverseTransformDirection(normal,viewMatrix)).y)>.8){ float e=.05,n0=onda(q); normal=normalize(normal+(viewMatrix*vec4((n0-onda(q+vec2(e,0.)))*1.1,0.,(n0-onda(q+vec2(0.,e)))*1.1,0.)).xyz); }');
  };
}
// a noite cada janela acende ou nao, sorteada por andar e trecho de fachada
function janelas(m, lado, alto, base, corte) {
  m.customProgramCacheKey = () => `janela${lado}`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <project_vertex>', '#include <project_vertex>\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;').replace('#include <emissivemap_fragment>',
      `vec3 cel=floor(vec3(vMundo.x/${lado.toFixed(2)},(vMundo.y-.5)/${alto.toFixed(2)},vMundo.z/${lado.toFixed(2)})); float sorte=fract(sin(dot(cel,vec3(12.98,78.23,37.72)))*43758.54);
      totalEmissiveRadiance*=step(${base.toFixed(1)},vMundo.y)*step(${corte.toFixed(2)},sorte)*step(abs(normalize(cross(dFdx(vMundo),dFdy(vMundo))).y),.6)*(.45+sorte*.75);`);
  };
}
const json = (u) => fetch(BASE + u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });

// a apresentacao toca inteira; quem ja viu pode tocar na tela para pular
function entrar() {
  const c = $('#carga'), ini = performance.getEntriesByName('first-paint')[0]?.startTime || 0, fim = () => c.classList.add('fim');
  andamento(100); $('#carga .espera span').textContent = 'Tudo pronto'; c.onclick = fim; setTimeout(fim, calmo ? 1200 : Math.max(0, ini + 6400 - performance.now()));
}
async function iniciar() {
  try {
    const [t, b, s, p, , w] = await Promise.all([carregarEdificio(carregar, comLeve), comLeve('bairro'), json('dados/site.json'), json('modelos/pavimentos.json'), carregarFotos(BASE, celular.matches, renderer), criarMar(BASE, ceu.material.uniforms, luz, cena.fog)]);
    mar = w; mar.o.renderOrder = 4; cena.add(mar.o);
    dados = s; niveis = p.niveis.filter((n) => n.classe === 'tipo').map((n) => ({ ...n, y: n.base + p.eixos.dy }));
    if (t.userData.revisao === 'R30') {
      ajustarEncontro(b, t.getObjectByName('Encontro do passeio'));
    }
    torre = preparar(t); predio.add(torre); cena.add(preparar(b));
    torre.traverse((o) => { if (o.isMesh) { o.material.clippingPlanes = [plano]; o.material.clipShadows = true; o.castShadow = o.material.name !== 'vidro_guarda'; } });
    materiaisEdificio(torre, noite, janelas);
    const arrumar = (b) => b.traverse((o) => {
      if (!o.isMesh) return; const m = o.material;
      if (/^regiao|^chao|casa_vidro/.test(m.name + o.name)) o.castShadow = false;
      if (m.name === 'chao') { m.transparent = true; m.forceSinglePass = true; m.depthWrite = true; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
    }); arrumar(b);
    [verde] = await Promise.all([plantar(leitor, BASE, cena, celular.matches), estacionar(leitor, BASE, cena, t.userData.revisao === 'R30')]); cena.updateMatrixWorld(true); vigiar(torre); vigiar(b); soltar(torre); soltar(b); mar.marcar(cena); aplicarSol(); modo('predio', true);
    if (vistaInicial && FOTOS.some(f => f[0] === vistaInicial)) angulo(vistaInicial, true);
    await enviar(renderer, texturasDe(cena)); await renderer.compileAsync(cena, camera); sentir(); pronto = true; pedir(); entrar();            // so mostra com tudo compilado: a primeira volta ja sai lisa
    comLeve('bairro_longe').then(async (l) => {
      preparar(l); arrumar(l); await enviar(renderer, texturasDe(l)); await renderer.compileAsync(l, camera, cena); const partes = []; l.traverse((o) => { if (o.isMesh) { partes.push(o); o.visible = false; } }); assentar(l);
      const abrir = () => { for (const o of partes.splice(0, 24)) o.visible = true; pedir(); if (partes.length) requestAnimationFrame(abrir); else sombra(); }; abrir();      // entra aos poucos, sem soluco
    }).catch(console.error);
    const [a, d, u] = await Promise.all([carregar('pavimento_tipo'), carregar('pavimento_dif'), carregar('unidades')]);
    modelos = { tipo: preparar(a), dif: preparar(d) };
    for (const m of [a, d]) m.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; });
    u.updateMatrixWorld(true);
    u.traverse((o) => {
      if (!o.isMesh) return; const x = o.userData, id = `${x.andar}${x.final}`;
      o.visible = false;                                                       // o volume so serve para o mouse achar a unidade
      unidades.push({ ...x, id, o, cx: new THREE.Box3().setFromObject(o), faces: x.face.split('/'), st: dados.status[id] || 'livre' });
    });
    predio.add(u); for (const m of Object.values(modelos)) await enviar(renderer, texturasDe(m)), await renderer.compileAsync(m, camera, cena); pintar(); montar();
  } catch (e) {
    console.error(e); $('#carga').classList.remove('fim');
    $('#carga').classList.add('erro'); $('#carga .espera span').textContent = 'A maquete não carregou. Recarregue a página para tentar de novo.';
  }
}

// ---------------------------------------------------------------- sol e noite
const cor = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k), suave = THREE.MathUtils.smoothstep;
function aplicarSol() {
  const s = sol(E.dia, E.hora), g = s.alt * 180 / Math.PI, d = new V3(...s.dir), u = ceu.material.uniforms;
  const dia = suave(g, -7, 9), baixo = 1 - suave(g, 2, 26), lua = g < -3;
  u.sol.value.copy(d);
  u.alto.value = cor(0x070c18, 0x3f7fb8, dia);
  u.baixo.value = cor(0x141c2c, 0xc4dbe6, dia).lerp(new THREE.Color(0xf0a868), baixo * dia * 0.62);
  u.brilho.value = cor(0x000000, 0xfff0d2, dia).lerp(new THREE.Color(0xff9a4d), baixo * dia);
  luz.position.copy(lua ? new V3(-0.5, 0.75, 0.35) : d.clone().setY(Math.max(d.y, 0.03))).normalize().multiplyScalar(650).add(foco);
  luz.color.copy(lua ? new THREE.Color(0x8ca6d8) : cor(0xfff4e2, 0xff9d55, baixo));
  luz.intensity = lua ? 0.9 : 3.6 * suave(g, -1.5, 12);
  cena.fog.color.copy(u.baixo.value); renderer.toneMappingExposure = 1.12 + (1 - dia) * 0.45; rebatida.intensity = 0.12 + 0.55 * dia;
  NOITE.value = 1 - suave(g, -5, 6);
  noite.forEach(([m, i, base = 0]) => { m.emissiveIntensity = base + (i - base) * (1 - suave(g, -4, 5)); });
  chaoCeu.material.color.set(0x6f7563).multiplyScalar(0.05 + 0.75 * dia);
  mar?.sol(); cenaCeu.add(ceu, chaoCeu); const novo = pmrem.fromScene(cenaCeu, 0, 1, 20000); cena.add(ceu);
  ambiente?.dispose(); ambiente = novo; cena.environment = novo.texture; cena.environmentIntensity = 0.55 + 1.6 * (1 - dia);
  sombra();
}

// ---------------------------------------------------------------- camera (posicoes nos eixos do predio; a frente e -z)
const loc = (x, y, z) => predio.localToWorld(new V3(x, y, z));
function mirar(alvo) {                                              // aponta e guarda giro e altura do olhar
  const d = alvo.clone().sub(camera.position), r = d.length(); ctl.target.copy(alvo); camera.lookAt(alvo);
  ctl.giro = Math.atan2(d.x, -d.z); ctl.alt = Math.asin(d.y / r);
}
function lente(v) { camera.fov = v; camera.updateProjectionMatrix(); }
function voar(pos, alvo, ja, fov = 36) {
  ctl.quer = null; ctl.centro.copy(alvo); ctl.fov = fov;
  if (calmo || ja) { anim = null; camera.position.copy(pos); lente(fov); mirar(alvo); return pedir(); }
  const a = new THREE.Spherical().setFromVector3(camera.position.clone().sub(alvo)), b = new THREE.Spherical().setFromVector3(pos.clone().sub(alvo));
  b.theta = a.theta + Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
  const v = camera.getWorldDirection(new V3()); anim = { a, b, v0: v, v1: alvo.clone().sub(pos).normalize(), f0: camera.fov, f1: fov, pos, alvo, ini: performance.now(), ms: 1700 };
}
// a sombra detalhada acompanha o que a camera olha: a torre de longe, a quadra de perto
const foco = new V3(0, 25, 0);
function focar() {
  const d = (anim?.pos || camera.position).distanceTo(ctl.centro), l = Math.min(230, Math.max(110, d * 0.75)), c = luz.shadow.camera, a = ctl.centro, longe = Math.hypot(a.x, a.z) > 90 || d < 60;
  const x = longe ? Math.round(a.x / 30) * 30 : 0, z = longe ? Math.round(a.z / 30) * 30 : 0, r = longe ? Math.round(l / 40) * 40 : 190;
  if (x === foco.x && z === foco.z && r === c.right) return;
  luz.position.sub(foco); foco.set(x, longe ? 0 : 25, z); luz.position.add(foco); luz.target.position.copy(foco); luz.target.updateMatrixWorld();
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r }); c.updateProjectionMatrix(); sombra();
}
// modo girar: a torre fica no centro e arrastar leva a camera em volta dela
const EIXO = [0, 50, 0], girando = (t, p) => [t, THREE.MathUtils.clamp(p, 0.42, 1.5)];
function orbitar(liga) {
  E.orbita = liga; ctl.quer = null; marcar(); if (!liga) return mirar(ctl.target.clone());
  const alvo = loc(...EIXO), s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(alvo)), [t, p] = girando(s.theta, THREE.MathUtils.clamp(s.phi, 1.1, 1.42));
  E.angulo = null; marcar(); voar(new V3().setFromSphericalCoords(celular.matches ? 370 : 245, p, t).add(alvo), alvo);
}
function passoOrbita() {
  if (!ctl.quer) return; const alvo = loc(...EIXO), s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(alvo)), k = calmo ? 1 : 0.2;
  const [t, p] = ctl.quer, dt = Math.atan2(Math.sin(t - s.theta), Math.cos(t - s.theta)), dp = p - s.phi; s.theta += dt * k; s.phi += dp * k;
  if (Math.abs(dt) + Math.abs(dp) < 3e-4) ctl.quer = null;
  camera.position.setFromSpherical(s).add(alvo); mirar(alvo); pedir();
}
function virar(dx, dy) {
  if (anim) return;
  if (E.orbita) { if (!ctl.quer) { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(loc(...EIXO))); ctl.quer = [s.theta, s.phi]; } ctl.quer = girando(ctl.quer[0] + dx, ctl.quer[1] - dy); return pedir(); }
  const q = ctl.quer ??= [ctl.giro, ctl.alt];
  q[0] += dx; q[1] = THREE.MathUtils.clamp(q[1] + dy, -1.35, 0.7); pedir();
}
function passoOlhar() {                                               // segue o gesto com leve amortecimento
  if (!ctl.quer) return; const [g, h] = ctl.quer, k = calmo ? 1 : 0.22; ctl.giro += (g - ctl.giro) * k; ctl.alt += (h - ctl.alt) * k;
  if (Math.abs(g - ctl.giro) + Math.abs(h - ctl.alt) < 2e-4) { ctl.giro = g; ctl.alt = h; ctl.quer = null; }
  const c = Math.cos(ctl.alt); ctl.target.set(Math.sin(ctl.giro) * c, Math.sin(ctl.alt), -Math.cos(ctl.giro) * c).multiplyScalar(100).add(camera.position); camera.lookAt(ctl.target); pedir();
}
{
  const dedos = new Map(), el = renderer.domElement; let vao = 0;
  const zoom = (k) => { const c = E.pano ? camPano : camera; c.fov = THREE.MathUtils.clamp(c.fov * k, 18, E.pano ? 72 : 58); c.updateProjectionMatrix(); pedir(); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); vao = 0; });
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => { dedos.delete(e.pointerId); vao = 0; });
  el.addEventListener('pointermove', (e) => {
    const p = dedos.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 2) { const [a, b] = [...dedos.values()], v = Math.hypot(a[0] - b[0], a[1] - b[1]); if (vao) zoom(vao / v); vao = v; return; }
    const g = (E.pano ? camPano : camera).fov * Math.PI / 180 / innerHeight;                       // o ponto agarrado acompanha o mouse
    if (E.pano) { olha.az -= dx * g * 57.3; olha.alt = THREE.MathUtils.clamp(olha.alt + dy * g * 57.3, -70, 70); pedir(); } else { const v = E.orbita ? 3.4 / innerHeight : g; virar(-dx * v, dy * v); }
  });
  el.addEventListener('wheel', (e) => { e.preventDefault(); if (!anim) zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0012)); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => {
    const t = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!t) return; e.preventDefault();
    if (E.pano) { olha.az += t[0] * 5; olha.alt = THREE.MathUtils.clamp(olha.alt + t[1] * 4, -70, 70); pedir(); } else virar(t[0] * (E.orbita ? 0.2 : 0.09), t[1] * 0.06);
  });
}
function enquadrar(ja) {
  const c = celular.matches, k = c ? 1.55 : 1, y = nivel().y;
  if (planta && E.un) {
    const m = E.un.cx.getCenter(new V3()), s = E.un.cx.getSize(new V3()), h = Math.max(s.x, s.z) * (c ? 3 : 2.3), dz = 0;
    return voar(loc(m.x, y + h, m.z + dz - h * 0.12), loc(m.x, y, m.z + dz), ja);
  }
  E.angulo = null; E.orbita = false; marcar(); const lado = (f, d, h, alvo) => { const t = FACES[f] * Math.PI / 180; voar(new V3(Math.sin(t) * d * k, h * k, -Math.cos(t) * d * k).add(predio.position), loc(0, alvo, 0), ja); };
  if (E.modo === 'sol' && E.lado) return lado(E.lado, 250, 95, 45);
  if (E.modo === 'predio') voar(loc(-95 * k, 62 * k, -215 * k), loc(0, c ? 50 : 47, 0), ja);
  if (E.modo === 'sol') voar(loc(-205 * k, 165 * k, -175 * k), loc(0, 34, 0), ja);
  if (E.modo === 'andares') voar(loc(-17 * k, y + (E.abrir > 0.02 ? 30 : 38) * k, -46 * k), loc(0, y + (E.abrir > 0.02 ? 8 : -1), -1), ja);
}

// angulos tirados das fotos do lancamento: [id, nome, posicao, alvo, luz, lente, mundo]. Eixos do predio (frente = -z), ou do terreno quando "mundo".
// luz: a hora da foto original, hoje usada so na noite; os outros angulos seguem FIM. numero = hora; texto = altura do sol a tarde em graus, para o por do sol cair certo em qualquer epoca do ano
const ANGULOS = [['O prédio', [
  ['frente', 'Frente', [0, 9, -212], [0, 51, 0], 15], ['noite', 'Noite', [-70, 7, -186], [0, 52, 0], '-3.5'], ['base', 'Embasamento', [0, 11, -62], [0, 13.5, 0], 16.5, 40],
  ['serra', 'Serra', [0, 118, -350], [0, 52, 0], 15.5], ['cidade', 'Cidade', [-300, 128, -70], [0, 48, 0], 9], ['baia', 'Baía', [250, 135, 160], [0, 52, 0], 10],
  ['topo', 'Topo e mar', [-85, 116, -62], [6, 92, 0], 14], ['tarde', 'Fim de tarde', [84, 117, 78], [0, 95, 0], '7']]],
['A vista de cima', [
  ['rooftop', 'Rooftop', [-13.6, 106.6, -5.4], [0.5, 101.2, -14], 10.5, 60], ['piscina', 'Piscina', [-10, 102.4, -10], [6, 98.8, -11.2], '14', 60], ['mar', 'Mar', [0, 103, -17.5], [420, 20, -420], 10, 50],
  ['praia', 'Praia e centro', [0, 80, -19], [20, 34, -500], '12', 50], ['vale', 'Vale e serra', [-19, 80, 0], [-600, 20, 40], 16, 50]]],
['Visto do bairro', [
  ['rio', 'Do rio', [-300, -2, -150], [0, 45, 0], 16, 36, 1], ['praia_dia', 'Beira-mar', [-560, 26, -650], [-880, -14, -1010], 16, 46, 1], ['orla', 'Da orla', [-391, -13.5, -596], [0, 34, 0], 16, 26, 1], ['alto', 'Orla do alto', [-560, 70, -760], [-30, 20, -60], 10, 36, 1]]]];
const GUARDADOS = ['Visto do bairro'];                              // vistas fora do ar por enquanto: tirar daqui para voltarem
const FOTOS = ANGULOS.flatMap((g) => g[1]);
function horaDe(l) { if (typeof l === 'number') return l; let h = 12; while (h < 21 && sol(E.dia, h).alt * 180 / Math.PI > +l) h += 0.05; return h; }
function angulo(id, ja = false) {
  const [, , p, a, l, lente = 36, mundo] = FOTOS.find((f) => f[0] === id), k = celular.matches && lente < 45 ? 1.35 : 1, ir = mundo ? (...v) => new V3(...v) : loc, A = ir(...a), h = horaDe(id === 'noite' ? l : FIM);
  if (Math.abs(E.hora - h) > 0.01) { E.hora = h; aplicarSol(); } E.angulo = id; E.orbita = false; voar(ir(...p).sub(A).multiplyScalar(k).add(A), A, ja, lente); marcar();
}
const marcar = () => { $('#painel [data-girar]')?.setAttribute('aria-pressed', !!E.orbita); document.querySelectorAll('#painel [data-foto]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.foto === E.angulo)); };

// ---------------------------------------------------------------- andares e unidades
const feitos = new Map();
function andarDe(n) {
  if (!feitos.has(n.numero)) { const g = (n.glb.includes('tipo09') ? modelos.dif : modelos.tipo).clone(); feitos.set(n.numero, g); predio.add(g); mar?.marcar(cena); }
  return feitos.get(n.numero);
}

function montar() {
  feitos.forEach((g) => { g.visible = false; }); plano.constant = 1e4;
  if (E.modo === 'andares' && modelos.tipo) {
    const aberto = E.abrir > 0.02 && !planta, faixa = aberto ? niveis.filter((n) => n.numero >= E.andar && n.numero < E.andar + 5) : [nivel()];
    faixa.forEach((n, i) => { const g = andarDe(n); g.visible = true; g.traverse((o) => { if (o.isMesh) o.castShadow = !aberto; }); g.position.y = n.y + (aberto ? i * E.abrir * 5 : 0); });
    plano.constant = nivel().y + (aberto ? -0.35 : torre.userData.revisao === 'R30' ? -0.05 : 1.5);
  }
  destacar(); sombra();
}

// destaque dourado da unidade apontada e da escolhida; o predio na frente dela continua cobrindo o que cobriria de verdade
const cubo = new THREE.BoxGeometry(1, 1, 1), fio = new THREE.EdgesGeometry(cubo);
const destaques = [0.85, 0.72].map((opacity) => {
  const g = new THREE.Group(), jeito = { transparent: true, depthWrite: false, toneMapped: false, fog: false };
  g.add(new THREE.Mesh(cubo, new THREE.MeshBasicMaterial({ color: 0xffc23a, opacity, ...jeito })), new THREE.LineSegments(fio, new THREE.LineBasicMaterial({ color: 0xffe9a8, ...jeito })));
  g.children.forEach((o) => { o.renderOrder = 8; }); g.visible = false; predio.add(g); return g;
});
let apontada = null;
function destacar() {
  const vale = E.modo !== 'andares'; if (!vale) apontada = null;                       // nos andares a planta aberta ja mostra cada unidade
  [E.un, apontada === E.un ? null : apontada].forEach((u, i) => {
    const g = destaques[i]; g.visible = !!u && vale; if (!g.visible) return;
    u.cx.getCenter(g.position); u.cx.getSize(g.scale).add(new V3(0.5, 0.1, 0.5));
  });
  renderer.domElement.style.cursor = apontada ? 'pointer' : ''; rotular(); pedir();
}
let rot = [];
const cotas = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd9b77c, depthTest: false }));
cotas.renderOrder = 9; cotas.frustumCulled = false; predio.add(cotas);
function rotular() {
  rot = []; $('#rotulos').replaceChildren(); cotas.visible = false;
  if (!unidades.length) return;
  const por = (html, p, cls = '') => { const d = document.createElement('div'); d.innerHTML = html; d.className = cls; $('#rotulos').append(d); rot.push([d, p]); };
  if (E.modo !== 'andares') {
    for (const u of new Set([E.un, apontada])) if (u) por(`${u.id}<small>${u.tipologia}, ${num(u.area)} m²</small>`, u.cx.getCenter(new V3()).setY(u.cx.max.y), 'un');
    return;
  }
  const y = nivel().y + 1.7;
  if (planta && E.un) {
    const { min: a, max: b } = E.un.cx, x = b.x + 0.7, z = b.z + 0.7, t = 0.3; cotas.visible = true;
    const seg = [[a.x, z, b.x, z], [a.x, z - t, a.x, z + t], [b.x, z - t, b.x, z + t], [x, a.z, x, b.z], [x - t, a.z, x + t, a.z], [x - t, b.z, x + t, b.z]];
    cotas.geometry.dispose(); cotas.geometry = new THREE.BufferGeometry().setFromPoints(seg.flatMap(([p, q, r, s]) => [new V3(p, y, q), new V3(r, y, s)]));
    por(num(b.x - a.x + 0.1) + ' m', new V3((a.x + b.x) / 2, y, z), 'cota'); por(num(b.z - a.z + 0.1) + ' m', new V3(x, y, (a.z + b.z) / 2), 'cota');
    return;
  }
  for (const u of unidades) if (u.andar === E.andar) por(`${u.id}<small>${num(u.area)} m²</small>`, u.cx.getCenter(new V3()).setY(y));
}
const P = new V3();
function posRotulos() {
  for (const [d, p] of rot) {
    predio.localToWorld(P.copy(p)).project(camera);
    const x = (P.x + 1) / 2 * innerWidth, y = (1 - P.y) / 2 * innerHeight; d.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    d.style.visibility = P.z < 1 && !vidro.cobre(x, y) ? '' : 'hidden';
  }
}

const raio = new THREE.Raycaster(); let toque = null;
renderer.domElement.addEventListener('pointerdown', (e) => { toque = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!toque || Math.hypot(e.clientX - toque[0], e.clientY - toque[1]) > 6 || E.pano || planta) return;
  escolher(unidadeEm(e));
});
function unidadeEm(e) {
  const lista = E.modo === 'andares' ? unidades.filter((u) => u.andar === E.andar) : unidades;
  raio.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const a = raio.intersectObjects(lista.map((u) => u.o), false)[0];
  return a ? lista.find((u) => u.o === a.object) : null;
}
const apontar = (u) => { if (u !== apontada) { apontada = u; destacar(); } };
let sobre = null;                                                       // o mouse manda centenas de eventos por segundo; basta procurar a unidade uma vez por quadro
renderer.domElement.addEventListener('pointermove', (e) => { sobre = E.modo !== 'andares' && e.pointerType !== 'touch' && !e.buttons && !E.pano && !anim ? e : null; });
renderer.domElement.addEventListener('pointerleave', () => { sobre = null; apontar(null); });

// ---------------------------------------------------------------- interface
const op = (nome, itens, atual) => `<div class="op" role="group">${itens.map(([v, t]) =>
  `<button data-${nome}="${v}" aria-pressed="${String(atual ?? '') === String(v)}">${t}</button>`).join('')}</div>`;
const EPOCAS = [[HOJE, 'Hoje'], ...[[172, 'Inverno'], [264, 'Primavera'], [355, 'Verão']].filter(([d]) => Math.abs(d - HOJE) > 5)];
const PAINEL = {
  info: () => { const n = {}; for (const u of unidades) n[u.tipologia] = (n[u.tipologia] || 0) + 1; const tipos = ['Studio', '1 dorm', '2 dorm', '3 dorm'].filter((t) => n[t]);
    return `<h2>O prédio em números</h2><dl class="info"><div><dt>Unidades</dt><dd>156</dd></div><div><dt>Andares de moradia</dt><dd>24</dd></div>
      <div><dt>Áreas</dt><dd>42 a 128 m²</dd></div><div><dt>Altura</dt><dd>107 m</dd></div></dl>
      ${tipos.length ? `<div class="rot">Unidades por tipologia</div><dl class="info">${tipos.map((t) => `<div><dt>${t}</dt><dd>${n[t]}</dd></div>`).join('')}</dl>` : ''}`; },
  predio: () => `<h2>O prédio no bairro, com a baía ao fundo</h2><p>${matchMedia('(hover: hover)').matches ? 'Passe o mouse no prédio para ver as unidades e clique para abrir. Arraste para olhar em volta.' : 'Toque no prédio para ver uma unidade. Arraste para olhar em volta.'}</p>
    <button class="girar" data-girar="1" aria-pressed="${!!E.orbita}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M9 6.5 12 4l3 2.5M20 13.5c0 2.5-3.6 4.5-8 4.5s-8-2-8-4.5M20 13.5l-2.4 1.2M20 13.5l1.4 2.2"/></svg><span>Girar ao redor<small>O Turmalina no centro, por todos os lados</small></span></button>
    ${ANGULOS.filter(([g]) => !GUARDADOS.includes(g)).map(([g, l]) => `<div class="rot">${g}</div><div class="fotos">${l.map(([id, t]) => `<button data-foto="${id}" aria-pressed="${E.angulo === id}"><img src="${BASE}angulos/${id}.jpg" alt="">${t}</button>`).join('')}</div>`).join('')}`,
  sol: () => { const s = sol(E.dia, E.hora); return `<h2>O sol em cada face, hora a hora</h2>
    <label for="hora">Horário <output>${relogio(E.hora)}</output></label><input id="hora" type="range" min="5" max="21" step="0.25" value="${E.hora}">
    <div class="rot">Época do ano</div>${op('dia', EPOCAS, E.dia)}
    <ul class="faces">${Object.keys(FACES).map((f) => `<li class="${bate(s, f) ? 'on' : ''}"><button data-lado="${f}">${f}<span>${textoSol(E.dia, f)}</span></button></li>`).join('')}</ul>
    <p>Toque em uma face para ver a torre daquele lado.</p>
    <p class="aviso">Posição real do sol em Porto Belo. Os horários não descontam a sombra do morro e dos vizinhos.</p>`; },
  andares: () => `<h2>${E.andar}º andar</h2><p>${nivel().glb.includes('tipo09') ? 'Cinco unidades, duas delas de 3 dormitórios.' : 'Sete unidades, de studio a 2 dormitórios.'} Piso a ${Math.round(nivel().y)} m da rua.</p>
    <div class="rot">Escolha o andar</div><div class="andares">${niveis.map((n) => `<button data-andar="${n.numero}" aria-pressed="${n.numero === E.andar}">${n.numero}</button>`).join('')}</div>
    <label for="abrir">Abrir andar por andar</label><input id="abrir" type="range" min="0" max="1" step="0.02" value="${E.abrir}">
    <p>Toque em uma unidade para ver os detalhes.</p>`,
  unidade: () => { const u = E.un, tour = doAp(u).length;
    const zap = dados.whatsapp ? `<a class="p" target="_blank" rel="noopener" href="https://wa.me/${dados.whatsapp}?text=${encodeURIComponent(`Olá! Quero agendar uma visita para conhecer a unidade ${u.id} do Tourmaline Tower.`)}">Agendar visita</a>` : '';
    return `<div class="unidade">${planta ? '' : '<button class="volta" data-a="fechar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Voltar</button>'}
      <figure><img src="${BASE}unidades/${u.final}.jpg" alt="Interior mobiliado"><figcaption>Imagem ilustrativa</figcaption></figure>
      <h2>Unidade ${u.id}</h2><span class="est" style="--st:${hex(u.st)}">${NOME[u.st]}${dados.statusDeExemplo ? ' (exemplo)' : ''}</span>
      <dl><div><dt>Área</dt><dd>${num(u.area)} m²</dd></div><div><dt>Tipologia</dt><dd>${u.tipologia}</dd></div>
      <div><dt>Andar</dt><dd>${u.andar}º</dd></div><div><dt>Altura do piso</dt><dd>${Math.round(nivelDe(u.andar).y)} m</dd></div></dl>
      <div class="rot">Sol na unidade</div><ul class="faces">${u.faces.map((x) => `<li>${x}<span>${textoSol(E.dia, x)}</span></li>`).join('')}</ul>
      <div class="acoes">${zap}${tour ? '<button class="p" data-a="ambientes">Entrar em 360</button>' : ''}${planta ? '' : '<button data-a="planta">Ver planta</button>'}<button data-a="vista">Ver a vista</button></div></div>`; },
};
const naFicha = () => !!E.un && E.aba !== 'info';
const encher = (i) => i.style.setProperty('--cheio', (i.value - i.min) / (i.max - i.min));              // parte dourada da barrinha
function pintar() {
  const foco = document.activeElement?.id; $('#painel').innerHTML = PAINEL[E.aba === 'info' ? 'info' : naFicha() ? 'unidade' : E.modo]();
  document.querySelectorAll('#painel input[type=range]').forEach(encher);
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}
function modo(m, ja) {
  if (!ja) fimDoDia();
  E.modo = m; E.aba = 'modo'; apontada = null; escolher(null, true);
  mostrarAba(); montar(); enquadrar(ja);
}
function mostrarAba() {
  const m = E.aba === 'info' ? 'info' : E.modo; document.querySelectorAll('#modos button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === m)); vidro.marcar(m);
  arrumarTela(); pintar(); $('#painel').scrollTop = 0;
}
// as informacoes so trocam o conteudo da barra lateral; a camera e a cena ficam como estao
function trocar(m) {
  if (!torre) return; const estava = E.aba; if (m !== 'info' && (m !== E.modo || estava !== 'info')) return modo(m);
  E.aba = m === 'info' ? 'info' : 'modo'; mostrarAba();
}
const vidro = criarVidro(renderer, $('#modos'), calmo, trocar, [$('#lateral'), $('#menu'), $('#sair')]);
// a ficha da unidade ocupa a barra lateral (no celular, uma folha embaixo); na planta, o botao de sair aparece no canto
function arrumarTela() {
  const b = document.body.classList, f = naFicha(), mudou = b.contains('com-unidade') !== f || b.contains('na-planta') !== planta; if (!mudou) return;
  b.toggle('com-unidade', f); b.toggle('na-planta', planta); $('#sair').hidden = !planta; centralizar(); vidro.medir(); vidro.placas[2].mostrar(planta); pedir();
}
// no celular a barra lateral fica guardada atras do botao do canto; no computador esta sempre aberta
function gaveta(abre, ja) {
  const c = celular.matches, sim = !c || abre, b = $('#menu'); document.body.classList.toggle('gaveta', c && abre); b.setAttribute('aria-expanded', c && abre); b.setAttribute('aria-label', abre ? 'Fechar opções' : 'Abrir opções');
  vidro.placas[0].mostrar(sim, ja); vidro.placas[1].mostrar(c, ja); pedir();
}
const aberta = () => document.body.classList.contains('gaveta');
$('#menu').onclick = () => (aberta() && naFicha() ? escolher(null) : gaveta(!aberta()));
renderer.domElement.addEventListener('pointerdown', () => { if (aberta() && !naFicha()) gaveta(false); });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (E.pano) $('#vista .sair').click(); else if (planta) sairDaPlanta(); else if (naFicha()) escolher(null); else if (aberta()) { gaveta(false); $('#menu').focus(); }
});
$('#sair').onclick = () => sairDaPlanta();
celular.addEventListener('change', () => gaveta(false, true));
$('#painel').onclick = (e) => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return; if (d.a) return acao(d.a, b);
  const fechar = () => { if (aberta()) gaveta(false); };                                       // no celular, escolheu: mostra a maquete
  if (d.girar) { fechar(); return orbitar(!E.orbita); }
  if (d.foto) { fechar(); return angulo(d.foto); }
  if (d.dia) { E.dia = +d.dia; aplicarSol(); }
  if (d.andar) { E.andar = +d.andar; escolher(null, true); montar(); enquadrar(); }
  if (d.lado) { E.lado = d.lado; enquadrar(); }
  pintar(); if (d.andar || d.lado) fechar();
};
let espera = 0;
$('#painel').oninput = (e) => {
  const { id, value } = e.target, v = +value; encher(e.target);
  const saida = e.target.closest('label')?.querySelector('output') || document.querySelector(`label[for=${id}] output`);
  if (id === 'hora') {
    E.hora = v; saida.textContent = relogio(v); const s = sol(E.dia, v), nomes = Object.keys(FACES);
    document.querySelectorAll('.faces li').forEach((li, i) => li.classList.toggle('on', bate(s, nomes[i])));
    espera ||= requestAnimationFrame(() => { espera = 0; aplicarSol(); });
  } else if (id === 'abrir') {
    const mudou = E.abrir > 0.02 !== v > 0.02 || planta; E.abrir = v; if (planta) escolher(null, true); montar(); if (mudou) enquadrar();
  }
};
$('#painel').onchange = pintar;

function escolher(u, quieto) {
  const vinhaDaPlanta = planta, tinha = E.un; E.un = u; planta = false;
  if (u) { E.aba = 'modo'; if (doAp(u).length) adiantar(arquivo360(doAp(u)[0])).catch(() => {}); }
  if (u || tinha) { mostrarAba(); if (celular.matches && (u || !quieto)) gaveta(!!u); }
  if (!quieto) { montar(); if (vinhaDaPlanta) enquadrar(); }
}
let volta = null;                                                       // de onde a camera saiu ao abrir a planta
function acao(a, b) {
  const u = E.un; if (!u) return;
  if (a === 'fechar') return escolher(null);
  if (a === 'vista') return abrirVista(u, b);
  if (a === 'ambientes') return abrirAmbiente(u, doAp(u)[0], b);
  if (!modelos.tipo) return;
  volta = E.modo === 'andares' ? null : { modo: E.modo, pos: (anim?.pos || camera.position).clone(), alvo: (anim?.alvo || ctl.target).clone(), centro: ctl.centro.clone(), fov: anim?.f1 || camera.fov, orbita: E.orbita, angulo: E.angulo, hora: E.hora };
  E.andar = u.andar; if (E.modo !== 'andares') { modo('andares'); escolher(u, true); }
  planta = true; mostrarAba(); montar(); enquadrar();
}
function sairDaPlanta() {
  const u = E.un, v = volta; volta = null; modo(v?.modo || 'predio'); escolher(u, true); destacar();
  if (!v) return; if (Math.abs(E.hora - v.hora) > 0.01) { E.hora = v.hora; aplicarSol(); }
  voar(v.pos, v.alvo, false, v.fov); ctl.centro.copy(v.centro); Object.assign(E, { orbita: v.orbita, angulo: v.angulo }); marcar();
}

// ---------------------------------------------------------------- vista: fotos 360 do drone, a 23 m e a 120 m
const cenaPano = new THREE.Scene(), camPano = new THREE.PerspectiveCamera(64, 1, 1, 200), fotos = {};
const esfera = new THREE.Mesh(new THREE.SphereGeometry(100, 256, 128).scale(-1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }));
cenaPano.add(esfera); const NORTE = { drone: 42, ambiente: -30 };             // giro que poe o norte de cada foto no lugar (drone: az = 48 + 360u; ambientes: az = 120 + 360u)
const barra360 = criarPlaca(renderer, $('#vista'), true), LUZ360 = new THREE.Vector2(-0.45, -0.9);          // vidro da barra do tour, refratando a foto 360
let olha = { az: 300, alt: -4 };
let ambientes = {}, pedido = 0;
fetch(`${BASE}ambientes/ambientes.json`).then((r) => (r.ok ? r.json() : {})).then((a) => { ambientes = a; }).catch(() => {});
// so entra no tour o ambiente marcado com "pronto" em ambientes.json; nos andares diferenciados os finais 03 e 06 tem planta propria
const doAp = (u) => { const p = nivelDe(u.andar).glb.includes('tipo09') && /03|06/.test(u.final) ? `d${u.final}_` : `${u.final}_`; return Object.keys(ambientes).filter((k) => ambientes[k].pronto && k.startsWith(p)).sort((a, b) => ORDEM.findIndex((o) => a.includes(o)) - ORDEM.findIndex((o) => b.includes(o))); };
const ORDEM = ['sala', 'studio', 'cozinha', 'varanda', 'master', 'suite1', 'suite2', 'suite', 'banho'];
function mostrar(u, id, tex, giro, az, alt, texto) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const velho = esfera.material.map; esfera.material.map = tex; if (!velho) esfera.material.needsUpdate = true;
  if (velho && velho !== tex && !Object.values(fotos).includes(velho)) velho.dispose();
  esfera.rotation.y = THREE.MathUtils.degToRad(giro); olha = { az, alt }; camPano.fov = celular.matches ? 74 : 64; camPano.updateProjectionMatrix();
  E.pano = id; document.body.classList.add('pano'); $('#vista').hidden = false; $('#vista').setAttribute('aria-label', texto);
  $('#salas').innerHTML = [...doAp(u).map((k) => [k, ambientes[k].titulo]), ['fora', 'Vista de drone']].map(([k, t]) => `<button data-sala="${k}" aria-pressed="${k === id}">${t}</button>`).join('');
  $('#salas [aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' }); barra360.medir(); barra360.mostrar(true, true); pedir();
}
const arquivo360 = (id) => `${BASE}ambientes/${id}${celular.matches || renderer.capabilities.maxTextureSize < 6144 ? '_m' : ''}.webp`;
async function abrirAmbiente(u, id, botao) {
  const n = ++pedido, antes = botao?.textContent; if (botao) botao.textContent = 'Carregando';
  try {
    const t = await foto360(arquivo360(id)); if (n !== pedido || E.un !== u) return t.dispose();
    mostrar(u, id, t, NORTE.ambiente, ambientes[id].az, ambientes[id].alt ?? -6, `${ambientes[id].titulo} do final ${u.final}, com a planta e as medidas do projeto. Acabamentos inspirados nas imagens do lançamento. Imagem ilustrativa, criada com apoio de IA.`);
  } catch { if (botao) botao.textContent = 'Não carregou. Tentar de novo'; return; }
  if (botao) botao.textContent = antes;
  for (const k of doAp(u)) await adiantar(arquivo360(k)).catch(() => {});               // os outros comodos vem em segundo plano
}
async function abrirVista(u, botao = $('#painel [data-a=vista]')) {
  const y = nivelDe(u.andar).y, q = y > 71 ? 'alto' : 'baixo', n = ++pedido, antes = botao.textContent; botao.textContent = 'Carregando a vista';
  try { fotos[q] ??= await foto360(`${BASE}vista/${q}.webp`); } catch { botao.textContent = 'Não carregou. Tentar de novo'; return; }
  botao.textContent = antes; if (E.un !== u || n !== pedido) return;
  mostrar(u, 'fora', fotos[q], NORTE.drone, FACES[u.faces[0]], -4, `Vista a ${u.faces[0].toLowerCase()}, para onde a ${u.id} olha. Foto de drone a ${q === 'alto' ? 120 : 23} m de altura; o piso da unidade fica a ${Math.round(y)} m.`);
}
$('#vista').onclick = (e) => { const b = e.target.closest('[data-sala]'); if (b && E.un) b.dataset.sala === 'fora' ? abrirVista(E.un, b) : abrirAmbiente(E.un, b.dataset.sala, b); };
$('#vista .sair').onclick = () => { pedido++; E.pano = null; document.body.classList.remove('pano'); $('#vista').hidden = true; tamanho(); };

// ---------------------------------------------------------------- laco: so desenha quando algo muda
function tamanho() {
  renderer.setSize(innerWidth, innerHeight, false);
  for (const c of [camera, camPano]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  centralizar(); vidro.medir(); if (E.pano) barra360.medir(); gaveta(aberta(), true);
}
function centralizar() {
  if (celular.matches && naFicha()) return camera.setViewOffset(innerWidth, innerHeight, 0, $('#lateral').getBoundingClientRect().height / 2, innerWidth, innerHeight);          // no celular, acima da folha
  const lado = celular.matches ? 0 : $('#lateral').getBoundingClientRect().right;                                     // centraliza a torre no espaço livre ao lado da barra lateral
  if (lado) camera.setViewOffset(innerWidth, innerHeight, -lado / 2, 0, innerWidth, innerHeight); else camera.clearViewOffset();
}
addEventListener('resize', tamanho); tamanho();
let ultimo = 0, quadro = 0, mexeu = 0; const antes = { p: new V3(), q: new THREE.Quaternion(), f: 0 }, ritmo = criarRitmo(renderer);
function desenhar() {
  focar(); verde?.ajustar(camera, camera.position.distanceTo(predio.position), renderer.shadowMap.needsUpdate && luz); escolherNiveis(camera, renderer.domElement.height * (ritmo.reduzido ? ritmo.escala : 1));
  predio.updateMatrixWorld(); luz.updateMatrixWorld(); renderer.render(cena, camera);
}
// antes de abrir, cronometra dois quadros para o primeiro movimento ja sair no ritmo do aparelho
function sentir() {
  const gl = renderer.getContext(), px = new Uint8Array(4); let ms = 0; desenhar(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let i = 0; i < 2; i++) { const t = performance.now(); desenhar(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms = performance.now() - t; } ritmo.por(Math.sqrt(15 / ms));
}
renderer.setAnimationLoop((agora) => {
  if (!pronto) return;
  if (sobre) { const e = sobre; sobre = null; if (!anim && !E.pano) apontar(unidadeEm(e)); }
  if (anim) {
    const { a, b, v0, v1, f0, f1, pos, alvo, ini, ms } = anim, k = Math.min(1, (performance.now() - ini) / ms), s = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2, L = THREE.MathUtils.lerp;
    camera.position.setFromSpherical(new THREE.Spherical(L(a.radius, b.radius, s), L(a.phi, b.phi, s), L(a.theta, b.theta, s))).add(alvo);
    const w = v0.clone().lerp(alvo.clone().sub(camera.position).normalize(), Math.min(1, s * 1.4)); camera.lookAt(w.lengthSq() > 1e-4 ? w.add(camera.position) : alvo); lente(L(f0, f1, s));
    if (k === 1) { camera.position.copy(pos); mirar(alvo); }
    if (k === 1) anim = null; pedir();
  }
  if (!E.pano && !anim) E.orbita ? passoOrbita() : passoOlhar();
  if (mar && !calmo) mar.hora(agora / 1000);
  const vidroVivo = !E.pano && vidro.passo(agora);
  const muda = !E.pano && vidro.transicao(Math.min(0.05, (agora - quadro) / 1000), luz, camera); quadro = agora; if (muda) posRotulos();
  if (!sujo && ritmo.reduzido && !E.pano) { if (agora - ultimo > 80) sujo = true; else { if (!muda && vidroVivo) vidro.desenhar(luz, camera); return; } }          // parou de mexer: refaz na resolucao cheia
  if (!sujo) {
    if (mar && !calmo && !E.pano && agora - ultimo > (celular.matches ? 60 : 32)) { ultimo = agora; vidro.restaurar(); mar.mexer(renderer, camera); vidro.copiar(); vidro.desenhar(luz, camera, true); }
    else if (!muda && vidroVivo) vidro.desenhar(luz, camera);
    return;
  }
  sujo = false; ultimo = agora;
  const andou = !E.pano && (!camera.position.equals(antes.p) || !camera.quaternion.equals(antes.q) || camera.fov !== antes.f); antes.p.copy(camera.position); antes.q.copy(camera.quaternion); antes.f = camera.fov;
  if (andou) { ritmo.contar(agora - mexeu); mexeu = agora; }
  if (E.pano) {
    const a = olha.az * Math.PI / 180, h = olha.alt * Math.PI / 180;
    camPano.lookAt(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)); renderer.render(cenaPano, camPano); barra360.copiar(); barra360.desenhar(LUZ360);
  } else { ritmo.desenhar(desenhar, andou); vidro.copiar(); vidro.desenhar(luz, camera, true); posRotulos(); }
});
iniciar();
if (import.meta.env.DEV) window.T = { ritmo, desenhar, destaques, E, camera, ctl, renderer, cena, unidades: () => unidades, voar, loc, predio, modo, escolher, aplicarSol, angulo, vidro, luz };
