import * as THREE from 'three';

// Poeira de pouso, faíscas ao coletar e partículas suspensas no ar quente do fim de tarde.
export class FX {
  constructor(scene, T) {
    this.scene = scene;
    // poeira
    this.puffs = [];
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.puffTex, color: 0xe8cdb0, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      scene.add(m);
      this.puffs.push({ m, life: 0, max: 1, v: new THREE.Vector3(), s0: 1 });
    }
    this.pi = 0;

    // faíscas
    const N = 360;
    this.N = N;
    this.sp = new Float32Array(N * 3).fill(-9999);
    this.sc = new Float32Array(N * 3);
    this.sv = new Float32Array(N * 3);
    this.sl = new Float32Array(N);
    this.base = new Float32Array(N * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.sc, 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, map: T.glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    scene.add(this.sparks);
    this.si = 0;

    // pólen/poeira dourada flutuando
    const M = 420;
    this.mp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) { this.mp[i * 3] = (Math.random() - 0.5) * 50; this.mp[i * 3 + 1] = (Math.random() - 0.5) * 24; this.mp[i * 3 + 2] = (Math.random() - 0.5) * 50; }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(this.mp, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.09, map: T.glowTex, color: new THREE.Color(2.2, 1.5, 0.8), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.frustumCulled = false;
    scene.add(this.motes);
    this.M = M;
    this.Mn = M; // pólen visível (perfil de qualidade)
    this.t = 0;
  }

  // perfil de qualidade: fração do pólen no ar (0–1)
  setDensity(k) {
    this.Mn = Math.max(1, Math.round(this.M * k));
    this.motes.geometry.setDrawRange(0, this.Mn);
  }

  puff(pos, n = 6, size = 1, spread = 2) {
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.pi++ % this.puffs.length];
      p.m.visible = true;
      p.m.position.set(pos.x + (Math.random() - 0.5) * 0.4, pos.y + 0.15, pos.z + (Math.random() - 0.5) * 0.4);
      const a = Math.random() * Math.PI * 2;
      p.v.set(Math.cos(a) * spread * (0.5 + Math.random()), 0.4 + Math.random() * 0.8, Math.sin(a) * spread * (0.5 + Math.random()));
      p.life = 0; p.max = 0.6 + Math.random() * 0.5; p.s0 = size * (0.5 + Math.random() * 0.5);
    }
  }

  burst(pos, color, n = 26, speed = 4) {
    for (let i = 0; i < n; i++) {
      const k = this.si++ % this.N;
      this.sp[k * 3] = pos.x; this.sp[k * 3 + 1] = pos.y; this.sp[k * 3 + 2] = pos.z;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const s = speed * (0.4 + Math.random() * 0.8);
      this.sv[k * 3] = r * Math.cos(a) * s; this.sv[k * 3 + 1] = u * s + 2; this.sv[k * 3 + 2] = r * Math.sin(a) * s;
      this.sl[k] = 0.5 + Math.random() * 0.5;
      this.base[k * 3] = color.r; this.base[k * 3 + 1] = color.g; this.base[k * 3 + 2] = color.b;
    }
  }

  update(dt, camPos) {
    this.t += dt;
    for (const p of this.puffs) {
      if (!p.m.visible) continue;
      p.life += dt;
      const u = p.life / p.max;
      if (u >= 1) { p.m.visible = false; continue; }
      p.m.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(1 - dt * 3);
      const s = p.s0 * (0.6 + u * 1.6);
      p.m.scale.set(s, s, s);
      p.m.material.opacity = 0.55 * (1 - u) * Math.min(1, u * 8);
    }
    // faíscas: sem nenhuma viva, nada muda e não precisa reenviar os buffers para a GPU
    let live = false;
    for (let k = 0; k < this.N; k++) {
      if (this.sl[k] <= 0) continue;
      live = true;
      this.sl[k] -= dt;
      if (this.sl[k] <= 0) { this.sp[k * 3 + 1] = -9999; continue; }
      this.sv[k * 3 + 1] -= 9 * dt;
      for (let j = 0; j < 3; j++) { this.sp[k * 3 + j] += this.sv[k * 3 + j] * dt; this.sv[k * 3 + j] *= 1 - dt * 1.5; }
      const f = Math.min(1, this.sl[k] * 2);
      for (let j = 0; j < 3; j++) this.sc[k * 3 + j] = this.base[k * 3 + j] * f;
    }
    if (live) {
      this.sparks.geometry.attributes.position.needsUpdate = true;
      this.sparks.geometry.attributes.color.needsUpdate = true;
    }

    // pólen segue a câmera em uma caixa que se repete
    const W = 50, Hh = 24;
    for (let i = 0; i < this.Mn; i++) {
      let x = this.mp[i * 3], y = this.mp[i * 3 + 1], z = this.mp[i * 3 + 2];
      x += Math.sin(this.t * 0.3 + i) * 0.15 * dt + 0.3 * dt;
      y += Math.cos(this.t * 0.5 + i * 1.3) * 0.12 * dt + (this.moteRise || 0) * dt;
      const wx = ((x - camPos.x + W / 2) % W + W) % W - W / 2 + camPos.x;
      const wy = ((y - camPos.y + Hh / 2) % Hh + Hh) % Hh - Hh / 2 + camPos.y;
      const wz = ((z - camPos.z + W / 2) % W + W) % W - W / 2 + camPos.z;
      this.mp[i * 3] = wx; this.mp[i * 3 + 1] = wy; this.mp[i * 3 + 2] = wz;
    }
    this.motes.geometry.attributes.position.needsUpdate = true;
  }
}
