// Placas de vidro liquido (barra lateral e o botao dela no celular), no mesmo WebGL da maquete. O texto continua em HTML, por cima.
// O miolo e fosco e escurecido para o texto ficar legivel; a borda refrata a cena, separa as cores e pega o brilho do sol.
import * as THREE from 'three';
const M = 16, V2 = THREE.Vector2;                                         // folga para a sombra
const vert = 'uniform vec4 ndc; uniform vec2 reg; varying vec2 p; void main(){ p=vec2(uv.x,1.-uv.y)*reg; gl_Position=vec4(mix(ndc.xy,ndc.zw,uv),0.,1.); }';
const base = 'uniform sampler2D tex,tFosco; uniform vec2 reg,cen,meio,luzD; uniform float raio,px,alfa,passo; varying vec2 p;\nvec3 le(sampler2D t, vec2 q){ vec2 u=clamp(q/reg,.003,.997); return textureLod(t,vec2(u.x,1.-u.y),0.).rgb; }\n';
const COPIA = base + 'void main(){ gl_FragColor=vec4(le(tex,p),1.); }';
const FOSCO = base + 'void main(){ vec3 s=vec3(0.); for(int i=0;i<16;i++){ float a=float(i)*2.39996; s+=le(tex,p+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/16.)*passo); } gl_FragColor=vec4(s/16.,1.); }';
const VIDRO = base + /* glsl */`
float caixa(vec2 q){ vec2 d=abs(q)-meio+raio; return length(max(d,0.))+min(max(d.x,d.y),0.)-raio; }
void main(){
  vec2 c=p-cen; float d=caixa(c), m=1.-smoothstep(-.5*px,.5*px,d);
  float s=1.-smoothstep(0.,14.,max(caixa(c-vec2(0.,3.)),0.)), sombra=.26*s*s;
  if(m<=0.){ gl_FragColor=vec4(0.,0.,0.,sombra*alfa); return; }
  vec2 g=vec2(caixa(c+vec2(.5,0.))-caixa(c-vec2(.5,0.)),caixa(c+vec2(0.,.5))-caixa(c-vec2(0.,.5))), n=g/max(length(g),1e-4);
  float bisel=min(20.,raio*.9), t=clamp(-d/bisel,0.,1.), k=pow(1.-t,2.2); vec2 dobra=-n*k*bisel*1.9;
  vec3 borda=vec3(le(tex,p+dobra*.82).r,le(tex,p+dobra).g,le(tex,p+dobra*1.2).b), v=mix(le(tFosco,p+dobra*.6),borda,smoothstep(.04,.55,k));
  float l=dot(v,vec3(.299,.587,.114)); v=max(mix(vec3(l),v,1.45),0.)*mix(.60,.80,k)/(1.+l*mix(1.25,.45,k));       // miolo sempre escuro o bastante para o texto claro
  v+=.018+.05*(1.-smoothstep(0.,meio.y*.7,c.y+meio.y));
  float a=dot(n,luzD), fio=1.-smoothstep(0.,1.6,abs(d+.9)); v+=fio*(.16+.85*pow(max(a,0.),2.2)+.5*pow(max(-a,0.),3.))+pow(clamp(1.+d/10.,0.,1.),3.)*.09;
  gl_FragColor=vec4(v,mix(sombra,1.,m)*alfa);
}`;
const material = (u, fragmentShader, transparent = false) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader, transparent, depthTest: false, depthWrite: false, toneMapped: false, fog: false });

export function criarPlaca(renderer, el, calmo) {
  const lugar = new THREE.Vector4(), cheio = new THREE.Vector4(-1, -1, 1, 1), canto = new V2(), tam = new V2(), op = { depthBuffer: false, generateMipmaps: false };
  const [A, B] = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, op)); let fundo = null, r = null, alvo = 0, pintada = false;
  const u = { tex: { value: null }, tFosco: { value: B.texture }, ndc: { value: new THREE.Vector4() }, reg: { value: new V2() }, cen: { value: new V2() }, meio: { value: new V2() }, luzD: { value: new V2(0, -1) }, raio: { value: 20 }, px: { value: 1 }, alfa: { value: 0 }, passo: { value: 14 } };
  const mCopia = material(u, COPIA), mFosco = material(u, FOSCO), mVidro = material(u, VIDRO, true), quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mVidro), so = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; so.add(quad);
  function passe(m, tex, onde = null) {
    const a = renderer.autoClear, s = renderer.shadowMap.needsUpdate; renderer.autoClear = false; renderer.shadowMap.needsUpdate = false;
    quad.material = m; u.tex.value = tex; u.ndc.value.copy(onde ? cheio : lugar); renderer.setRenderTarget(onde); renderer.render(so, cam); renderer.setRenderTarget(null);
    renderer.autoClear = a; renderer.shadowMap.needsUpdate = s;
  }
  const some = () => !r || u.alfa.value < 0.004;
  return {
    get alfa() { return r ? u.alfa.value : 0; },
    get r() { return some() ? null : r; },
    medir() {
      const b = el.getBoundingClientRect(); if (!b.width) { r = null; return; } r = b;
      renderer.getDrawingBufferSize(tam); const W = tam.x, H = tam.y, e = W / innerWidth;
      const x0 = Math.max(0, Math.floor((b.left - M) * e)), x1 = Math.min(W, Math.ceil((b.right + M) * e)), y0 = Math.max(0, Math.floor((b.top - M) * e)), y1 = Math.min(H, Math.ceil((b.bottom + M) * e)), w = x1 - x0, h = y1 - y0;
      canto.set(x0, H - y1); lugar.set(x0 / W * 2 - 1, 1 - y1 / H * 2, x1 / W * 2 - 1, 1 - y0 / H * 2); u.reg.value.set(w / e, h / e); u.px.value = 1 / e;
      u.cen.value.set(b.left + b.width / 2 - x0 / e, b.top + b.height / 2 - y0 / e); u.meio.value.set(b.width / 2, b.height / 2); u.raio.value = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, b.width / 2, b.height / 2);
      if (fundo?.image.width !== w || fundo?.image.height !== h) { fundo?.dispose(); fundo = new THREE.FramebufferTexture(w, h); fundo.minFilter = fundo.magFilter = THREE.LinearFilter; for (const t of [A, B]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); }
    },
    mostrar(sim, ja) { alvo = sim ? 1 : 0; if (ja || calmo) u.alfa.value = alvo; },
    passo(dt) { const v = u.alfa.value; if (v === alvo) return false; u.alfa.value = Math.abs(alvo - v) < 0.01 ? alvo : v + (alvo - v) * (1 - Math.exp(-dt * 16)); return true; },
    // guarda a cena limpa; o fosco so e refeito aqui
    copiar() { if (some() && !alvo || !r) return; renderer.state.activeTexture(renderer.getContext().TEXTURE0); renderer.copyFramebufferToTexture(fundo, canto); u.passo.value = 15; passe(mFosco, fundo, A); u.passo.value = 9; passe(mFosco, A.texture, B); },
    restaurar() { if (r && pintada) passe(mCopia, fundo); pintada = false; },
    desenhar(luzD) { pintada = !some(); if (!pintada) return; u.luzD.value.copy(luzD); passe(mVidro, fundo); },
  };
}
