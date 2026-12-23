// Realismo do bairro: a foto do drone vista de cima da a cor de telhados, terreno e mata; paredes, telhas, madeira, tijolo, concreto
// e pisos usam texturas de acabamento em escala real (ferramentas/texturas.mjs), projetadas pela direcao de cada face.
import * as THREE from 'three';
import { textura, guardar, enviar } from './rede.js';

const U = { fPerto: { value: null }, fLargo: { value: null }, fSombra: { value: null }, fSombraL: { value: null }, fRuas: { value: null }, tVia: { value: null }, tCor: { value: null }, tRelevo: { value: null } };
function pilha(img, srgb, aniso, CAMADAS = 8) {
  const l = img.width, cv = document.createElement('canvas'); cv.width = l; cv.height = l * CAMADAS; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(c.getImageData(0, 0, l, l * CAMADAS).data.buffer), l, l, CAMADAS);
  Object.assign(t, { colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: aniso, needsUpdate: true });
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t;                    // ja esta na placa de video, libera a memoria
}
export async function carregarFotos(base, leve, renderer) {
  const s = leve ? '_m' : '', an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const nomes = ['perto' + s, 'largo' + s, 'sombra', 'sombra_larga', 'acab_cor' + s, 'acab_relevo' + s, 'ruas' + s, 'via' + s], arq = nomes.map((n) => guardar(`${base}drone/${n}.webp`)), t = []; await Promise.all(arq);
  for (let i = 0; i < nomes.length; i++) {                                                     // abre e envia uma de cada vez: sao as maiores imagens do site
    const x = t[i] = await textura(await arq[i]); x.colorSpace = i < 2 ? THREE.SRGBColorSpace : THREE.NoColorSpace; x.anisotropy = an; if (i < 4 || i === 6) await enviar(renderer, [x]);
  }
  [U.fPerto.value, U.fLargo.value, U.fSombra.value, U.fSombraL.value] = t; U.fRuas.value = t[6]; U.tVia.value = pilha(t[7].image, true, an, 3); U.tCor.value = pilha(t[4].image, true, an); U.tRelevo.value = pilha(t[5].image, false, an); for (const i of [4, 5, 7]) t[i].image.close();
}
// posicoes das fotos no terreno: perto = 660 m em volta do lote; largo = 1950 m
export const FOTO = /* glsl */`
uniform sampler2D fPerto, fLargo;
vec4 fotoDrone(vec2 p, float nivel){
  vec4 a=texture2D(fLargo,(p+vec2(1060.,1305.))/1950.,nivel); vec2 q=(p+330.)/660.;
  vec4 b=texture2D(fPerto,q,nivel); float d=max(abs(q.x-.5),abs(q.y-.5));
  return mix(a,b,b.a*(1.-smoothstep(.44,.485,d)));
}`;
// a mesma foto com o tamanho do pixel dado de fora: pode ficar dentro de um "if", so para quem precisa dela
const FOTO_G = /* glsl */`
vec4 fotoDroneG(vec2 p, vec2 dx, vec2 dy){
  vec4 a=textureGrad(fLargo,(p+vec2(1060.,1305.))/1950.,dx/1950.,dy/1950.); vec2 q=(p+330.)/660.;
  vec4 b=textureGrad(fPerto,q,dx/660.,dy/660.); float d=max(abs(q.x-.5),abs(q.y-.5));
  return mix(a,b,b.a*(1.-smoothstep(.44,.485,d)));
}`;
export const RUIDO = /* glsl */`
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ruido(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const CASA = /* glsl */`#include <color_fragment>
    vec3 nM=normalize(vNorM); int ac=int(vSel.x*10.); float ao=clamp(vSel.y*1.12,0.,1.), longe=length(cameraPosition-vMundo), lum=0.;
    float perto=1.-smoothstep(140.,420.,longe), cima=smoothstep(.45,.6,abs(nM.y)); vec3 pig=diffuseColor.rgb; vec2 p2=vMundo.xz;
    // eixos da face: em parede v=altura; em telhado v=sentido da queda
    vec3 T,B; if(abs(nM.y)<.5){ T=normalize(vec3(nM.z,0.,-nM.x)); B=vec3(0.,1.,0.); }
    else { vec2 q=length(nM.xz)>.05?normalize(nM.xz):vec2(.857,.515); B=vec3(-q.x,0.,-q.y); T=vec3(-q.y,0.,q.x); }
    vec2 uvF=vec2(dot(vMundo,T),abs(nM.y)<.5?vMundo.y:dot(vMundo,B)/max(abs(nM.y),.5));
    float casa=h3(vec3(floor(pig*97.)+3.)); int cam=0; float esc=3.; float forca=1.;
    vec2 dx2=dFdx(p2), dy2=dFdy(p2);
    if(ac==1){                                                                                   // telhado: a foto diz a cor e o tipo de telha
      vec4 fo=fotoDroneG(p2,dx2,dy2); vec3 fb=fotoDroneG(p2,dx2*8.,dy2*8.).rgb; float lb=max(dot(fb,vec3(.3,.6,.1)),.004);
      float verde=smoothstep(.0,.03,fb.g-max(fb.r,fb.b)*1.05), escuro=1.-smoothstep(.012,.045,lb), usa=fo.a*(1.-.9*verde)*(1.-.8*escuro);
      vec3 real=mix(fb,fo.rgb,.62+.2*(1.-perto)); real*=1.36; real=mix(vec3(dot(real,vec3(.3,.6,.1))),real,1.1); pig=mix(pig,min(real,vec3(.74)),usa);
      float verm=pig.r/max(pig.b,.01); bool inclina=abs(nM.y)<.992&&length(nM.xz)>.08;
      if(verm>1.75){ cam=2; esc=5.2; } else if(inclina){ cam=3; esc=3.54; forca=.5; } else { cam=0; esc=5.; forca=.6; }
    }
    else if(ac==2){ cam=2; esc=5.2; } else if(ac==3){ cam=3; esc=3.54; forca=.5; } else if(ac==4){ cam=4; esc=1.6; uvF=uvF.yx; } else if(ac==5){ cam=5; esc=2.1; }
    else if(ac==6){ cam=0; esc=3.7; forca=.7; } else if(ac==7){ cam=7; esc=2.4; forca=.8; } else if(ac==0){ cam=casa>.5?0:1; esc=casa>.5?3.4:2.7; pig=mix(pig,vec3(1.),.06)*1.12; }
    vec3 relevo=vec3(0.,0.,1.); float rugoso=.92;
    if(ac<8){
      vec3 uvw=vec3(uvF/esc,float(cam)); vec3 tx=texture(tCor,uvw).rgb*1.992; if(cam<2||cam==3||cam==7) tx=mix(tx,texture(tCor,vec3(uvF.yx/(esc*2.63)+.37,cam==3?1.:float(cam==7?1:cam))).rgb*1.992,.5);   // duas escalas: a mancha nao se repete
      tx*=tx*sqrt(tx+.001);        // razao em luz linear
      vec3 dt=mix(vec3(dot(tx,vec3(.3,.6,.1))),tx,cam==5||cam==2?.8:.35); pig*=mix(vec3(1.),dt,forca*(cam==2?.62:.85));
      relevo=texture(tRelevo,uvw).xyz*2.-1.; relevo.xy*=forca*(cam==2?.9:cam==3?.8:1.25)*(1.-smoothstep(90.,300.,longe)); rugoso=cam==2?.86:cam==3?.8:.92;
    } else if(ac==9) rugoso=.42;
    if(ac==0||ac==6){                                                                             // parede vivida: escorrido de chuva, barrado de terra, desbotado
      float gg=ruido(vMundo*.21+casa*9.), idade=.35+.65*casa, nit=1.-smoothstep(260.,700.,longe);
      if(nit>0.){ float g=ruido(vMundo*vec3(1.3,.35,1.3)), g2=ruido(vMundo*vec3(6.,.5,6.)); pig*=1.-idade*nit*(smoothstep(.62,.97,g2)*.13+smoothstep(.55,.97,g)*.08); } pig=mix(pig,pig*vec3(.84,.81,.74),smoothstep(.45,.9,gg)*.35*idade);
      pig=mix(pig,pig*vec3(.62,.55,.46),(1.-smoothstep(.2,.8,ao))*.3);
    }
    if(ac==8) pig*=.75+.5*ruido(vMundo*4.);
    if(ac==0&&dot(p2,p2)>1210000.){                                                               // predios bem distantes: janelas desenhadas
      // cada predio sorteia o ritmo: colunas de janela, de sacada e de vidro, faixa de laje e prumada na cor de destaque
      float r2=fract(casa*17.3), r3=fract(casa*41.7), alta=smoothstep(-8.,-2.,vMundo.y); vec2 c=vec2(uvF.x/mix(2.8,3.7,r2),vMundo.y/3.), w=fwidth(c)+.001, k=abs(fract(c)-.5); float id=mod(floor(c.x)+floor(r3*4.),4.), borrao=clamp(max(w.x,w.y)*1.3-.25,0.,1.);
      float sac=step(id,r2>.4?.5:1.5)*alta, pele=step(2.5,id)*step(.62,r3)*alta; vec2 meia=mix(vec2(.27,.21),vec2(.45,.3),sac); vec2 j=1.-smoothstep(meia-w*.5,meia+w*.5,k); float m=j.x*j.y;
      float laje=1.-smoothstep(.055-w.y*.5,.055+w.y*.5,abs(fract(c.y+.5)-.5)), peito=sac*(1.-smoothstep(.13-w.y*.5,.13+w.y*.5,abs(fract(c.y)-.17)))*(1.-smoothstep(.47,.5,k.x));
      float r4=fract(casa*73.1); vec3 neutro=r4<.22?vec3(.84,.83,.80):r4<.42?vec3(.70,.63,.51):r4<.58?vec3(.44,.45,.46):r4<.74?vec3(.78,.74,.66):r4<.88?vec3(.56,.44,.34):vec3(.62,.68,.72); pig=mix(pig,neutro,.8*alta); vec3 forte=mix(vec3(.17,.18,.20),vec3(.30,.20,.13),step(.5,r3));
      vec3 cheio=mix(pig,forte,max(sac,pele)*.75); cheio=mix(cheio,vec3(.075,.115,.14),max(m,pele*.9)); cheio=mix(cheio,min(pig*1.18,vec3(.88)),max(laje*.8,peito*.85)); vec3 medio=mix(mix(pig,forte,max(sac,pele)*.4),vec3(.075,.115,.14),.15+pele*.4);
      pig=mix(cheio,medio,borrao); }
    diffuseColor.rgb=pig*mix(.34,1.,ao);
    vec3 nReal=normalize(T*relevo.x+B*relevo.y+nM*max(relevo.z,.35));`;
// ruas ate 1 km no mesmo padrao das que ja vinham pintadas perto da torre (mesmas texturas, conta e angulo de ferramentas/pintar_chao.mjs), a partir do mapa de ferramentas/ruas.mjs
const RUAS = /* glsl */`
uniform sampler2D fRuas; uniform sampler2DArray tVia;
vec3 via(vec2 p, float k, vec2 dx, vec2 dy){ vec3 c=textureGrad(tVia,vec3(p,k),dx,dy).rgb; return pow(c,vec3(2.2)); }                  // com o tamanho do pixel dado, o "return" abaixo pula mesmo a conta onde nao ha rua
vec3 ruas(vec3 base, vec3 foto){
  vec2 p=vMundo.xz, q=(p+1024.)/2048.; if(abs(q.x-.5)>.499||abs(q.y-.5)>.499) return base;
  vec3 r=texture2D(fRuas,q).rgb; float e=(r.r*255.-128.)/32., x=(r.g*255.-128.)/20., aa=max(fwidth(p.x),fwidth(p.y))*.6+.04; vec2 dx=dFdx(p), dy=dFdy(p); if(e<-2.) return base;
  mat2 gA=mat2(.8571673/3.14,-.5150381/1.89,.5150381/3.14,.8571673/1.89), gB=mat2(.8573,-.5149,.5149,.8573)/2.55;
  vec3 bas=via(gA*p,0.,gA*dx,gA*dy), cal=via(gB*p,1.,gB*dx,gB*dy); float w=via(p/10.37,2.,dx/10.37,dy/10.37).g;
  float mancha=clamp((w-.23)*1.42,-.36,.3), gasto=clamp(.72+(bas.g-.135)*2.38+(w-.22)*.52,0.,1.), bd=.75*(1.-smoothstep(.25,1.1,e)), rim=smoothstep(.17,.62,bd);
  vec3 s=bas*(1.-.35*bd); s=mix(s,mix(cal*.63,s,.39),rim*.64);
  float ambar=(1.-smoothstep(.1-aa*.3,.1+aa,abs(x)))*smoothstep(.18,.27,r.b)*(1.-smoothstep(.55,.68,r.b))*min(1.,.2/aa);
  float zebra=smoothstep(.7,.82,r.b)*smoothstep(.5,.6,e)*mix(smoothstep(.27-aa*.5,.27+aa*.5,abs(fract(x/.82)-.5)),.45,smoothstep(.15,.6,aa));
  s=mix(s,vec3(.88,.484,.044),ambar*gasto); s=mix(s,vec3(.85,.83,.74),zebra*gasto); s*=1.+mancha;
  vec3 c=mix(base,mix(cal*.89,foto,.3),smoothstep(-1.1-aa,-1.1+aa,e)); return mix(c,s,smoothstep(-aa,aa,e));
}`;
const CORPO = {
  chao: /* glsl */`#include <map_fragment>
    diffuseColor.rgb=ruas(diffuseColor.rgb,fotoDrone(vMundo.xz,0.).rgb);
    vec2 qs=(vMundo.xz+310.)/620.; float so=texture2D(fSombra,qs).r; diffuseColor.rgb*=mix(1.,.3+.7*smoothstep(.1,.95,so),step(abs(qs.x-.5),.5)*step(abs(qs.y-.5),.5));
    float lg=length(cameraPosition-vMundo), pt=1.-smoothstep(40.,160.,lg); vec3 gx=texture(tCor,vec3(vMundo.xz/2.3,6.)).rgb; diffuseColor.rgb*=mix(1.,.45+1.1*dot(gx,vec3(.33)),pt*.8);`,
  // terreno de fora: foto do drone onde houve voo; na cota do mar entra a cor da agua das fotos do lancamento
  terreno: /* glsl */`if(vMundo.y<-19.39) discard;                                              // dali para baixo quem aparece e a agua (src/mar.js)
    #include <map_fragment>
    vec4 fo=fotoDrone(vMundo.xz,0.); float dentro=step(-1060.,vMundo.x)*step(vMundo.x,890.)*step(-1305.,vMundo.z)*step(vMundo.z,645.), lg=length(cameraPosition-vMundo);
    vec3 fc=fo.rgb*1.2; fc=fc/(1.+.55*fc); diffuseColor.rgb=mix(diffuseColor.rgb,fc,smoothstep(.25,1.,fo.a)*dentro); diffuseColor.rgb=ruas(diffuseColor.rgb,diffuseColor.rgb);
    vec2 qs=(vMundo.xz+vec2(1060.,1305.))/1950.; float so=texture2D(fSombraL,qs).r; diffuseColor.rgb*=mix(1.,.38+.62*smoothstep(.1,.95,so),dentro);
    vec3 gx=texture(tCor,vec3(vMundo.xz/2.9,6.)).rgb; diffuseColor.rgb*=mix(1.,.45+1.1*dot(gx,vec3(.33)),(1.-smoothstep(60.,240.,lg))*.8);
    diffuseColor.rgb*=1.+(ruido(vMundo*.045)-.5)*.22+(ruido(vMundo*.35)-.5)*.16*(1.-smoothstep(500.,1600.,lg));
    // praia: areia clara em cima, molhada e lisa na beira(a foto aqui e antiga e quadriculada)
    float y=vMundo.y, cv=diffuseColor.g-max(diffuseColor.r,diffuseColor.b), semFoto=1.-smoothstep(.1,.9,fo.a)*dentro;
    float faixa=(1.-smoothstep(-18.7,-17.9,y))*max(semFoto,.35)*(1.-smoothstep(.0,.02,cv)*(1.-semFoto));
    vec3 areia=vec3(.60,.51,.38)*(.84+.2*ruido(vMundo*vec3(.05,0.,.05))+.14*ruido(vMundo*vec3(.9,0.,.9)))*mix(.5,1.,smoothstep(-19.35,-18.95,y+(ruido(vMundo*vec3(.12,0.,.12))-.5)*.25)); diffuseColor.rgb=mix(diffuseColor.rgb,areia,faixa*.95);`,
};
export function realce(m, tipo) {
  const casa = tipo === 'casa';
  m.customProgramCacheKey = () => 'realce' + tipo;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;' + (casa ? 'varying vec3 vNorM; varying vec2 vSel;' : ''))
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMundo=(modelMatrix*vec4(transformed,1.)).xyz;' + (casa ? 'vNorM=mat3(modelMatrix)*normal; vSel=uv;' : ''));
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMundo; uniform sampler2D fSombra, fSombraL; uniform highp sampler2DArray tCor, tRelevo;${casa ? 'varying vec3 vNorM; varying vec2 vSel;' : ''}${FOTO}${casa ? FOTO_G : ''}${RUIDO}${casa ? '' : RUAS}`)
      .replace(casa ? '#include <color_fragment>' : '#include <map_fragment>', casa ? CASA : CORPO[tipo]);
    if (casa) f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rugoso;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(nReal,0.)).xyz); if(dot(nM,cameraPosition-vMundo)<0.) normal=-normal;');
    sh.fragmentShader = f;
  };
}
export const fotosProntas = U;
