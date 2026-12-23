// Mantem o movimento liso em aparelho fraco: so enquanto a camera se mexe, a cena e pintada num pedaco menor da tela e ampliada com realce.
// Parou, o quadro seguinte sai na resolucao cheia. Em aparelho que da conta a escala fica em 1 e nada muda. Os vidros da interface sao sempre pintados por cima em tamanho cheio.
import * as THREE from 'three';
const MIN = 0.55, ALVO = 1000 / 58;
export function criarRitmo(renderer) {
  let escala = 1, teto = 1, soma = 0, n = 0, reduzido = false; const tam = new THREE.Vector2(), quadros = new Map();
  const u = { tex: { value: null }, px: { value: new THREE.Vector2() } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
    vertexShader: 'varying vec2 p; void main(){ p=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tex; uniform vec2 px; varying vec2 p;
      void main(){ vec3 c=texture2D(tex,p).rgb,a=texture2D(tex,p+vec2(px.x,0.)).rgb,b=texture2D(tex,p-vec2(px.x,0.)).rgb,d=texture2D(tex,p+vec2(0.,px.y)).rgb,e=texture2D(tex,p-vec2(0.,px.y)).rgb;
        gl_FragColor=vec4(clamp(c+(c*4.-a-b-d-e)*.22,min(c,min(min(a,b),min(d,e))),max(c,max(max(a,b),max(d,e)))),1.); }` }));
  quad.frustumCulled = false; const so = new THREE.Scene(), cam = new THREE.Camera(); so.add(quad);
  const degrau = (s) => Math.round(Math.min(teto, Math.max(MIN, s)) * 20) / 20;
  return {
    get reduzido() { return reduzido; }, get escala() { return escala; }, por(s) { escala = teto = 1; escala = degrau(s); soma = n = 0; },
    // tempo entre dois quadros seguidos de movimento
    contar(dt) {
      if (dt > 250) return; soma += dt; n++; const m = soma / n;
      if (n >= 5 && m > ALVO * 1.25 && escala > MIN) { if (escala < teto) teto = Math.min(teto, escala); escala = degrau(escala * THREE.MathUtils.clamp(Math.sqrt(ALVO / m), 0.7, 0.94) - 0.01); soma = n = 0; }
      else if (n >= 60) { if (m < ALVO * 1.04 && escala < teto) escala = degrau(escala + 0.05); soma = n = 0; }
    },
    // "pintar" desenha a cena; com o movimento reduzido ela ocupa so o canto da tela antes de ser ampliada
    desenhar(pintar, mexendo) {
      reduzido = mexendo && escala < 0.98; if (!reduzido) return pintar();
      renderer.getDrawingBufferSize(tam); const r = renderer.getPixelRatio(), w = Math.round(tam.x * escala), h = Math.round(tam.y * escala), k = w + 'x' + h; let t = quadros.get(k);
      if (!t) { if (quadros.size > 5) { quadros.forEach((x) => x.dispose()); quadros.clear(); } t = new THREE.FramebufferTexture(w, h); t.minFilter = t.magFilter = THREE.LinearFilter; quadros.set(k, t); }
      renderer.setViewport(0, 0, w / r, h / r); pintar(); renderer.setViewport(0, 0, tam.x / r, tam.y / r);
      renderer.state.activeTexture(renderer.getContext().TEXTURE0); renderer.copyFramebufferToTexture(t); u.tex.value = t; u.px.value.set(1 / w, 1 / h);
      const a = renderer.autoClear, s = renderer.shadowMap.needsUpdate; renderer.autoClear = false; renderer.shadowMap.needsUpdate = false; renderer.render(so, cam); renderer.autoClear = a; renderer.shadowMap.needsUpdate = s;
    },
  };
}
