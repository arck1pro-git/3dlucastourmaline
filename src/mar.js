// Mar da baia: ondulacao em quatro escalas, reflexo do mesmo ceu da cena, brilho do sol espalhado pelas ondas, raso claro perto da areia,
// linhas de arrebentacao que caminham para a praia e areia molhada. A distancia ate a praia vem de ferramentas/costa.mjs.
import * as THREE from 'three';
import { RUIDO } from './realismo.js';
import { textura } from './rede.js';
export const COTA = -19.38;

// inclinacao das ondas numa textura que se repete sem emenda; o canal B guarda o quadrado, para o brilho continuar certo de longe
function ondas(N = 256) {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, L = [], T = Array.from({ length: N }, (_, i) => Math.cos(i / N * Math.PI * 2));
  while (L.length < 64) { const k = 2 + Math.floor(r() ** 1.6 * 26), a = (r() + r() + r() - 1.5) * 1.5, x = Math.round(Math.cos(a) * k), z = Math.round(Math.sin(a) * k); if (x || z) L.push([x, z, Math.floor(r() * N), 1 / Math.hypot(x, z) ** 1.15]); }
  const h = new Float32Array(N * N), d = new Uint8Array(N * N * 4); let v = 0;
  for (const [x, z, f, a] of L) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] += a * T[(((x * i + z * j + f) % N) + N) % N];
  const g = (i, j) => h[((j + N) % N) * N + ((i + N) % N)], sx = new Float32Array(N * N), sz = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i; sx[o] = g(i + 1, j) - g(i - 1, j); sz[o] = g(i, j + 1) - g(i, j - 1); v += sx[o] ** 2 + sz[o] ** 2; }
  v = Math.sqrt(v / N / N); for (let o = 0; o < N * N; o++) { const a = sx[o] / v, b = sz[o] / v; d.set([a * 36 + 127.5, b * 36 + 127.5, Math.min(255, (a * a + b * b) * 22), 255], o * 4); }
  const t = new THREE.DataTexture(d, N, N); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true }); return t;
}
export async function criarMar(base, ceu, luz, nevoa) {
  const costa = await textura(`${base}drone/costa.webp`); costa.flipY = false; costa.colorSpace = THREE.NoColorSpace; costa.generateMipmaps = false; costa.minFilter = THREE.LinearFilter;
  const u = { tOnda: { value: ondas() }, tCosta: { value: costa }, tempo: { value: 0 }, alto: ceu.alto, baixo: ceu.baixo, brilho: ceu.brilho, solar: ceu.sol, luzDir: { value: new THREE.Vector3() }, luzCor: { value: new THREE.Color() }, nevoa: { value: nevoa.color } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: 'varying vec3 p; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
    uniform sampler2D tOnda,tCosta; uniform float tempo; uniform vec3 alto,baixo,brilho,solar,luzDir,luzCor,nevoa; varying vec3 p; ${RUIDO}
    vec3 ceuEm(vec3 n){ vec3 c=mix(baixo,alto,pow(clamp(n.y,0.,1.),.5)); return c+brilho*pow(max(dot(n,solar),0.),7.)*.3; }
    // soma uma escala de onda: "q" acumula a inclinacao e, em z, a parte que ficou pequena demais para aparecer
    void soma(inout vec3 q, vec2 x, float lado, float ang, float forca, vec2 anda){ float c=cos(ang), s=sin(ang); vec3 t=texture2D(tOnda,(mat2(c,s,-s,c)*x+anda*tempo)/lado).rgb;
      vec2 g=(t.rg*255.-127.5)/36.; float m2=t.b*255./22.; q.xy+=transpose(mat2(c,s,-s,c))*g*forca; q.z+=max(m2-dot(g,g),0.)*forca*forca; }
    void main(){
      vec2 x=p.xz; vec3 V=cameraPosition-p; float lg=length(V); V/=lg;
      vec2 qp=(x+1450.)/2900., ql=(x+vec2(11000.,8000.))/18000.; float dentro=1.-smoothstep(.47,.495,max(abs(qp.x-.5),abs(qp.y-.5)));
      vec3 cp=texture2D(tCosta,qp).rgb; float cl=texture2D(tCosta,ql).g, fora=step(.5,max(abs(ql.x-.5),abs(ql.y-.5)));
      float dl=mix(cl*cl*5000.,5000.,fora), d=mix(dl,mix(cp.r*cp.r*600.,dl,smoothstep(.85,.98,cp.r)),dentro), aberto=mix(1.,cp.b,dentro), calmo=mix(.25,1.,aberto);
      // ondulacao: marola fina, onda, vaga e manchas de vento
      float vento=.7+.6*ruido(vec3(x*.0035,tempo*.01)); vec3 q=vec3(0.); float abrigo=calmo*mix(.45,1.,smoothstep(0.,160.,d));
      if(lg<420.) soma(q,x,2.7,1.1,.075*vento*(1.-smoothstep(160.,420.,lg)),vec2(.5,.1)); soma(q,x,9.,.35,.050*vento,vec2(1.1,.2)); soma(q,x,31.,-.5,.055*vento,vec2(2.,.4)); soma(q,x,117.,.9,.045,vec2(3.6,-.5)); soma(q,x,430.,.1,.026,vec2(6.,1.)); q.xy*=abrigo; q.z*=abrigo*abrigo;
      // arrebentacao: a crista caminha para a areia, quebra no raso e deixa renda de espuma
      float espuma=0., n1=ruido(vec3(x*.03,1.)), lava=0.;
      if(d<150.&&aberto>.02){
        float torto=d+(n1-.5)*16.+(ruido(vec3(x*.11,2.))-.5)*4., fase=torto/27.+tempo*.075, id=floor(fase), f=fract(fase), trecho=smoothstep(.34,.62,ruido(vec3(x*.017+id*7.3,id)));
        float zona=smoothstep(2.,12.,d)*(1.-smoothstep(50.,96.,d)), crista=smoothstep(.0,.05,f)*(1.-smoothstep(.07,.34,f));
        float fina=1.-smoothstep(90.,900.,lg), renda=mix(.55,ruido(vec3(x*1.1,tempo*.12))*.6+ruido(vec3(x*2.9,tempo*.2+4.))*.4,fina);
        espuma=zona*trecho*(crista*smoothstep(.25,.62,renda+crista*.35)+.28*(1.-smoothstep(.2,.95,f))*smoothstep(.5,.72,renda));
        lava=3.2+2.4*sin(tempo*.42+n1*9.); float beira=d+(ruido(vec3(x*.35,3.))-.5)*2.6; espuma=max(espuma,(1.-smoothstep(.35,1.5+lg*.004,abs(beira-lava)))*.85*smoothstep(.2,.5,renda+.12));
        espuma*=aberto; vec2 gr=vec2(dFdx(d),dFdy(d)); q.xy+=vec2(ruido(vec3(x*.5,7.))-.5,ruido(vec3(x*.5,9.))-.5)*.14*zona*crista;
      }
      vec3 n=normalize(vec3(-q.x,1.,-q.y)); if(dot(n,V)<.02) n=normalize(n+V*(.02-dot(n,V))*1.05);
      // cor da agua pela profundidade: areia aparecendo, verde claro, verde azulado e azul fundo
      vec3 fundo=vec3(.42,.355,.25)*(.85+.3*n1); float man=(ruido(vec3(x*.0042,5.))-.5)*.5+(ruido(vec3(x*.013,6.))-.5)*.22, z=d*(1.+man);
      vec3 ag=mix(fundo,vec3(.105,.36,.33),1.-exp(-z/13.)); ag=mix(ag,vec3(.030,.215,.235),1.-exp(-z/95.)); ag=mix(ag,vec3(.006,.080,.135),1.-exp(-z/620.));
      ag=mix(vec3(.045,.085,.062),ag,smoothstep(.0,.55,aberto)); ag*=1.+man*.18;
      float claro=max(luzDir.y,0.); vec3 difusa=luzCor*claro*.32+(baixo*.45+alto*.55)*.42; vec3 cor=ag*difusa;
      cor+=ag*luzCor*.10*pow(max(dot(-V.xz,luzDir.xz),0.),2.)*max(q.x*luzDir.x+q.y*luzDir.z,0.)*3.;     // luz atravessando a crista
      // reflexo do ceu com Fresnel de mar agitado, e o caminho de brilho do sol
      float s2=clamp(q.z+.0016,.0016,.05), sg=sqrt(s2), nv=max(dot(n,V),.02), F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
      vec3 R=reflect(-V,n); R.y=abs(R.y)+sg*.35; R=normalize(R); cor=mix(cor,ceuEm(R),F*(1.-espuma));
      vec3 H=normalize(luzDir+V); vec2 inc=-H.xz/max(H.y,.02)-q.xy*vec2(1.); float P=exp(-dot(inc,inc)/(2.*s2))/(6.2832*s2), Fs=.02+.98*pow(1.-max(dot(H,V),0.),5.);
      cor+=luzCor*min(Fs*P/(4.*max(V.y,.06)*pow(max(H.y,.1),4.)),5.)*(1.-espuma)*smoothstep(0.,.05,luzDir.y);
      cor=mix(cor,vec3(.80,.83,.82)*(luzCor*(.1+claro*.26)+(baixo*.5+alto*.5)*.5),clamp(espuma,0.,.92));
      // beira: areia molhada que a onda cobre e descobre
      if(d<9.&&aberto>.02){ float seca=(1.-smoothstep(lava-1.4,lava+.2,d))*aberto; vec3 molhada=vec3(.27,.225,.165)*(.9+.2*n1)*difusa*1.25; molhada=mix(molhada,ceuEm(reflect(-V,vec3(0.,1.,0.))),.03+.5*pow(1.-V.y,5.)); cor=mix(cor,molhada,seca*(1.-espuma*.9)); }
      cor=mix(cor,nevoa,clamp((lg-1500.)/9500.,0.,1.)*.62);
      gl_FragColor=vec4(cor,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  // o mar se move sem redesenhar a cidade: o quadro fica guardado e so a agua e pintada de novo, pulando o que esta atras de vidro (estencil 1)
  Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
  const o = new THREE.Mesh(new THREE.CircleGeometry(22000, 96).rotateX(-Math.PI / 2), m); o.position.y = COTA; o.updateMatrixWorld(); o.frustumCulled = false;
  const so = new THREE.Scene(); so.matrixWorldAutoUpdate = false;
  return {
    o, sol() { u.luzDir.value.copy(luz.position).sub(luz.target.position).normalize(); u.luzCor.value.copy(luz.color).multiplyScalar(luz.intensity); },
    hora(t) { u.tempo.value = t; },
    marcar(cena) { cena.traverse((x) => { if (!x.isMesh || x === o) return; const k = x.material; if (k.transparent !== k.stencilWrite) { k.stencilWrite = k.transparent; k.stencilRef = 1; k.stencilFunc = THREE.AlwaysStencilFunc; k.stencilZPass = THREE.ReplaceStencilOp; } }); },
    mexer(r, cam) { const pai = o.parent; so.children = [o]; const a = r.autoClear, s = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.needsUpdate = false; r.render(so, cam); r.autoClear = a; r.shadowMap.needsUpdate = s; so.children = []; o.parent = pai; },
  };
}
