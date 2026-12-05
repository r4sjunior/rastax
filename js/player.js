import * as THREE from 'three';

export const PHYS = {
  HEIGHT: 1.8, R: 0.34, G: 26, JUMP: 8.7, RUN: 6.6, SPRINT: 9.8, BOUNCE: 16.2, STEP: 0.45, WALLKICK: 7.2,
  SLIDE_H: 0.95, SLIDE_T: 0.75, SLIDE_MIN: 2.6, // deslizar: altura do corpo, duração e velocidade mínima
};
const { R, G } = PHYS;
const H = PHYS.HEIGHT;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const modelHeight = new WeakMap();
export function angDiff(a, b) { return ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; }

export class Player {
  constructor(gltf, scene) {
    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.visual.rotation.order = 'YXZ';
    this.root.add(this.visual);
    scene.add(this.root);

    const model = gltf.scene;
    this.model = model;
    if (model.parent) model.parent.remove(model);
    // a altura é medida uma vez por modelo (ao trocar de personagem o glTF é reaproveitado já escalado)
    let h = modelHeight.get(gltf);
    if (h === undefined) {
      model.scale.setScalar(1); model.position.set(0, 0, 0); model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      h = (box.max.y - box.min.y) || 0.977;
      modelHeight.set(gltf, h);
    }
    this.scale = H / h;
    model.scale.setScalar(this.scale);
    this.visual.add(model);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        if (o.material) o.material.envMapIntensity = 1.0;
      }
    });
    this.bones = {};
    model.traverse((o) => { if (o.isBone) this.bones[o.name.replace(/^mixamorig:?/, '')] = o; });

    this.mixer = new THREE.AnimationMixer(model);
    this.buildClips(gltf.animations);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.ext = new THREE.Vector3(); // vento da fase (m/s), soma ao movimento sem mudar a velocidade do rasta
    this.gScale = 1;                // gravidade da fase (bônus: mais leve)
    this.sMul = 1;                  // velocidade da fase (efeito da música)
    this.yaw = 0;
    this.state = 'move';
    this.ground = null;
    this.lastGround = null;
    this.airTime = 0;
    this.coyote = 0;
    this.buffer = 0;
    this.jumped = false;
    this.lastGroundY = 0;
    this.hs = 0;
    this.bank = 0;
    this.time = 0;
    this.ev = [];
    this.runPhase = 0;
    this.wall = null;      // parede encostada no ar: { b, nx, nz, t } (t = janela para o salto na parede)
    this.lastWallB = null; // última parede usada (não vale repetir a mesma sem pisar no chão)
    this.h = H;            // altura do corpo (menor deslizando)
    this.slide = null;     // { t } enquanto desliza
    this.slideBuf = 0;     // apertou deslizar pouco antes de pousar
    this.slideCd = 0;      // intervalo entre deslizes (não dá para emendar e correr mais que o sprint)
  }

  // ---------- animações ----------
  // RASTA 01 (ME003): skin Tripo/Mixamo + clipes VoxEdit retargetados + 'tripo_climb' com root motion.
  // RASTA 02–08: skin Tripo/Mixamo como o 01 (02, 03, 06, 07 e 08 com fumaça animada em ossos Smoke_*).
  // Todos têm os mesmos nomes de clipes, sem 'tripo_climb'.
  buildClips(anims) {
    const isHips = (t) => /Hips?\.position$/.test(t.name);
    const mk = (t, times, values) => new t.constructor(t.name, times, values);
    const get = (...names) => { for (const n of names) { const c = anims.find((a) => a.name === n); if (c) return c; } return null; };
    // versão "no lugar": tira o deslocamento horizontal do quadril
    const inPlace = (clip, name, lockY = false) => new THREE.AnimationClip(name, clip.duration, clip.tracks.map((t) => {
      const v = t.values.slice();
      if (isHips(t)) for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; if (lockY) v[i + 1] = v[1]; }
      return mk(t, t.times.slice(), v);
    }));

    // escalada alta: clipe do Tripo, cujo quadril vira root motion do corpo físico
    const climb = get('tripo_climb', 'climb.001');
    const ht = climb && climb.tracks.find(isHips);
    let climbClip;
    if (ht) {
      this.climbInterp = mk(ht, ht.times.slice(), ht.values.slice()).createInterpolant();
      const n = ht.values.length;
      this.h0 = new THREE.Vector3().fromArray(ht.values, 0);
      this.climbD = new THREE.Vector3().fromArray(ht.values, n - 3).sub(this.h0);
      climbClip = new THREE.AnimationClip('climbIP', climb.duration, climb.tracks.map((t) => {
        const v = t.values.slice();
        if (isHips(t)) for (let i = 0; i < v.length; i += 3) { v[i] = this.h0.x; v[i + 1] = this.h0.y; v[i + 2] = this.h0.z; }
        return mk(t, t.times.slice(), v);
      }));
      this.climbDur = climb.duration;
      this.climbLoop = false;
    } else {
      // sem root motion: curva sintética (sobe ~1,6 m e avança ~1,25 m), com o clipe de escalada em loop
      // e o 'mantle' no fim para passar a borda. Unidades do modelo, como no caso do Tripo.
      const NH = 1.6 / this.scale, NF = 1.25 / this.scale, D = 3.2;
      const out = [0, 0, 0];
      this.h0 = new THREE.Vector3();
      this.climbD = new THREE.Vector3(0, NH, NF);
      this.climbDur = D;
      this.climbInterp = { evaluate: (t) => {
        const u = clamp(t / D, 0, 1);
        out[1] = NH * (1 - Math.pow(1 - smooth(0, 0.75, u), 2));
        out[2] = NF * smooth(0.55, 1, u);
        return out;
      } };
      climbClip = inPlace(get('climb', 'mantle', 'idle'), 'climbLoop');
      this.climbLoop = true;
    }

    const C = {
      idle: inPlace(get('idle'), 'idle'),
      run: inPlace(get('run'), 'run'),
      sprint: inPlace(get('sprint', 'run'), 'sprint'),
      rise: inPlace(get('jumpRise'), 'rise', true),
      hover: inPlace(get('jumpHover'), 'hover', true),
      fall: inPlace(get('jumpFall'), 'fall', true),
      frise: inPlace(get('jumpFwdRise', 'jumpRise'), 'frise', true),
      fhover: inPlace(get('jumpFwdHover', 'jumpHover'), 'fhover', true),
      ffall: inPlace(get('jumpFwdFall', 'jumpFall'), 'ffall', true),
      land: inPlace(get('land'), 'land'),
      mantle: inPlace(get('mantle', 'edgeRecover'), 'mantle'),
      climb: climbClip,
      vibe: inPlace(get('vibe', 'idle'), 'vibe'),
      victory: inPlace(get('victory', 'cheer', 'idle'), 'victory'),
      slide: inPlace(get('slide', 'land'), 'slide'),
    };
    this.dur = {};
    this.actions = {};
    this.w = {};
    for (const [k, clip] of Object.entries(C)) {
      const a = this.mixer.clipAction(clip);
      a.play(); a.setEffectiveWeight(0);
      this.actions[k] = a; this.w[k] = 0; this.dur[k] = clip.duration;
    }
    for (const k of ['rise', 'frise', 'land', 'mantle', ...(this.climbLoop ? [] : ['climb'])]) {
      this.actions[k].setLoop(THREE.LoopOnce, 1);
      this.actions[k].clampWhenFinished = true;
    }
    this.actions.climb.timeScale = 0;
    this.actions.mantle.timeScale = 0;
    this.w.idle = 1;
    this.prevTarget = 'idle';
    this.landT = 0;
    this.emote = null;
    this.runDur = C.run.duration;
  }

  reset(p, yaw) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.state = 'move';
    this.climb = null;
    this.ground = null;
    this.lastGround = null;
    this.lastGroundY = p.y;
    this.airTime = 0;
    this.wall = null; this.lastWallB = null;
    this.slide = null; this.h = H; this.slideBuf = 0; this.slideCd = 0;
    this.root.position.copy(p);
  }

  // ---------- colisão AABB ----------
  overlaps(b, x, y, z, h = this.h) {
    return x + R > b.min.x && x - R < b.max.x && z + R > b.min.z && z - R < b.max.z && y + h > b.min.y + 1e-4 && y < b.max.y - 1e-4;
  }
  free(x, y, z, boxes, h = this.h) {
    for (const b of boxes) if (this.overlaps(b, x, y, z, h)) return false;
    return true;
  }
  moveAxis(ax, amt, boxes, hits, grounded) {
    const p = this.pos;
    if (ax === 0) p.x += amt; else if (ax === 1) p.y += amt; else p.z += amt;
    for (const b of boxes) {
      if (!this.overlaps(b, p.x, p.y, p.z)) continue;
      if (ax === 1) {
        if (amt < 0) { p.y = b.max.y; this.vel.y = 0; this.ground = b; }
        else { p.y = b.min.y - this.h - 1e-3; if (this.vel.y > 0) this.vel.y = 0; }
        continue;
      }
      const step = b.max.y - p.y;
      if (grounded && step > 0 && step <= PHYS.STEP && this.free(p.x, b.max.y + 1e-3, p.z, boxes)) { p.y = b.max.y; continue; }
      if (ax === 0) {
        if (amt > 0) { p.x = b.min.x - R - 1e-3; hits.push({ b, nx: -1, nz: 0 }); }
        else { p.x = b.max.x + R + 1e-3; hits.push({ b, nx: 1, nz: 0 }); }
        this.vel.x = 0;
      } else {
        if (amt > 0) { p.z = b.min.z - R - 1e-3; hits.push({ b, nx: 0, nz: -1 }); }
        else { p.z = b.max.z + R + 1e-3; hits.push({ b, nx: 0, nz: 1 }); }
        this.vel.z = 0;
      }
    }
  }
  probe(boxes, dist) {
    const p = this.pos;
    let best = null;
    for (const b of boxes) {
      if (p.x + R > b.min.x && p.x - R < b.max.x && p.z + R > b.min.z && p.z - R < b.max.z) {
        const d = p.y - b.max.y;
        if (d >= -0.02 && d <= dist && (!best || b.max.y > best.max.y)) best = b;
      }
    }
    return best;
  }

  // ---------- atualização ----------
  update(dt, inp, camYaw, boxes) {
    this.time += dt;
    this.boxes = boxes;
    if (this.state === 'climb') { this.updateClimb(dt); this.hs = 0; this.root.position.copy(this.pos); return; }

    // carregado por plataforma móvel
    if (this.lastGround && this.lastGround.mover) this.pos.add(this.lastGround.mover.delta);

    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    let mx = fx * inp.y + rx * inp.x, mz = fz * inp.y + rz * inp.x;
    let mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; mag = 1; }
    const sprint = inp.sprint;
    const top = (sprint ? PHYS.SPRINT : PHYS.RUN) * this.sMul;
    const wasGround = !!this.lastGround;

    // deslizar: só no chão e embalado; apertar um pouco antes de pousar também vale
    if (this.slideCd > 0) this.slideCd -= dt;
    this.slideBuf = inp.slidePressed ? 0.15 : this.slideBuf - dt;
    const hs0 = Math.hypot(this.vel.x, this.vel.z);
    if (this.slideBuf > 0 && wasGround && !this.slide && this.slideCd <= 0 && hs0 > 3.5) {
      const sp = Math.min(Math.max(hs0, PHYS.RUN * this.sMul) * 1.15, PHYS.SPRINT * this.sMul * 1.08);
      this.vel.x *= sp / hs0; this.vel.z *= sp / hs0;
      this.slide = { t: 0 }; this.h = PHYS.SLIDE_H; this.slideBuf = 0;
      this.ev.push({ type: 'slide' });
    }

    if (this.slide) {
      // sem tração: perde velocidade aos poucos e só dá para corrigir um pouco a direção
      this.slide.t += dt;
      const fr = wasGround && this.lastGround.slip ? 1.2 : 4.2;
      let sp = Math.max(Math.hypot(this.vel.x, this.vel.z) - fr * dt, 0);
      let dir = Math.atan2(this.vel.x, this.vel.z);
      if (mag > 0.2) dir += clamp(angDiff(dir, Math.atan2(mx, mz)), -1.6 * dt, 1.6 * dt);
      // preso embaixo de algo: continua se arrastando para a frente até poder levantar
      if (this.slide.stuck) sp = Math.max(sp, PHYS.SLIDE_MIN);
      this.vel.x = Math.sin(dir) * sp; this.vel.z = Math.cos(dir) * sp;
      // pular sai do deslize (se couber em pé)
      if (inp.jumpPressed) { if (!this.standUp()) inp = { ...inp, jumpPressed: false }; }
    } else {
      // telhado molhado/calha: quase sem atrito
      const acc = wasGround ? (this.lastGround.slip ? 6 : 48) : 15;
      let dvx = mx * top - this.vel.x, dvz = mz * top - this.vel.z;
      const dl = Math.hypot(dvx, dvz), md = acc * dt;
      if (dl > md) { dvx *= md / dl; dvz *= md / dl; }
      this.vel.x += dvx; this.vel.z += dvz;
    }

    // pulo com coyote time e buffer
    this.coyote = wasGround ? 0.12 : this.coyote - dt;
    this.buffer = inp.jumpPressed ? 0.14 : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      this.vel.y = PHYS.JUMP; this.coyote = 0; this.buffer = 0; this.jumped = true;
      this.lastGround = null;
      this.ev.push({ type: 'jump' });
    }
    // salto na parede: no ar, encostado numa parede (ou há pouco), aperta pular -> impulso para longe dela
    if (this.wall) this.wall.t -= dt;
    if (this.buffer > 0 && !wasGround && this.wall && this.wall.t > 0 && this.wall.b !== this.lastWallB) {
      const w = this.wall;
      this.vel.x = w.nx * PHYS.WALLKICK; this.vel.z = w.nz * PHYS.WALLKICK;
      this.vel.y = PHYS.JUMP * 0.92;
      this.yaw = Math.atan2(w.nx, w.nz);
      this.lastWallB = w.b; this.wall = null; this.buffer = 0; this.jumped = true;
      this.ev.push({ type: 'walljump', nx: w.nx, nz: w.nz });
    }
    let g = (this.vel.y < 0 ? G * 1.22 : G) * this.gScale;
    if (this.jumped && !inp.jump && this.vel.y > 0) g *= 2.1; // pulo curto se soltar cedo
    this.vel.y = Math.max(this.vel.y - g * dt, -40);

    const hits = [];
    // empurrões de fora: vento e a calha que arrasta para a frente
    let ex = this.ext.x, ez = this.ext.z;
    const push = this.lastGround && this.lastGround.push;
    if (push) { ex += push.x; ez += push.z; }
    this.ground = null;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.moveAxis(0, (this.vel.x + ex) * h, boxes, hits, wasGround);
      this.moveAxis(2, (this.vel.z + ez) * h, boxes, hits, wasGround);
      this.moveAxis(1, this.vel.y * h, boxes, hits, wasGround);
    }
    // saiu da calha embalado: leva o impulso para o pulo
    if (push && !this.ground && this.vel.y > 0) { this.vel.x += push.x * 0.8; this.vel.z += push.z * 0.8; }
    if (!this.ground && this.vel.y <= 0) {
      const b = this.probe(boxes, wasGround ? 0.12 : 0.03);
      if (b) { this.pos.y = b.max.y; this.ground = b; this.vel.y = 0; }
    }

    if (this.ground) {
      if (!wasGround) {
        this.ev.push({ type: 'land', v: this.lastVy || 0, air: this.airTime });
        if (this.airTime > 0.45) this.landT = 0.32;
      }
      this.airTime = 0;
      this.jumped = false;
      this.wall = null; this.lastWallB = null;
      this.lastGroundY = this.pos.y;
      if (this.ground.type === 'bounce') {
        this.vel.y = this.ground.power || PHYS.BOUNCE; this.ev.push({ type: 'bounce', box: this.ground });
        this.ground = null; this.jumped = false;
      }
    } else {
      this.airTime += dt;
      this.lastVy = this.vel.y;
    }

    // fim do deslize: acabou o tempo, perdeu embalo ou saiu do chão — levanta se couber, senão segue abaixado
    if (this.slide) {
      const sl = this.slide;
      if ((sl.t >= PHYS.SLIDE_T || this.hs0Now() < PHYS.SLIDE_MIN || !this.ground) && !this.standUp()) sl.stuck = true;
    }

    // parkour: degrau alto, subida de borda e escalada
    if (mag > 0.3 && !this.slide) {
      for (const ht of hits) {
        if (ht.b.type !== 'solid') continue;
        const facing = -(ht.nx * mx + ht.nz * mz) / mag;
        if (facing < 0.55) continue;
        const hd = ht.b.max.y - this.pos.y;
        const grounded = !!(this.ground || wasGround);
        if (grounded) {
          if (hd > PHYS.STEP && hd <= 1.15) {
            this.vel.y = Math.sqrt(2 * G * (hd + 0.35));
            this.vel.x = mx * top * 0.8; this.vel.z = mz * top * 0.8;
            this.ground = null; this.jumped = false;
            this.ev.push({ type: 'vault' });
            break;
          }
          if (hd > 1.15 && hd <= 2.75 && this.startClimb(ht, boxes, 'climb')) break;
        } else if (hd > 0 && hd <= 0.6) {
          if (this.free(this.pos.x - ht.nx * 0.12, ht.b.max.y + 0.01, this.pos.z - ht.nz * 0.12, boxes)) {
            this.pos.y = ht.b.max.y; this.pos.x -= ht.nx * 0.12; this.pos.z -= ht.nz * 0.12;
            this.vel.y = 0; this.ground = ht.b;
            this.vel.x = mx * top * 0.7; this.vel.z = mz * top * 0.7;
            this.ev.push({ type: 'land', v: -4, air: 0.3 });
            break;
          }
        } else if (hd > 0.6 && hd <= 2.45 && this.vel.y < 7) {
          if (this.startClimb(ht, boxes, 'mantle')) break;
        }
      }
    }

    // guarda a parede encostada no ar (paredes altas demais para escalar viram apoio do salto na parede)
    if (this.state === 'move' && !this.ground) {
      for (const ht of hits) {
        if (ht.b.type !== 'solid' || ht.b.max.y - this.pos.y < 1.2) continue;
        this.wall = { b: ht.b, nx: ht.nx, nz: ht.nz, t: 0.22 };
        break;
      }
    }

    this.lastGround = this.ground;
    this.hs = Math.hypot(this.vel.x, this.vel.z);

    // orientação
    let tx = null, tz = null;
    if (this.hs > 0.6) { tx = this.vel.x; tz = this.vel.z; } else if (mag > 0.2) { tx = mx; tz = mz; }
    if (tx !== null) {
      const ty = Math.atan2(tx, tz);
      const d = angDiff(this.yaw, ty);
      const k = 1 - Math.exp(-dt * 14);
      this.yaw += d * k;
      this.turn = (d * k) / Math.max(dt, 1e-4);
    } else this.turn = 0;

    this.root.position.copy(this.pos);
  }

  hs0Now() { return Math.hypot(this.vel.x, this.vel.z); }
  // levanta do deslize se houver espaço em pé
  standUp() {
    if (!this.slide) return true;
    if (!this.free(this.pos.x, this.pos.y, this.pos.z, this.boxes || [], H)) return false;
    this.slide = null; this.h = H; this.slideCd = 0.35;
    this.ev.push({ type: 'slideEnd' });
    return true;
  }

  startClimb(ht, boxes, kind = 'climb') {
    const b = ht.b, top = b.max.y;
    const nx = ht.nx, nz = ht.nz, ix = -nx, iz = -nz;
    const S = this.pos.clone();
    const T = new THREE.Vector3();
    // avanço até o ponto de chegada: natural da animação no climb, curto no mantle
    const natF = kind === 'climb' ? this.climbD.z * this.scale : R + 0.55;
    if (nx !== 0) {
      const face = nx > 0 ? b.max.x : b.min.x;
      S.x = face + nx * (R + 0.02);
      S.z = clamp(S.z, b.min.z + 0.2, b.max.z - 0.2);
      const depth = b.max.x - b.min.x;
      T.set(face + ix * clamp(natF - R, R + 0.1, depth - R - 0.1), top, S.z);
    } else {
      const face = nz > 0 ? b.max.z : b.min.z;
      S.z = face + nz * (R + 0.02);
      S.x = clamp(S.x, b.min.x + 0.2, b.max.x - 0.2);
      const depth = b.max.z - b.min.z;
      T.set(S.x, top, face + iz * clamp(natF - R, R + 0.1, depth - R - 0.1));
    }
    if (!this.free(T.x, T.y + 0.01, T.z, boxes)) return false;
    const Hc = top - S.y;
    const F = Math.hypot(T.x - S.x, T.z - S.z);
    const natH = this.climbD.y * this.scale;
    const dur = kind === 'climb' ? this.climbDur : this.dur.mantle;
    const ts = kind === 'climb'
      ? 2.15 * clamp(Math.sqrt(natH / Math.max(Hc, 0.3)), 0.9, 1.35)
      : 1.55 * clamp(Math.sqrt(1.2 / Math.max(Hc, 0.3)), 0.85, 1.4);
    this.climb = { kind, S, T, H: Hc, F, ix, iz, t: 0, dur, box: b, natH, ts };
    this.state = 'climb';
    this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(ix, iz);
    const act = this.actions[kind];
    act.reset(); act.play(); act.timeScale = 0; act.time = 0;
    this.ev.push({ type: 'climb', h: Hc });
    return true;
  }

  updateClimb(dt) {
    const c = this.climb;
    c.t += dt * c.ts;
    if (c.kind === 'mantle') {
      // puxa para cima primeiro, depois avança por cima da borda
      const u = Math.min(c.t / c.dur, 1);
      const up = 1 - Math.pow(1 - smooth(0, 0.55, u), 2);
      const fw = smooth(0.3, 1, u);
      this.pos.set(c.S.x + c.ix * c.F * fw, c.S.y + c.H * up, c.S.z + c.iz * c.F * fw);
      if (u >= 1) this.endClimb(c);
      return;
    }
    const t = Math.min(c.t, this.climbDur);
    const v = this.climbInterp.evaluate(t);
    const dz = v[2] - this.h0.z, dy = v[1] - this.h0.y;
    const kF = c.F / this.climbD.z;
    const u = t / this.climbDur;
    let up;
    if (c.H >= c.natH) up = dy * this.scale + (c.H - c.natH) * smooth(0, 0.4, u);
    else up = dy * (c.H / this.climbD.y);
    this.pos.set(c.S.x + c.ix * dz * kF, c.S.y + up, c.S.z + c.iz * dz * kF);
    if (c.t >= this.climbDur) this.endClimb(c);
  }

  endClimb(c) {
    {
      this.pos.copy(c.T);
      this.state = 'move';
      this.ground = this.lastGround = c.box;
      this.lastGroundY = c.T.y;
      this.vel.set(c.ix * 2.5, 0, c.iz * 2.5);
      this.climb = null;
      this.airTime = 0;
      this.ev.push({ type: 'climbEnd' });
    }
  }

  // escolhe o clipe-alvo e mistura com pesos suaves
  animate(dt) {
    const A = this.actions;
    const tw = {};
    for (const k in A) tw[k] = 0;
    let target;
    if (this.state === 'climb') {
      target = this.climb.kind;
      // avatares VoxEdit: escalada em loop e, no último trecho, o mantle por cima da borda
      if (target === 'climb' && this.climbLoop && this.climb.t / this.climbDur > 0.62) target = 'mantle';
      tw[target] = 1;
    }
    else if (this.slide) { target = 'slide'; tw.slide = 1; }
    else if (!this.ground && this.airTime > 0.08) {
      const fwd = this.hs > 2.5 ? 'f' : '';
      target = this.vel.y > 2.5 ? fwd + 'rise' : this.vel.y < -3 ? fwd + 'fall' : fwd + 'hover';
      tw[target] = 1;
    } else if (this.landT > 0 && this.hs < 2) {
      target = 'land'; tw.land = 1;
    } else {
      const k1 = smooth(0.3, 1.8, this.hs);
      const k2 = smooth(PHYS.RUN + 0.2, PHYS.SPRINT - 0.4, this.hs);
      const still = 1 - k1;
      if (this.emote && still > 0.5) { target = this.emote; tw[this.emote] = still; }
      else { target = 'idle'; tw.idle = still; }
      tw.run = k1 * (1 - k2); tw.sprint = k1 * k2;
    }
    // clipes de uma vez só recomeçam quando entram
    if (target !== this.prevTarget && ['rise', 'frise', 'land'].includes(target)) A[target].reset().play();
    this.prevTarget = target;
    if (this.landT > 0) this.landT -= dt;

    const rate = this.state === 'climb' || target === 'slide' ? 18 : target === 'land' ? 14 : 10;
    let sum = 0;
    for (const k in tw) { this.w[k] += (tw[k] - this.w[k]) * Math.min(1, dt * rate); sum += this.w[k]; }
    for (const k in tw) A[k].setEffectiveWeight(sum > 0 ? this.w[k] / sum : 0);

    // corrida e sprint andam em fase para os pés não brigarem na mistura
    A.run.timeScale = clamp(this.hs / PHYS.RUN, 0.75, 1.35);
    const ph = (A.run.time % this.dur.run) / this.dur.run;
    A.sprint.time = ph * this.dur.sprint;
    A.sprint.timeScale = 0;
    if (this.climb) {
      const c = this.climb;
      if (c.kind === 'climb' && this.climbLoop) {
        A.climb.time = ((c.t / c.ts) * 1.2) % this.dur.climb;
        A.mantle.time = smooth(0.62, 1, c.t / this.climbDur) * (this.dur.mantle - 1e-3);
      } else A[c.kind].time = Math.min(c.t, c.dur - 1e-3);
    }

    const prev = A.run.time % this.runDur;
    this.mixer.update(dt);
    const now = A.run.time % this.runDur;
    const p0 = prev / this.runDur, p1 = now / this.runDur;
    if (this.ground && (this.w.run + this.w.sprint) > 0.5 && this.hs > 1.5) {
      if ((p0 < 0.5 && p1 >= 0.5) || p1 < p0) this.ev.push({ type: 'step' });
    }

    // respiração no idle
    const hd = this.bones.Head;
    if (hd) hd.rotation.y += Math.sin(this.time * 0.7) * 0.08 * this.w.idle;

    // inclinação nas curvas
    const tb = clamp(-(this.turn || 0) * 0.035, -0.22, 0.22) * smooth(1, PHYS.RUN, this.hs) * (this.ground ? 1 : 0.4);
    this.bank += (tb - this.bank) * Math.min(1, dt * 8);
    this.visual.rotation.set(0, this.yaw, this.bank);
  }
}
