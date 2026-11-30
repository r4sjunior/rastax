// GLB com skin/animações → GLB estático (pose de repouso), cor de vértice vira textura-paleta.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { unweld, prune } from '@gltf-transform/functions';
import { PNG } from 'pngjs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [src, dst] = process.argv.slice(2);
const doc = await io.read(src);
const root = doc.getRoot();
for (const a of root.listAnimations()) a.dispose();
// mesh no mundo, na pose de bind
const scene = root.listScenes()[0];
const meshNodes = root.listNodes().filter((n) => n.getMesh());
const out = doc.createNode('Body');
for (const n of meshNodes) {
  const mesh = n.getMesh();
  n.setMesh(null); n.setSkin(null);
  out.setMesh(mesh);
}
for (const s of root.listSkins()) s.dispose();
for (const c of scene.listChildren()) scene.removeChild(c);
scene.addChild(out);
for (const n of root.listNodes()) if (n !== out) n.dispose();
await doc.transform(unweld());
const mesh = out.getMesh();
for (const p of mesh.listPrimitives()) {
  for (const sem of ['JOINTS_0', 'WEIGHTS_0']) if (p.getAttribute(sem)) { const a = p.getAttribute(sem); p.setAttribute(sem, null); }
  const col = p.getAttribute('COLOR_0');
  if (!col) continue;
  const n = col.getCount();
  const key = (i) => { const c = col.getElement(i, []); return c.slice(0, 3).map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)); };
  // cor por triângulo = cor do 1º vértice
  const pal = new Map();
  const tri = [];
  for (let i = 0; i < n; i += 3) { const c = key(i); const k = c.join(','); if (!pal.has(k)) pal.set(k, pal.size); tri.push(pal.get(k)); }
  const N = pal.size, G = Math.ceil(Math.sqrt(N)), CELL = 8, W = G * CELL;
  const png = new PNG({ width: W, height: W });
  const cols = [...pal.keys()].map((k) => k.split(',').map(Number));
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const idx = Math.floor(y / CELL) * G + Math.floor(x / CELL);
    const c = cols[idx] || [0, 0, 0];
    // a paleta do glTF é linear; a textura é sRGB
    const toS = (v) => { v /= 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
    const o = (y * W + x) * 4; png.data[o] = toS(c[0]); png.data[o + 1] = toS(c[1]); png.data[o + 2] = toS(c[2]); png.data[o + 3] = 255;
  }
  const uv = new Float32Array(n * 2);
  tri.forEach((pi, t) => { const u = ((pi % G) + 0.5) / G, v = (Math.floor(pi / G) + 0.5) / G; for (let k = 0; k < 3; k++) { uv[(t * 3 + k) * 2] = u; uv[(t * 3 + k) * 2 + 1] = v; } });
  p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(root.listBuffers()[0]));
  p.setAttribute('COLOR_0', null);
  const tex = doc.createTexture('palette').setImage(PNG.sync.write(png)).setMimeType('image/png');
  const mat = doc.createMaterial('voxel').setBaseColorTexture(tex).setRoughnessFactor(1).setMetallicFactor(0);
  p.setMaterial(mat);
  console.log('paleta', N, 'cores', W + 'px');
}
await doc.transform(prune());
// altura e eixos
const pos = mesh.listPrimitives()[0].getAttribute('POSITION');
const mn = [1e9,1e9,1e9], mx = [-1e9,-1e9,-1e9];
for (let i = 0; i < pos.getCount(); i++) { const v = pos.getElement(i, []); for (let k=0;k<3;k++){mn[k]=Math.min(mn[k],v[k]);mx[k]=Math.max(mx[k],v[k]);} }
console.log('bounds', mn.map(v=>v.toFixed(2)), mx.map(v=>v.toFixed(2)));
await io.write(dst, doc);
