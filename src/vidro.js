// Seletor em vidro liquido, dentro da barra lateral (a primeira placa). O vidro e desenhado no mesmo WebGL da maquete, usando a imagem ja pronta da cena como fundo:
// borda que refrata e separa as cores, brilho que segue o sol e uma lupa que desliza ate o modo escolhido (da para arrastar).
// Os botoes de verdade continuam no HTML, transparentes, para teclado e leitor de tela.
import * as THREE from 'three';
import { criarPlaca } from './placa.js';

const M = 34;                                                             // folga em volta da barra: sombra e lupa levantada
const ICONES = {
  predio: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  sol: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  andares: 'M12 3.5l8.5 4.5L12 12.5L3.5 8zM3.5 12L12 16.5L20.5 12M3.5 16L12 20.5L20.5 16',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17M12 11v5M12 7.8v.1',
};

// duas passadas, para o shader compilar rapido no Windows: a primeira faz a barra (cor em rgb, nomes e icones em a); a segunda poe a lupa por cima
const comum = /* glsl */`
uniform sampler2D tFundo,tRot,tBarra; uniform vec2 reg,barC,barB,lupC,lupB,luzD,rato; uniform float ergue,toca,limpo,px,alfa; varying vec2 p;
vec3 cru(vec2 q){ vec2 u=clamp(q/reg,.004,.996); return textureLod(tFundo,vec2(u.x,1.-u.y),0.).rgb; }
float caixa(vec2 q, vec2 b){ float r=min(b.x,b.y); vec2 d=abs(q)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
vec2 normal2(vec2 q, vec2 b){ vec2 e=vec2(.5,0.); vec2 g=vec2(caixa(q+e.xy,b)-caixa(q-e.xy,b),caixa(q+e.yx,b)-caixa(q-e.yx,b)); return g/max(length(g),1e-4); }
float brilho(vec2 n, float d, float larg){ float a=dot(n,luzD), fio=1.-smoothstep(0.,larg,abs(d+larg*.55)); return fio*(.16+.95*pow(max(a,0.),2.2)+.55*pow(max(-a,0.),3.)); }`;
const fragBarra = comum + /* glsl */`
// a cena vista atraves da barra: fosca no meio, nitida e dobrada para dentro perto da borda
vec3 barra(vec2 q, vec2 c, vec2 n, float d){
  float t=clamp(-d/16.,0.,1.), k=pow(1.-t,2.4), foco=mix(4.5,1.,k); vec3 s=vec3(0.);
  vec2 dobra=-n*k*30.;
  for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/12.)*foco; vec2 o=vec2(cos(a),sin(a))*r;
    s+=vec3(cru(q+dobra*.84+o).r,cru(q+dobra+o).g,cru(q+dobra*1.18+o).b); }
  s/=12.; float l=dot(s,vec3(.299,.587,.114)); s=max(mix(vec3(l),s,1.35),0.);
  s*=.92/(1.+max(l-.26,0.)*1.75);                                          // fundo claro escurece para o texto branco continuar legivel
  return s+.045+.05*(1.-smoothstep(-barB.y,barB.y*.2,c.y));
}
vec3 fora(vec2 q){ float d=max(caixa(q-barC-vec2(0.,5.),barB),0.), s=1.-smoothstep(0.,28.,d); return cru(q)*(1.-.30*s*s); }
void main(){
  vec2 c=p-barC; float d=caixa(c,barB), m=1.-smoothstep(-.5*px,.5*px,d); vec3 s=fora(p);
  if(m>0.){ vec2 n=normal2(c,barB); vec3 v=barra(p,c,n,d); v+=brilho(n,d,1.5)*.85+pow(clamp(1.+d/9.,0.,1.),3.)*.10;
    float r=length(p-rato); v+=toca*(exp(-r*r/3200.)*.10+brilho(n,d,1.8)*exp(-r*r/5200.)*.6); s=mix(s,v,m); }
  gl_FragColor=vec4(s,textureLod(tRot,vec2(p.x,reg.y-p.y)/reg,0.).a);
}`;
const fragLupa = comum + /* glsl */`
vec4 sob(vec2 q){ vec2 u=q/reg; return textureLod(tBarra,vec2(u.x,1.-u.y),0.); }
void main(){
  if(limpo>.5){ gl_FragColor=vec4(cru(p),1.); return; }
  vec4 b=sob(p); vec3 cor=mix(b.rgb,vec3(1.),b.a); vec2 c=p-lupC; float d=caixa(c,lupB);
  cor*=1.-ergue*.26*pow(1.-smoothstep(0.,16.,max(caixa(c-vec2(0.,4.),lupB),0.)),2.)*step(0.,d);
  float m=1.-smoothstep(-.5*px,.5*px,d);
  if(m>0.){
    vec2 n=normal2(c,lupB); float t=clamp(-d/mix(8.,14.,ergue),0.,1.), k=pow(1.-t,2.2);
    vec2 q=lupC+c/mix(1.,1.24,ergue), dobra=-n*k*mix(3.,19.,ergue); vec3 tinta=mix(vec3(.106,.141,.114),vec3(1.),smoothstep(.15,.6,ergue)); float ab=mix(.05,.24,ergue);
    vec4 r=sob(q+dobra*(1.-ab)), g=sob(q+dobra), z=sob(q+dobra*(1.+ab)); vec3 fundo=vec3(r.r,g.g,z.b), letra=vec3(r.a,g.a,z.a);
    float cheio=1.-smoothstep(0.,.75,ergue); vec3 v=mix(mix(fundo,fundo*.35+vec3(.60,.585,.55),cheio)*(1.+.12*ergue),tinta,letra);
    v+=brilho(n,d,mix(1.3,2.,ergue))*mix(.6,1.15,ergue)+pow(1.-t,3.)*.10*ergue;
    v+=ergue*.16*exp(-dot(c-luzD*lupB*.62,c-luzD*lupB*.62)/(lupB.y*lupB.y*.5));          // reflexo mole do lado da luz
    cor=mix(cor,v,m);
  }
  gl_FragColor=vec4(cor,alfa);
}`;

const mola = (x, rig, amort) => ({ x, v: 0, a: x, ir(dt) { this.v += ((this.a - this.x) * rig - this.v * amort) * dt; this.x += this.v * dt; }, get parada() { return Math.abs(this.a - this.x) < 0.004 && Math.abs(this.v) < 0.02; }, ja(x) { this.x = this.a = x; this.v = 0; } });

export function criarVidro(renderer, nav, calmo, aoEscolher, elementos = []) {
  const placas = elementos.map((el) => criarPlaca(renderer, el, calmo));
  const botoes = [...nav.querySelectorAll('button')], cv = document.createElement('canvas'), V2 = THREE.Vector2;
  const tRot = new THREE.CanvasTexture(cv); Object.assign(tRot, { generateMipmaps: false, minFilter: THREE.LinearFilter, premultiplyAlpha: true });
  const u = { tFundo: { value: null }, tRot: { value: tRot }, tBarra: { value: null }, ndc: { value: new THREE.Vector4() }, reg: { value: new V2() }, barC: { value: new V2() }, barB: { value: new V2() }, lupC: { value: new V2() }, lupB: { value: new V2() }, luzD: { value: new V2(-0.55, -0.83) }, rato: { value: new V2(-999, 0) }, ergue: { value: 0 }, toca: { value: 0 }, limpo: { value: 0 }, alfa: { value: 1 }, px: { value: 1 } };
  const inteiro = new THREE.Vector4(-1, -1, 1, 1), lugar = new THREE.Vector4(), alvo = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false }); u.tBarra.value = alvo.texture;
  const [mBarra, mLupa] = [fragBarra, fragLupa].map((fragmentShader) => new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, fog: false, fragmentShader, transparent: fragmentShader === fragLupa,
    vertexShader: 'uniform vec4 ndc; uniform vec2 reg; varying vec2 p; void main(){ p=vec2(uv.x,1.-uv.y)*reg; gl_Position=vec4(mix(ndc.xy,ndc.zw,uv),0.,1.); }',
  }));
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mLupa);
  quad.frustumCulled = false; const so = new THREE.Scene(), cam = new THREE.Camera(), canto = new V2(), tmp = new V2(), dirSol = new THREE.Vector3(); so.add(quad);
  const mx = mola(0, 420, 31), ml = mola(0, 420, 31), me = mola(0, 300, 24), mt = mola(0, 160, 25);
  let itens = [], barra = null, atual = 0, antes = 0, vivo = true, pintada = false, arrasta = null, tratado = 0;

  function medir() {
    for (const p of placas) p.medir();
    const b = nav.getBoundingClientRect(); if (!b.width) { barra = null; pintada = false; return; } barra = b;
    renderer.getDrawingBufferSize(tmp); const W = tmp.x, H = tmp.y, e = W / innerWidth;
    const x0 = Math.max(0, Math.floor((b.left - M) * e)), x1 = Math.min(W, Math.ceil((b.right + M) * e)), y0 = Math.max(0, Math.floor((b.top - M) * e)), y1 = Math.min(H, Math.ceil((b.bottom + M) * e)), w = x1 - x0, h = y1 - y0;
    canto.set(x0, H - y1); lugar.set(x0 / W * 2 - 1, 1 - y1 / H * 2, x1 / W * 2 - 1, 1 - y0 / H * 2); u.reg.value.set(w / e, h / e); u.px.value = 1 / e;
    if (!u.tFundo.value || u.tFundo.value.image.width !== w || u.tFundo.value.image.height !== h) {
      u.tFundo.value?.dispose(); const t = new THREE.FramebufferTexture(w, h); t.minFilter = t.magFilter = THREE.LinearFilter; u.tFundo.value = t;
      alvo.setSize(w, h); cv.width = w; cv.height = h; tRot.dispose();
    }
    const ox = x0 / e, oy = y0 / e; medir.o = [ox, oy];
    u.barC.value.set(b.left + b.width / 2 - ox, b.top + b.height / 2 - oy); u.barB.value.set(b.width / 2, b.height / 2);
    itens = botoes.map((o) => { const r = o.getBoundingClientRect(); return { x: r.left + r.width / 2 - ox, l: r.width / 2, y: r.top + r.height / 2 - oy, h: r.height / 2 }; });
    const g = cv.getContext('2d'); g.setTransform(e, 0, 0, e, 0, 0); g.clearRect(0, 0, w, h);
    Object.assign(g, { strokeStyle: '#fff', fillStyle: '#fff', lineWidth: 2, lineCap: 'round', lineJoin: 'round', textAlign: 'center', textBaseline: 'alphabetic', font: '650 9.6px "Manrope Variable", sans-serif' });
    botoes.forEach((o, i) => { const { x, y } = itens[i]; g.save(); g.translate(x - 8.5, y - 16.5); g.scale(0.71, 0.71); g.stroke(new Path2D(ICONES[o.dataset.modo])); g.restore(); g.fillText(o.textContent, x, y + 14); });
    tRot.needsUpdate = true; if (!arrasta) { mx.ja(itens[atual].x); ml.ja(itens[atual].l); } vivo = true;
  }
  const passe = (limpo) => {
    const a = renderer.autoClear, s = renderer.shadowMap.needsUpdate; renderer.autoClear = false; renderer.shadowMap.needsUpdate = false; u.limpo.value = limpo;
    if (!limpo) { quad.material = mBarra; u.ndc.value.copy(inteiro); renderer.setRenderTarget(alvo); renderer.render(so, cam); renderer.setRenderTarget(null); }
    quad.material = mLupa; u.ndc.value.copy(lugar);
    renderer.render(so, cam); renderer.autoClear = a; renderer.shadowMap.needsUpdate = s;
  };

  // ---- gesto: a lupa levanta, acompanha o dedo e pousa no modo mais perto
  const perto = (x) => itens.reduce((m, it, i) => (Math.abs(it.x - x) < Math.abs(itens[m].x - x) ? i : m), 0);
  const local = (e) => [e.clientX - medir.o[0], e.clientY - medir.o[1]];
  const limite = (x) => Math.min(itens.at(-1).x, Math.max(itens[0].x, x));
  nav.addEventListener('pointerdown', (e) => { if (!barra || e.button) return; nav.setPointerCapture(e.pointerId); const [x] = local(e); arrasta = { id: e.pointerId }; mx.a = limite(x); if (!calmo) me.a = 1; mt.a = 1; vivo = true; });
  nav.addEventListener('pointermove', (e) => { if (!barra) return; const [x, y] = local(e); u.rato.value.set(x, y); mt.a = 1; if (arrasta?.id === e.pointerId) { mx.a = limite(x); ml.a = itens[perto(x)].l; } vivo = true; });
  const soltar = (e, vale) => { if (arrasta?.id !== e.pointerId) return; arrasta = null; tratado = performance.now(); const i = vale ? perto(local(e)[0]) : atual; if (e.pointerType !== 'mouse') mt.a = 0; if (vale) aoEscolher(botoes[i].dataset.modo); pousar(); };
  nav.addEventListener('pointerup', (e) => soltar(e, true)); nav.addEventListener('pointercancel', (e) => soltar(e, false));
  nav.addEventListener('pointerleave', () => { if (!arrasta) { mt.a = 0; vivo = true; } });
  nav.addEventListener('click', (e) => { const m = e.target.dataset.modo; if (m && performance.now() - tratado > 400) aoEscolher(m); });      // teclado e leitor de tela
  function pousar() { if (!itens.length) return; mx.a = itens[atual].x; ml.a = itens[atual].l; vivo = true; }
  document.fonts.load('650 12px "Manrope Variable"').then(medir, () => {});

  const sol2 = (luz, camera) => { dirSol.copy(luz.position).sub(luz.target.position).normalize().transformDirection(camera.matrixWorldInverse); u.luzD.value.set(dirSol.x * 0.9, -0.75).normalize(); };
  const vidro = {
    medir, placas,
    marcar(m) { atual = Math.max(0, botoes.findIndex((b) => b.dataset.modo === m)); pousar(); },
    cobre: (x, y) => placas.some(({ r }) => r && x > r.left - 30 && x < r.right + 30 && y > r.top - 16 && y < r.bottom + 16),
    // as placas aparecem e somem sem redesenhar a cidade: volta a imagem limpa e pinta tudo de novo
    transicao(dt, luz, camera) { let muda = false; for (const p of placas) muda = p.passo(dt) || muda; if (muda) { vidro.restaurar(); vidro.desenhar(luz, camera, true); } return muda; },
    // avanca as molas; devolve true enquanto o vidro precisa ser redesenhado
    passo(agora) {
      const dt = Math.min(0.05, (agora - antes) / 1000); antes = agora; if (!vivo || !barra) return false;
      if (!arrasta) me.a = !calmo && Math.abs(mx.a - mx.x) > 14 ? 0.85 : 0;
      if (calmo) for (const m of [mx, ml, me, mt]) m.ja(m.a); else for (let i = 0; i < 6; i++) for (const m of [mx, ml, me, mt]) m.ir(dt / 6);
      const e = THREE.MathUtils.clamp(me.x, 0, 1.15), estica = Math.min(16, Math.abs(mx.v) * 0.016), it = itens[atual];
      u.ergue.value = Math.min(1, e); u.toca.value = mt.x; u.lupC.value.set(mx.x, it.y); u.lupB.value.set(ml.x + e * 7 + estica, it.h + e * 8 - estica * 0.35);
      vivo = !!arrasta || ![mx, ml, me, mt].every((m) => m.parada); return true;
    },
    copiar() { for (const p of placas) p.copiar(); },
    restaurar() { if (pintada) passe(1); pintada = false; for (const p of placas) p.restaurar(); },
    // "tudo" inclui as placas, que so podem ser pintadas sobre a cena limpa
    desenhar(luz, camera, tudo) {
      sol2(luz, camera); if (tudo) for (const p of placas) p.desenhar(u.luzD.value);
      u.alfa.value = placas[0].alfa; if (!barra || !placas[0].r) return;
      if (tudo) { renderer.state.activeTexture(renderer.getContext().TEXTURE0); renderer.copyFramebufferToTexture(u.tFundo.value, canto); }   // o seletor refrata a cena ja com a placa
      passe(0); pintada = true;
    },
  };
  return vidro;
}
