import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RASTA } from './textures.js';

export const BASE = -30; // nível da rua

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TINTS = ['#f3d9a8', '#ec9474', '#86cdbd', '#f2c64c', '#cfa6de', '#a3bbdc', '#eee7dc', '#f0a9a0'];
const BULB_COLORS = [
  new THREE.Color(3.2, 0.35, 0.25), new THREE.Color(3.2, 2.3, 0.3), new THREE.Color(0.3, 2.6, 0.8),
];

// roteiro original (fase 1) — mantido igual para não mudar o ranking antigo
export const DEFAULT_SEQ = [
  'roof', 'roof', 'climb', 'roof', 'pillars', 'CP',
  'roof', 'turn', 'beam', 'roof', 'climb', 'drop', 'CP',
  'mover', 'roof', 'bounce', 'roof', 'CP',
  'turn', 'pillars', 'climb', 'roof', 'gapLong', 'CP',
  'mover', 'turn', 'climb', 'roof', 'climb', 'CP',
  'beam', 'pillars', 'roof', 'bounce', 'drop', 'CP',
  'roof', 'turn', 'roof', 'gapLong', 'roof', 'finish',
];

// Gera a fase inteira: devolve colisores, decoração e lógica dos elementos dinâmicos.
// def: número (seed, roteiro original) ou { seed, seq, diff (0–1), theme }.
export function buildLevel(scene, T, def = 7) {
  if (typeof def === 'number') def = { seed: def };
  const seedNum = def.seed ?? 7;
  const SEQ = def.seq || DEFAULT_SEQ;
  const D = Math.max(0, Math.min(1, def.diff || 0)); // dificuldade
  const TH = def.theme || {};
  const rnd = mulberry32(seedNum);
  const R = (a, b) => a + (b - a) * rnd();
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  const boxes = [];
  const geos = new Map();
  const movers = [];
  const seeds = [];
  const checkpoints = [];
  const hints = [];
  const bulbs = [];
  const buildings = [];
  const flags = [];
  const pads = [];
  const group = new THREE.Group();
  scene.add(group);

  const add = (key, g) => { if (!geos.has(key)) geos.set(key, []); geos.get(key).push(g); };
  const collider = (x0, y0, z0, x1, y1, z1, type = 'solid') => {
    const b = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), type };
    boxes.push(b);
    return b;
  };

  // ---------- materiais ----------
  const M = {};
  TINTS.forEach((c, i) => {
    M['facade' + i] = new THREE.MeshStandardMaterial({
      color: c, map: T.facade.map, emissiveMap: T.facade.emissive, emissive: TH.window ?? 0xffb070, emissiveIntensity: TH.windowInt ?? 1.5, roughness: 0.86, metalness: 0,
    });
  });
  M.roof = new THREE.MeshStandardMaterial({ color: '#c2b6a6', map: T.roof, roughness: 0.95 });
  M.neonR = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.25, 0.2) });
  M.neonY = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.0, 0.25) });
  M.neonG = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.4, 0.7) });
  M.metal = new THREE.MeshStandardMaterial({ color: '#9aa1a8', roughness: 0.45, metalness: 0.65 });
  M.dark = new THREE.MeshStandardMaterial({ color: '#2c2b31', roughness: 0.7, metalness: 0.3 });
  M.tank = new THREE.MeshStandardMaterial({ color: '#94502f', roughness: 0.8, metalness: 0.2 });
  M.wood = new THREE.MeshStandardMaterial({ color: '#9a6330', roughness: 0.85 });
  M.cloth = new THREE.MeshStandardMaterial({ map: T.banner, roughness: 0.9, side: THREE.DoubleSide });
  T.murals.forEach((m, i) => {
    M['mural' + i] = new THREE.MeshStandardMaterial({ map: m, roughness: 0.9, emissive: 0xffffff, emissiveMap: m, emissiveIntensity: 0.12 });
  });

  // ---------- geometria utilitária ----------
  function boxGeo(w, h, d, cell = 12, dropTopBottom = true) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * dims[f][0] / cell, uv.getY(k) * dims[f][1] / cell);
    }
    if (dropTopBottom) {
      const idx = g.index.array, out = [];
      g.groups.forEach((gr, gi) => {
        if (gi === 2 || gi === 3) return;
        for (let i = gr.start; i < gr.start + gr.count; i++) out.push(idx[i]);
      });
      g.setIndex(out);
    }
    g.clearGroups();
    return g;
  }
  const plainBox = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

  function building(cx, cz, w, d, top, o = {}) {
    const H = top - BASE;
    const g = boxGeo(w, H, d, 12);
    g.translate(cx, BASE + H / 2, cz);
    add('facade' + (o.facade ?? Math.floor(rnd() * TINTS.length)), g);
    const r = new THREE.PlaneGeometry(w, d);
    const uv = r.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * d / 4);
    r.rotateX(-Math.PI / 2).translate(cx, top, cz);
    add('roof', r);
    // faixa neon logo abaixo da borda — deixa as bordas legíveis no pulo
    const nk = o.neon ?? pick(['neonR', 'neonY', 'neonG']);
    const y = top - 0.22, t = 0.1, th = 0.09;
    add(nk, plainBox(w + 0.05, th, t, cx, y, cz + d / 2 + 0.03));
    add(nk, plainBox(w + 0.05, th, t, cx, y, cz - d / 2 - 0.03));
    add(nk, plainBox(t, th, d + 0.05, cx + w / 2 + 0.03, y, cz));
    add(nk, plainBox(t, th, d + 0.05, cx - w / 2 - 0.03, y, cz));
    // mureta baixa na borda (só visual, 6cm — não atrapalha)
    add('dark', plainBox(w, 0.06, 0.18, cx, top + 0.03, cz + d / 2 - 0.09));
    add('dark', plainBox(w, 0.06, 0.18, cx, top + 0.03, cz - d / 2 + 0.09));
    add('dark', plainBox(0.18, 0.06, d, cx + w / 2 - 0.09, top + 0.03, cz));
    add('dark', plainBox(0.18, 0.06, d, cx - w / 2 + 0.09, top + 0.03, cz));
    const b = collider(cx - w / 2, BASE, cz - d / 2, cx + w / 2, top, cz + d / 2);
    buildings.push({ cx, cz, w, d, top });
    return b;
  }

  // ---------- referencial do percurso ----------
  const DIRS = [[0, 1], [1, 0], [0, 1], [-1, 0]];
  let di = 0, ox = 0, oz = 0, s = 0, top = 12;
  const dir = () => DIRS[di % 4];
  const P = (along, lat) => {
    const [dx, dz] = dir();
    return { x: ox + dx * along + dz * lat, z: oz + dz * along - dx * lat };
  };
  const dims = (L, W) => (dir()[0] !== 0 ? [L, W] : [W, L]);
  const yawDir = () => { const [dx, dz] = dir(); return Math.atan2(dx, dz); };
  const pathPts = [];

  const seed = (x, y, z) => seeds.push({ pos: new THREE.Vector3(x, y, z), taken: false, c: seeds.length % 3 });

  function mural(info, along, lat, normalSign, key) {
    // mural plano encostado numa fachada; normalSign: -1 = olha para trás do percurso
    const [dx, dz] = dir();
    const h = Math.min(4.2, info.top - BASE - 2);
    const w = Math.min(info.W - 1.2, h * 2);
    if (w < 2) return;
    const g = new THREE.PlaneGeometry(w, w / 2);
    g.rotateY(Math.atan2(dx * normalSign, dz * normalSign));
    const p = P(along + normalSign * 0.04, lat);
    g.translate(p.x, info.top - 0.6 - w / 4, p.z);
    add(key ?? 'mural' + Math.floor(rnd() * T.murals.length), g);
  }

  function clothBanner(x, y, z, yaw) {
    const g = new THREE.PlaneGeometry(1.1, 4.2);
    g.rotateY(yaw).translate(x, y - 2.1, z);
    add('cloth', g);
  }

  function decorate(info) {
    const placed = [];
    const spot = (sa, sl) => {
      for (let k = 0; k < 14; k++) {
        const a = R(info.s0 + 1.2 + sa / 2, info.s1 - 1.2 - sa / 2);
        const l = R(info.lat - info.W / 2 + 0.7 + sl / 2, info.lat + info.W / 2 - 0.7 - sl / 2);
        if (Math.abs(l) < 1.7 + sl / 2) continue;
        if (placed.some((p) => Math.abs(p.a - a) < (p.sa + sa) / 2 + 0.5 && Math.abs(p.l - l) < (p.sl + sl) / 2 + 0.5)) continue;
        placed.push({ a, l, sa, sl });
        return { ...P(a, l), a, l };
      }
      return null;
    };
    const y0 = info.top;
    const nAC = Math.floor(R(0, 3.2));
    for (let i = 0; i < nAC; i++) {
      const p = spot(1.5, 1.1); if (!p) continue;
      const [w, d] = dims(1.5, 1.1);
      add('metal', plainBox(w, 0.95, d, p.x, y0 + 0.475, p.z));
      add('dark', new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16).translate(p.x, y0 + 0.97, p.z));
      collider(p.x - w / 2, y0, p.z - d / 2, p.x + w / 2, y0 + 0.95, p.z + d / 2);
      if (rnd() < 0.35) seed(p.x, y0 + 2.0, p.z);
    }
    if (rnd() < 0.4) {
      const p = spot(2.3, 2.3);
      if (p) {
        add('dark', plainBox(2.3, 0.5, 2.3, p.x, y0 + 0.25, p.z));
        add('tank', new THREE.CylinderGeometry(1.0, 1.0, 1.8, 20).translate(p.x, y0 + 1.4, p.z));
        add('tank', new THREE.ConeGeometry(1.05, 0.5, 20).translate(p.x, y0 + 2.55, p.z));
        collider(p.x - 1.0, y0, p.z - 1.0, p.x + 1.0, y0 + 2.3, p.z + 1.0);
        seed(p.x, y0 + 3.6, p.z);
      }
    }
    if (rnd() < 0.35) {
      const p = spot(0.4, 0.4);
      if (p) {
        const h = R(3, 5.5);
        add('dark', new THREE.CylinderGeometry(0.05, 0.07, h, 6).translate(p.x, y0 + h / 2, p.z));
        add('dark', plainBox(1.2, 0.04, 0.04, p.x, y0 + h * 0.8, p.z));
        bulbs.push({ p: new THREE.Vector3(p.x, y0 + h + 0.06, p.z), c: BULB_COLORS[0], s: 1.4 });
      }
    }
    // varal de lâmpadas atravessando o percurso (alto, não colide)
    if (rnd() < 0.5 && info.L > 8) {
      const a = R(info.s0 + 2, info.s1 - 2);
      const l0 = info.lat - info.W / 2 + 0.35, l1 = info.lat + info.W / 2 - 0.35;
      const p0 = P(a, l0), p1 = P(a, l1);
      for (const p of [p0, p1]) add('dark', new THREE.CylinderGeometry(0.06, 0.08, 3.7, 6).translate(p.x, y0 + 1.85, p.z));
      const n = Math.max(8, Math.round(info.W * 1.6));
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const sag = 0.55 * (1 - (2 * u - 1) ** 2);
        bulbs.push({ p: new THREE.Vector3(p0.x + (p1.x - p0.x) * u, y0 + 3.55 - sag, p0.z + (p1.z - p0.z) * u), c: BULB_COLORS[i % 3], s: 1 });
      }
    }
    // pano rasta pendurado numa lateral
    if (rnd() < 0.35) {
      const side = rnd() < 0.5 ? -1 : 1;
      const lat = info.lat + side * (info.W / 2 + 0.03);
      const p = P(R(info.s0 + 1.5, info.s1 - 1.5), lat);
      const [dx, dz] = dir();
      clothBanner(p.x, y0 - 0.3, p.z, Math.atan2(dz * side, -dx * side));
    }
  }

  // ---------- trechos ----------
  function roof(o = {}) {
    const gap = o.gap ?? R(2.2 + 0.5 * D, 3.5 + 0.8 * D);
    const dy = o.dy ?? R(-2.2, 0.9);
    const L = o.L ?? R(8 - 1.5 * D, 13 - 3 * D), W = o.W ?? R(7 - 2 * D, 10.5 - 3 * D);
    const lat = o.lat ?? R(-1.1, 1.1);
    const prevTop = top;
    top = Math.max(4, Math.min(42, top + dy));
    if (gap > 1.4 && o.gapSeed !== false) {
      const m = P(s + gap / 2, 0);
      seed(m.x, Math.max(prevTop, top) + 1.5, m.z);
    }
    const s0 = s + gap, s1 = s0 + L;
    const c = P(s0 + L / 2, lat);
    const [w, d] = dims(L, W);
    const b = building(c.x, c.z, w, d, top, o);
    const info = { s0, s1, lat, W, L, top, prevTop, b };
    if (o.seedsOn !== false) {
      const n = L > 10.5 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = s0 + L * (i + 1) / (n + 1);
        const p = P(a, Math.sin(a * 0.7) * 0.7);
        seed(p.x, top + 1.1, p.z);
      }
    }
    if (o.props !== false) decorate(info);
    if (top - prevTop > 0.8 || rnd() < 0.25) mural(info, s0, lat, -1);
    pathPts.push(P(s0 + L / 2, 0));
    s = s1;
    last = info;
    return info;
  }
  let last = null;

  const shown = new Set();
  function hint(id, text, along) {
    if (shown.has(id)) return;
    shown.add(id);
    const p = P(along, 0);
    hints.push({ pos: new THREE.Vector3(p.x, top, p.z), r: 7, text, done: false });
  }

  function climbChunk() {
    hint('climb', 'Corra contra a parede para <b>ESCALAR</b>', s - 3);
    const gap = rnd() < 0.65 ? 0 : R(0.9, 1.3);
    const info = roof({ gap, dy: Math.min(2.6, R(1.7, 2.5) + 0.15 * D), L: R(9 - 2 * D, 12 - 2 * D), W: R(7 - 1.5 * D, 10 - 2 * D) });
    mural(info, info.s0, info.lat, -1, 'mural1');
  }

  // torre: duas escaladas seguidas em telhados curtos
  function tower() {
    hint('tower', 'Torre! Escale de novo logo após subir', s - 3);
    roof({ gap: 0, dy: R(2.0, 2.5), L: R(4.5, 5.5), W: R(6, 8), props: false });
    roof({ gap: 0, dy: R(2.0, 2.5), L: R(9, 11), W: R(7, 9) });
  }

  // escadaria de blocos pequenos subindo
  function stairs() {
    hint('stairs', 'Suba os blocos pulando', s - 2);
    const n = 4 + Math.round(2 * D);
    const sz = 2.4 - 0.5 * D;
    for (let i = 0; i < n; i++) {
      const gap = R(1.5, 2.1) + 0.5 * D;
      top = Math.min(42, top + R(0.6, 1.0));
      const s0 = s + gap;
      const c = P(s0 + sz / 2, Math.sin(i * 1.3) * 0.5);
      building(c.x, c.z, sz, sz, top);
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + sz;
    }
    roof({ gap: R(2.0, 2.6), dy: R(-0.3, 0.3) });
  }

  // pilares em zigue-zague (pulos na diagonal)
  function zig() {
    hint('zig', 'Zigue-zague — mire na diagonal', s - 2);
    const n = 4 + Math.round(2 * D);
    const sz = 2.1 - 0.4 * D;
    for (let i = 0; i < n; i++) {
      const gap = R(1.4, 1.9) + 0.4 * D;
      top = Math.max(4, top + R(-0.5, 0.5));
      const s0 = s + gap;
      const lat = (i % 2 ? 1 : -1) * (1.3 + 0.5 * D);
      const c = P(s0 + sz / 2, lat);
      building(c.x, c.z, sz, sz, top);
      seed(c.x, top + 1.25, c.z);
      pathPts.push(c);
      s = s0 + sz;
    }
    roof({ gap: R(2.2, 2.7), dy: R(-0.4, 0.4) });
  }

  // salto longo até uma borda mais alta: precisa agarrar e subir
  function leap() {
    hint('leap', '<b>SHIFT</b> + pulo e agarre a borda', s - 4);
    roof({ gap: R(4.6, 5.0) + 0.3 * D, dy: R(0.8, 1.1), L: R(10, 12) });
  }

  function doubleMover() {
    mover(true);
    mover();
  }

  function pillars() {
    hint('pillars', 'Pulos curtos e precisos — <b>ESPAÇO</b> para pular', s - 2);
    const n = 3 + Math.floor(rnd() * 3) + Math.round(2 * D);
    for (let i = 0; i < n; i++) {
      const gap = R(1.9 + 0.4 * D, 2.5 + 0.6 * D);
      top = Math.max(4, top + R(-0.6 - 0.4 * D, 0.6 + 0.4 * D));
      const sz = 1.9 - 0.5 * D, s0 = s + gap;
      const lat = (i % 2 ? 1 : -1) * (R(0.2, 0.65) + 0.5 * D);
      const c = P(s0 + sz / 2, lat);
      building(c.x, c.z, sz, sz, top);
      seed(c.x, top + 1.25, c.z);
      pathPts.push(c);
      s = s0 + sz;
    }
    roof({ gap: R(2.2, 2.7), dy: R(-0.4, 0.4) });
  }

  function beam() {
    hint('beam', 'Equilíbrio na viga', s - 2);
    const gap = R(9, 12) + 3 * D;
    const mid = P(s + gap / 2, 0);
    const [w, d] = dims(gap + 0.6, 0.55 - 0.18 * D);
    add('wood', plainBox(w, 0.3, d, mid.x, top - 0.15, mid.z));
    collider(mid.x - w / 2, top - 0.3, mid.z - d / 2, mid.x + w / 2, top, mid.z + d / 2);
    for (let i = 1; i <= 3; i++) { const p = P(s + gap * i / 4, 0); seed(p.x, top + 1.0, p.z); }
    roof({ gap, dy: 0, gapSeed: false });
  }

  function mover(chain = false) {
    hint('mover', 'Plataforma móvel — <b>calcule o tempo</b>', s - 2);
    const gap = R(10, 12.5) + 2 * D;
    const size = 3 - 0.8 * D;
    const [dx, dz] = dir();
    const base = P(0, 0);
    const a0 = s + 1.5 + size / 2, a1 = s + gap - 1.5 - size / 2;
    const [w, d] = dims(size, size);
    const mat = new THREE.MeshStandardMaterial({ color: '#4a4f58', roughness: 0.5, metalness: 0.6 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), mat);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, d + 0.06), M.neonY);
    edge.position.y = -0.12; mesh.add(edge);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const y = top;
    const box = collider(0, y - 0.4, 0, 0, y, 0);
    const mv = { mesh, box, a0, a1, y, w, d, base, dx, dz, period: R(4.2, 5.2) * (1 - 0.25 * D), phase: rnd() * 6.28, delta: new THREE.Vector3(), pos: new THREE.Vector3() };
    box.mover = mv;
    movers.push(mv);
    placeMover(mv, 0, true);
    const m = P(s + gap / 2, 0);
    seed(m.x, top + 1.4, m.z);
    // em sequência: só um pilar pequeno entre as duas plataformas
    if (chain) roof({ gap, dy: 0, L: 2.6, W: 2.6, lat: 0, props: false, seedsOn: false, gapSeed: false });
    else roof({ gap, dy: R(0, 0.6), gapSeed: false });
  }
  function placeMover(mv, t, init) {
    const u = 0.5 - 0.5 * Math.cos((t / mv.period) * Math.PI * 2 + mv.phase);
    const a = mv.a0 + (mv.a1 - mv.a0) * u;
    const nx = mv.base.x + mv.dx * a, nz = mv.base.z + mv.dz * a;
    if (init) mv.delta.set(0, 0, 0); else mv.delta.set(nx - mv.pos.x, 0, nz - mv.pos.z);
    mv.pos.set(nx, mv.y, nz);
    mv.mesh.position.set(nx, mv.y - 0.2, nz);
    mv.box.min.set(nx - mv.w / 2, mv.y - 0.4, nz - mv.d / 2);
    mv.box.max.set(nx + mv.w / 2, mv.y, nz + mv.d / 2);
  }

  function bounce() {
    hint('bounce', 'Pise no <b>pad verde</b> para voar', s - 6);
    const p = P(s - 2.0, 0);
    const y = top;
    const mat = new THREE.MeshStandardMaterial({ color: '#1fbf5f', emissive: new THREE.Color(0.1, 1.4, 0.45), roughness: 0.4 });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.22, 28), mat);
    mesh.position.set(p.x, y + 0.11, p.z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 8, 40), M.neonG);
    ring.rotation.x = Math.PI / 2; ring.position.set(p.x, y + 0.23, p.z);
    group.add(ring);
    const b = collider(p.x - 0.95, y, p.z - 0.95, p.x + 0.95, y + 0.22, p.z + 0.95, 'bounce');
    pads.push({ mesh, ring, box: b, t: 0 });
    for (let i = 0; i < 3; i++) seed(p.x, y + 2.2 + i * 1.4, p.z);
    roof({ gap: R(2.2, 2.7), dy: R(4.3, 5.1), L: R(10, 13) });
  }

  function drop() {
    roof({ gap: 3, dy: R(-7, -5), L: 14, W: 12 });
  }

  function gapLong() {
    hint('sprint', 'Segure <b>SHIFT</b> para o pulo longo', s - 4);
    roof({ gap: R(4.6, 5.1) + 0.5 * D, dy: R(-1.4, -0.6) - 0.5 * D, L: 12 - 2 * D });
  }

  function turn() {
    const size = R(11, 13);
    const info = roof({ gap: R(2.2, 3.0), dy: R(-0.8, 0.8), L: size, W: size, lat: 0, props: false });
    const c = P(info.s0 + size / 2, 0);
    ox = c.x; oz = c.z; di++; s = size / 2;
    // poste com lâmpadas no centro da virada
    add('dark', new THREE.CylinderGeometry(0.09, 0.12, 4.5, 8).translate(c.x + 2.6, top + 2.25, c.z + 2.6));
    bulbs.push({ p: new THREE.Vector3(c.x + 2.6, top + 4.6, c.z + 2.6), c: BULB_COLORS[1], s: 2.2 });
  }

  function checkpoint() {
    const info = last;
    const along = info.s0 + 2.6;
    const p = P(along, 0);
    const fp = P(along, info.lat + info.W / 2 - 1.0);
    const idx = checkpoints.length;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8), M.metal);
    pole.position.set(fp.x, info.top + 2.1, fp.z);
    pole.castShadow = true;
    group.add(pole);
    const fg = new THREE.PlaneGeometry(1.8, 1.1, 14, 6);
    fg.translate(0.9, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({ map: T.flag, side: THREE.DoubleSide, roughness: 0.85, color: '#777' });
    const flag = new THREE.Mesh(fg, flagMat);
    flag.position.set(fp.x, info.top + 1.2, fp.z);
    flag.rotation.y = yawDir() + Math.PI / 2;
    flag.castShadow = true;
    group.add(flag);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.75, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.6, 0.6), transparent: true, opacity: 0.6 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, info.top + 0.02, p.z);
    group.add(ring);
    const base = Float32Array.from(fg.attributes.position.array);
    const cp = { idx, pos: new THREE.Vector3(p.x, info.top, p.z), yaw: yawDir(), flag, ring, base, active: false, raise: 1.2 };
    checkpoints.push(cp);
    flags.push(cp);
    return cp;
  }

  let finish = null;
  function finishChunk() {
    const info = roof({ gap: 3, dy: R(-0.6, 0.6), L: 20, W: 18, lat: 0, props: false, seedsOn: false });
    const along = info.s0 + 11;
    const c = P(along, 0);
    const yaw = yawDir();
    const arch = new THREE.Group();
    [[3.9, M.neonG], [3.4, M.neonY], [2.9, M.neonR]].forEach(([rad, mat]) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.2, 12, 64, Math.PI), mat);
      arch.add(m);
    });
    for (const sx of [-4.3, 4.3]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.7), M.dark);
      col.position.set(sx, 0.6, 0); col.castShadow = true; arch.add(col);
    }
    arch.position.set(c.x, info.top, c.z);
    arch.rotation.y = yaw;
    group.add(arch);
    // torre de fundo com mural
    const tp = P(info.s1 + 5, 0);
    const [w, d] = dims(8, 10);
    building(tp.x, tp.z, w, d, info.top + 22, { facade: 6, neon: 'neonG' });
    const [dx, dz] = dir();
    const g = new THREE.PlaneGeometry(9, 4.5);
    g.rotateY(Math.atan2(-dx, -dz));
    const mp = P(info.s1 + 1 - 0.04, 0);
    g.translate(mp.x, info.top + 6, mp.z);
    add('mural0', g);
    // sementes em arco até o portal
    for (let i = 0; i < 5; i++) { const p = P(info.s0 + 2 + i * 1.8, Math.sin(i) * 1.2); seed(p.x, info.top + 1.1, p.z); }
    finish = { pos: new THREE.Vector3(c.x, info.top, c.z), r: 2.6, arch };
  }

  // ---------- roteiro da fase ----------
  const start = roof({ gap: 0, dy: 0, L: 16, W: 12, lat: 0, props: false, seedsOn: false });
  const sp = P(3, 0);
  const startInfo = { pos: new THREE.Vector3(sp.x, start.top, sp.z), yaw: yawDir() };
  { const p = P(8, 0); seed(p.x, start.top + 1.1, p.z); const q = P(12, 0); seed(q.x, start.top + 1.1, q.z); }
  mural(start, 0, 0, -1, 'mural0');

  const marks = [];
  for (const c of SEQ) {
    { const p = P(s, 0); marks.push({ type: c, pos: new THREE.Vector3(p.x, top, p.z), yaw: yawDir() }); }
    if (c === 'roof') roof();
    else if (c === 'climb') climbChunk();
    else if (c === 'pillars') pillars();
    else if (c === 'beam') beam();
    else if (c === 'mover') mover();
    else if (c === 'bounce') bounce();
    else if (c === 'drop') drop();
    else if (c === 'gapLong') gapLong();
    else if (c === 'turn') turn();
    else if (c === 'CP') checkpoint();
    else if (c === 'finish') finishChunk();
    else if (c === 'tower') tower();
    else if (c === 'stairs') stairs();
    else if (c === 'zig') zig();
    else if (c === 'leap') leap();
    else if (c === 'mover2') doubleMover();
  }
  // comprimento aproximado do percurso (para o tempo-alvo dos ranks)
  let length = 0;
  for (let i = 1; i < pathPts.length; i++) length += Math.hypot(pathPts[i].x - pathPts[i - 1].x, pathPts[i].z - pathPts[i - 1].z);

  // ---------- junta tudo por material ----------
  const solids = [];
  for (const [key, list] of geos) {
    const g = mergeGeometries(list, false);
    const m = new THREE.Mesh(g, M[key]);
    const isGlow = key.startsWith('neon');
    m.castShadow = !isGlow && key !== 'cloth' && !key.startsWith('mural');
    m.receiveShadow = !isGlow;
    group.add(m);
    if (key.startsWith('facade') || key === 'roof' || key === 'metal' || key === 'tank') solids.push(m);
    list.forEach((x) => x.dispose());
  }

  // lâmpadas (uma draw call)
  {
    const geo = new THREE.SphereGeometry(0.085, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const im = new THREE.InstancedMesh(geo, mat, bulbs.length);
    const m4 = new THREE.Matrix4();
    bulbs.forEach((b, i) => {
      m4.makeScale(b.s, b.s, b.s).setPosition(b.p);
      im.setMatrixAt(i, m4);
      im.setColorAt(i, b.c);
    });
    group.add(im);
  }

  // sementes (orbes) + halo
  const seedCols = [new THREE.Color(0.3, 2.8, 0.9), new THREE.Color(3.0, 2.2, 0.3), new THREE.Color(3.0, 0.4, 0.3)];
  const seedMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), seeds.length);
  seeds.forEach((sd, i) => seedMesh.setColorAt(i, seedCols[sd.c]));
  group.add(seedMesh);
  const haloGeo = new THREE.BufferGeometry();
  const hp = new Float32Array(seeds.length * 3), hc = new Float32Array(seeds.length * 3);
  seeds.forEach((sd, i) => {
    hp.set([sd.pos.x, sd.pos.y, sd.pos.z], i * 3);
    const c = seedCols[sd.c];
    hc.set([c.r * 0.35, c.g * 0.35, c.b * 0.35], i * 3);
  });
  haloGeo.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  haloGeo.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  const halo = new THREE.Points(haloGeo, new THREE.PointsMaterial({
    size: 1.6, map: T.glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  group.add(halo);

  // ---------- cidade de fundo ----------
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of buildings) {
    minX = Math.min(minX, b.cx - b.w / 2); maxX = Math.max(maxX, b.cx + b.w / 2);
    minZ = Math.min(minZ, b.cz - b.d / 2); maxZ = Math.max(maxZ, b.cz + b.d / 2);
  }
  const center = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const distCourse = (x, z) => {
    let m = Infinity;
    for (const b of buildings) {
      const dx = Math.max(Math.abs(x - b.cx) - b.w / 2, 0), dz = Math.max(Math.abs(z - b.cz) - b.d / 2, 0);
      m = Math.min(m, Math.hypot(dx, dz));
    }
    return m;
  };
  {
    const cand = [];
    const pad = 170;
    for (let i = 0; i < 2600 && cand.length < 950; i++) {
      const x = R(minX - pad, maxX + pad), z = R(minZ - pad, maxZ + pad);
      const w = R(7, 17), d = R(7, 17);
      if (distCourse(x, z) < 10 + Math.max(w, d) * 0.7) continue;
      if (cand.some((c) => Math.abs(c.x - x) < (c.w + w) / 2 + 3 && Math.abs(c.z - z) < (c.d + d) / 2 + 3)) continue;
      const tall = rnd() < 0.12;
      cand.push({ x, z, w, d, top: tall ? R(35, 70) : R(-12, 30) });
    }
    const map = T.facade.map.clone(); map.repeat.set(1.5, 4); map.needsUpdate = true;
    const em = T.facade.emissive.clone(); em.repeat.set(1.5, 4); em.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: TH.window ?? 0xffb070, emissiveIntensity: (TH.windowInt ?? 1.5) * 1.07, roughness: 0.9 });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, cand.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    cand.forEach((c, i) => {
      const h = c.top - BASE;
      m4.makeScale(c.w, h, c.d).setPosition(c.x, BASE, c.z);
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.set(pick(TINTS)).multiplyScalar(0.8));
    });
    im.receiveShadow = true;
    group.add(im);
  }

  // chão (ruas com luz)
  {
    const g = new THREE.PlaneGeometry(5000, 5000);
    g.rotateX(-Math.PI / 2);
    const map = T.street.map.clone(), em = T.street.emissive.clone();
    for (const t of [map, em]) { t.repeat.set(5000 / 40, 5000 / 40); t.needsUpdate = true; }
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 1 }));
    m.position.set(center.x, BASE, center.z);
    m.receiveShadow = true;
    group.add(m);
  }

  // montanhas no horizonte
  {
    const segs = 220, rad = 900;
    const pos = [], cols = [], idx = [];
    const cTop = new THREE.Color(TH.mountTop || '#5d3a58'), cBot = new THREE.Color(TH.mountBot || '#2b1c30');
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const n = Math.sin(a * 3.0) * 0.5 + Math.sin(a * 7.3 + 1.3) * 0.3 + Math.sin(a * 17.1 + 4.0) * 0.15 + Math.sin(a * 41.0) * 0.05;
      const h = 70 + (n + 1) * 70;
      const x = center.x + Math.cos(a) * rad, z = center.z + Math.sin(a) * rad;
      pos.push(x, BASE - 10, z, x, h, z);
      cols.push(cBot.r, cBot.g, cBot.b, cTop.r, cTop.g, cTop.b);
      if (i < segs) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    group.add(m);
  }

  // ---------- atualização por frame ----------
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), tmp = new THREE.Vector3();
  function update(dt, t) {
    for (const mv of movers) placeMover(mv, t, false);
    for (let i = 0; i < seeds.length; i++) {
      const sd = seeds[i];
      if (sd.taken) {
        if (sd.pop > 0) sd.pop = Math.max(0, sd.pop - dt * 4);
        const k = sd.pop || 0;
        sc.setScalar(k * 1.8);
      } else sc.setScalar(1);
      e.set(t * 1.3 + i, t * 2 + i * 0.7, 0);
      q.setFromEuler(e);
      tmp.copy(sd.pos); tmp.y += Math.sin(t * 2.4 + i * 1.7) * 0.12;
      m4.compose(tmp, q, sc);
      seedMesh.setMatrixAt(i, m4);
    }
    seedMesh.instanceMatrix.needsUpdate = true;
    for (const cp of flags) {
      const pa = cp.flag.geometry.attributes.position;
      const amp = cp.active ? 0.16 : 0.07;
      for (let i = 0; i < pa.count; i++) {
        const x = cp.base[i * 3], y = cp.base[i * 3 + 1];
        pa.setXYZ(i, x, y, Math.sin(x * 3.2 - t * 6 + y * 0.8) * amp * (x / 1.8));
      }
      pa.needsUpdate = true;
      cp.flag.geometry.computeVertexNormals();
      const targetY = cp.active ? 3.4 : 1.2;
      cp.raise += (targetY - cp.raise) * Math.min(1, dt * 3);
      cp.flag.position.y = cp.pos.y + cp.raise;
    }
    for (const pd of pads) {
      pd.t = Math.max(0, pd.t - dt * 3);
      pd.ring.scale.setScalar(1 + pd.t * 0.6);
      pd.mesh.scale.y = 1 - pd.t * 0.5;
    }
    if (finish) finish.arch.children.forEach((c, i) => { if (c.geometry.type === 'TorusGeometry') c.rotation.z = Math.sin(t * 1.5 + i) * 0.03; });
  }

  function takeSeed(i) {
    seeds[i].taken = true; seeds[i].pop = 1;
    hp[i * 3 + 1] = -9999; haloGeo.attributes.position.needsUpdate = true;
  }
  function resetSeeds() {
    seeds.forEach((sd, i) => { sd.taken = false; sd.pop = 0; hp[i * 3 + 1] = sd.pos.y; });
    haloGeo.attributes.position.needsUpdate = true;
  }
  function activateCP(cp) {
    cp.active = true;
    cp.flag.material.color.set('#ffffff');
    cp.ring.material.color.setRGB(0.3, 2.4, 0.8);
    cp.ring.material.opacity = 0.9;
  }
  function resetCPs() {
    for (const cp of checkpoints) {
      cp.active = false; cp.flag.material.color.set('#777'); cp.ring.material.color.setRGB(0.6, 0.6, 0.6); cp.ring.material.opacity = 0.6;
    }
  }
  function bouncePad(box) { const pd = pads.find((p) => p.box === box); if (pd) pd.t = 1; }

  // posição de cada mover anterior inicializada
  movers.forEach((mv) => placeMover(mv, 0, true));

  function dispose() {
    scene.remove(group);
    const mats = new Set(), texs = new Set();
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    });
    for (const m of mats) {
      // texturas clonadas aqui (cidade de fundo, rua) são da fase; as de T são compartilhadas
      for (const k of ['map', 'emissiveMap']) if (m[k] && !Object.values(T).includes(m[k]) && m[k] !== T.facade.map && m[k] !== T.facade.emissive && m[k] !== T.street.map && m[k] !== T.street.emissive && !T.murals.includes(m[k])) texs.add(m[k]);
      m.dispose();
    }
    for (const t of texs) t.dispose();
  }

  return {
    boxes, solids, marks, seeds, checkpoints, hints, finish, start: startInfo, center, length, dispose, group,
    update, takeSeed, resetSeeds, activateCP, resetCPs, bouncePad, pathPts,
    resetHints() { hints.forEach((h) => (h.done = false)); },
  };
}
