// Retarget das animações VoxEdit (ME002) para o esqueleto Mixamo da skin rasta (Tripo)
// e gravação direto no GLB, preservando malha, skin e texturas.
//   node retarget.mjs entrada.glb me002.json saida.glb [game|full]
import * as THREE from 'three';
import fs from 'node:fs';

const [inGlb, voxJson, outGlb, mode = 'game'] = process.argv.slice(2);
const FPS = 24;

// ---------- lê GLB ----------
const buf = fs.readFileSync(inGlb);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString());
const binStart = 20 + jsonLen;
const binLen = buf.readUInt32LE(binStart);
const binOld = buf.subarray(binStart + 8, binStart + 8 + binLen);

const nodes = gltf.nodes;
const parentOf = new Array(nodes.length).fill(-1);
nodes.forEach((n, i) => (n.children || []).forEach((c) => (parentOf[c] = i)));
const byName = {};
nodes.forEach((n, i) => { byName[(n.name || '').replace(/^mixamorig:?/, '')] = i; });

const restL = nodes.map((n) => ({
  t: new THREE.Vector3().fromArray(n.translation || [0, 0, 0]),
  q: new THREE.Quaternion().fromArray(n.rotation || [0, 0, 0, 1]),
  s: new THREE.Vector3().fromArray(n.scale || [1, 1, 1]),
}));
const restW = new Array(nodes.length);
function worldRest(i) {
  if (restW[i]) return restW[i];
  const m = new THREE.Matrix4().compose(restL[i].t, restL[i].q, restL[i].s);
  if (parentOf[i] >= 0) m.premultiply(worldRest(parentOf[i]).m);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(p, q, s);
  return (restW[i] = { m, p, q });
}
nodes.forEach((_, i) => worldRest(i));

const skin = gltf.skins[0];
const joints = skin.joints;
// ordem pai-antes-de-filho
const jointSet = new Set(joints);
const ordered = [];
(function walk(i) { if (jointSet.has(i)) ordered.push(i); (nodes[i].children || []).forEach(walk); })(gltf.scenes[0].nodes[0]);

// ---------- VoxEdit ----------
const V = JSON.parse(fs.readFileSync(voxJson, 'utf8'));
const vb = V.bones;
const vIdx = {}; vb.forEach((b, i) => (vIdx[b.name] = i));
function sample(keys, f) {
  if (keys.length === 1) return keys[0][1];
  if (f <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (f >= last[0]) return last[1];
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (f <= b[0]) { const a = keys[i - 1]; const t = (f - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; }
  }
  return last[1];
}
const ROOTQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // frente VoxEdit -> +Z
const _e = new THREE.Euler();
function voxPose(anim, f) {
  const W = [];
  anim.tracks.forEach((tr, i) => {
    const p = new THREE.Vector3(sample(tr[0], f), sample(tr[1], f), -sample(tr[2], f));
    _e.set(-sample(tr[3], f), -sample(tr[4], f), sample(tr[5], f), 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(_e);
    const par = vb[i].parent;
    const pq = par < 0 ? ROOTQ : W[par].q;
    const pp = par < 0 ? new THREE.Vector3() : W[par].p;
    W.push({ p: p.applyQuaternion(pq).add(pp), q: pq.clone().multiply(q) });
  });
  return W;
}

// ---------- mapeamento ----------
const MAP = {
  Hip: 'Hips', Belly: 'Spine', Chest: 'Spine2', Head: 'Head',
  Left_Arm: 'LeftArm', Left_Forearm: 'LeftForeArm', Left_Hand: 'LeftHand',
  Right_Arm: 'RightArm', Right_Forearm: 'RightForeArm', Right_Hand: 'RightHand',
  Left_Thigh: 'LeftUpLeg', Left_Leg: 'LeftLeg', Left_Foot: 'LeftFoot',
  Right_Thigh: 'RightUpLeg', Right_Leg: 'RightLeg', Right_Foot: 'RightFoot',
};
// direção de referência de cada segmento (osso -> filho); folhas herdam o alinhamento do pai
const DIR = {
  Hip: ['Belly', 'Spine'], Belly: ['Chest', 'Spine1'], Chest: ['Head', 'Neck'],
  Left_Arm: ['Left_Forearm', 'LeftForeArm'], Left_Forearm: ['Left_Hand', 'LeftHand'],
  Right_Arm: ['Right_Forearm', 'RightForeArm'], Right_Forearm: ['Right_Hand', 'RightHand'],
  Left_Thigh: ['Left_Leg', 'LeftLeg'], Left_Leg: ['Left_Foot', 'LeftFoot'],
  Right_Thigh: ['Right_Leg', 'RightLeg'], Right_Leg: ['Right_Foot', 'RightFoot'],
};
const INHERIT = { Head: 'Chest', Left_Hand: 'Left_Forearm', Right_Hand: 'Right_Forearm', Left_Foot: 'Left_Leg', Right_Foot: 'Right_Leg' };

const T = voxPose(V.anims.T, 0);
const align = {};
for (const vn of Object.keys(MAP)) {
  if (!DIR[vn]) continue;
  const [vChild, mChild] = DIR[vn];
  const dv = T[vIdx[vChild]].p.clone().sub(T[vIdx[vn]].p).normalize();
  const mi = byName[MAP[vn]], mc = byName[mChild];
  const dm = restW[mc].p.clone().sub(restW[mi].p).normalize();
  align[vn] = new THREE.Quaternion().setFromUnitVectors(dm, dv);
}
for (const [vn, from] of Object.entries(INHERIT)) align[vn] = align[from].clone();

// diagnóstico: lados e frente coerentes?
const lx = T[vIdx.Left_Arm].p.x, mlx = restW[byName.LeftArm].p.x;
console.log(`lado esquerdo: vox x=${lx.toFixed(2)}  mixamo x=${mlx.toFixed(3)}  ${Math.sign(lx) === Math.sign(mlx) ? 'OK' : 'INVERTIDO!'}`);
const hipRestP = restW[byName.Hips].p.clone();
const k = hipRestP.y / T[vIdx.Hip].p.y;
console.log(`quadril: mixamo ${hipRestP.y.toFixed(3)} / vox ${T[vIdx.Hip].p.y.toFixed(2)} -> escala ${k.toFixed(5)}`);

const vIdxForM = {};
for (const [vn, mn] of Object.entries(MAP)) vIdxForM[byName[mn]] = vIdx[vn];
const TinvQ = T.map((w) => w.q.clone().invert());

function retargetClip(anim) {
  const frames = Math.max(1, anim.frames);
  const times = [];
  const rot = new Map(ordered.map((j) => [j, []]));
  const hipsT = [];
  const hips = byName.Hips;
  for (let f = 0; f <= frames; f++) {
    times.push(f / FPS);
    const W = voxPose(anim, Math.min(f, anim.frames));
    const animW = new Map();
    for (const j of ordered) {
      const par = parentOf[j];
      const pq = animW.has(par) ? animW.get(par) : restW[par] ? restW[par].q : new THREE.Quaternion();
      let lq;
      if (j in vIdxForM) {
        const vi = vIdxForM[j];
        const vn = vb[vi].name;
        const target = W[vi].q.clone().multiply(TinvQ[vi]).multiply(align[vn]).multiply(restW[j].q);
        lq = pq.clone().invert().multiply(target);
        animW.set(j, target);
      } else {
        lq = restL[j].q.clone();
        animW.set(j, pq.clone().multiply(lq));
      }
      rot.get(j).push(lq.x, lq.y, lq.z, lq.w);
    }
    const hp = W[vIdx.Hip].p.clone().sub(T[vIdx.Hip].p).multiplyScalar(k).add(restL[hips].t);
    hipsT.push(hp.x, hp.y, hp.z);
  }
  // garante continuidade de sinal dos quaternions (evita giros de 360°)
  for (const arr of rot.values()) {
    for (let i = 4; i < arr.length; i += 4) {
      const d = arr[i] * arr[i - 4] + arr[i + 1] * arr[i - 3] + arr[i + 2] * arr[i - 2] + arr[i + 3] * arr[i - 1];
      if (d < 0) for (let c = 0; c < 4; c++) arr[i + c] = -arr[i + c];
    }
  }
  return { times, rot, hipsT };
}

// ---------- seleção ----------
const GAME = {
  idle: 'Idle 01', idle2: 'Idle 02', walk: 'Walk 01', run: 'Run 01', run2: 'Run 02',
  sprint: 'Sprint 01', sprint2: 'Sprint 02', jumpRise: 'Jump Rise 01', jumpHover: 'Jump Hover 01',
  jumpFall: 'Jump Fall 01', jumpFwdRise: 'JumpForward Rise 01', jumpFwdHover: 'JumpForward Hover 01',
  jumpFwdFall: 'JumpForward Fall 01', land: 'Land 01', fall: 'Fall 01', freeFall: 'Free Fall 01',
  climb: 'Climb 01', mantle: 'Mantle 01', edgeRecover: 'Edge Recover 01', slide: 'Slide 01',
  quickTurn: 'Quick Turn 01', runToIdle: 'Run To Idle 01', victory: 'Victory 01', cheer: 'Cheer 01',
  vibe: 'Vibe 01', danceShuffle: 'Dance Shuffle 01', wave: 'Wave 01', hi: 'Hi 01',
  getHit: 'Get Hit 01', stunned: 'Stunned 01', tpose: 'T',
};
const list = mode === 'full'
  ? Object.keys(V.anims).map((n) => [n.replace(/\s+/g, '_'), n])
  : Object.entries(GAME).filter(([, n]) => V.anims[n]);

// ---------- escreve no GLB ----------
const chunks = [];
let off = binOld.length;
const pad4 = (n) => (4 - (n % 4)) % 4;
{ const p = pad4(off); if (p) { chunks.push(Buffer.alloc(p)); off += p; } }
function addAccessor(arr, type, count, minmax) {
  const b = Buffer.from(new Float32Array(arr).buffer);
  const bv = gltf.bufferViews.length;
  gltf.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length });
  chunks.push(b); off += b.length;
  const acc = { bufferView: bv, componentType: 5126, count, type };
  if (minmax) { acc.min = [Math.min(...arr)]; acc.max = [Math.max(...arr)]; }
  gltf.accessors.push(acc);
  return gltf.accessors.length - 1;
}

// mantém os clipes originais do Tripo com nomes claros
(gltf.animations || []).forEach((a) => { a.name = 'tripo_' + a.name.replace(/\.\d+$/, ''); });
gltf.animations = gltf.animations || [];
for (const [name, src] of list) {
  const c = retargetClip(V.anims[src]);
  const n = c.times.length;
  const input = addAccessor(c.times, 'SCALAR', n, true);
  const t2 = [0, c.times[n - 1]];
  const input2 = addAccessor(t2, 'SCALAR', 2, true);
  const anim = { name, samplers: [], channels: [] };
  for (const [j, arr] of c.rot) {
    // osso parado (não mapeado): 2 chaves bastam
    const still = arr.every((v, i) => Math.abs(v - arr[i % 4]) < 1e-6);
    const out = still ? addAccessor([...arr.slice(0, 4), ...arr.slice(0, 4)], 'VEC4', 2) : addAccessor(arr, 'VEC4', n);
    anim.samplers.push({ input: still ? input2 : input, output: out, interpolation: 'LINEAR' });
    anim.channels.push({ sampler: anim.samplers.length - 1, target: { node: j, path: 'rotation' } });
  }
  const outT = addAccessor(c.hipsT, 'VEC3', n);
  anim.samplers.push({ input, output: outT, interpolation: 'LINEAR' });
  anim.channels.push({ sampler: anim.samplers.length - 1, target: { node: byName.Hips, path: 'translation' } });
  gltf.animations.push(anim);
}
const binNew = Buffer.concat([binOld, ...chunks]);
const binPad = Buffer.concat([binNew, Buffer.alloc(pad4(binNew.length))]);
gltf.buffers[0].byteLength = binPad.length;
gltf.asset.generator = 'Tripo + VoxEdit ME002 retarget (RASTAX ME003)';
let js = Buffer.from(JSON.stringify(gltf));
js = Buffer.concat([js, Buffer.alloc(pad4(js.length), 0x20)]);
const total = 12 + 8 + js.length + 8 + binPad.length;
const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.write('JSON', 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binPad.length, 0); bh.write('BIN\0', 4);
fs.writeFileSync(outGlb, Buffer.concat([head, jh, js, bh, binPad]));
console.log(`${list.length} clipes VoxEdit + ${gltf.animations.length - list.length} originais -> ${outGlb} (${(total / 1048576).toFixed(2)} MB)`);
