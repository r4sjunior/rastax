import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Pós-processamento leve (medido em GPU integrada Intel UHD, 1920×1080, fase 19, perfil ALTO):
// antes: MSAA 4× no render target half-float + UnrealBloom em ½ resolução + passe de mistura + OutputPass
// = ~37 ms por quadro (~27 FPS). O MSAA sozinho custava ~14 ms (resolver o alvo half-float é caro).
// Agora: o bloom roda em ¼ da resolução (o filtro de brilho lê um bloco 4×4 inteiro, sem cintilar) e
// não mistura nada em tela cheia — quem soma o bloom é a passada final, que no mesmo passe faz o
// tone mapping, o sRGB e o antisserrilhado (FXAA). Uma passada em tela cheia em vez de três.

// Bloom do three sem o último passe (somar em tela cheia): o resultado fica em .texture
export class BloomLite extends UnrealBloomPass {
  constructor(resolution, strength, radius, threshold) {
    super(resolution, strength, radius, threshold);
    this.div = 4; // 2 = resolução do UnrealBloom original; 4 = metade disso em cada eixo
    this.srcSize = new THREE.Vector2(1, 1);
    // filtro de brilho com 4 amostras bilineares: cobre o bloco 4×4 da imagem cheia que vira 1 pixel
    // (só 1 amostra deixaria escapar luzes finas, que piscariam ao andar)
    this.materialHighPassFilter = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, invSrc: { value: new THREE.Vector2() },
        luminosityThreshold: { value: threshold }, smoothWidth: { value: 0.01 },
        defaultColor: { value: new THREE.Color(0) }, defaultOpacity: { value: 0 },
      },
      vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform vec2 invSrc; uniform float luminosityThreshold, smoothWidth;
        varying vec2 vUv;
        vec4 hp(vec2 uv){
          vec4 t = texture2D(tDiffuse, uv);
          float v = dot(t.rgb, vec3(0.299, 0.587, 0.114));
          return mix(vec4(0.), t, smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v));
        }
        void main(){
          vec2 o = invSrc;
          gl_FragColor = 0.25 * (hp(vUv + vec2(-o.x, -o.y)) + hp(vUv + vec2(o.x, -o.y)) + hp(vUv + vec2(-o.x, o.y)) + hp(vUv + vec2(o.x, o.y)));
        }`,
    });
    this.highPassUniforms = this.materialHighPassFilter.uniforms;
  }

  get texture() { return this.renderTargetsHorizontal[0].texture; }

  setSize(width, height) {
    this.srcSize.set(width, height);
    this.highPassUniforms.invSrc.value.set(1 / width, 1 / height);
    // o UnrealBloomPass divide por 2 por conta própria
    super.setSize(Math.max(2, width * 2 / this.div), Math.max(2, height * 2 / this.div));
  }

  setDiv(div) {
    if (div === this.div) return;
    this.div = div;
    this.setSize(this.srcSize.x, this.srcSize.y);
  }

  render(renderer, writeBuffer, readBuffer) {
    const oldAutoClear = renderer.autoClear;
    renderer.getClearColor(this._oldClearColor);
    this.oldClearAlpha = renderer.getClearAlpha();
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);

    this.highPassUniforms.tDiffuse.value = readBuffer.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    this.fsQuad.material = this.materialHighPassFilter;
    renderer.setRenderTarget(this.renderTargetBright);
    renderer.clear();
    this.fsQuad.render(renderer);

    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      this.fsQuad.material = m;
      m.uniforms.colorTexture.value = input.texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      renderer.clear();
      this.fsQuad.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      renderer.clear();
      this.fsQuad.render(renderer);
      input = this.renderTargetsVertical[i];
    }

    this.fsQuad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    renderer.clear();
    this.fsQuad.render(renderer);

    renderer.setClearColor(this._oldClearColor, this.oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }
}

// Passada final: cena HDR (+ bloom) → exposição → ACES → sRGB, com FXAA opcional.
// O FXAA decide a direção da borda pela luminância já comprimida (como o olho vê) e mistura as cores
// ainda em HDR; o bloom é somado depois (é borrado, não precisa de antisserrilhado).
const FINAL_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform float bloomOn;
  uniform vec2 rcp;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  varying vec2 vUv;
  vec3 tex(vec2 uv){ return texture2D(tDiffuse, uv).rgb; }
  float lum(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)) * toneMappingExposure; return sqrt(l / (1.0 + l)); }
  void main(){
    vec3 rgbM = tex(vUv);
    #ifdef FXAA
      vec3 rgbNW = tex(vUv + vec2(-1.0, -1.0) * rcp);
      vec3 rgbNE = tex(vUv + vec2(1.0, -1.0) * rcp);
      vec3 rgbSW = tex(vUv + vec2(-1.0, 1.0) * rcp);
      vec3 rgbSE = tex(vUv + vec2(1.0, 1.0) * rcp);
      float lNW = lum(rgbNW), lNE = lum(rgbNE), lSW = lum(rgbSW), lSE = lum(rgbSE), lM = lum(rgbM);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      if (lMax - lMin >= max(0.0312, lMax * 0.125)) {
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
        float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
        dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * rcp;
        vec3 a = 0.5 * (tex(vUv + dir * (1.0 / 3.0 - 0.5)) + tex(vUv + dir * (2.0 / 3.0 - 0.5)));
        vec3 b = a * 0.5 + 0.25 * (tex(vUv - dir * 0.5) + tex(vUv + dir * 0.5));
        float lB = lum(b);
        rgbM = (lB < lMin || lB > lMax) ? a : b;
      }
    #endif
    vec4 c = vec4(rgbM + bloomOn * texture2D(tBloom, vUv).rgb, 1.0);
    #ifdef ACES_FILMIC_TONE_MAPPING
      c.rgb = ACESFilmicToneMapping(c.rgb);
    #endif
    #ifdef SRGB_TRANSFER
      c = sRGBTransferOETF(c);
    #endif
    gl_FragColor = c;
  }`;
const FINAL_VERT = /* glsl */`
  precision highp float;
  uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
  attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export class FinalPass extends Pass {
  constructor(bloom) {
    super();
    this.bloom = bloom;
    this.fxaa = true;
    this.uniforms = {
      tDiffuse: { value: null }, tBloom: { value: null }, bloomOn: { value: 1 },
      rcp: { value: new THREE.Vector2() }, toneMappingExposure: { value: 1 },
    };
    this.material = new THREE.RawShaderMaterial({ name: 'RastaxFinal', uniforms: this.uniforms, vertexShader: FINAL_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false });
    this.fsQuad = new FullScreenQuad(this.material);
    this._key = '';
  }

  setSize(w, h) { this.uniforms.rcp.value.set(1 / w, 1 / h); }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    const bl = this.bloom && this.bloom.enabled;
    u.bloomOn.value = bl ? 1 : 0;
    u.tBloom.value = bl ? this.bloom.texture : readBuffer.texture; // sem bloom: amostra qualquer coisa válida, multiplicada por 0
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    const srgb = THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer;
    const aces = renderer.toneMapping === THREE.ACESFilmicToneMapping;
    const key = `${srgb}|${aces}|${this.fxaa}`;
    if (key !== this._key) {
      this._key = key;
      const d = {};
      if (srgb) d.SRGB_TRANSFER = '';
      if (aces) d.ACES_FILMIC_TONE_MAPPING = '';
      if (this.fxaa) d.FXAA = '';
      this.material.defines = d;
      this.material.needsUpdate = true;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }

  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}
