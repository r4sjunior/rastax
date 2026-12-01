// GLB com skin → GLB com 15 malhas no padrão R15 (uma por membro) + JSON com as juntas.
// Uso: node rig-r15.mjs <entrada.glb> <saida.glb>   (precisa de @gltf-transform/* e pngjs)
// - aplica a pose de repouso do skin (vértices no mundo)
// - cada triângulo vai para o membro do osso de maior peso
// - braços apontando para baixo (o R15 descansa assim), de frente para −Z, pés em y = 0
// - altura final 5,4 (o importador lê 1 unidade = 1 stud; 1,8 m × 3 studs/m como no jogo web)
// - cor de vértice vira textura-paleta (o importador do Roblox ignora COLOR_0)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import fs from 'node:fs';

const HEIGHT = 5.4;
const [src, dst] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();

// ---------- osso → membro R15 e osso → junta ----------
const PART_RULES = [
  [/Left_?Hand|LeftHand/i, 'LeftHand'], [/Right_?Hand|RightHand/i, 'RightHand'],
  [/Left_?Fore_?Arm/i, 'LeftLowerArm'], [/Right_?Fore_?Arm/i, 'RightLowerArm'],
  [/Left_?Arm$/i, 'LeftUpperArm'], [/Right_?Arm$/i, 'RightUpperArm'],
  [/Left_?(Foot|Toe)/i, 'LeftFoot'], [/Right_?(Foot|Toe)/i, 'RightFoot'],
  [/Left_?Leg$/i, 'LeftLowerLeg'], [/Right_?Leg$/i, 'RightLowerLeg'],
  [/Left_?(Thigh|UpLeg)/i, 'LeftUpperLeg'], [/Right_?(Thigh|UpLeg)/i, 'RightUpperLeg'],
  [/Smoke/i, 'Head'], [/Head|Neck/i, 'Head'],
  [/Chest|Belly|Spine1|Spine2|Shoulder/i, 'UpperTorso'],
  [/.*/, 'LowerTorso'],
];
const partOf = (name) => PART_RULES.find(([re]) => re.test(name))[1];
// junta = posição do osso que começa o membro (Motor6D fica no membro filho)
const JOINT_BONE = {
  LowerTorso: /^(mixamorig:)?(Hips?)$/i, UpperTorso: /^(mixamorig:)?(Belly|Spine1)$/i, Head: /^(mixamorig:)?(Neck|Head)$/i,
  LeftUpperArm: /Left_?Arm$/i, LeftLowerArm: /Left_?Fore_?Arm$/i, LeftHand: /Left_?Hand$/i,
  RightUpperArm: /Right_?Arm$/i, RightLowerArm: /Right_?Fore_?Arm$/i, RightHand: /Right_?Hand$/i,
  LeftUpperLeg: /Left_?(Thigh|UpLeg)$/i, LeftLowerLeg: /Left_?Leg$/i, LeftFoot: /Left_?Foot$/i,
  RightUpperLeg: /Right_?(Thigh|UpLeg)$/i, RightLowerLeg: /Right_?Leg$/i, RightFoot: /Right_?Foot$/i,
};
const PARTS = Object.keys(JOINT_BONE);

// ---------- matrizes 4x4 (coluna) ----------
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const xf = (m, v, w = 1) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b) => a.map((v, i) => v + b[i]);
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// rotação mínima que leva a direção u para v (Rodrigues), como função
const rotFromTo = (u, v) => {
  u = norm(u); v = norm(v);
  const ax = cross(u, v), s = Math.hypot(...ax), c = dot(u, v);
  if (s < 1e-6) return (p) => p.slice();
  const k = ax.map((x) => x / s);
  return (p) => { const kxp = cross(k, p), kdp = dot(k, p); return [0, 1, 2].map((i) => p[i] * c + kxp[i] * s + k[i] * kdp * (1 - c)); };
};

// ---------- pose de repouso com o skin ----------
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const ibm = skin.getInverseBindMatrices();
const skinMats = joints.map((j, i) => mul(j.getWorldMatrix(), ibm.getElement(i, [])));
const bonePos = Object.fromEntries(joints.map((j) => { const w = j.getWorldMatrix(); return [j.getName(), [w[12], w[13], w[14]]]; }));

// ---------- braços para baixo pelo próprio skin ----------
// Girar o braço já cortado deixa para trás os triângulos do ombro que pertencem ao tronco
// (pontas e rasgos). Girando os ossos antes do skinning, os vértices de peso misto se
// deformam suaves e o corte por membro sai limpo. (ARMS=rigido volta ao método antigo.)
// STATIC=1: pose original (T), sem abaixar braços nem sobrepor — para o auto-setup de avatar do Studio
const STATIC = !!process.env.STATIC;
const ARMS_SKIN = !STATIC && process.env.ARMS !== 'rigido';
if (ARMS_SKIN) {
  const names = joints.map((j) => j.getName());
  const byRe = (re) => names.find((n) => re.test(n));
  const subtree = (name) => { const out = new Set(); const walk = (n) => { out.add(n.getName()); n.listChildren().forEach(walk); }; walk(joints[names.indexOf(name)]); return out; };
  const pivotMat = (R, P) => { const c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(R); const t = sub(P, R(P)); return [...c[0], 0, ...c[1], 0, ...c[2], 0, ...t, 1]; };
  for (const side of ['Left', 'Right']) {
    const an = byRe(JOINT_BONE[side + 'UpperArm']), fn = byRe(JOINT_BONE[side + 'LowerArm']), hn = byRe(JOINT_BONE[side + 'Hand']);
    const S = bonePos[an], E = bonePos[fn], W = bonePos[hn];
    const RU = rotFromTo(sub(E, S), [0, -1, 0]);
    const D1 = pivotMat(RU, S);
    const E2 = xf(D1, E), W1 = xf(D1, W);
    const D2 = mul(pivotMat(rotFromTo(sub(W1, E2), [0, -1, 0]), E2), D1);
    const armSet = subtree(an), foreSet = subtree(fn);
    joints.forEach((j, i) => {
      const n = j.getName();
      if (!armSet.has(n)) return;
      const D = foreSet.has(n) ? D2 : D1;
      skinMats[i] = mul(D, skinMats[i]);
      bonePos[n] = xf(D, bonePos[n]);
    });
  }
}
const jointPartIdx = joints.map((j) => PARTS.indexOf(partOf(j.getName())));
const jointPos = {};
for (const p of PARTS) {
  const name = joints.map((j) => j.getName()).find((n) => JOINT_BONE[p].test(n));
  if (!name) throw new Error('sem osso para ' + p);
  jointPos[p] = bonePos[name];
}

// Malhas: a principal (maior) + extras opacas com textura própria (cigarro, cachimbo), que entram
// numa faixa de atlas no pé da textura principal (o MeshPart do Roblox tem uma textura só).
// Malhas translúcidas (fumaça com ossos Smoke_*) ficam de fora: no Roblox viram ParticleEmitter
// na brasa (info.fx.ember), achada pelos texels emissivos das extras.
const meshNode = root.listNodes().find((n) => n.getMesh() && n.getSkin());
const allPrims = meshNode.getMesh().listPrimitives();
const prim = allPrims.reduce((a, b) => (b.getAttribute('POSITION').getCount() > a.getAttribute('POSITION').getCount() ? b : a));
const extras = allPrims.filter((p) => p !== prim && p.getMaterial()?.getAlphaMode() !== 'BLEND');
const skipped = allPrims.filter((p) => p !== prim && !extras.includes(p));
const UV = prim.getAttribute('TEXCOORD_0'), COL = prim.getAttribute('COLOR_0');
const decodeImg = (tex) => (tex.getMimeType() === 'image/png' ? PNG.sync.read(Buffer.from(tex.getImage())) : jpeg.decode(Buffer.from(tex.getImage()), { useTArray: true }));
const sampleImg = (im, uv) => { const x = Math.min(im.width - 1, Math.floor(uv[0] * im.width)), y = Math.min(im.height - 1, Math.floor(uv[1] * im.height)); return [...im.data.slice((y * im.width + x) * 4, (y * im.width + x) * 4 + 3)]; };
const STRIP = extras.length ? 16 / 1024 : 0; // fração da textura reservada para a faixa
const vtx = []; // por vértice: pos, nrm, peso por membro, uv, cor
const triV = [];
const emberV = [];
allPrims.forEach((pr) => {
  if (skipped.includes(pr)) return;
  const A = (s) => pr.getAttribute(s);
  const POS = A('POSITION'), NRM = A('NORMAL'), JNT = A('JOINTS_0'), WGT = A('WEIGHTS_0'), PUV = A('TEXCOORD_0'), PCOL = A('COLOR_0');
  const ei = extras.indexOf(pr);
  const em = ei >= 0 && pr.getMaterial().getEmissiveTexture() ? decodeImg(pr.getMaterial().getEmissiveTexture()) : null;
  const base = vtx.length;
  for (let i = 0; i < POS.getCount(); i++) {
    const p = POS.getElement(i, []), n = NRM ? NRM.getElement(i, []) : [0, 1, 0];
    const ji = JNT.getElement(i, []), wi = WGT.getElement(i, []);
    let P = [0, 0, 0], N = [0, 0, 0];
    const partW = new Array(PARTS.length).fill(0);
    for (let k = 0; k < 4; k++) {
      if (!wi[k]) continue;
      P = add(P, xf(skinMats[ji[k]], p).map((v) => v * wi[k]));
      N = add(N, xf(skinMats[ji[k]], n, 0).map((v) => v * wi[k]));
      partW[jointPartIdx[ji[k]]] += wi[k];
    }
    let uv = PUV ? PUV.getElement(i, []) : [0, 0];
    if (em && Math.max(...sampleImg(em, uv)) > 64) emberV.push(base + i);
    // principal: encolhe em v para abrir a faixa; extra: vai para a sua fatia da faixa
    uv = ei >= 0 ? [(ei + uv[0]) / extras.length, 1 - STRIP + uv[1] * STRIP] : [uv[0], uv[1] * (1 - STRIP)];
    vtx.push({ P, N: norm(N), partW, uv, col: PCOL ? PCOL.getElement(i, []) : null });
  }
  const idx = pr.getIndices();
  const n = (idx ? idx.getCount() : POS.getCount()) / 3;
  for (let t = 0; t < n; t++) triV.push([0, 1, 2].map((k) => base + (idx ? idx.getScalar(t * 3 + k) : t * 3 + k)));
});
const nTri = triV.length;
const vi = (t, k) => triV[t][k];
if (skipped.length) console.log('fora da malha:', skipped.map((p) => p.getMaterial()?.getName()).join(', '), '| brasa:', emberV.length, 'vértices');

// triângulo → membro de maior peso somado
const triPart = new Array(nTri);
for (let t = 0; t < nTri; t++) {
  const w = new Array(PARTS.length).fill(0);
  for (let k = 0; k < 3; k++) vtx[vi(t, k)].partW.forEach((x, j) => (w[j] += x));
  triPart[t] = w.indexOf(Math.max(...w));
}

// ---------- membros pela geometria ----------
// Alguns skins do Tripo (03, 04) põem o peso do antebraço/canela no osso vizinho: no R15 rígido a
// mão e a canela se soltam e a malha rasga ao animar. Dentro de cada cadeia (braço, perna) o membro
// sai da posição ao longo dos ossos (cotovelo, punho, joelho, tornozelo), e o tronco que desce
// abaixo do meio da coxa vira perna. (GEO=0 desliga.)
if (process.env.GEO !== '0') {
  const idx = (p) => PARTS.indexOf(p);
  const proj = (c, a, b) => { const ab = sub(b, a); return dot(sub(c, a), ab) / dot(ab, ab); };
  let moved = 0;
  for (let t = 0; t < nTri; t++) {
    const c = [0, 1, 2].map((a) => (vtx[vi(t, 0)].P[a] + vtx[vi(t, 1)].P[a] + vtx[vi(t, 2)].P[a]) / 3);
    const p = PARTS[triPart[t]];
    let np = p;
    if (p === 'LowerTorso') {
      const L = jointPos.LeftUpperLeg, R = jointPos.RightUpperLeg;
      const midY = (L[1] + jointPos.LeftLowerLeg[1]) / 2;
      if (c[1] < midY) np = 'LeftUpperLeg';
    }
    // perna: o lado sai da posição (há skins com a coxa de um lado pesando no osso do outro)
    if (/Leg$|Foot$/.test(np)) {
      const L = jointPos.LeftUpperLeg, R = jointPos.RightUpperLeg;
      const side = Math.abs(c[0] - L[0]) < Math.abs(c[0] - R[0]) ? 'Left' : 'Right';
      np = np.replace(/^(Left|Right)/, side);
    }
    for (const side of ['Left', 'Right']) {
      const arm = [side + 'UpperArm', side + 'LowerArm', side + 'Hand'];
      if (arm.includes(np)) {
        const S = jointPos[arm[0]], E = jointPos[arm[1]], W = jointPos[arm[2]];
        np = proj(c, S, E) < 1 ? arm[0] : proj(c, E, W) < 1 ? arm[1] : arm[2];
      }
      const leg = [side + 'UpperLeg', side + 'LowerLeg', side + 'Foot'];
      if (leg.includes(np)) {
        const K = jointPos[leg[1]], A = jointPos[leg[2]];
        np = c[1] > K[1] ? leg[0] : c[1] > A[1] ? leg[1] : leg[2];
      }
    }
    if (np !== p) { triPart[t] = idx(np); moved++; }
  }
  const h = {}; triPart.forEach((p) => (h[PARTS[p]] = (h[PARTS[p]] || 0) + 1));
  console.log('geometria:', moved, 'triângulos trocados |', PARTS.map((p) => `${p}=${h[p] || 0}`).join(' '));
}

// ---------- frente para −Z: o pé fica à frente do tornozelo ----------
let fz = 0, fc = 0;
for (let t = 0; t < nTri; t++) {
  const p = PARTS[triPart[t]];
  if (p !== 'LeftFoot' && p !== 'RightFoot') continue;
  for (let k = 0; k < 3; k++) { fz += vtx[vi(t, k)].P[2] - jointPos[p][2]; fc++; }
}
const faceFlip = fz / fc > 0; // de frente para +Z → gira 180° em Y
// mesmo lado: o braço esquerdo tem que ficar em −X depois do giro (frente −Z)
const toRbx = (p) => (faceFlip ? [-p[0], p[1], -p[2]] : p.slice());

// aplica o giro a tudo
for (const v of vtx) { v.P = toRbx(v.P); v.N = toRbx(v.N); }
for (const p of PARTS) jointPos[p] = toRbx(jointPos[p]);
if (jointPos.LeftUpperArm[0] > 0) throw new Error('lado trocado: braço esquerdo em +X');

const jointPos0 = Object.fromEntries(PARTS.map((p) => [p, jointPos[p].slice()])); // antes de abaixar os braços

// ---------- braços para baixo ----------
// cada membro guarda um transform rígido (pivô antigo → pivô novo, rotação)
const segXf = Object.fromEntries(PARTS.map((p) => [p, (v) => v]));
const segRot = Object.fromEntries(PARTS.map((p) => [p, (v) => v]));
// HEAD_YAW=graus: gira a cabeça em torno do pescoço (modelo cuja cabeça fica torta na pose de repouso)
{
  const hy = +(process.env.HEAD_YAW || 0) * Math.PI / 180;
  if (hy) {
    const c = Math.cos(hy), s = Math.sin(hy), J = jointPos.Head.slice();
    const R = (v) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
    segXf.Head = (v) => add(J, R(sub(v, J))); segRot.Head = R;
  }
}
for (const side of ARMS_SKIN || STATIC ? [] : ['Left', 'Right']) {
  const S = jointPos[side + 'UpperArm'], E = jointPos[side + 'LowerArm'], W = jointPos[side + 'Hand'];
  const RU = rotFromTo(sub(E, S), [0, -1, 0]);
  const E2 = add(S, RU(sub(E, S)));
  const RL = rotFromTo(sub(W, E), [0, -1, 0]);
  const W2 = add(E2, RL(sub(W, E)));
  segXf[side + 'UpperArm'] = (v) => add(S, RU(sub(v, S)));
  segXf[side + 'LowerArm'] = (v) => add(E2, RL(sub(v, E)));
  segXf[side + 'Hand'] = (v) => add(W2, RL(sub(v, W)));
  segRot[side + 'UpperArm'] = RU; segRot[side + 'LowerArm'] = RL; segRot[side + 'Hand'] = RL;
  jointPos[side + 'LowerArm'] = E2; jointPos[side + 'Hand'] = W2;
}

// monta os triângulos de cada membro (sem índice, já "unweld")
const parts = Object.fromEntries(PARTS.map((p) => [p, { pos: [], nrm: [], uv: [], col: [] }]));
for (let t = 0; t < nTri; t++) {
  const p = PARTS[triPart[t]], g = parts[p];
  for (let k = 0; k < 3; k++) {
    const i = vi(t, k), v = vtx[i];
    g.pos.push(segXf[p](v.P).slice()); g.nrm.push(norm(segRot[p](v.N)));
    if (UV) g.uv.push(v.uv);
    if (COL) g.col.push(v.col);
  }
}

// ---------- sobreposição nas juntas ----------
// Membros rígidos cortados bem na junta abrem uma cunha vazia quando dobram (joelho, cotovelo…).
// Os triângulos perto da junta vão também para o outro membro: ao dobrar, a cópia tampa o vão.
// (Com ARMS=rigido o ombro fica de fora: o afastamento do braço mede só a malha do próprio braço.)
const OVERLAP = STATIC ? [] : [
  ['LeftUpperLeg', 'LeftLowerLeg'], ['RightUpperLeg', 'RightLowerLeg'],
  ['LeftLowerLeg', 'LeftFoot'], ['RightLowerLeg', 'RightFoot'],
  ['LowerTorso', 'LeftUpperLeg'], ['LowerTorso', 'RightUpperLeg'],
  ['LeftUpperArm', 'LeftLowerArm'], ['RightUpperArm', 'RightLowerArm'],
  ['LeftLowerArm', 'LeftHand'], ['RightLowerArm', 'RightHand'],
  ...(ARMS_SKIN ? [['UpperTorso', 'LeftUpperArm'], ['UpperTorso', 'RightUpperArm'], ['UpperTorso', 'Head'], ['LowerTorso', 'UpperTorso']] : []),
];
{
  const ys = vtx.map((v) => v.P[1]);
  const H = Math.max(...ys) - Math.min(...ys);
  const R = 0.05 * H; // ~0,27 stud no tamanho final
  const extra = Object.fromEntries(PARTS.map((p) => [p, []]));
  for (let t = 0; t < nTri; t++) {
    const own = PARTS[triPart[t]];
    const c = [0, 1, 2].map((a) => (vtx[vi(t, 0)].P[a] + vtx[vi(t, 1)].P[a] + vtx[vi(t, 2)].P[a]) / 3);
    for (const [pa, ch] of OVERLAP) {
      if (own !== pa && own !== ch) continue;
      if (Math.hypot(...sub(c, jointPos0[ch])) > R) continue;
      extra[own === pa ? ch : pa].push(t);
    }
  }
  for (const p of PARTS) {
    const g = parts[p];
    for (const t of extra[p]) for (let k = 0; k < 3; k++) {
      const i = vi(t, k), v = vtx[i];
      g.pos.push(segXf[p](v.P).slice()); g.nrm.push(norm(segRot[p](v.N)));
      if (UV) g.uv.push(v.uv);
      if (COL) g.col.push(v.col);
    }
  }
  console.log('sobreposição:', PARTS.filter((p) => extra[p].length).map((p) => `${p}+${extra[p].length}`).join(' '));
}

// braço não pode entrar no tronco: afasta a cadeia do braço para fora, só o necessário.
// Usa percentis (não o extremo) e só o tronco na altura do braço: um voxel solto, dread ou
// manga presa no osso do ombro jogaria o braço longe do corpo.
const ext = (pts, f) => pts.reduce((m, v) => Math.max(m, f(v)), -Infinity);
const pct = (vals, q) => { const s = vals.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]; };
for (const side of ARMS_SKIN || STATIC ? [] : ['Left', 'Right']) { // com ARMS_SKIN o braço já desce no lugar certo; afastar abriria vão no ombro
  const sgn = side === 'Left' ? -1 : 1;
  const arm = parts[side + 'UpperArm'].pos;
  const y0 = -ext(arm, (v) => -v[1]), y1 = ext(arm, (v) => v[1]);
  // só da base até 65% da altura do braço: no topo fica o ombro, que pode sobrepor
  let torso = parts.UpperTorso.pos.filter((v) => v[1] >= y0 && v[1] <= y0 + 0.65 * (y1 - y0));
  if (torso.length < 30) torso = parts.UpperTorso.pos;
  const torsoOut = pct(torso.map((v) => sgn * v[0]), 0.9);
  const armIn = pct(arm.map((v) => sgn * v[0]), 0.03);
  const d = torsoOut - armIn;
  if (process.env.DEBUG) console.log(side, 'tronco x', [0.5, 0.75, 0.9, 0.97, 1].map((q) => pct(torso.map((v) => sgn * v[0]), q).toFixed(3)).join(' '), 'braço x', [0, 0.03, 0.5, 1].map((q) => pct(arm.map((v) => sgn * v[0]), q).toFixed(3)).join(' '), 'y', y0.toFixed(2), y1.toFixed(2), 'ombro', jointPos[side + 'UpperArm'].map((x) => x.toFixed(3)).join(','));
  console.log(`${side}: tronco ${torsoOut.toFixed(3)} braço ${armIn.toFixed(3)} → afasta ${Math.max(0, d).toFixed(3)}`);
  if (d > 0) {
    for (const p of ['UpperArm', 'LowerArm', 'Hand'].map((s) => side + s)) {
      for (const v of parts[p].pos) v[0] += sgn * d;
      jointPos[p] = [jointPos[p][0] + sgn * d, jointPos[p][1], jointPos[p][2]];
    }
  }
}

// ---------- escala e chão ----------
let minY = Infinity, maxY = -Infinity, cx = 0, cz = 0, cn = 0;
for (const p of PARTS) for (const v of parts[p].pos) { minY = Math.min(minY, v[1]); maxY = Math.max(maxY, v[1]); }
for (const v of parts.LowerTorso.pos) { cx += v[0]; cz += v[2]; cn++; }
cx /= cn; cz /= cn;
const sc = HEIGHT / (maxY - minY);
const fin = (v) => [(v[0] - cx) * sc, (v[1] - minY) * sc, (v[2] - cz) * sc];
for (const p of PARTS) { parts[p].pos = parts[p].pos.map(fin); jointPos[p] = fin(jointPos[p]); }

// ---------- novo documento ----------
const out = new (await import('@gltf-transform/core')).Document();
const buf = out.createBuffer();
const scene = out.createScene('Scene');
const oldMat = prim.getMaterial();
let mat;
let palette = null;
if (COL) {
  // paleta: uma célula por cor (cor do 1º vértice do triângulo)
  const key = (c) => c.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',');
  palette = new Map();
  for (const p of PARTS) { const c = parts[p].col; for (let i = 0; i < c.length; i += 3) { const k = key(c[i]); if (!palette.has(k)) palette.set(k, palette.size); } }
  const N = palette.size, G = Math.ceil(Math.sqrt(N)), CELL = 8, Wd = G * CELL;
  const png = new PNG({ width: Wd, height: Wd });
  const cols = [...palette.keys()].map((k) => k.split(',').map(Number));
  const toS = (v) => { v /= 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
  for (let y = 0; y < Wd; y++) for (let x = 0; x < Wd; x++) {
    const c = cols[Math.floor(y / CELL) * G + Math.floor(x / CELL)] || [0, 0, 0];
    const o = (y * Wd + x) * 4; png.data[o] = toS(c[0]); png.data[o + 1] = toS(c[1]); png.data[o + 2] = toS(c[2]); png.data[o + 3] = 255;
  }
  for (const p of PARTS) {
    const g = parts[p]; g.uv = [];
    for (let i = 0; i < g.col.length; i += 3) {
      const pi = palette.get(key(g.col[i])), u = ((pi % G) + 0.5) / G, v = (Math.floor(pi / G) + 0.5) / G;
      g.uv.push([u, v], [u, v], [u, v]);
    }
  }
  const tex = out.createTexture('palette').setImage(PNG.sync.write(png)).setMimeType('image/png');
  mat = out.createMaterial('voxel').setBaseColorTexture(tex).setRoughnessFactor(1).setMetallicFactor(0);
} else {
  mat = out.createMaterial('skin').setRoughnessFactor(oldMat?.getRoughnessFactor() ?? 1).setMetallicFactor(0);
  const bc = oldMat?.getBaseColorTexture();
  const nt = oldMat?.getNormalTexture();
  if (!extras.length) {
    if (bc) mat.setBaseColorTexture(out.createTexture('base').setImage(bc.getImage()).setMimeType(bc.getMimeType()));
    if (nt) mat.setNormalTexture(out.createTexture('normal').setImage(nt.getImage()).setMimeType(nt.getMimeType()));
  } else {
    // atlas: a textura principal encolhida em v (bilinear) + faixa embaixo com a textura de cada extra
    const atlas = (mainTex, extraImg) => {
      const im = decodeImg(mainTex), W = im.width, H = im.height, mainH = Math.round(H * (1 - STRIP));
      const o = Buffer.alloc(W * H * 4);
      for (let y = 0; y < mainH; y++) {
        const sy = ((y + 0.5) / mainH) * H - 0.5, y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(H - 1, y0 + 1), f = Math.max(0, sy - y0);
        for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) o[(y * W + x) * 4 + c] = Math.round(im.data[(y0 * W + x) * 4 + c] * (1 - f) + im.data[(y1 * W + x) * 4 + c] * f);
      }
      for (let y = mainH; y < H; y++) for (let x = 0; x < W; x++) {
        const e = Math.min(extras.length - 1, Math.floor((x / W) * extras.length));
        const ex = extraImg(e), uv = [((x / W) * extras.length - e), (y - mainH + 0.5) / (H - mainH)];
        const c = ex ? sampleImg(ex, uv) : [128, 128, 255];
        o.set([...c, 255], (y * W + x) * 4);
      }
      return jpeg.encode({ data: o, width: W, height: H }, 92).data;
    };
    if (bc) mat.setBaseColorTexture(out.createTexture('base').setImage(atlas(bc, (e) => { const t = extras[e].getMaterial().getBaseColorTexture(); return t ? decodeImg(t) : null; })).setMimeType('image/jpeg'));
    if (nt) mat.setNormalTexture(out.createTexture('normal').setImage(atlas(nt, () => null)).setMimeType('image/jpeg'));
  }
}

const info = { height: HEIGHT, parts: {}, joints: {} };
// brasa (cigarro/cachimbo): no Roblox vira luz + fumaça de partículas presas à cabeça
if (emberV.length) {
  const c = [0, 1, 2].map((a) => emberV.reduce((s, i) => s + vtx[i].P[a], 0) / emberV.length);
  info.fx = { ember: fin(segXf.Head(c)).map((v) => +v.toFixed(4)) };
}
let tris = 0;
for (const p of PARTS) {
  const g = parts[p];
  if (!g.pos.length) { if (STATIC) continue; throw new Error('membro vazio: ' + p); }
  // dupla face: Tripo tem trechos com a face virada para dentro (o web usa DoubleSide; o MeshPart não).
  // Cada triângulo ganha uma cópia invertida com a normal oposta, então fica fechado e iluminado dos dois lados.
  for (const k of ['pos', 'nrm', 'uv', 'col']) {
    const a = g[k]; if (!a.length) continue; const n = a.length;
    for (let i = 0; i < n; i += 3) a.push(...[a[i], a[i + 2], a[i + 1]].map((v) => (k === 'nrm' ? v.map((x) => -x) : v)));
  }
  const acc = (type, arr) => out.createAccessor().setType(type).setArray(new Float32Array(arr.flat())).setBuffer(buf);
  const pr = out.createPrimitive().setAttribute('POSITION', acc('VEC3', g.pos)).setAttribute('NORMAL', acc('VEC3', g.nrm)).setMaterial(mat);
  if (g.uv.length) pr.setAttribute('TEXCOORD_0', acc('VEC2', g.uv));
  const m = out.createMesh(p).addPrimitive(pr);
  scene.addChild(out.createNode(p).setMesh(m));
  const mn = [0, 1, 2].map((k) => Math.min(...g.pos.map((v) => v[k]))), mx = [0, 1, 2].map((k) => Math.max(...g.pos.map((v) => v[k])));
  info.parts[p] = { center: mn.map((v, k) => +((v + mx[k]) / 2).toFixed(4)), size: mn.map((v, k) => +(mx[k] - v).toFixed(4)), tris: g.pos.length / 3 };
  info.joints[p] = jointPos[p].map((v) => +v.toFixed(4));
  tris += g.pos.length / 3;
}
await io.write(dst, out);
fs.writeFileSync(dst.replace(/\.glb$/, '.json'), JSON.stringify(info, null, 1));
console.log(src.split(/[\\/]/).pop(), 'giro', faceFlip, 'tris', tris, 'paleta', palette ? palette.size : '-', 'max/membro', Math.max(...Object.values(info.parts).map((x) => x.tris)));
