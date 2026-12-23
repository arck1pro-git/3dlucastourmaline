import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { plantar, NOITE } from './verde.js';
import { estacionar } from './carros.js';
import { carregarFotos, realce, RUIDO } from './realismo.js';
import { criarMar } from './mar.js';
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
const cena = new THREE.Scene(); cena.fog = new THREE.Fog(0xb9cbd4, 900, 9500);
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
cena.add(ceu);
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
const E = { modo: 'predio', dia: HOJE, hora: 16, andar: 14, abrir: 0, filtro: { tip: null, face: null, de: 7, ate: 30, area: 130 }, un: null, pano: null };
let dados, niveis = [], torre, modelos = {}, unidades = [], sujo = true, anim = null, verde, planta = false;
const noite = [];
const pedir = () => { sujo = true; };
const sombra = () => { renderer.shadowMap.needsUpdate = true; pedir(); };
const nivelDe = (a) => niveis.find((n) => n.numero === a), nivel = () => nivelDe(E.andar);

// ---------------------------------------------------------------- carga
const leitor = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), prog = {};
const carregar = (n) => new Promise((ok, ruim) => leitor.load(`${BASE}modelos/${n}.glb`, (g) => ok(g.scene), (e) => {
  prog[n] = e.loaded;
  $('#carga b').style.width = Math.min(100, ((prog.torre || 0) + (prog.bairro || 0)) / 3.35e5) + '%';
}, ruim));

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
    if (/^regiao|^chao/.test(n)) realce(m, /^regiao/.test(n) ? 'terreno' : 'chao');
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

async function iniciar() {
  try {
    const [t, b, s, p, , w] = await Promise.all([carregar('torre'), carregar('bairro'), json('dados/site.json'), json('modelos/pavimentos.json'), carregarFotos(BASE, celular.matches, renderer), criarMar(BASE, ceu.material.uniforms, luz, cena.fog)]);
    mar = w; cena.add(mar.o);
    dados = s; niveis = p.niveis.filter((n) => n.classe === 'tipo').map((n) => ({ ...n, y: n.base + p.eixos.dy }));
    torre = preparar(t); predio.add(torre); cena.add(preparar(b));
    torre.traverse((o) => { if (o.isMesh) { o.material.clippingPlanes = [plano]; o.material.clipShadows = true; } });
    const arrumar = (b) => b.traverse((o) => {
      if (!o.isMesh) return; const m = o.material;
      if (/^regiao|^chao|casa_vidro/.test(m.name + o.name)) o.castShadow = false;
      if (m.name === 'chao') { m.transparent = true; m.depthWrite = true; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
    }); arrumar(b);
    [verde] = await Promise.all([plantar(leitor, BASE, cena, celular.matches), estacionar(leitor, BASE, cena)]); aplicarSol(); modo('predio', true); $('#carga').classList.add('fim');
    carregar('bairro_longe').then((l) => { cena.add(preparar(l)); arrumar(l); aplicarSol(); }, console.error);
    const [a, d, u] = await Promise.all([carregar('pavimento_tipo'), carregar('pavimento_dif'), carregar('unidades')]);
    modelos = { tipo: preparar(a), dif: preparar(d) };
    for (const m of [a, d]) m.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; });
    u.updateMatrixWorld(true);
    u.traverse((o) => {
      if (!o.isMesh) return; const x = o.userData, id = `${x.andar}${x.final}`;
      o.material = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true });
      unidades.push({ ...x, id, o, cx: new THREE.Box3().setFromObject(o), faces: x.face.split('/'), st: dados.status[id] || 'livre' });
    });
    predio.add(u); pintar(); montar();
  } catch (e) {
    console.error(e); $('#carga').classList.remove('fim');
    $('#carga span').textContent = 'A maquete não carregou. Recarregue a página para tentar de novo.';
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
  noite.forEach(([m, i]) => { m.emissiveIntensity = i * (1 - suave(g, -4, 5)); });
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
  const d = camera.position.distanceTo(ctl.centro), l = Math.min(230, Math.max(110, d * 0.75)), c = luz.shadow.camera, a = ctl.centro, longe = Math.hypot(a.x, a.z) > 90 || d < 60;
  const x = longe ? Math.round(a.x / 30) * 30 : 0, z = longe ? Math.round(a.z / 30) * 30 : 0, r = longe ? Math.round(l / 40) * 40 : 190;
  if (x === foco.x && z === foco.z && r === c.right) return;
  luz.position.sub(foco); foco.set(x, longe ? 0 : 25, z); luz.position.add(foco); luz.target.position.copy(foco); luz.target.updateMatrixWorld();
  Object.assign(c, { left: -r, right: r, top: r, bottom: -r }); c.updateProjectionMatrix(); sombra();
}
function virar(dx, dy) {
  if (anim) return; const q = ctl.quer ??= [ctl.giro, ctl.alt];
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
    if (E.pano) { olha.az -= dx * g * 57.3; olha.alt = THREE.MathUtils.clamp(olha.alt + dy * g * 57.3, -70, 70); pedir(); } else virar(-dx * g, dy * g);
  });
  el.addEventListener('wheel', (e) => { e.preventDefault(); if (!anim) zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0012)); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => {
    const t = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!t) return; e.preventDefault();
    if (E.pano) { olha.az += t[0] * 5; olha.alt = THREE.MathUtils.clamp(olha.alt + t[1] * 4, -70, 70); pedir(); } else virar(t[0] * 0.09, t[1] * 0.06);
  });
}
function enquadrar(ja) {
  const c = celular.matches, k = c ? 1.55 : 1, y = nivel().y;
  if (planta && E.un) {
    const m = E.un.cx.getCenter(new V3()), s = E.un.cx.getSize(new V3()), h = Math.max(s.x, s.z) * (c ? 3 : 2.3), dz = c ? h * 0.18 : 0;
    return voar(loc(m.x, y + h, m.z + dz - h * 0.12), loc(m.x, y, m.z + dz), ja);
  }
  E.angulo = null; const lado = (f, d, h, alvo) => { const t = FACES[f] * Math.PI / 180; voar(new V3(Math.sin(t) * d * k, h * k, -Math.cos(t) * d * k).add(predio.position), loc(0, alvo, 0), ja); };
  if (E.modo === 'unidades' && E.filtro.face) return lado(E.filtro.face, 185, 88, c ? 34 : 53);
  if (E.modo === 'sol' && E.lado) return lado(E.lado, 250, 95, c ? 25 : 45);
  if (E.modo === 'predio') voar(loc(-95 * k, 62 * k, -215 * k), loc(0, c ? 28 : 47, 0), ja);
  if (E.modo === 'sol') voar(loc(-205 * k, 165 * k, -175 * k), loc(0, c ? 20 : 34, 0), ja);
  if (E.modo === 'andares') voar(loc(-17 * k, y + (E.abrir > 0.02 ? 30 : 38) * k, -46 * k), loc(0, y + (E.abrir > 0.02 ? 8 : -1) - (c ? 8 : 0), -1), ja);
  if (E.modo === 'unidades') voar(loc(-88 * k, 92 * k, -165 * k), loc(0, c ? 34 : 53, 0), ja);
}

// angulos tirados das fotos do lancamento: [id, nome, posicao, alvo, luz, lente, mundo]. Eixos do predio (frente = -z), ou do terreno quando "mundo".
// luz: numero = hora; texto = altura do sol a tarde em graus, para o por do sol cair certo em qualquer epoca do ano
const ANGULOS = [['O prédio', [
  ['frente', 'Frente', [0, 9, -212], [0, 51, 0], 15], ['noite', 'Noite', [-70, 7, -186], [0, 52, 0], '-3.5'], ['base', 'Embasamento', [0, 11, -62], [0, 13.5, 0], 16.5, 40],
  ['serra', 'Serra', [0, 118, -350], [0, 52, 0], 15.5], ['cidade', 'Cidade', [-300, 128, -70], [0, 48, 0], 9], ['baia', 'Baía', [250, 135, 160], [0, 52, 0], 10],
  ['topo', 'Topo e mar', [-85, 116, -62], [6, 92, 0], 14], ['tarde', 'Fim de tarde', [84, 117, 78], [0, 95, 0], '7']]],
['A vista de cima', [
  ['rooftop', 'Rooftop', [-13.6, 106.6, -5.4], [0.5, 101.2, -14], 10.5, 60], ['piscina', 'Piscina', [-9, 101.2, -8.5], [6, 100.2, -10.5], '14', 58], ['mar', 'Mar', [0, 103, -17.5], [420, 20, -420], 10, 50],
  ['praia', 'Praia e centro', [0, 80, -19], [20, 34, -500], '12', 50], ['vale', 'Vale e serra', [-19, 80, 0], [-600, 20, 40], 16, 50]]],
['Visto do bairro', [
  ['rio', 'Do rio', [-300, -2, -150], [0, 45, 0], 16, 36, 1], ['praia_dia', 'Beira-mar', [-560, 26, -650], [-880, -14, -1010], 16, 46, 1], ['orla', 'Da orla', [-391, -13.5, -596], [0, 34, 0], 16, 26, 1], ['alto', 'Orla do alto', [-560, 70, -760], [-30, 20, -60], 10, 36, 1]]]];
const FOTOS = ANGULOS.flatMap((g) => g[1]);
function horaDe(l) { if (typeof l === 'number') return l; let h = 12; while (h < 21 && sol(E.dia, h).alt * 180 / Math.PI > +l) h += 0.05; return h; }
function angulo(id) {
  const [, , p, a, l, lente = 36, mundo] = FOTOS.find((f) => f[0] === id), k = celular.matches && lente < 45 ? 1.35 : 1, ir = mundo ? (...v) => new V3(...v) : loc, A = ir(...a), h = horaDe(l);
  if (Math.abs(E.hora - h) > 0.01) { E.hora = h; aplicarSol(); } E.angulo = id; voar(ir(...p).sub(A).multiplyScalar(k).add(A), A, false, lente); marcar();
}
const marcar = () => document.querySelectorAll('#painel [data-foto]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.foto === E.angulo));

// ---------------------------------------------------------------- andares e unidades
const feitos = new Map();
function andarDe(n) {
  if (!feitos.has(n.numero)) { const g = (n.glb.includes('tipo09') ? modelos.dif : modelos.tipo).clone(); feitos.set(n.numero, g); predio.add(g); }
  return feitos.get(n.numero);
}
const passa = (u) => { const f = E.filtro; return (!f.tip || u.tipologia === f.tip) && (!f.face || u.faces.includes(f.face)) && u.andar >= f.de && u.andar <= f.ate && u.area <= f.area; };

function montar() {
  const emUn = E.modo === 'unidades';
  feitos.forEach((g) => { g.visible = false; }); plano.constant = 1e4;
  if (E.modo === 'andares' && modelos.tipo) {
    const aberto = E.abrir > 0.02 && !planta, faixa = aberto ? niveis.filter((n) => n.numero >= E.andar && n.numero < E.andar + 5) : [nivel()];
    faixa.forEach((n, i) => { const g = andarDe(n); g.visible = true; g.traverse((o) => { if (o.isMesh) o.castShadow = !aberto; }); g.position.y = n.y + (aberto ? i * E.abrir * 5 : 0); });
    plano.constant = nivel().y + (aberto ? -0.35 : 1.5);
  }
  torre.traverse((o) => {
    if (!o.isMesh) return; const m = o.material; m.userData.o ??= [m.transparent, m.opacity, m.depthWrite];
    const antes = m.transparent;
    [m.transparent, m.opacity, m.depthWrite] = emUn && !/podio|terraco|INTERTRAVADO|GRAMA/.test(m.name) ? [true, 0.1, false] : m.userData.o;
    if (antes !== m.transparent) m.needsUpdate = true;
    o.castShadow = !emUn && m.name !== 'vidro_guarda';
  });
  for (const u of unidades) {
    const ok = passa(u), sel = u === E.un, m = u.o.material;
    u.o.visible = emUn; u.o.castShadow = ok; m.color.set(COR[u.st]); m.opacity = sel ? 1 : ok ? 0.9 : 0.07; m.depthWrite = ok;
    m.emissive.set(sel ? 0xffffff : COR[u.st]); m.emissiveIntensity = sel ? 0.45 : 0.12;
  }
  rotular(); sombra();
}

let rot = [];
const cotas = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xd9b77c, depthTest: false }));
cotas.renderOrder = 9; cotas.frustumCulled = false; predio.add(cotas);
function rotular() {
  rot = []; $('#rotulos').replaceChildren(); cotas.visible = false;
  if (E.modo !== 'andares' || !unidades.length) return;
  const y = nivel().y + 1.7;
  const por = (html, p, cls = '') => { const d = document.createElement('div'); d.innerHTML = html; d.className = cls; $('#rotulos').append(d); rot.push([d, p]); };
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
    d.style.transform = `translate(${(P.x + 1) / 2 * innerWidth}px,${(1 - P.y) / 2 * innerHeight}px) translate(-50%,-50%)`;
    d.style.visibility = P.z < 1 ? '' : 'hidden';
  }
}

const raio = new THREE.Raycaster(); let toque = null;
renderer.domElement.addEventListener('pointerdown', (e) => { toque = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!toque || Math.hypot(e.clientX - toque[0], e.clientY - toque[1]) > 6 || E.pano || planta) return;
  const lista = E.modo === 'unidades' ? unidades.filter(passa) : E.modo === 'andares' ? unidades.filter((u) => u.andar === E.andar) : [];
  if (!lista.length) return;
  raio.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const a = raio.intersectObjects(lista.map((u) => u.o), false)[0];
  escolher(a ? unidades.find((u) => u.o === a.object) : null);
});

// ---------------------------------------------------------------- interface
const op = (nome, itens, atual) => `<div class="op" role="group">${itens.map(([v, t]) =>
  `<button data-${nome}="${v}" aria-pressed="${String(atual ?? '') === String(v)}">${t}</button>`).join('')}</div>`;
const EPOCAS = [[HOJE, 'Hoje'], ...[[172, 'Inverno'], [264, 'Primavera'], [355, 'Verão']].filter(([d]) => Math.abs(d - HOJE) > 5)];
const contagem = () => { const l = unidades.filter(passa); return `${l.filter((u) => u.st === 'livre').length} <small>disponíveis de ${l.length} no filtro</small>`; };
const PAINEL = {
  predio: () => `<h2>O prédio no bairro, com a baía ao fundo</h2><p>Escolha um ângulo e arraste para olhar em volta. A roda aproxima.</p>
    ${ANGULOS.map(([g, l]) => `<div class="rot">${g}</div><div class="fotos">${l.map(([id, t]) => `<button data-foto="${id}" aria-pressed="${E.angulo === id}"><img src="${BASE}angulos/${id}.jpg" alt="">${t}</button>`).join('')}</div>`).join('')}
    <dl><div><dt>Unidades</dt><dd>156</dd></div><div><dt>Andares de moradia</dt><dd>${niveis.length}</dd></div>
    <div><dt>Áreas</dt><dd>42 a 128 m²</dd></div><div><dt>Altura</dt><dd>107 m</dd></div></dl>`,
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
  unidades: () => { const f = E.filtro; return `<h2>Encontre a sua unidade</h2><div class="conta">${contagem()}</div>
    <div class="rot">Tipologia</div>${op('tip', [['', 'Todas'], ...['Studio', '1 dorm', '2 dorm', '3 dorm'].map((x) => [x, x])], f.tip)}
    <div class="rot">Face</div>${op('face', [['', 'Todas'], ...Object.keys(FACES).map((x) => [x, x])], f.face)}
    <div class="dupla"><label>Do andar <output>${f.de}º</output><input id="de" type="range" min="7" max="30" value="${f.de}"></label>
    <label>Até <output>${f.ate}º</output><input id="ate" type="range" min="7" max="30" value="${f.ate}"></label></div>
    <label>Área até <output>${f.area} m²</output><input id="area" type="range" min="43" max="130" value="${f.area}"></label>
    <div class="leg">${Object.keys(COR).map((s) => `<span><i style="background:${hex(s)}"></i>${NOME[s]}</span>`).join('')}</div>
    ${dados.statusDeExemplo ? '<p class="aviso">Situação das unidades é só exemplo, sem relação com as vendas reais.</p>' : ''}`; },
};
function pintar() {
  const foco = document.activeElement?.id; $('#painel').innerHTML = PAINEL[E.modo]();
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}
function modo(m, ja) {
  if (m !== 'predio' && m !== 'sol' && (E.hora < 7.5 || E.hora > 17.5)) { E.hora = 16; aplicarSol(); }       // plantas e unidades sempre com luz do dia
  E.modo = m; escolher(null, true);
  document.querySelectorAll('#modos button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === m));
  pintar(); $('#painel').scrollTop = 0; montar(); enquadrar(ja);
}
$('#modos').onclick = (e) => { const m = e.target.dataset.modo; if (m && torre) modo(m); };
$('#painel').onclick = (e) => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.foto) return angulo(d.foto);
  if (d.dia) { E.dia = +d.dia; aplicarSol(); }
  if (d.andar) { E.andar = +d.andar; escolher(null, true); montar(); enquadrar(); }
  if ('tip' in d) { E.filtro.tip = d.tip || null; montar(); }
  if ('face' in d) { E.filtro.face = d.face || null; montar(); enquadrar(); }
  if (d.lado) { E.lado = d.lado; enquadrar(); }
  pintar();
};
let espera = 0;
$('#painel').oninput = (e) => {
  const { id, value } = e.target, v = +value, f = E.filtro;
  const saida = e.target.closest('label')?.querySelector('output') || document.querySelector(`label[for=${id}] output`);
  if (id === 'hora') {
    E.hora = v; saida.textContent = relogio(v); const s = sol(E.dia, v), nomes = Object.keys(FACES);
    document.querySelectorAll('.faces li').forEach((li, i) => li.classList.toggle('on', bate(s, nomes[i])));
    espera ||= requestAnimationFrame(() => { espera = 0; aplicarSol(); });
  } else if (id === 'abrir') {
    const mudou = E.abrir > 0.02 !== v > 0.02 || planta; E.abrir = v; if (planta) escolher(null, true); montar(); if (mudou) enquadrar();
  } else {
    f[id] = v; if (id === 'de') f.ate = Math.max(f.ate, v); if (id === 'ate') f.de = Math.min(f.de, v);
    saida.textContent = id === 'area' ? `${v} m²` : `${v}º`; montar(); $('.conta').innerHTML = contagem();
  }
};
$('#painel').onchange = pintar;

function escolher(u, quieto) {
  const vinhaDaPlanta = planta; E.un = u; planta = false; const f = $('#ficha'); f.hidden = !u;
  if (u) {
    const zap = dados.whatsapp ? `<a class="p" target="_blank" rel="noopener" href="https://wa.me/${dados.whatsapp}?text=${encodeURIComponent(`Olá! Quero agendar uma visita para conhecer a unidade ${u.id} do Tourmaline Tower.`)}">Agendar visita</a>` : '';
    f.innerHTML = `<button class="x" aria-label="Fechar">×</button><img src="${BASE}unidades/${u.final}.jpg" alt="Interior mobiliado"><div class="c"><small>Imagem ilustrativa</small>
      <span class="est" style="color:${hex(u.st)}">${NOME[u.st]}${dados.statusDeExemplo ? ' (exemplo)' : ''}</span><h2>Unidade ${u.id}</h2>
      <dl><div><dt>Área</dt><dd>${num(u.area)} m²</dd></div><div><dt>Tipologia</dt><dd>${u.tipologia}</dd></div>
      <div><dt>Andar</dt><dd>${u.andar}º</dd></div><div><dt>Altura do piso</dt><dd>${Math.round(nivelDe(u.andar).y)} m</dd></div></dl>
      <ul class="faces">${u.faces.map((x) => `<li>${x}<span>${textoSol(E.dia, x)}</span></li>`).join('')}</ul>
      <div class="acoes">${zap}${doAp(u).length ? '<button class="p" data-a="ambientes">Entrar no apartamento em 360</button>' : ''}<button data-a="planta">Ver planta</button><button data-a="vista">Ver a vista</button></div></div>`;
    f.scrollTop = 0;
  }
  if (!quieto) { montar(); if (vinhaDaPlanta) enquadrar(); }
}
$('#ficha').onclick = (e) => {
  const b = e.target.closest('button'), u = E.un; if (!b) return;
  if (b.className === 'x') return escolher(null);
  if (b.dataset.a === 'vista') return abrirVista(u);
  if (b.dataset.a === 'ambientes') return abrirAmbiente(u, doAp(u)[0], b);
  if (!modelos.tipo) return;
  E.andar = u.andar; if (E.modo !== 'andares') { modo('andares'); escolher(u, true); }
  planta = true; pintar(); montar(); enquadrar();
};

// ---------------------------------------------------------------- vista: fotos 360 do drone, a 23 m e a 120 m
const cenaPano = new THREE.Scene(), camPano = new THREE.PerspectiveCamera(64, 1, 1, 200), fotos = {};
const esfera = new THREE.Mesh(new THREE.SphereGeometry(100, 256, 128).scale(-1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }));
cenaPano.add(esfera); const NORTE = { drone: 42, ambiente: -30 };             // giro que poe o norte de cada foto no lugar (drone: az = 48 + 360u; ambientes: az = 120 + 360u)
let olha = { az: 300, alt: -4 };
let ambientes = {}, pedido = 0;
fetch(`${BASE}ambientes/ambientes.json`).then((r) => (r.ok ? r.json() : {})).then((a) => { ambientes = a; }).catch(() => {});
// nos andares diferenciados os finais 03 e 06 tem planta propria
const doAp = (u) => { const p = nivelDe(u.andar).glb.includes('tipo09') && /03|06/.test(u.final) ? `d${u.final}_` : `${u.final}_`; return Object.keys(ambientes).filter((k) => k.startsWith(p)).sort((a, b) => ORDEM.findIndex((o) => a.includes(o)) - ORDEM.findIndex((o) => b.includes(o))); };
const ORDEM = ['sala', 'studio', 'cozinha', 'varanda', 'master', 'suite1', 'suite2', 'suite', 'banho'];
function mostrar(u, id, tex, giro, az, alt, texto) {
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const velho = esfera.material.map; esfera.material.map = tex; if (!velho) esfera.material.needsUpdate = true;
  if (velho && velho !== tex && !Object.values(fotos).includes(velho)) velho.dispose();
  esfera.rotation.y = THREE.MathUtils.degToRad(giro); olha = { az, alt }; camPano.fov = celular.matches ? 74 : 64; camPano.updateProjectionMatrix();
  E.pano = id; document.body.classList.add('pano'); $('#vista').hidden = false; $('#vista p').textContent = texto;
  $('#salas').innerHTML = [...doAp(u).map((k) => [k, ambientes[k].titulo]), ['fora', 'Vista de drone']].map(([k, t]) => `<button data-sala="${k}" aria-pressed="${k === id}">${t}</button>`).join(''); pedir();
}
async function abrirAmbiente(u, id, botao) {
  const n = ++pedido, antes = botao?.textContent; if (botao) botao.textContent = 'Carregando';
  try {
    const t = await new THREE.TextureLoader().loadAsync(`${BASE}ambientes/${id}${celular.matches || renderer.capabilities.maxTextureSize < 6144 ? '_m' : ''}.webp`); if (n !== pedido || E.un !== u) return t.dispose();
    mostrar(u, id, t, NORTE.ambiente, ambientes[id].az, ambientes[id].alt ?? -6, `${ambientes[id].titulo} do final ${u.final}, com a planta e as medidas do projeto. Acabamentos inspirados nas imagens do lançamento. Imagem ilustrativa, criada com apoio de IA.`);
  } catch { if (botao) botao.textContent = 'Não carregou. Tentar de novo'; return; }
  if (botao) botao.textContent = antes;
}
async function abrirVista(u, botao = $('#ficha [data-a=vista]')) {
  const y = nivelDe(u.andar).y, q = y > 71 ? 'alto' : 'baixo', n = ++pedido, antes = botao.textContent; botao.textContent = 'Carregando a vista';
  try { fotos[q] ??= await new THREE.TextureLoader().loadAsync(`${BASE}vista/${q}.webp`); } catch { botao.textContent = 'Não carregou. Tentar de novo'; return; }
  botao.textContent = antes; if (E.un !== u || n !== pedido) return;
  mostrar(u, 'fora', fotos[q], NORTE.drone, FACES[u.faces[0]], -4, `Vista a ${u.faces[0].toLowerCase()}, para onde a ${u.id} olha. Foto de drone a ${q === 'alto' ? 120 : 23} m de altura; o piso da unidade fica a ${Math.round(y)} m.`);
}
$('#vista').onclick = (e) => { const b = e.target.closest('[data-sala]'); if (b && E.un) b.dataset.sala === 'fora' ? abrirVista(E.un, b) : abrirAmbiente(E.un, b.dataset.sala, b); };
$('#vista .sair').onclick = () => { pedido++; E.pano = null; document.body.classList.remove('pano'); $('#vista').hidden = true; pedir(); };

// ---------------------------------------------------------------- laco: so desenha quando algo muda
function tamanho() {
  renderer.setSize(innerWidth, innerHeight, false);
  for (const c of [camera, camPano]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
  pedir();
}
addEventListener('resize', tamanho); tamanho();
let ultimo = 0;
renderer.setAnimationLoop((agora) => {
  if (anim) {
    const { a, b, v0, v1, f0, f1, pos, alvo, ini, ms } = anim, k = Math.min(1, (performance.now() - ini) / ms), s = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2, L = THREE.MathUtils.lerp;
    camera.position.setFromSpherical(new THREE.Spherical(L(a.radius, b.radius, s), L(a.phi, b.phi, s), L(a.theta, b.theta, s))).add(alvo);
    const w = v0.clone().lerp(alvo.clone().sub(camera.position).normalize(), Math.min(1, s * 1.4)); camera.lookAt(w.lengthSq() > 1e-4 ? w.add(camera.position) : alvo); lente(L(f0, f1, s));
    if (k === 1) { camera.position.copy(pos); mirar(alvo); }
    if (k === 1) anim = null; pedir();
  }
  if (!E.pano && !anim) passoOlhar();
  if (mar && !calmo) mar.hora(agora / 1000);
  if (!sujo) { if (mar && !calmo && !E.pano && agora - ultimo > (celular.matches ? 60 : 32)) { ultimo = agora; mar.mexer(renderer, camera); } return; }
  sujo = false; ultimo = agora;
  if (E.pano) {
    const a = olha.az * Math.PI / 180, h = olha.alt * Math.PI / 180;
    camPano.lookAt(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)); renderer.render(cenaPano, camPano);
  } else { focar(); verde?.ajustar(camera.position, camera.position.distanceTo(predio.position)); mar?.marcar(cena); renderer.render(cena, camera); posRotulos(); }
});
iniciar();
if (import.meta.env.DEV) window.T = { E, camera, ctl, renderer, cena, unidades: () => unidades, voar, loc, predio, modo, escolher, aplicarSol, angulo };
