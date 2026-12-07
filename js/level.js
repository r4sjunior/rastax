import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RASTA } from './textures.js';
import { cryptoTextures } from './crypto.js';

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
// def: número (seed, roteiro original) ou { seed, seq, diff (0–1), theme, palette, metal, rise, float, gold, letters }.
// O roteiro (seq) é a "lista de obstáculos" da fase: cada nome é um componente reutilizável abaixo.
// Letras: 'letra:C' (moderada, fora da rota) e 'letra!:R' (difícil) — `taken` marca as já salvas.
export function buildLevel(scene, T, def = 7) {
  if (typeof def === 'number') def = { seed: def };
  const seedNum = def.seed ?? 7;
  const SEQ = def.seq || DEFAULT_SEQ;
  const D = Math.max(0, Math.min(1, def.diff || 0)); // dificuldade
  const TH = def.theme || {};
  const PAL = def.palette || TINTS;
  const TOPMAX = def.rise ? 120 : 42;
  const rnd = mulberry32(seedNum);
  // murais da fase (palavras da música); sem eles, os murais padrão de T. Os da fase são liberados no dispose.
  const MURALS = def.murals || T.murals;
  const R = (a, b) => a + (b - a) * rnd();
  const CHAIN = !!def.chain; // mapa BLOCKCHAIN: blocos da corrente flutuando, ligados por elos dourados
  const CT = CHAIN ? cryptoTextures(def.aniso || 4) : null;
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
  const hazards = [];   // drones e lasers: encostar devolve ao checkpoint
  const crumbles = [];  // telhas que desabam
  const blinkers = [];  // blocos que aparecem e somem (desafio "piscante" / blocos minerados)
  const winds = [];     // ventiladores
  const rings = [];     // anéis de impulso (bônus)
  const ghosts = [];    // plataformas que o relâmpago revela
  const spinners = [];  // hélices, outdoors e luzes piscando (só visual)
  const letters = [];   // letras do nome da Tribo
  const letterReq = [];
  const roofLog = [];    // telhados na ordem do percurso (para espalhar as letras)
  const group = new THREE.Group();
  scene.add(group);
  const FAR = -1e5; // colisor desligado vai para longe

  const add = (key, g) => { if (!geos.has(key)) geos.set(key, []); geos.get(key).push(g); };
  const collider = (x0, y0, z0, x1, y1, z1, type = 'solid') => {
    const b = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), type };
    boxes.push(b);
    return b;
  };

  // ---------- materiais ----------
  const M = {};
  PAL.forEach((c, i) => {
    if (CHAIN) {
      // blocos da corrente: faces com a "criptografia" do bloco (hashes, nonce, dump hex)
      const ct = CT[i % CT.length];
      M['facade' + i] = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff').lerp(new THREE.Color(c), 0.35), map: ct, emissiveMap: ct, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.4, metalness: 0.4,
      });
      return;
    }
    M['facade' + i] = new THREE.MeshStandardMaterial({
      color: c, map: T.facade.map, emissiveMap: T.facade.emissive, emissive: TH.window ?? 0xffb070, emissiveIntensity: TH.windowInt ?? 1.5,
      roughness: def.metal ? 0.22 : 0.86, metalness: def.metal ? 0.75 : 0,
    });
  });
  M.roof = new THREE.MeshStandardMaterial({ color: def.roofColor || '#c2b6a6', map: T.roof, roughness: 0.95 });
  M.wet = new THREE.MeshStandardMaterial({ color: '#4a5a66', roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.85 });
  M.glass = new THREE.MeshStandardMaterial({ color: '#9fd8ff', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.45, emissive: new THREE.Color(0.1, 0.35, 0.5) });
  M.cloth2 = new THREE.MeshStandardMaterial({ color: '#e94f6a', roughness: 0.9, side: THREE.DoubleSide });
  M.cloth3 = new THREE.MeshStandardMaterial({ color: '#3fb6e0', roughness: 0.9, side: THREE.DoubleSide });
  M.cloth4 = new THREE.MeshStandardMaterial({ color: '#f2c64c', roughness: 0.9, side: THREE.DoubleSide });
  M.awning = new THREE.MeshStandardMaterial({ map: T.banner, roughness: 0.8, emissive: new THREE.Color(0.05, 0.25, 0.08), side: THREE.DoubleSide });
  M.tile = new THREE.MeshStandardMaterial({ color: '#a8553a', roughness: 0.85 });
  M.rock = new THREE.MeshStandardMaterial({ color: '#7a6a5a', roughness: 1 });
  M.gold = new THREE.MeshStandardMaterial({ color: '#ffd36a', roughness: 0.3, metalness: 0.8, emissive: new THREE.Color(0.6, 0.4, 0.05) });
  M.neonR = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.25, 0.2) });
  M.neonY = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.0, 0.25) });
  M.neonG = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.4, 0.7) });
  M.metal = new THREE.MeshStandardMaterial({ color: '#9aa1a8', roughness: 0.45, metalness: 0.65 });
  M.dark = new THREE.MeshStandardMaterial({ color: '#2c2b31', roughness: 0.7, metalness: 0.3 });
  M.tank = new THREE.MeshStandardMaterial({ color: '#94502f', roughness: 0.8, metalness: 0.2 });
  M.wood = new THREE.MeshStandardMaterial({ color: '#9a6330', roughness: 0.85 });
  M.cloth = new THREE.MeshStandardMaterial({ map: T.banner, roughness: 0.9, side: THREE.DoubleSide });
  M.chain = new THREE.MeshStandardMaterial({ color: '#ffcf4a', roughness: 0.25, metalness: 0.9, emissive: new THREE.Color(0.9, 0.6, 0.08) });
  MURALS.forEach((m, i) => {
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
    // ilha flutuante (bônus): bloco curto com a base de pedra afunilando para baixo
    const float = o.float ?? def.float;
    const bottom = float ? top - (CHAIN ? Math.max(2.2, Math.min(8, Math.min(w, d) * 0.85)) : 3) : BASE;
    const H = top - bottom;
    const g = boxGeo(w, H, d, CHAIN ? 6 : 12);
    g.translate(cx, bottom + H / 2, cz);
    add('facade' + ((o.facade ?? Math.floor(rnd() * PAL.length)) % PAL.length), g);
    if (float && !CHAIN) add('rock', new THREE.ConeGeometry(Math.max(w, d) * 0.62, 6, 6).rotateX(Math.PI).rotateY(0.4).translate(cx, bottom - 3, cz));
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
    if (CHAIN) {
      // bloco da corrente: arestas de neon em volta do cubo inteiro
      const yb = bottom + 0.05, hh = H - 0.3;
      for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(nk, plainBox(t, hh, t, cx + ex * (w / 2 + 0.03), bottom + hh / 2 + 0.05, cz + ez * (d / 2 + 0.03)));
      add(nk, plainBox(w + 0.05, th, t, cx, yb, cz + d / 2 + 0.03));
      add(nk, plainBox(w + 0.05, th, t, cx, yb, cz - d / 2 - 0.03));
      add(nk, plainBox(t, th, d + 0.05, cx + w / 2 + 0.03, yb, cz));
      add(nk, plainBox(t, th, d + 0.05, cx - w / 2 - 0.03, yb, cz));
    }
    const b = collider(cx - w / 2, bottom, cz - d / 2, cx + w / 2, top, cz + d / 2);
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

  const seed = (x, y, z) => seeds.push({ pos: new THREE.Vector3(x, y, z), taken: false, c: def.gold ? 1 : seeds.length % 3 });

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
    add(key ?? 'mural' + Math.floor(rnd() * MURALS.length), g);
  }

  function clothBanner(x, y, z, yaw) {
    const g = new THREE.PlaneGeometry(1.1, 4.2);
    g.rotateY(yaw).translate(x, y - 2.1, z);
    add('cloth', g);
  }

  // poste fino: colisor estreito para não atravessar a estrutura
  const pole = (x, z, y0, h, r = 0.1) => collider(x - r, y0, z - r, x + r, y0 + h, z + r);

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
    }
    if (rnd() < 0.4) {
      const p = spot(2.3, 2.3);
      if (p) {
        add('dark', plainBox(2.3, 0.5, 2.3, p.x, y0 + 0.25, p.z));
        add('tank', new THREE.CylinderGeometry(1.0, 1.0, 1.8, 20).translate(p.x, y0 + 1.4, p.z));
        add('tank', new THREE.ConeGeometry(1.05, 0.5, 20).translate(p.x, y0 + 2.55, p.z));
        // estrutura inteira colide: base, caixa e tampa cônica
        collider(p.x - 1.15, y0, p.z - 1.15, p.x + 1.15, y0 + 0.5, p.z + 1.15);
        collider(p.x - 1.0, y0, p.z - 1.0, p.x + 1.0, y0 + 2.3, p.z + 1.0);
        collider(p.x - 0.6, y0 + 2.3, p.z - 0.6, p.x + 0.6, y0 + 2.8, p.z + 0.6);
      }
    }
    if (rnd() < 0.35) {
      const p = spot(0.4, 0.4);
      if (p) {
        const h = R(3, 5.5);
        add('dark', new THREE.CylinderGeometry(0.05, 0.07, h, 6).translate(p.x, y0 + h / 2, p.z));
        pole(p.x, p.z, y0, h);
        add('dark', plainBox(1.2, 0.04, 0.04, p.x, y0 + h * 0.8, p.z));
        bulbs.push({ p: new THREE.Vector3(p.x, y0 + h + 0.06, p.z), c: BULB_COLORS[0], s: 1.4 });
      }
    }
    // varal de lâmpadas atravessando o percurso (alto, não colide)
    if (rnd() < 0.5 && info.L > 8) {
      const a = R(info.s0 + 2, info.s1 - 2);
      const l0 = info.lat - info.W / 2 + 0.35, l1 = info.lat + info.W / 2 - 0.35;
      const p0 = P(a, l0), p1 = P(a, l1);
      for (const p of [p0, p1]) { add('dark', new THREE.CylinderGeometry(0.06, 0.08, 3.7, 6).translate(p.x, y0 + 1.85, p.z)); pole(p.x, p.z, y0, 3.7); }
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
    const dy = o.dy ?? (def.rise ? R(-0.4, 1.6) : R(-2.2, 0.9));
    const L = o.L ?? R(8 - 1.5 * D, 13 - 3 * D), W = o.W ?? R(7 - 2 * D, 10.5 - 3 * D);
    const lat = o.lat ?? R(-1.1, 1.1);
    const prevTop = top;
    top = Math.max(4, Math.min(TOPMAX, top + dy));
    if (gap > 1.4 && o.gapSeed !== false) {
      const m = P(s + gap / 2, 0);
      seed(m.x, Math.max(prevTop, top) + 1.5, m.z);
    }
    const s0 = s + gap, s1 = s0 + L;
    if (CHAIN && gap > 0.6) chainLinks(P(s - 0.2, 0), prevTop - 1.1, P(s0 + 0.2, 0), top - 1.1);
    const c = P(s0 + L / 2, lat);
    const [w, d] = dims(L, W);
    const b = building(c.x, c.z, w, d, top, o);
    const info = { s0, s1, lat, W, L, top, prevTop, b, bi: buildings.length - 1 };
    roofLog.push({ ox, oz, di, s0, s1, lat, L, top, props: o.props !== false });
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
      top = Math.min(TOPMAX, top + R(0.6, 1.0));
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

  function pillars(o = {}) {
    if (o.blink) hint('escuro', 'No escuro, siga as <b>luzes piscando</b>', s - 2);
    else hint('pillars', 'Pulos curtos e precisos — <b>ESPAÇO</b> para pular', s - 2);
    const n = 3 + Math.floor(rnd() * 3) + Math.round(2 * D);
    for (let i = 0; i < n; i++) {
      const gap = R(1.9 + 0.4 * D, 2.5 + 0.6 * D);
      top = Math.max(4, top + R(-0.6 - 0.4 * D, 0.6 + 0.4 * D));
      const sz = 1.9 - 0.5 * D, s0 = s + gap;
      const lat = (i % 2 ? 1 : -1) * (R(0.2, 0.65) + 0.5 * D);
      const c = P(s0 + sz / 2, lat);
      building(c.x, c.z, sz, sz, top, o.blink ? { neon: 'blink' } : {});
      if (o.blink) add('blink', new THREE.SphereGeometry(0.12, 8, 6).translate(c.x, top + 0.15, c.z));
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
    const y = top, period = R(4.2, 5.2) * (1 - 0.25 * D), phase = rnd() * 6.28;
    makeMover(w, 0.4, d, (t, o) => {
      const u = 0.5 - 0.5 * Math.cos((t / period) * Math.PI * 2 + phase);
      const a = a0 + (a1 - a0) * u;
      o.set(base.x + dx * a, y, base.z + dz * a);
    });
    const m = P(s + gap / 2, 0);
    seed(m.x, top + 1.4, m.z);
    // em sequência: só um pilar pequeno entre as duas plataformas
    if (chain) roof({ gap, dy: 0, L: 2.6, W: 2.6, lat: 0, props: false, seedsOn: false, gapSeed: false });
    else roof({ gap, dy: R(0, 0.6), gapSeed: false });
  }
  // plataforma que se move por uma função do tempo (fn escreve o centro do topo em o)
  function makeMover(w, h, d, fn, mat, edgeMat = M.neonY) {
    const m = mat || new THREE.MeshStandardMaterial({ color: '#4a4f58', roughness: 0.5, metalness: 0.6 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    if (edgeMat) { const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, d + 0.06), edgeMat); edge.position.y = h / 2 - 0.08; mesh.add(edge); }
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const box = collider(0, 0, 0, 0, 0, 0);
    const mv = { mesh, box, w, h, d, fn, delta: new THREE.Vector3(), pos: new THREE.Vector3() };
    box.mover = mv;
    movers.push(mv);
    placeMover(mv, 0, true);
    return mv;
  }
  const tmpP = new THREE.Vector3();
  function placeMover(mv, t, init) {
    mv.fn(t, tmpP);
    if (init) mv.delta.set(0, 0, 0); else mv.delta.subVectors(tmpP, mv.pos);
    mv.pos.copy(tmpP);
    mv.mesh.position.set(tmpP.x, tmpP.y - mv.h / 2, tmpP.z);
    mv.box.min.set(tmpP.x - mv.w / 2, tmpP.y - mv.h, tmpP.z - mv.d / 2);
    mv.box.max.set(tmpP.x + mv.w / 2, tmpP.y, tmpP.z + mv.d / 2);
    if (mv.swing) { const sw = mv.swing; mv.mesh.quaternion.setFromAxisAngle(sw.axis, -sw.A * Math.sin((t / sw.per) * Math.PI * 2 + sw.ph)); }
  }

  function bounce() {
    hint('bounce', 'Pise no <b>pad verde</b> para voar', s - 6);
    padAt(P(s - 2.0, 0), top);
    roof({ gap: R(2.2, 2.7), dy: R(4.3, 5.1), L: R(10, 13) });
  }
  function padAt(p, y) {
    const mat = new THREE.MeshStandardMaterial({ color: '#1fbf5f', emissive: new THREE.Color(0.1, 1.4, 0.45), roughness: 0.4 });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.22, 28), mat);
    mesh.position.set(p.x, y + 0.11, p.z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 8, 40), M.neonG);
    ring.rotation.x = Math.PI / 2; ring.position.set(p.x, y + 0.23, p.z);
    group.add(ring);
    const b = collider(p.x - 0.95, y, p.z - 0.95, p.x + 0.95, y + 0.22, p.z + 0.95, 'bounce');
    pads.push({ mesh, ring, box: b, t: 0, sy: 1 });
    for (let i = 0; i < 3; i++) seed(p.x, y + 2.2 + i * 1.4, p.z);
  }

  // corrente dourada ligando um bloco ao outro (só visual, por baixo do caminho)
  const linkGeo = new THREE.TorusGeometry(0.3, 0.07, 6, 14);
  function chainLinks(a, ya, b, yb) {
    const p0 = new THREE.Vector3(a.x, ya, a.z), p1 = new THREE.Vector3(b.x, yb, b.z);
    const dv = p1.clone().sub(p0); const len = dv.length(); if (len < 0.3) return; dv.divideScalar(len);
    // o anel (plano XY) passa a conter a direção da corrente; elos alternados giram 90° em torno dela
    const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dv);
    const qb = qa.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    const n = Math.max(2, Math.round(len / 0.5));
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      pos.copy(p0).addScaledVector(dv, (len * i) / n);
      add('chain', linkGeo.clone().applyMatrix4(m.compose(pos, i % 2 ? qb : qa, one)));
    }
  }

  // ---------- novos desafios de pulo ----------
  // cascata: blocos descendo em degraus largos
  function cascata() {
    hint('cascata', 'Cascata: desça pulando de bloco em bloco', s - 3);
    const n = 4 + Math.round(1.5 * D);
    const dropH = Math.min(R(1.6, 2.3), Math.max(0.3, (top - 5) / (n + 1)));
    const sz = 3.0 - 0.5 * D;
    for (let i = 0; i < n; i++) {
      const gap = R(2.3, 3.0) + 0.6 * D;
      const prevTop = top;
      top = Math.max(4, top - dropH * R(0.8, 1.2));
      const s0 = s + gap;
      if (CHAIN) chainLinks(P(s - 0.2, 0), prevTop - 1.1, P(s0 + 0.2, 0), top - 1.1);
      const c = P(s0 + sz / 2, Math.sin(i * 1.9) * (0.4 + 0.6 * D));
      building(c.x, c.z, sz, sz, top);
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + sz;
    }
    roof({ gap: R(2.4, 3.0), dy: -R(0.8, 1.6) });
  }

  // postes finos: pulos curtos e precisos, sobe e desce
  function postes() {
    hint('postes', 'Postes finos: <b>pulos curtos</b> e precisos', s - 2);
    const n = 5 + Math.round(2 * D);
    const sz = 1.3 - 0.25 * D;
    for (let i = 0; i < n; i++) {
      const gap = R(1.5, 2.0) + 0.45 * D;
      top = Math.max(4, Math.min(TOPMAX, top + (i % 2 === 0 ? R(0.3, 0.8) : -R(0.3, 0.8))));
      const s0 = s + gap;
      const c = P(s0 + sz / 2, Math.sin(i * 1.3) * (0.5 + 0.6 * D));
      building(c.x, c.z, sz, sz, top, { neon: 'neonY' });
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + sz;
    }
    roof({ gap: R(2.0, 2.5), dy: R(-0.3, 0.3) });
  }

  // trampolins em cadeia: ilhas cada vez mais altas, cada uma com um pad
  function trampolins() {
    hint('trampolins', 'Trampolins em cadeia: <b>quique</b> de um no outro', s - 6);
    padAt(P(s - 2.0, 0), top);
    for (let i = 0; i < 2; i++) {
      // ilha comprida: o quique com SHIFT leva o rasta ~8,6 m à frente do pad
      const gap = R(2.2, 2.6), L = 7.5, W = 4.6;
      const prevTop = top;
      top = Math.min(TOPMAX, top + R(3.6, 4.3));
      if (CHAIN) chainLinks(P(s - 0.2, 0), prevTop - 1.1, P(s + gap + 0.2, 0), top - 1.1);
      const c = P(s + gap + L / 2, 0);
      const [bw, bd] = dims(L, W);
      building(c.x, c.z, bw, bd, top);
      pathPts.push(c);
      s = s + gap + L;
      padAt(P(s - 2.0, 0), top);
    }
    roof({ gap: R(2.2, 2.6), dy: R(3.6, 4.3), L: R(10, 12) });
  }

  // blocos que aparecem e somem em onda (no BLOCKCHAIN: blocos sendo minerados)
  function piscante() {
    hint('piscante', CHAIN ? 'Blocos sendo <b>minerados</b>: aparecem e somem — pule no ritmo' : 'Blocos <b>piscantes</b>: pule antes de sumirem', s - 3);
    const n = 4 + Math.round(2 * D);
    const sz = 2.9 - 0.5 * D, per = 3.2 - 0.5 * D, duty = 0.64;
    const cols = [new THREE.Color(0.15, 1, 0.45), new THREE.Color(1, 0.75, 0.15), new THREE.Color(1, 0.25, 0.2)];
    const edge = ['neonG', 'neonY', 'neonR'];
    const body = new THREE.BoxGeometry(sz, 1.2, sz), rim = new THREE.BoxGeometry(sz + 0.08, 0.1, sz + 0.08);
    for (let i = 0; i < n; i++) {
      const gap = R(1.8, 2.3) + 0.4 * D;
      top = Math.max(4, Math.min(TOPMAX, top + R(-0.3, 0.6)));
      const s0 = s + gap;
      const c = P(s0 + sz / 2, Math.sin(i * 1.7) * 0.7);
      const col = cols[i % 3];
      const mat = CHAIN
        ? new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 1, 1).lerp(col, 0.3), map: CT[i % CT.length], emissiveMap: CT[i % CT.length], emissive: col.clone().multiplyScalar(0.9), roughness: 0.4, metalness: 0.4 })
        : new THREE.MeshStandardMaterial({ color: new THREE.Color('#20263a').lerp(col, 0.25), emissive: col.clone().multiplyScalar(0.35), roughness: 0.3, metalness: 0.5 });
      const mesh = new THREE.Mesh(body, mat);
      mesh.position.set(c.x, top - 0.6, c.z);
      mesh.castShadow = mesh.receiveShadow = true;
      for (const yy of [0.55, -0.55]) { const e = new THREE.Mesh(rim, M[edge[i % 3]]); e.position.y = yy; mesh.add(e); }
      group.add(mesh);
      const b = collider(c.x - sz / 2, top - 1.2, c.z - sz / 2, c.x + sz / 2, top, c.z + sz / 2);
      blinkers.push({ mesh, box: b, min: b.min.clone(), max: b.max.clone(), per, ph: i * per * 0.2, duty });
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + sz;
    }
    roof({ gap: R(2.0, 2.5), dy: R(-0.3, 0.5) });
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
    pole(c.x + 2.6, c.z + 2.6, top, 4.5, 0.13);
    bulbs.push({ p: new THREE.Vector3(c.x + 2.6, top + 4.6, c.z + 2.6), c: BULB_COLORS[1], s: 2.2 });
  }

  function checkpoint() {
    const info = last;
    const along = info.s0 + 2.6;
    hint('cp', 'Sound system da Tribo = <b>checkpoint</b> · <b>R</b> volta pra ele', along - 5);
    const p = P(along, 0);
    const fp = P(along, info.lat + info.W / 2 - 1.0);
    const idx = checkpoints.length;
    // mastro parado: entra na malha única de metal da fase (uma draw call a menos por checkpoint)
    add('metal', new THREE.CylinderGeometry(0.06, 0.08, 4.2, 8).translate(fp.x, info.top + 2.1, fp.z));
    collider(fp.x - 0.1, info.top, fp.z - 0.1, fp.x + 0.1, info.top + 4.2, fp.z + 0.1);
    soundSystem(info, along);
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


  // ================= componentes novos (reutilizáveis entre as fases) =================
  M.blink = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.1) });
  M.laser = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.15, 0.2), transparent: true, opacity: 0.9 });
  M.ghost = new THREE.MeshStandardMaterial({ color: '#bfefff', emissive: new THREE.Color(0.3, 0.8, 1.2), transparent: true, opacity: 0.1, depthWrite: false });

  // sound system da Tribo ao lado da bandeira de checkpoint
  function soundSystem(info, along) {
    const p = P(along + 1.3, info.lat + info.W / 2 - 1.0);
    const [w, d] = dims(0.9, 0.9);
    add('dark', plainBox(w, 1.2, d, p.x, info.top + 0.6, p.z));
    add('dark', plainBox(w * 0.85, 0.8, d * 0.85, p.x, info.top + 1.6, p.z));
    collider(p.x - w / 2, info.top, p.z - d / 2, p.x + w / 2, info.top + 2.0, p.z + d / 2);
    bulbs.push({ p: new THREE.Vector3(p.x, info.top + 2.1, p.z), c: BULB_COLORS[2], s: 1.2 });
  }

  // muretas baixas atravessando o telhado (o rasta passa por cima correndo)
  function mureta() {
    hint('mureta', 'Muretas: corra que o rasta <b>passa por cima</b>', s - 2);
    const info = roof({ L: R(14, 16), W: R(7, 9), dy: R(-0.5, 0.5), props: false });
    const k = 2 + (D > 0.3 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const c = P(info.s0 + 4 + i * 4, info.lat);
      const [w, d] = dims(0.35, info.W);
      const h = 0.85 + 0.2 * (i % 2);
      add('tile', plainBox(w, h, d, c.x, info.top + h / 2, c.z));
      collider(c.x - w / 2, info.top, c.z - d / 2, c.x + w / 2, info.top + h, c.z + d / 2);
    }
  }

  // ---------- vão baixo: só passa DESLIZANDO (fases 22+; as antigas não usam, o ranking delas não muda) ----------
  // Portal com faixa listrada de perigo. O vão embaixo tem 1,15 m: em pé (1,8 m) bate, deslizando (0,95 m) passa.
  // Pular por cima não dá: o pulo leva o pé a ~1,5 m e a borda fica a 4,2 m — mais de 2,45 m acima do pé, fora do
  // alcance da subida de borda no ar (com 3,4 m o rasta pulava, agarrava a borda e passava por cima).
  // Uma linha neon no chão marca onde começar o deslize e uma semente embaixo premia quem passa rente.
  const GATE_GAP = 1.15, GATE_TOP = 4.2;
  function stripeMat() {
    if (M.stripe) return;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#ffc61a'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#1a1020';
    for (let k = -64; k < 128; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 16, 0); g.lineTo(k + 16 - 64, 64); g.lineTo(k - 64, 64); g.closePath(); g.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    M.stripe = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.2, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 });
  }
  function gateAt(info, a) {
    stripeMat();
    const [dx, dz] = dir();
    const c = P(a, info.lat);
    const [w, d] = dims(0.45, info.W);
    const y0 = info.top + GATE_GAP, y1 = info.top + GATE_TOP;
    // faixa listrada (UV em metros: as listras ficam do mesmo tamanho em qualquer largura)
    add('stripe', boxGeo(w, y1 - y0, d, 1.1, false).translate(c.x, (y0 + y1) / 2, c.z));
    collider(c.x - w / 2, y0, c.z - d / 2, c.x + w / 2, y1, c.z + d / 2);
    // postes nas pontas e luz no alto (mostra a passagem de longe)
    for (const sg of [-1, 1]) {
      const q = P(a, info.lat + sg * (info.W / 2 - 0.18));
      add('dark', plainBox(0.32, GATE_TOP + 0.2, 0.32, q.x, info.top + (GATE_TOP + 0.2) / 2, q.z));
      collider(q.x - 0.16, info.top, q.z - 0.16, q.x + 0.16, info.top + GATE_TOP + 0.2, q.z + 0.16);
      bulbs.push({ p: new THREE.Vector3(q.x, info.top + GATE_TOP + 0.32, q.z), c: BULB_COLORS[1], s: 1.5 });
    }
    // luz embaixo da faixa (mostra a altura do vão)
    const [lw, ld] = dims(0.08, info.W - 0.5);
    add('neonY', plainBox(lw, 0.05, ld, c.x, y0 - 0.03, c.z));
    // linha no chão ~3 m antes: deslize a partir daqui
    const m = P(a - 3, info.lat);
    add('neonY', plainBox(lw * 1.5, 0.03, ld, m.x, info.top + 0.02, m.z));
    seed(c.x - dx * 0.2, info.top + 0.55, c.z - dz * 0.2);
  }
  function lowGate() {
    hint('baixo', 'Vão baixo: <b>DESLIZE</b> por baixo (C · bolinha · DESLIZA)', s - 3);
    const info = roof({ L: R(14, 16), W: R(7, 9), dy: R(-0.4, 0.4), props: false, seedsOn: false });
    const a = info.s0 + info.L * 0.55;
    gateAt(info, a);
    // dificuldade alta: segundo vão logo depois (um deslize bem na hora passa os dois)
    if (D >= 0.5) gateAt(info, a + 3.2);
  }
  // rasteira: aterrissa e já desliza, pula a mureta, desliza de novo
  function rasteira() {
    hint('rasteira', 'Rasteira: <b>desliza</b>, passa a mureta, <b>desliza</b> de novo', s - 3);
    const info = roof({ gap: R(2.4, 3.0), L: R(17, 19), W: R(7, 8.5), dy: R(-0.6, 0.2), props: false, seedsOn: false });
    gateAt(info, info.s0 + 6.0); // dá ~3 m depois de aterrissar para começar o deslize
    const c = P(info.s0 + info.L / 2 + 0.8, info.lat);
    const [w, d] = dims(0.35, info.W);
    add('tile', plainBox(w, 0.9, d, c.x, info.top + 0.45, c.z));
    collider(c.x - w / 2, info.top, c.z - d / 2, c.x + w / 2, info.top + 0.9, c.z + d / 2);
    seed(c.x, info.top + 1.9, c.z);
    gateAt(info, info.s1 - 4.2);
  }

  // caixas d'água como degraus até um telhado alto
  function tankAt(x, z, y0, h) {
    add('dark', plainBox(1.9, 0.3, 1.9, x, y0 + 0.15, z));
    add('tank', new THREE.CylinderGeometry(0.85, 0.85, h - 0.3, 18).translate(x, y0 + 0.3 + (h - 0.3) / 2, z));
    add('dark', new THREE.CylinderGeometry(0.9, 0.9, 0.06, 18).translate(x, y0 + h + 0.03, z));
    collider(x - 0.95, y0, z - 0.95, x + 0.95, y0 + h, z + 0.95);
  }
  function tankSteps() {
    hint('tanks', 'Use as <b>caixas d’água</b> como degraus', s - 2);
    const info = roof({ L: 13, W: R(8, 10), dy: R(-0.4, 0.4), props: false, seedsOn: false });
    for (let i = 0; i < 3; i++) {
      const c = P(info.s0 + 3.2 + i * 2.9, info.lat + (i % 2 ? 0.7 : -0.7));
      tankAt(c.x, c.z, info.top, 1.05 * (i + 1));
      seed(c.x, info.top + 1.05 * (i + 1) + 1.1, c.z);
    }
    roof({ gap: 0, dy: 3.9, L: R(9, 11) });
  }

  // varal que balança (plataforma pendular) sobre o vão
  function pendulum() {
    hint('varal', 'Varal balançando: pule <b>no tempo certo</b>', s - 2);
    const n = D > 0.45 ? 2 : 1;
    const span = 6.2, gap = n * span + 2.2;
    const y = top, rope = 5.5;
    const [dx, dz] = dir();
    const o0 = P(0, 0);
    const rel = (lat, along = 0) => { const q = P(along, lat); return [q.x - o0.x, q.z - o0.z]; };
    for (let i = 0; i < n; i++) {
      const a = s + 1.1 + span * (i + 0.5);
      const pv = P(a, 0), py = y + rope;
      for (const sg of [-1, 1]) {
        const q = P(a, sg * 2.4);
        add('wood', new THREE.CylinderGeometry(0.08, 0.11, py - BASE, 6).translate(q.x, (py + BASE) / 2, q.z));
        pole(q.x, q.z, BASE, py - BASE, 0.12);
      }
      const [bw, bd] = dims(0.08, 4.8);
      add('wood', plainBox(bw, 0.08, bd, pv.x, py, pv.z));
      const A = 0.42 + 0.12 * D, per = R(3.1, 3.6) * (1 - 0.15 * D), ph = i * 1.9 + rnd() * 2;
      const [w, d] = dims(2.1, 2.1);
      const mv = makeMover(w, 0.22, d, (t, o) => {
        const th = A * Math.sin((t / per) * Math.PI * 2 + ph);
        o.set(pv.x + dx * Math.sin(th) * rope, py - Math.cos(th) * rope, pv.z + dz * Math.sin(th) * rope);
      }, M.wood, null);
      // cordas e roupas penduradas (seguem a plataforma)
      for (const sg of [-0.9, 0.9]) {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, rope, 4), M.dark);
        const [rx, rz] = rel(sg); r.position.set(rx, rope / 2, rz); mv.mesh.add(r);
      }
      const cloths = [M.cloth2, M.cloth3, M.cloth4];
      for (let k = 0; k < 3; k++) {
        const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.8), cloths[k]);
        const [cx, cz] = rel(-0.7 + k * 0.7); cl.position.set(cx, -0.5, cz);
        cl.rotation.y = Math.atan2(dx, dz); mv.mesh.add(cl);
      }
      mv.swing = { axis: new THREE.Vector3(dz, 0, -dx), A, per, ph };
      seed(pv.x, y + 1.4, pv.z);
    }
    roof({ gap, dy: R(-0.3, 0.5), gapSeed: false });
  }

  // toldo listrado mais baixo: cai nele e ele te arremessa para o outro lado
  function awning() {
    hint('toldo', 'Pule no <b>toldo</b>: ele te arremessa', s - 3);
    const gap = R(7.5, 8.5);
    const y = top - R(3.2, 3.6);
    const c = P(s + gap / 2, 0);
    const [w, d] = dims(3.0, 3.4);
    building(c.x, c.z, w * 0.9, d * 0.9, y - 0.3, { neon: 'neonG' });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), M.awning);
    mesh.position.set(c.x, y - 0.125, c.z); mesh.castShadow = true; group.add(mesh);
    const b = collider(c.x - w / 2, y - 0.25, c.z - d / 2, c.x + w / 2, y, c.z + d / 2, 'bounce');
    b.power = 14.8;
    pads.push({ mesh, ring: null, box: b, t: 0, sy: 1 });
    seed(c.x, y + 1.2, c.z);
    roof({ gap, dy: R(-0.6, 0.2), gapSeed: false });
  }

  // drone de Babilônia com cone de luz
  function droneMesh(r, h) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.9), M.dark));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M.laser); eye.position.y = -0.15; g.add(eye);
    // as 4 hélices numa malha só (antes eram 4 draw calls por drone; o disco girando no próprio eixo
    // não muda nada na tela, então não precisa girar)
    const rotorGeo = mergeGeometries([[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]
      .map(([x, z]) => new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12).translate(x, 0.12, z)), false);
    g.add(new THREE.Mesh(rotorGeo, M.metal));
    const rotors = [];
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 24, 1, true).translate(0, -h / 2, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.4, 0.6), transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    g.add(cone);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.3, 0.5), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    spot.position.y = -h + 0.04; g.add(spot);
    g.userData.rotors = rotors;
    return g;
  }
  function addDrone(info, p0, p1, per, ph, r, h) {
    const mesh = droneMesh(r, h);
    group.add(mesh);
    const hz = { type: 'cone', pos: new THREE.Vector3(), r, y0: info.top - 0.6, y1: info.top + h, mesh, h,
      fn: (t, o) => { const u = 0.5 + 0.5 * Math.sin((t / per) * Math.PI * 2 + ph); o.set(p0.x + (p1.x - p0.x) * u, info.top + h, p0.z + (p1.z - p0.z) * u); } };
    hz.fn(0, hz.pos); mesh.position.copy(hz.pos);
    hazards.push(hz);
  }
  function drone() {
    hint('drone', 'Drone de Babilônia: <b>fuja da luz</b>', s - 3);
    const info = roof({ L: R(16, 19), W: R(9, 11), dy: R(-0.4, 0.4), props: false });
    const span = info.W / 2 - 0.6, a = info.s0 + info.L * 0.45;
    addDrone(info, P(a, info.lat - span), P(a, info.lat + span), R(3.6, 4.4) * (1 - 0.25 * D), rnd() * 6.28, 1.8 + 0.4 * D, 5.5);
    if (D > 0.4) addDrone(info, P(info.s0 + 3, info.lat + span * 0.5), P(info.s1 - 3, info.lat + span * 0.5), R(4.5, 5.5), rnd() * 6.28, 1.6, 5.0);
  }

  // torres de antena para escalar, com luzes vermelhas piscando
  function addAntenna(info) {
    const p = P(info.s0 + info.L / 2, info.lat + info.W / 2 - 0.6);
    const h = R(4, 6.5);
    add('metal', new THREE.CylinderGeometry(0.05, 0.1, h, 6).translate(p.x, info.top + h / 2, p.z));
    for (let k = 1; k <= 3; k++) { const [w, d] = dims(0.05, 1.3 - k * 0.25); add('metal', plainBox(w, 0.05, d, p.x, info.top + h * k / 4, p.z)); }
    add('blink', new THREE.SphereGeometry(0.12, 8, 6).translate(p.x, info.top + h + 0.1, p.z));
    pole(p.x, p.z, info.top, h);
  }
  function antenna() {
    hint('antena', 'Escale as <b>torres de antena</b>', s - 3);
    roof({ gap: 0, dy: R(2.0, 2.5), L: R(4.2, 5), W: R(5, 6.5), props: false, seedsOn: false });
    addAntenna(last);
    roof({ gap: 0, dy: R(2.0, 2.5), L: R(4.2, 5), W: R(5, 6.5), props: false });
    addAntenna(last);
    roof({ gap: R(1.6, 2.2), dy: R(-1.6, -0.6), L: R(10, 12) });
  }

  // plataformas girando em volta de um mastro no meio do vão
  function spinner() {
    hint('giro', 'Plataformas girando: <b>pegue carona</b>', s - 2);
    const gap = R(12, 13.5) + 1.5 * D;
    const c = P(s + gap / 2, 0);
    const y = top + R(-0.3, 0.3);
    const rad = gap / 2 - 2.3, per = R(7, 8.5) * (1 - 0.2 * D), sg = rnd() < 0.5 ? 1 : -1;
    add('metal', new THREE.CylinderGeometry(0.25, 0.35, y - 1.5 - BASE, 8).translate(c.x, (y - 1.5 + BASE) / 2, c.z));
    collider(c.x - 0.3, BASE, c.z - 0.3, c.x + 0.3, y - 1.5, c.z + 0.3);
    for (let i = 0; i < 3; i++) {
      const ph = (i * Math.PI * 2) / 3;
      makeMover(2.3, 0.35, 2.3, (t, o) => { const a = sg * (t / per) * Math.PI * 2 + ph; o.set(c.x + Math.cos(a) * rad, y, c.z + Math.sin(a) * rad); }, null, M.neonG);
    }
    seed(c.x, y + 1.2, c.z);
    roof({ gap, dy: y - top + R(-0.2, 0.3), gapSeed: false });
  }

  // telhado molhado: o rasta escorrega
  function slipRoof() {
    hint('liso', 'Telha molhada <b>escorrega</b> — freie antes da borda', s - 2);
    const info = roof({ L: R(13, 16), dy: R(-0.6, 0.3), props: false });
    info.b.slip = true;
    const c = P(info.s0 + info.L / 2, info.lat);
    const [w, d] = dims(info.L - 0.3, info.W - 0.3);
    add('wet', new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(c.x, info.top + 0.015, c.z));
  }

  // calha de metal: desce empurrando e lança no fim
  function gutter() {
    hint('calha', 'Desça pela <b>calha</b> e pule no fim', s - 2);
    const [dx, dz] = dir();
    let y = top;
    for (let i = 0; i < 3; i++) {
      const L = 5.5, g0 = i === 0 ? R(1.6, 2.0) : 0.1;
      y -= 1.1;
      const s0 = s + g0, c = P(s0 + L / 2, 0);
      const [w, d] = dims(L, 1.3), [lw, ld] = dims(L, 0.12);
      add('metal', plainBox(w, 0.25, d, c.x, y - 0.125, c.z));
      for (const sg of [-0.7, 0.7]) { const q = P(s0 + L / 2, sg); add('metal', plainBox(lw, 0.3, ld, q.x, y + 0.15, q.z)); }
      add('dark', new THREE.CylinderGeometry(0.07, 0.07, 6, 6).translate(c.x, y - 3.2, c.z));
      const b = collider(c.x - w / 2, y - 0.25, c.z - d / 2, c.x + w / 2, y, c.z + d / 2);
      b.slip = true; b.push = new THREE.Vector3(dx * 5, 0, dz * 5);
      seed(c.x, y + 1.0, c.z);
      pathPts.push(c);
      s = s0 + L;
    }
    top = y;
    roof({ gap: R(3.4, 3.9), dy: R(-1.2, -0.4) });
  }

  // telhas soltas que desabam logo depois de pisadas
  const tileGeo = new THREE.BoxGeometry(2, 0.3, 2);
  function crumble() {
    hint('telha', 'Telhas soltas: <b>não pare</b>, elas caem', s - 2);
    const n = 4 + Math.round(2 * D);
    for (let i = 0; i < n; i++) {
      const gap = R(1.3, 1.8) + 0.4 * D;
      top = Math.max(4, top + R(-0.3, 0.35));
      const s0 = s + gap, c = P(s0 + 1, Math.sin(i * 1.1) * 0.6);
      const mesh = new THREE.Mesh(tileGeo, M.tile);
      mesh.position.set(c.x, top - 0.15, c.z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
      add('wood', new THREE.CylinderGeometry(0.06, 0.06, 5, 5).translate(c.x, top - 2.8, c.z));
      const b = collider(c.x - 1, top - 0.3, c.z - 1, c.x + 1, top, c.z + 1);
      const cr = { box: b, mesh, t: -1, min: b.min.clone(), max: b.max.clone(), home: mesh.position.clone(), v: 0 };
      b.crumble = cr;
      crumbles.push(cr);
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + 2;
    }
    roof({ gap: R(1.6, 2.2), dy: R(-0.3, 0.3) });
  }

  // plataformas quase invisíveis: só o relâmpago mostra
  function lightning() {
    hint('raio', 'O <b>relâmpago</b> revela o caminho escondido', s - 3);
    for (let i = 0; i < 4; i++) {
      const gap = R(1.8, 2.3);
      top = Math.max(4, top + R(-0.3, 0.4));
      const s0 = s + gap, c = P(s0 + 1.1, Math.sin(i * 1.7) * 0.9);
      const [w, d] = dims(2.2, 2.2);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), M.ghost);
      m.position.set(c.x, top - 0.15, c.z); group.add(m); ghosts.push(m);
      collider(c.x - w / 2, top - 0.3, c.z - d / 2, c.x + w / 2, top, c.z + d / 2);
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + 2.2;
    }
    roof({ gap: R(1.8, 2.3), dy: R(-0.3, 0.3) });
  }

  // grades de laser que ligam e desligam
  function laser() {
    hint('laser', 'Grade de <b>laser</b>: passe quando apagar', s - 3);
    const info = roof({ L: R(15, 18), W: R(7, 9), props: false });
    const k = 2 + (D > 0.6 ? 1 : 0);
    const [dx, dz] = dir();
    for (let i = 0; i < k; i++) {
      const a = info.s0 + 4 + i * ((info.L - 8) / Math.max(1, k - 1));
      for (const sg of [-1, 1]) {
        const q = P(a, info.lat + sg * (info.W / 2 - 0.2));
        add('dark', plainBox(0.25, 2.6, 0.25, q.x, info.top + 1.3, q.z));
        pole(q.x, q.z, info.top, 2.6, 0.14);
      }
      const c = P(a, info.lat);
      const beams = new THREE.Group();
      const [w, d] = dims(0.05, info.W - 0.4);
      for (const hy of [0.3, 0.85, 1.4, 1.95, 2.45]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), M.laser); b.position.set(c.x, info.top + hy, c.z); beams.add(b); }
      group.add(beams);
      hazards.push({ type: 'laser', c: new THREE.Vector3(c.x, info.top, c.z), dx, dz, half: (info.W - 0.4) / 2, y0: info.top - 0.2, y1: info.top + 2.6,
        mesh: beams, per: R(2.6, 3.2) * (1 - 0.15 * D), ph: i * 0.9, duty: 0.5 + 0.1 * D, on: true });
    }
  }

  // elevador de vidro até um telhado bem mais alto
  function elevator() {
    hint('elevador', 'Elevador de vidro: <b>suba nele</b>', s - 2);
    const gap = R(5.5, 6.3), lift = R(6, 8);
    const c = P(s + gap / 2, 0), y0 = top, per = R(5, 6) * (1 - 0.2 * D);
    for (const [u, v] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
      add('metal', new THREE.CylinderGeometry(0.05, 0.05, y0 + lift + 1.5 - BASE, 6).translate(c.x + u, (y0 + lift + 1.5 + BASE) / 2, c.z + v));
      pole(c.x + u, c.z + v, BASE, y0 + lift + 1.5 - BASE, 0.07);
    }
    makeMover(2.4, 0.3, 2.4, (t, o) => { const u = 0.5 - 0.5 * Math.cos((t / per) * Math.PI * 2); o.set(c.x, y0 + u * lift, c.z); }, M.glass, M.neonG);
    roof({ gap, dy: lift, gapSeed: false });
  }

  // ventilador gigante soprando para fora do telhado estreito
  function fan() {
    hint('vento', 'Ventilador gigante: <b>segure firme</b> contra o vento', s - 3);
    const info = roof({ L: R(16, 19), W: R(4.2, 5.0), dy: R(-0.3, 0.3), props: false });
    const sg = rnd() < 0.5 ? 1 : -1;
    const [dx, dz] = dir();
    const a = info.s0 + info.L / 2;
    const fp = P(a, info.lat - sg * (info.W / 2 + 1.6));
    const [fw, fd] = dims(3.2, 2.2);
    building(fp.x, fp.z, fw, fd, info.top + 0.6, { neon: 'neonR' });
    const fanG = new THREE.Group();
    fanG.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 12).rotateX(Math.PI / 2), M.dark));
    const blades = new THREE.Group();
    for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 0.06), M.metal); bl.position.y = 0.8; const piv = new THREE.Group(); piv.rotation.z = (k * Math.PI) / 2; piv.add(bl); blades.add(piv); }
    fanG.add(blades);
    fanG.add(new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.12, 8, 32), M.dark));
    fanG.position.set(fp.x, info.top + 2.4, fp.z);
    fanG.lookAt(fp.x + dz * sg, info.top + 2.4, fp.z - dx * sg);
    group.add(fanG);
    spinners.push({ type: 'fan', mesh: blades });
    const c = P(a, info.lat);
    winds.push({ c: new THREE.Vector3(c.x, info.top, c.z), dx, dz, half: info.L * 0.42, latHalf: info.W / 2 + 1, y0: info.top - 0.5, y1: info.top + 4.5,
      v: new THREE.Vector3(dz * sg, 0, -dx * sg).multiplyScalar(4.2 + 1.2 * D) });
  }

  // outdoors que giram: pule quando estiverem deitados
  function billboard() {
    hint('outdoor', 'Outdoors giram: pule quando estiverem <b>deitados</b>', s - 3);
    const [dx, dz] = dir();
    for (let i = 0; i < 3; i++) {
      const gap = R(2.0, 2.6) + 0.4 * D;
      top = Math.max(4, top + R(-0.3, 0.4));
      const s0 = s + gap, c = P(s0 + 1.6, 0);
      const [w, d] = dims(3.2, 2.6);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, d), M['mural' + (i % MURALS.length)]);
      mesh.position.set(c.x, top - 0.075, c.z); mesh.castShadow = true; group.add(mesh);
      add('dark', new THREE.CylinderGeometry(0.1, 0.1, top - 0.4 - BASE, 6).translate(c.x, (top - 0.4 + BASE) / 2, c.z));
      const b = collider(c.x - w / 2, top - 0.15, c.z - d / 2, c.x + w / 2, top, c.z + d / 2);
      spinners.push({ type: 'board', mesh, axis: new THREE.Vector3(dx, 0, dz), box: b, min: b.min.clone(), max: b.max.clone(), per: R(4.2, 5) * (1 - 0.15 * D), ph: i * 1.4 });
      seed(c.x, top + 1.2, c.z);
      pathPts.push(c);
      s = s0 + 3.2;
    }
    roof({ gap: R(2.0, 2.6), dy: R(-0.3, 0.3) });
  }

  // escalada longa (fase final): três paredões seguidos
  function longClimb() {
    hint('subida', 'Escalada longa até o topo — <b>não pare</b>', s - 3);
    for (let i = 0; i < 3; i++) roof({ gap: 0, dy: R(2.1, 2.5), L: R(4.5, 5.5), W: R(6, 8), props: false, seedsOn: i === 2 });
    roof({ gap: R(1.5, 2), dy: R(-0.4, 0.4), L: R(10, 12) });
  }

  // anel dourado de impulso (bônus)
  const ringGeo = new THREE.TorusGeometry(1.3, 0.13, 10, 36);
  function ringBoost() {
    hint('anel', 'Atravesse os <b>anéis dourados</b> para voar', s - 3);
    const gap = R(12, 15);
    const [dx, dz] = dir();
    const c = P(s + 1.8, 0), y = top + 1.5;
    const mesh = new THREE.Mesh(ringGeo, M.gold);
    mesh.position.set(c.x, y, c.z); mesh.rotation.y = Math.atan2(dx, dz); group.add(mesh);
    rings.push({ pos: new THREE.Vector3(c.x, y, c.z), dir: new THREE.Vector3(dx, 0, dz), r: 1.35, mesh, cd: 0 });
    for (let k = 1; k <= 4; k++) { const p = P(s + gap * k / 5, 0); seed(p.x, top + 2.5 + Math.sin((k / 5) * Math.PI) * 3, p.z); }
    roof({ gap, dy: R(0.5, 2.0), gapSeed: false });
  }

  // letra do nome da Tribo, fora da rota principal (posta no fim, onde não bate em nada)
  function letterSpot(hard) { letterReq.push({ hard, ox, oz, di, s0: last.s0, s1: last.s1, lat: last.lat, W: last.W, top: last.top, bi: last.bi, order: roofLog.length - 1 }); }
  const LETTER_COLS = [new THREE.Color(0.3, 2.6, 0.8), new THREE.Color(3, 2.2, 0.3), new THREE.Color(3, 0.4, 0.3)];
  const letterQueue = [...(def.letters || [])]; // índices de CRYPTORASTAS, na ordem do percurso
  const orbitGeo = new THREE.BufferGeometry();
  {
    const pos = [], col = [];
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI * 2, c = LETTER_COLS[j % 3];
      pos.push(Math.cos(a) * 0.95, Math.sin(a * 2) * 0.3, Math.sin(a) * 0.95); col.push(c.r, c.g, c.b);
    }
    orbitGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    orbitGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  const orbitOpts = { map: T.glowTex, size: 0.28 / Math.tan(THREE.MathUtils.degToRad(31)), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const orbitMat = new THREE.PointsMaterial({ ...orbitOpts, opacity: 0.9 });
  const orbitMatTaken = new THREE.PointsMaterial({ ...orbitOpts, opacity: 0.2 });
  function letterAt(x, y, z) {
    const idx = letterQueue.shift();
    if (idx == null) return;
    const ch = 'CRYPTORASTAS'[idx];
    const taken = !!(def.taken && def.taken.has(idx));
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: taken, opacity: taken ? 0.28 : 1, depthWrite: !taken });
    const mesh = new THREE.Mesh(letterGeo(ch), mat); g.add(mesh);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTex, color: new THREE.Color(2.2, 1.8, 0.5), transparent: true, opacity: taken ? 0.15 : 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(2.6); g.add(halo);
    // 6 brilhos girando em volta: um só objeto de pontos (antes 6 sprites = 6 draw calls por letra).
    // Tamanho em metros igual ao do sprite antigo (0,28 m) com a câmera de 62°: 0,28 / tan(31°).
    const orbit = new THREE.Points(orbitGeo, taken ? orbitMatTaken : orbitMat);
    g.add(orbit);
    g.position.set(x, y, z);
    group.add(g);
    letters.push({ idx, ch, pos: new THREE.Vector3(x, y, z), g, mesh, orbit, taken, got: false });
  }
  const overlaps = (c, w, d, skip) => buildings.some((b, i) => i !== skip && Math.abs(c.x - b.cx) < (w + b.w) / 2 + 1.2 && Math.abs(c.z - b.cz) < (d + b.d) / 2 + 1.2);
  function placeLetter(q) {
    const keep = { ox, oz, di };
    ox = q.ox; oz = q.oz; di = q.di;
    const a = (q.s0 + q.s1) / 2;
    let done = false;
    for (const sg of [1, -1]) {
      if (!q.hard) {
        // moderada: laje vizinha um pouco mais alta, a um pulo do telhado
        const c = P(a, q.lat + sg * (q.W / 2 + 2.0 + 2.0));
        const [w, d] = dims(4, 4);
        if (overlaps(c, w, d, q.bi)) continue;
        building(c.x, c.z, w, d, q.top + 1.1, { neon: 'neonY' });
        letterAt(c.x, q.top + 1.1 + 1.3, c.z);
      } else {
        // difícil: escala um muro colado e salta longe (com SHIFT) até um pilar isolado
        const c1 = P(a, q.lat + sg * (q.W / 2 + 1.5)), c2 = P(a, q.lat + sg * (q.W / 2 + 3 + 4.4 + 0.9));
        const [w1, d1] = dims(3.2, 3), [w2, d2] = dims(1.8, 1.8);
        if (overlaps(c1, w1, d1, q.bi) || overlaps(c2, w2, d2, q.bi)) continue;
        building(c1.x, c1.z, w1, d1, q.top + 2.4, { neon: 'neonR' });
        building(c2.x, c2.z, w2, d2, q.top + 2.4, { neon: 'neonY' });
        letterAt(c2.x, q.top + 2.4 + 1.3, c2.z);
      }
      done = true; break;
    }
    if (!done) {
      // sem espaço dos lados: pilar alto no canto do próprio telhado
      const c = P(q.s0 + 1.2, q.lat + q.W / 2 - 1.0);
      const h = q.hard ? 2.6 : 1.3;
      building(c.x, c.z, 1.5, 1.5, q.top + h, { neon: 'neonY' });
      letterAt(c.x, q.top + h + 1.3, c.z);
    }
    ox = keep.ox; oz = keep.oz; di = keep.di;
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
    for (const sx of [-4.3, 4.3]) { const q = P(along, sx); collider(q.x - 0.35, info.top, q.z - 0.35, q.x + 0.35, info.top + 1.2, q.z + 0.35); }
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

  // nome no roteiro → componente
  const CHUNKS = {
    roof: () => roof(), climb: climbChunk, pillars: () => pillars(), beam, mover: () => mover(), bounce, drop, gapLong, turn,
    CP: checkpoint, finish: finishChunk, tower, stairs, zig, leap, mover2: doubleMover,
    mureta, tanks: tankSteps, varal: pendulum, toldo: awning, drone, antena: antenna, giro: spinner, escuro: () => pillars({ blink: true }),
    liso: slipRoof, calha: gutter, telhas: crumble, raio: lightning, laser, elevador: elevator, vento: fan, outdoor: billboard,
    subida: longClimb, anel: ringBoost, baixo: lowGate, rasteira, cascata, postes, trampolins, piscante, letra: () => letterSpot(false), 'letra!': () => letterSpot(true),
  };
  const marks = [];
  for (const c of SEQ) {
    { const p = P(s, 0); marks.push({ type: c, pos: new THREE.Vector3(p.x, top, p.z), yaw: yawDir() }); }
    const fn = CHUNKS[c];
    if (!fn) { console.warn('trecho desconhecido:', c); continue; }
    fn();
  }
  // letras: os pontos marcados no roteiro ('letra', 'letra!') + o resto flutuando sobre telhados
  // espalhados pelo percurso, todas em ordem (C, R, Y, P…). Algumas pedem um pulinho.
  {
    const slots = letterReq.map((q) => ({ order: q.order, f: 0.5, run: () => placeLetter(q) }));
    const n = letterQueue.length - letterReq.length;
    const cand = roofLog.slice(1, -1).filter((r) => r.L >= 5);
    if (n > 0 && cand.length) {
      for (let i = 0; i < n; i++) {
        const j = ((i + 0.5) / n) * cand.length;
        const r = cand[Math.min(cand.length - 1, Math.floor(j))];
        const f = 0.25 + 0.5 * (j - Math.floor(j));
        const order = roofLog.indexOf(r);
        slots.push({ order, f, run: () => {
          const keep = { ox, oz, di };
          ox = r.ox; oz = r.oz; di = r.di;
          const p = P(r.s0 + r.L * f, r.lat + Math.sin(i * 2.1) * 1.2);
          // se houver obstáculo no telhado bem ali (caixa d'água, mureta…), a letra fica em cima dele
          let base = r.top;
          for (const bx of boxes) if (bx.min.x - 0.6 < p.x && p.x < bx.max.x + 0.6 && bx.min.z - 0.6 < p.z && p.z < bx.max.z + 0.6 && bx.max.y > base && bx.max.y < r.top + 3.5 && bx.min.y > r.top - 1) base = bx.max.y;
          letterAt(p.x, base + (i % 3 === 2 ? 2.6 : 1.5), p.z);
          ox = keep.ox; oz = keep.oz; di = keep.di;
        } });
      }
    }
    slots.sort((a, b) => a.order - b.order || a.f - b.f).forEach((sl) => sl.run());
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
  if (!def.float) {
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

  // BLOCKCHAIN: cubos de dados flutuando em volta do percurso (no lugar da cidade)
  if (CHAIN) {
    const cubes = [];
    const pad = 160;
    for (let i = 0; i < 1400 && cubes.length < 240; i++) {
      const x = R(minX - pad, maxX + pad), z = R(minZ - pad, maxZ + pad), sz = R(2.5, 11);
      if (distCourse(x, z) < 14 + sz) continue;
      cubes.push({ x, y: R(-25, 75), z, sz, k: Math.floor(rnd() * CT.length) % CT.length, e: Math.floor(rnd() * 3) % 3 });
    }
    const m4c = new THREE.Matrix4(), q0 = new THREE.Quaternion();
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (let k = 0; k < CT.length; k++) {
      const list = cubes.filter((c) => c.k === k);
      if (!list.length) continue;
      const mat = new THREE.MeshStandardMaterial({ map: CT[k], emissiveMap: CT[k], emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.4, metalness: 0.4 });
      const im = new THREE.InstancedMesh(box, mat, list.length);
      list.forEach((c, i) => im.setMatrixAt(i, m4c.compose(new THREE.Vector3(c.x, c.y, c.z), q0, new THREE.Vector3(c.sz, c.sz, c.sz))));
      group.add(im);
    }
    // arestas de neon dos cubos (verde, amarelo, vermelho)
    // (montadas aqui: a junção por material do percurso já aconteceu)
    const edgeKeys = ['neonG', 'neonY', 'neonR'], parts = [[], [], []];
    for (const c of cubes) {
      const h = c.sz / 2 + 0.04, t = Math.max(0.08, c.sz * 0.025), L = parts[c.e];
      for (const [sx, sz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        L.push(plainBox(t, c.sz + t, t, c.x + sx * h, c.y, c.z + sz2 * h));
        L.push(plainBox(c.sz + t, t, t, c.x, c.y + sx * h, c.z + sz2 * h));
        L.push(plainBox(t, t, c.sz + t, c.x + sx * h, c.y + sz2 * h, c.z));
      }
    }
    parts.forEach((L, i) => {
      if (!L.length) return;
      group.add(new THREE.Mesh(mergeGeometries(L, false), M[edgeKeys[i]]));
      L.forEach((x) => x.dispose());
    });
  }

  // chão (ruas com luz) — no bônus não há cidade embaixo, só nuvens
  if (!def.float) {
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
  let flagTick = 0;
  // longe da câmera (> NEAR m) giro e ondulação não aparecem: sementes e bandeiras distantes só são
  // recalculadas de vez em quando (as fases têm até ~450 sementes; recalcular todas por quadro pesava no celular)
  const NEAR2 = 70 * 70;
  let farTick = 0;
  function update(dt, t, eye) {
    for (const mv of movers) placeMover(mv, t, false);
    const farTurn = (farTick++ % 8) === 0;
    for (let i = 0; i < seeds.length; i++) {
      const sd = seeds[i];
      if (eye && !farTurn && !sd.pop && (sd.pos.x - eye.x) ** 2 + (sd.pos.z - eye.z) ** 2 > NEAR2) continue;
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
    // bandeiras: cada uma ondula em quadros alternados (metade do custo; recalcular as normais pesava no celular)
    flagTick++;
    for (let fi = 0; fi < flags.length; fi++) {
      const cp = flags[fi];
      const targetY = cp.active ? 3.4 : 1.2;
      cp.raise += (targetY - cp.raise) * Math.min(1, dt * 3);
      cp.flag.position.y = cp.pos.y + cp.raise;
      if ((fi + flagTick) % 2) continue;
      if (eye && (cp.pos.x - eye.x) ** 2 + (cp.pos.z - eye.z) ** 2 > NEAR2) continue;
      const pa = cp.flag.geometry.attributes.position;
      const amp = cp.active ? 0.16 : 0.07;
      for (let i = 0; i < pa.count; i++) {
        const x = cp.base[i * 3], y = cp.base[i * 3 + 1];
        pa.setXYZ(i, x, y, Math.sin(x * 3.2 - t * 6 + y * 0.8) * amp * (x / 1.8));
      }
      pa.needsUpdate = true;
      cp.flag.geometry.computeVertexNormals();
    }
    for (const pd of pads) {
      pd.t = Math.max(0, pd.t - dt * 3);
      if (pd.ring) pd.ring.scale.setScalar(1 + pd.t * 0.6);
      pd.mesh.scale.y = pd.sy * (1 - pd.t * 0.5);
    }
    if (finish) finish.arch.children.forEach((c, i) => { if (c.geometry.type === 'TorusGeometry') c.rotation.z = Math.sin(t * 1.5 + i) * 0.03; });

    // drones, lasers
    for (const hz of hazards) {
      if (hz.type === 'cone') {
        hz.fn(t, hz.pos); hz.mesh.position.copy(hz.pos);
        for (const ro of hz.mesh.userData.rotors) ro.rotation.y += dt * 40;
      } else if (hz.type === 'laser') {
        const u = ((((t + hz.ph) % hz.per) + hz.per) % hz.per) / hz.per;
        hz.on = u < hz.duty;
        // pisca antes de ligar: aviso
        hz.mesh.visible = hz.on || (u > 0.88 && Math.sin(t * 60) > 0);
      }
    }
    M.blink.color.setRGB(Math.sin(t * 4) > 0.2 ? 3 : 0.25, 0.15, 0.08);
    for (const sp of spinners) {
      if (sp.type === 'fan') sp.mesh.rotation.z += dt * 9;
      else if (sp.type === 'board') {
        const u = ((((t + sp.ph) % sp.per) + sp.per) % sp.per) / sp.per;
        let ang = 0;
        if (u > 0.62) { const k = (u - 0.62) / 0.38; ang = Math.PI * k * k * (3 - 2 * k); }
        else if (u > 0.5) ang = Math.sin(t * 50) * 0.03; // tremida de aviso
        sp.mesh.quaternion.setFromAxisAngle(sp.axis, ang);
        if (Math.abs(Math.sin(ang)) > 0.35) { sp.box.min.set(FAR, FAR, FAR); sp.box.max.set(FAR, FAR, FAR); }
        else { sp.box.min.copy(sp.min); sp.box.max.copy(sp.max); }
      }
    }
    for (const cr of crumbles) {
      if (cr.t < 0) continue;
      cr.t += dt;
      if (cr.t < 0.55) cr.mesh.position.set(cr.home.x + (Math.random() - 0.5) * 0.08, cr.home.y, cr.home.z + (Math.random() - 0.5) * 0.08);
      else {
        if (cr.box.min.x !== FAR) { cr.box.min.set(FAR, FAR, FAR); cr.box.max.set(FAR, FAR, FAR); }
        cr.v += 22 * dt; cr.mesh.position.y -= cr.v * dt; cr.mesh.rotation.x += dt * 1.5;
        cr.mesh.visible = cr.t < 3;
      }
    }
    for (const bl of blinkers) {
      const u = ((((t + bl.ph) % bl.per) + bl.per) % bl.per) / bl.per;
      const on = u < bl.duty;
      bl.mesh.visible = on && !(u > bl.duty - 0.2 && Math.sin(t * 38) < 0); // pisca antes de sumir: aviso
      if (on) { bl.box.min.copy(bl.min); bl.box.max.copy(bl.max); } else { bl.box.min.set(FAR, FAR, FAR); bl.box.max.set(FAR, FAR, FAR); }
    }
    for (const r of rings) { r.mesh.rotation.z += dt * 1.2; r.cd = Math.max(0, r.cd - dt); }
    // relâmpago: revela as plataformas escondidas
    if (def.lightning) {
      flashWait -= dt;
      if (flashWait <= 0) { flashWait = 3.2 + Math.random() * 2.8; flash = 1; if (api.onFlash) api.onFlash(); }
      flash = Math.max(0, flash - dt * 1.4);
    }
    M.ghost.opacity = def.lightning ? 0.1 + 0.9 * Math.min(1, flash * 1.6) : 0.1;
    for (const L of letters) {
      L.g.rotation.y = t * 1.6 + L.idx;
      L.g.position.y = L.pos.y + Math.sin(t * 2 + L.idx) * 0.15;
      L.orbit.rotation.y = -t * 2.4;
      L.g.visible = !api.lettersOff && !L.got;
    }
  }
  let flash = 0, flashWait = 2.5;

  // perigo na posição do jogador (pés em p): drone ou laser ligado
  function hazardAt(p) {
    for (const hz of hazards) {
      if (p.y < hz.y0 || p.y > hz.y1) continue;
      if (hz.type === 'cone') {
        const k = 1 - (p.y + 0.9 - hz.y0) / (hz.y1 - hz.y0);
        const r = hz.r * Math.max(0.25, k) * 0.9;
        if ((p.x - hz.pos.x) ** 2 + (p.z - hz.pos.z) ** 2 < r * r) return hz;
      } else if (hz.type === 'laser' && hz.on) {
        const rx = p.x - hz.c.x, rz = p.z - hz.c.z;
        const along = rx * hz.dx + rz * hz.dz, lat = rx * hz.dz - rz * hz.dx;
        if (Math.abs(along) < 0.4 && Math.abs(lat) < hz.half) return hz;
      }
    }
    return null;
  }
  const windV = new THREE.Vector3();
  function windAt(p, t) {
    windV.set(0, 0, 0);
    for (const w of winds) {
      if (p.y < w.y0 || p.y > w.y1) continue;
      const rx = p.x - w.c.x, rz = p.z - w.c.z;
      const along = rx * w.dx + rz * w.dz, lat = rx * w.dz - rz * w.dx;
      if (Math.abs(along) < w.half && Math.abs(lat) < w.latHalf + 3) windV.addScaledVector(w.v, 0.75 + 0.25 * Math.sin(t * 2.3));
    }
    return windV;
  }
  // pisou numa telha solta: começa a tremer
  function stepOn(box) { if (box && box.crumble && box.crumble.t < 0) { box.crumble.t = 0; return true; } return false; }
  function resetDynamic() {
    for (const cr of crumbles) { cr.t = -1; cr.v = 0; cr.box.min.copy(cr.min); cr.box.max.copy(cr.max); cr.mesh.position.copy(cr.home); cr.mesh.rotation.set(0, 0, 0); cr.mesh.visible = true; }
  }
  function ringAt(p) {
    for (const r of rings) {
      if (r.cd > 0) continue;
      const dx = p.x - r.pos.x, dy = p.y + 0.9 - r.pos.y, dz = p.z - r.pos.z;
      const along = dx * r.dir.x + dz * r.dir.z;
      if (Math.abs(along) < 0.7 && dx * dx + dy * dy + dz * dz - along * along < (r.r + 0.2) ** 2) { r.cd = 1; return r; }
    }
    return null;
  }
  function resetLetters() { for (const L of letters) L.got = false; }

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
      if (o.isInstancedMesh) o.dispose(); // libera os buffers de instância na GPU
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    });
    for (const m of mats) {
      // texturas clonadas aqui (cidade de fundo, rua) são da fase; as de T são compartilhadas
      for (const k of ['map', 'emissiveMap']) if (m[k] && !Object.values(T).includes(m[k]) && m[k] !== T.facade.map && m[k] !== T.facade.emissive && m[k] !== T.street.map && m[k] !== T.street.emissive && !T.murals.includes(m[k])) texs.add(m[k]);
      m.dispose();
    }
    for (const t of texs) t.dispose();
    orbitGeo.dispose(); orbitMat.dispose(); orbitMatTaken.dispose(); // compartilhados (podem não estar na cena)
    if (def.murals) def.murals.forEach((t) => t.dispose()); // murais desta fase
    if (CT) CT.forEach((t) => t.dispose());
    linkGeo.dispose();
  }

  const api = {
    boxes, solids, marks, seeds, checkpoints, hints, finish, start: startInfo, center, length, dispose, group,
    update, takeSeed, resetSeeds, activateCP, resetCPs, bouncePad, pathPts,
    letters, hazardAt, windAt, stepOn, resetDynamic, ringAt, resetLetters, onFlash: null,
    get flash() { return flash; },
    resetHints() { hints.forEach((h) => (h.done = false)); },
  };
  return api;
}

// ---------- letras pixeladas (voxels 5×7) ----------
const FONT = {
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
};
const ROWCOL = [[0.25, 2.8, 0.8], [0.25, 2.8, 0.8], [3, 2.3, 0.3], [3, 2.3, 0.3], [3, 2.3, 0.3], [3, 0.45, 0.3], [3, 0.45, 0.3]];
function letterGeo(ch) {
  const rows = FONT[ch] || FONT.O, v = 0.17, parts = [];
  rows.forEach((row, r) => [...row].forEach((c, k) => {
    if (c !== '#') return;
    const g = new THREE.BoxGeometry(v * 0.96, v * 0.96, v * 1.4).translate((k - 2) * v, (3 - r) * v, 0);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) col.set(ROWCOL[r], i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }));
  const m = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return m;
}

