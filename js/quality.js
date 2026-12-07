import * as THREE from 'three';
// Perfis de qualidade gráfica (Baixo / Leve / Médio / Alto / Ultra) + modo Auto.
// Auto = Médio no celular e Alto no computador, e ainda ajusta a resolução sozinho quando o FPS cai;
// se mesmo na resolução mínima continuar pesado, desce um perfil.
// Leve (celular): sem bloom e sem pós-processamento (desenha direto na tela, sem render target
// half-float), sombra PCF simples atualizada a cada 2 quadros. No celular o bloom + pós + sombra
// suave custavam ~35% da GPU e ~35% da CPU de cada quadro.
// soft = sombra PCFSoft (mais amostras); shadowEvery = atualiza o mapa de sombra a cada N quadros
// fxaa = antisserrilhado na passada final (~1 ms em 1080p numa GPU integrada); msaa = 4× no render
// target half-float, que numa GPU integrada custava ~14 ms em 1080p — por isso só no ULTRA.
// bloomDiv = resolução do bloom (2 = metade da tela, 4 = um quarto; o brilho é borrado, a diferença quase não aparece)
export const PROFILES = {
  baixo: { label: 'BAIXO', maxPR: 1, shadows: false, shadowSize: 512, soft: false, shadowEvery: 1, bloom: false, post: false, msaa: 0, fxaa: false, bloomDiv: 4, particles: 0.35 },
  leve: { label: 'LEVE', maxPR: 1.1, shadows: true, shadowSize: 1024, soft: false, shadowEvery: 2, bloom: false, post: false, msaa: 0, fxaa: false, bloomDiv: 4, particles: 0.5 },
  medio: { label: 'MÉDIO', maxPR: 1.25, shadows: true, shadowSize: 1024, soft: true, shadowEvery: 1, bloom: true, post: true, msaa: 0, fxaa: true, bloomDiv: 4, particles: 0.6 },
  alto: { label: 'ALTO', maxPR: 1.5, shadows: true, shadowSize: 2048, soft: true, shadowEvery: 1, bloom: true, post: true, msaa: 0, fxaa: true, bloomDiv: 4, particles: 1 },
  ultra: { label: 'ULTRA', maxPR: 2, shadows: true, shadowSize: 4096, soft: true, shadowEvery: 1, bloom: true, post: true, msaa: 4, fxaa: false, bloomDiv: 2, particles: 1 },
};
const ORDER = ['baixo', 'leve', 'medio', 'alto', 'ultra'];
export const CHOICES = ['auto', ...ORDER];
const KEY = 'rastax.qualidade';
const MIN_SCALE = 0.6;
// Auto no celular, travado em 30 FPS e ainda pesado: desce um degrau por vez. Primeiro sai o
// pós-processamento (no celular o render target half-float + bloom é o que mais pesa), depois a resolução.
const TOUCH_LADDER = [['medio', 1], ['leve', 1], ['leve', 0.85], ['baixo', 0.85], ['baixo', 0.7], ['baixo', MIN_SCALE]];

export class Quality {
  // ctx: { renderer, composer, rt, bloom, finalPass, sun, scene, isTouch, onChange }
  constructor(ctx) {
    Object.assign(this, ctx);
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch { /* sem storage */ }
    this.choice = CHOICES.includes(saved) ? saved : 'auto';
    this.autoBase = this.isTouch ? 'medio' : 'alto'; // celular desce sozinho se pesar (TOUCH_LADDER)
    this.autoTier = this.autoBase;   // no Auto pode descer um perfil se ficar pesado
    this.scale = 1;                  // resolução dinâmica (só no Auto)
    this.ft = 1 / 60;                // frame time médio (s)
    this.slowT = 0; this.fastT = 0; this.minT = 0; this.cool = 0; this.ceilT = 0;
    this.extra = [];                 // quem mais quer saber da densidade de partículas
    this.applied = null;
    this.frame = 0;
    // celular: se não segura ~50 FPS, trava em 30 (quadros sempre no mesmo ritmo e o aparelho esquenta
    // menos — esquentar é o que derruba o FPS do celular depois de alguns minutos)
    this.cap = 0;                    // 0 = sem trava; 30 = desenha no máximo 30 quadros por segundo
    this.capT = 0; this.capSlow = 0;
    this.cool = 3;                   // primeiros segundos (carregando, compilando shaders) não contam
    this.step = 0;                   // degrau da escada do celular (TOUCH_LADDER)
    this.apply(true);
  }

  get auto() { return this.choice === 'auto'; }
  get key() { return this.auto ? this.autoTier : this.choice; }
  get p() { return PROFILES[this.key]; }
  get label() { return this.auto ? `AUTO · ${this.p.label}` : this.p.label; }
  pixelRatio() { return Math.min(devicePixelRatio, this.p.maxPR) * (this.auto ? this.scale : 1); }

  // próxima opção (botão da interface)
  cycle() {
    const i = CHOICES.indexOf(this.choice);
    this.set(CHOICES[(i + 1) % CHOICES.length]);
  }
  set(choice) {
    this.choice = choice;
    try { localStorage.setItem(KEY, choice); } catch { /* ok */ }
    if (this.auto) { this.autoTier = this.autoBase; this.scale = 1; this.step = 0; }
    this.cap = 0; this.capT = 0; this.capSlow = 0; // escolheu outra qualidade: testa de novo se dá para 60
    this.slowT = this.fastT = this.minT = 0; this.cool = 2;
    this.apply();
  }

  apply(first = false) {
    const p = this.p, r = this.renderer, prev = this.applied;
    // sombra: ligar/desligar ou trocar o tipo muda os shaders, então os materiais são recompilados
    if (!prev || prev.shadows !== p.shadows || prev.soft !== p.soft) {
      r.shadowMap.enabled = p.shadows;
      r.shadowMap.type = p.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      this.sun.castShadow = p.shadows;
      if (!first) this.scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; }); });
    }
    r.shadowMap.autoUpdate = p.shadowEvery <= 1;
    r.shadowMap.needsUpdate = true;
    if (!prev || prev.shadowSize !== p.shadowSize) {
      this.sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.bloom.enabled = p.bloom;
    this.bloom.setDiv(p.bloomDiv);
    this.finalPass.fxaa = p.fxaa;
    if (!prev || prev.msaa !== p.msaa) {
      for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) { t.samples = p.msaa; t.dispose(); }
    }
    this.applied = { ...p }; // cópia: comparar com o próprio objeto nunca acharia diferença
    this.resize();
    for (const f of this.extra) f(p.particles);
    if (this.onChange) this.onChange(this);
  }

  resize() {
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(innerWidth, innerHeight);
  }

  // antes de desenhar: no perfil com shadowEvery > 1 o mapa de sombra só é refeito a cada N quadros
  // (a matriz da sombra fica junto com o mapa antigo, então a sombra continua no lugar certo)
  beforeRender() {
    // travado em 30 FPS a sombra é refeita em todo quadro desenhado (a cada 2 viraria 15 por segundo e
    // a sombra do rasta andaria aos trancos)
    const n = this.cap ? 1 : this.p.shadowEvery;
    if (n <= 1 || ++this.frame % n === 0) this.renderer.shadowMap.needsUpdate = true;
  }

  // chamado a cada frame com o dt real (sem o limite do jogo)
  // trocou de fase ou começou a corrida: os próximos segundos têm engasgos de carga que não dizem
  // nada sobre o aparelho
  settle(s = 2) {
    this.cool = Math.max(this.cool, s);
    this.capT = this.capSlow = this.slowT = this.fastT = this.minT = 0;
  }

  // intervalo mínimo entre quadros desenhados (ms); 0 = sem trava. A folga de 4 ms evita pular
  // um quadro a mais quando o requestAnimationFrame chega um pouco adiantado.
  get capMs() { return this.cap ? 1000 / this.cap - 4 : 0; }

  tick(dt) {
    if (dt <= 0 || dt > 0.5) return;            // aba voltando do segundo plano: ignora
    this.ft += (dt - this.ft) * 0.05;
    if (this.cool > 0) { this.cool -= dt; return; }
    if (this.isTouch) return this.tickTouch(dt);
    if (!this.auto) return;
    const slow = this.ft > 1 / 45, fast = this.ft < 1 / 57;
    this.slowT = slow ? this.slowT + dt : 0;
    this.fastT = fast ? this.fastT + dt : 0;
    // no celular reage mais rápido (passos maiores): engasgo lá é o que mais incomoda
    const step = this.isTouch ? 0.15 : 0.1;
    if (this.slowT > (this.isTouch ? 1.2 : 2) && this.scale > MIN_SCALE) {
      this.scale = Math.max(MIN_SCALE, +(this.scale - step).toFixed(2));
      this.slowT = 0; this.cool = 1.5; this.ceilT = 30; // depois de baixar, espera 30 s antes de tentar subir
      this.resize();
    } else if (this.fastT > 5 && this.scale < 1 && (this.ceilT || 0) <= 0) {
      this.scale = Math.min(1, +(this.scale + 0.1).toFixed(2));
      this.fastT = 0; this.cool = 1.5;
      this.resize();
    }
    if (this.ceilT > 0) this.ceilT -= dt;
    // na resolução mínima e ainda pesado: desce um perfil (não sobe sozinho, para não ficar oscilando)
    this.minT = this.scale <= MIN_SCALE && slow ? this.minT + dt : 0;
    if (this.minT > (this.isTouch ? 3 : 6)) {
      const i = ORDER.indexOf(this.autoTier);
      if (i > 0) { this.autoTier = ORDER[i - 1]; this.scale = 0.85; this.minT = 0; this.cool = 3; this.apply(); }
    }
  }

  // celular: 1) não segura ~50 FPS → trava em 30; 2) travado e abaixo de ~28 (no Auto) → desce um
  // degrau da escada. Não sobe sozinho de volta, para não ficar oscilando.
  tickTouch(dt) {
    if (!this.cap) {
      // janela de 2 s: trava se mais da metade do tempo foi em quadros lentos (um engasgo isolado,
      // como compilar shaders ao abrir a fase, não decide nada)
      this.capT += dt;
      if (dt > 1 / 50) this.capSlow = (this.capSlow || 0) + dt;
      if (this.capT >= 2) {
        const slow = (this.capSlow || 0) / this.capT > 0.5;
        this.capT = 0; this.capSlow = 0;
        if (slow) { this.cap = 30; this.slowT = 0; this.cool = 1.5; this.ft = 1 / 30; if (this.onChange) this.onChange(this); }
      }
      return;
    }
    if (!this.auto) return;
    const slow = this.ft > 1 / 28;
    this.slowT = slow ? this.slowT + dt : 0;
    if (this.slowT > 1.2 && this.step < TOUCH_LADDER.length - 1) {
      this.step++;
      const [tier, scale] = TOUCH_LADDER[this.step];
      this.slowT = 0; this.cool = 2.5; this.ft = 1 / 30;
      this.scale = scale;
      if (tier !== this.autoTier) { this.autoTier = tier; this.apply(); } else this.resize();
      if (this.onChange) this.onChange(this);
    }
  }

  get fps() { return 1 / this.ft; }
}
