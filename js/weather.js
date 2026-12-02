import * as THREE from 'three';

// Clima de cada fase: chuva (riscos caindo em volta da câmera) e a cor/jeito das partículas no ar.
// No celular usa bem menos partículas.
const MOTES = {
  poeira: { color: [2.2, 1.5, 0.8], size: 0.09, opacity: 0.7, rise: 0 },
  varal: { color: [2.4, 1.1, 1.6], size: 0.1, opacity: 0.6, rise: 0 },
  estrelas: { color: [0.9, 1.4, 2.6], size: 0.08, opacity: 0.8, rise: 0 },
  chuva: { color: [0.8, 1.2, 1.2], size: 0.05, opacity: 0.25, rise: 0 },
  digital: { color: [0.3, 2.4, 2.6], size: 0.12, opacity: 0.75, rise: 0.8 },
  amanhecer: { color: [2.6, 1.7, 0.9], size: 0.1, opacity: 0.7, rise: 0.15 },
  ouro: { color: [3.0, 2.3, 0.6], size: 0.16, opacity: 0.9, rise: 0.35 },
  // climas das músicas
  sonho: { color: [2.4, 1.4, 2.4], size: 0.12, opacity: 0.7, rise: 0.2 },
  estranho: { color: [0.8, 2.6, 0.6], size: 0.1, opacity: 0.75, rise: 0.3 },
  bolhas: { color: [0.6, 1.8, 2.2], size: 0.16, opacity: 0.6, rise: 1.1 },
  reis: { color: [3.0, 2.4, 0.6], size: 0.1, opacity: 0.85, rise: 0.25 },
  brasa: { color: [3.0, 1.0, 0.2], size: 0.11, opacity: 0.9, rise: 1.3 },
  ganja: { color: [1.0, 2.6, 0.8], size: 0.1, opacity: 0.7, rise: 0.15 },
};

export class Weather {
  constructor(scene, fx, mobile) {
    this.scene = scene; this.fx = fx;
    const N = mobile ? 700 : 2200;
    this.N = N;
    this.pos = new Float32Array(N * 6);
    this.seed = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.seed[i * 3] = (Math.random() - 0.5) * 60; this.seed[i * 3 + 1] = Math.random() * 30; this.seed[i * 3 + 2] = (Math.random() - 0.5) * 60; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(0.55, 0.7, 0.8), transparent: true, opacity: 0.35, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);
    this.t = 0;
    this.type = 'poeira';
    this.n = N; // gotas visíveis (perfil de qualidade)
  }

  // perfil de qualidade: fração da chuva (0–1)
  setDensity(k) {
    this.n = Math.max(1, Math.round(this.N * k));
    this.rain.geometry.setDrawRange(0, this.n * 2);
  }

  set(type) {
    this.type = type || 'poeira';
    this.rain.visible = this.type === 'chuva';
    const m = MOTES[this.type] || MOTES.poeira;
    const mat = this.fx.motes.material;
    mat.color.setRGB(...m.color); mat.size = m.size; mat.opacity = m.opacity;
    this.fx.moteRise = m.rise;
  }

  update(dt, cam) {
    this.t += dt;
    if (!this.rain.visible) return;
    const W = 60, H = 30, fall = 26;
    const p = this.pos;
    for (let i = 0; i < this.n; i++) {
      const sx = this.seed[i * 3], sz = this.seed[i * 3 + 2];
      let y = this.seed[i * 3 + 1] - this.t * fall;
      y = ((y % H) + H) % H;
      const x = ((sx - cam.x + W / 2) % W + W) % W - W / 2 + cam.x;
      const z = ((sz - cam.z + W / 2) % W + W) % W - W / 2 + cam.z;
      const yy = cam.y - H / 2 + y;
      const k = i * 6;
      p[k] = x; p[k + 1] = yy; p[k + 2] = z;
      p[k + 3] = x + 0.08; p[k + 4] = yy + 0.7; p[k + 5] = z;
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }
}
