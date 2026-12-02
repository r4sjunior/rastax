// Perfis de qualidade gráfica (Baixo / Médio / Alto / Ultra) + modo Auto.
// Auto = Médio no celular e Alto no computador (o mesmo de antes) e ainda ajusta a resolução
// sozinho quando o FPS cai; se mesmo na resolução mínima continuar pesado, desce um perfil.
export const PROFILES = {
  baixo: { label: 'BAIXO', maxPR: 1, shadows: false, shadowSize: 512, bloom: false, post: false, msaa: 0, particles: 0.35 },
  medio: { label: 'MÉDIO', maxPR: 1.25, shadows: true, shadowSize: 1024, bloom: true, post: true, msaa: 0, particles: 0.6 },
  alto: { label: 'ALTO', maxPR: 1.5, shadows: true, shadowSize: 2048, bloom: true, post: true, msaa: 4, particles: 1 },
  ultra: { label: 'ULTRA', maxPR: 2, shadows: true, shadowSize: 4096, bloom: true, post: true, msaa: 4, particles: 1 },
};
const ORDER = ['baixo', 'medio', 'alto', 'ultra'];
export const CHOICES = ['auto', ...ORDER];
const KEY = 'rastax.qualidade';
const MIN_SCALE = 0.6;

export class Quality {
  // ctx: { renderer, composer, rt, bloom, sun, scene, isTouch, onChange }
  constructor(ctx) {
    Object.assign(this, ctx);
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch { /* sem storage */ }
    this.choice = CHOICES.includes(saved) ? saved : 'auto';
    this.autoBase = this.isTouch ? 'medio' : 'alto';
    this.autoTier = this.autoBase;   // no Auto pode descer um perfil se ficar pesado
    this.scale = 1;                  // resolução dinâmica (só no Auto)
    this.ft = 1 / 60;                // frame time médio (s)
    this.slowT = 0; this.fastT = 0; this.minT = 0; this.cool = 0; this.ceilT = 0;
    this.extra = [];                 // quem mais quer saber da densidade de partículas
    this.applied = null;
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
    if (this.auto) { this.autoTier = this.autoBase; this.scale = 1; }
    this.slowT = this.fastT = this.minT = 0; this.cool = 2;
    this.apply();
  }

  apply(first = false) {
    const p = this.p, r = this.renderer, prev = this.applied;
    // sombra: ligar/desligar muda os shaders, então os materiais são recompilados
    if (!prev || prev.shadows !== p.shadows) {
      r.shadowMap.enabled = p.shadows;
      this.sun.castShadow = p.shadows;
      if (!first) this.scene.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; }); });
    }
    if (!prev || prev.shadowSize !== p.shadowSize) {
      this.sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.bloom.enabled = p.bloom;
    if (!prev || prev.msaa !== p.msaa) {
      for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) { t.samples = p.msaa; t.dispose(); }
    }
    this.applied = p;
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

  // chamado a cada frame com o dt real (sem o limite do jogo)
  tick(dt) {
    if (dt <= 0 || dt > 0.5) return;            // aba voltando do segundo plano: ignora
    this.ft += (dt - this.ft) * 0.05;
    if (!this.auto) return;
    if (this.cool > 0) { this.cool -= dt; return; }
    const slow = this.ft > 1 / 45, fast = this.ft < 1 / 57;
    this.slowT = slow ? this.slowT + dt : 0;
    this.fastT = fast ? this.fastT + dt : 0;
    if (this.slowT > 2 && this.scale > MIN_SCALE) {
      this.scale = Math.max(MIN_SCALE, +(this.scale - 0.1).toFixed(2));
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
    if (this.minT > 6) {
      const i = ORDER.indexOf(this.autoTier);
      if (i > 0) { this.autoTier = ORDER[i - 1]; this.scale = 0.85; this.minT = 0; this.cool = 3; this.apply(); }
    }
  }

  get fps() { return 1 / this.ft; }
}
