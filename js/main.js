import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { makeTextures } from './textures.js';
import { createSky } from './sky.js';
import { buildLevel, BASE } from './level.js';
import { Player, PHYS, angDiff } from './player.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { FX } from './fx.js';
import * as Rank from './ranking.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const params = new URLSearchParams(location.search);
if (isTouch) document.body.classList.add('touch');

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
let PR = Math.min(devicePixelRatio, isTouch ? 1.25 : 1.5);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdd9077, 80, 380);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 3200);

const sunDir = new THREE.Vector3(0.8, 0.2, 0.55).normalize();
const sky = createSky(1500, sunDir);
scene.add(sky);
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(createSky(50, sunDir));
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.55;
}
scene.add(new THREE.HemisphereLight(0x9fb0ff, 0x6b4a3a, 0.85));
const sun = new THREE.DirectionalLight(0xffc596, 3.3);
sun.castShadow = true;
const SM = isTouch ? 1024 : 2048;
sun.shadow.mapSize.set(SM, SM);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 220 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x8fb0ff, 1.1);
scene.add(rim, rim.target);

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isTouch ? 0 : 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(PR);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.5, 0.55, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// ---------- estado ----------
const input = new Input(canvas);
const audio = new GameAudio();
let level, player, fx;
let state = 'loading';
let gameTime = 0, runTime = 0, worldTime = 0;
let cpIndex = -1, falls = 0, seedsGot = 0;
let respawnT = 0;
const cam = { yaw: 0, pitch: 0.26, dist: 5.4, cur: 5.4, target: new THREE.Vector3(), shake: 0, fov: 62 };
const ray = new THREE.Raycaster();
let best = null;
try { best = JSON.parse(localStorage.getItem('rastax.best') || 'null'); } catch { best = null; }

// ---------- personagens ----------
// RASTA 01 é a skin original (ME003); 02–08 vêm de Personagens/RASTA0N/RASTA0N.glb (só os clipes do jogo)
const CHARS = [{ id: 'rasta01', name: 'RASTA 01', url: 'assets/rasta.glb' }];
for (let n = 2; n <= 8; n++) CHARS.push({ id: `rasta0${n}`, name: `RASTA 0${n}`, url: `Personagens/RASTA0${n}/RASTA0${n}.glb` });
let charIdx = 0;
{
  let saved = params.get('char');
  if (!saved) { try { saved = localStorage.getItem('rastax.char'); } catch { saved = null; } }
  const i = CHARS.findIndex((c) => c.id === saved);
  if (i >= 0) charIdx = i;
}
const gltfCache = new Map();
const loader = new GLTFLoader();
function loadChar(c, onProgress) {
  if (!gltfCache.has(c.url)) {
    const p = loader.loadAsync(c.url, onProgress);
    p.catch(() => gltfCache.delete(c.url));
    gltfCache.set(c.url, p);
  }
  return gltfCache.get(c.url);
}

function setLoading(p, txt) {
  $('loadbar').style.width = `${Math.round(p * 100)}%`;
  if (txt) $('loadtxt').textContent = txt;
}

function fmt(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60), c = Math.floor((t * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

let toastTimer = 0;
function toast(html, dur = 2.6, cls = '') {
  const el = $('toast');
  el.innerHTML = html; el.className = 'show ' + cls;
  toastTimer = dur;
}

async function boot() {
  setLoading(0.04, 'Preparando a cidade…');
  try { await Promise.race([document.fonts.load('64px Bungee'), new Promise((r) => setTimeout(r, 1800))]); } catch { /* fonte opcional */ }
  const T = makeTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  setLoading(0.12, 'Erguendo os prédios…');
  level = buildLevel(scene, T, Number(params.get('seed')) || 7);
  fx = new FX(scene, T);
  $('cpTotal').textContent = level.checkpoints.length;
  $('seedTotal').textContent = level.seeds.length;
  const prog = (e) => { if (e.total) setLoading(0.15 + 0.8 * (e.loaded / e.total), 'Chamando o rasta…'); };
  let gltf;
  try { gltf = await loadChar(CHARS[charIdx], prog); } catch (err) {
    console.warn('personagem falhou, voltando ao RASTA 01', err);
    charIdx = 0; gltf = await loadChar(CHARS[0], prog);
  }
  player = new Player(gltf, scene);
  player.emote = 'vibe';
  buildCharThumbs();
  drawCharPicker();
  resetRun();
  setLoading(1, 'Pronto!');
  renderer.compile(scene, camera);
  $('loading').classList.add('hide');
  if (best) $('bestLine').textContent = `Seu recorde: ${fmt(best.time)} · rank ${best.rank}`;
  state = 'title';
  $('title').classList.add('show');
  if (params.has('auto')) startGame();
  preloadAllChars();
  window.__rastax = { get player() { return player; }, level, selectChar, cam, get state() { return state; }, teleport, startGame, input };
}

// ---------- seleção de personagem (tela inicial) ----------
let charBusy = false, charWant = -1;
// miniaturas: cada personagem é renderizado uma vez (busto, de frente) num renderer pequeno à parte
let thumbR = null, thumbScene, thumbCam;
const thumbs = [];
function makeThumb(gltf) {
  if (!thumbR) {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.setPixelRatio(1); thumbR.setSize(128, 160);
    thumbR.toneMapping = THREE.ACESFilmicToneMapping;
    thumbScene = new THREE.Scene();
    thumbScene.add(new THREE.HemisphereLight(0xffe6cc, 0x4a2a3a, 1.5));
    const key = new THREE.DirectionalLight(0xffc596, 2.6); key.position.set(1.6, 2.6, 4);
    const back = new THREE.DirectionalLight(0x8fb0ff, 1.4); back.position.set(-2, 2, -3);
    thumbScene.add(key, back);
    thumbCam = new THREE.PerspectiveCamera(30, 128 / 160, 0.1, 50);
  }
  const m = cloneSkinned(gltf.scene);
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1);
  const idle = gltf.animations.find((a) => a.name === 'idle');
  const mixer = new THREE.AnimationMixer(m);
  if (idle) { mixer.clipAction(idle).play(); mixer.update(0.3); }
  m.updateMatrixWorld(true);
  m.traverse((o) => { if (o.isSkinnedMesh) o.boundingBox = null; });
  const box = new THREE.Box3().setFromObject(m);
  const s = 1.8 / ((box.max.y - box.min.y) || 1);
  m.scale.setScalar(s);
  m.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  thumbScene.add(m);
  thumbCam.position.set(0, 1.32, 2.5);
  thumbCam.lookAt(0, 1.2, 0);
  thumbR.render(thumbScene, thumbCam);
  const url = thumbR.domElement.toDataURL('image/png');
  thumbScene.remove(m);
  mixer.stopAllAction();
  return url;
}
function setThumb(i, gltf) {
  if (thumbs[i]) return;
  try { thumbs[i] = makeThumb(gltf); } catch (err) { console.warn('miniatura falhou', err); return; }
  const b = $('chThumbs').children[i];
  if (b) { b.textContent = ''; const img = new Image(); img.src = thumbs[i]; img.alt = CHARS[i].name; b.appendChild(img); }
  if (i === charIdx) drawCharPicker($('charPick').classList.contains('busy'));
}
function buildCharThumbs() {
  const wrap = $('chThumbs');
  wrap.textContent = '';
  CHARS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'chthumb';
    b.title = c.name;
    b.setAttribute('aria-label', c.name);
    b.textContent = String(i + 1).padStart(2, '0');
    b.addEventListener('click', () => selectChar(i));
    wrap.appendChild(b);
  });
}
// baixa os outros personagens em segundo plano, um por vez, só para gerar as miniaturas
async function preloadAllChars() {
  for (let k = 0; k < CHARS.length; k++) {
    const i = (charIdx + k) % CHARS.length;
    try { setThumb(i, await loadChar(CHARS[i])); } catch { /* tenta de novo ao selecionar */ }
  }
}
function drawCharPicker(loading = false) {
  $('chName').textContent = CHARS[charIdx].name;
  const thumbsEl = $('chThumbs').children;
  for (let i = 0; i < thumbsEl.length; i++) thumbsEl[i].classList.toggle('on', i === charIdx);
  thumbsEl[charIdx]?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  const pt = $('chPortrait');
  if (thumbs[charIdx]) { pt.src = thumbs[charIdx]; pt.hidden = false; } else pt.hidden = true;
  $('chNum').textContent = `${charIdx + 1}/${CHARS.length}`;
  $('charPick').classList.toggle('busy', loading);
}
async function selectChar(i) {
  if (state !== 'title') return;
  i = (i + CHARS.length) % CHARS.length;
  // trocas rápidas enquanto um modelo baixa: guarda só a última escolha
  if (charBusy) { charWant = i; charIdx = i; drawCharPicker(true); return; }
  charIdx = i; charBusy = true; charWant = -1;
  drawCharPicker(true);
  const c = CHARS[i];
  try {
    const gltf = await loadChar(c);
    setThumb(i, gltf);
    if (charWant < 0 && state === 'title') swapPlayer(gltf);
    try { localStorage.setItem('rastax.char', c.id); } catch { /* sem storage */ }
  } catch (err) {
    console.error(err);
    toast(`Não deu para carregar <b>${c.name}</b>`, 2.4);
  }
  charBusy = false;
  if (charWant >= 0) { const w = charWant; charWant = -1; selectChar(w); return; }
  drawCharPicker(false);
  // já baixa os vizinhos para a próxima troca ser instantânea
  loadChar(CHARS[(i + 1) % CHARS.length]).catch(() => {});
  loadChar(CHARS[(i - 1 + CHARS.length) % CHARS.length]).catch(() => {});
}
function swapPlayer(gltf) {
  const old = player;
  if (old.model === gltf.scene) return;
  old.mixer.stopAllAction();
  old.mixer.uncacheRoot(old.model);
  scene.remove(old.root);
  player = new Player(gltf, scene);
  player.reset(old.pos, old.yaw);
  player.emote = old.emote;
  renderer.compile(scene, camera);
  fx.burst(player.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), new THREE.Color().setHSL(Math.random() * 0.35, 1, 0.6).multiplyScalar(3), 26, 4);
  audio.click();
}
function backToTitle() {
  audio.click();
  $('finish').classList.remove('show');
  resetRun();
  player.emote = 'vibe';
  state = 'title';
  $('title').classList.add('show');
  if (best) $('bestLine').textContent = `Seu recorde: ${fmt(best.time)} · rank ${best.rank}`;
}

function resetRun() {
  cpIndex = -1; falls = 0; seedsGot = 0; runTime = 0;
  level.resetSeeds(); level.resetCPs(); level.resetHints();
  player.reset(level.start.pos, level.start.yaw);
  cam.yaw = level.start.yaw; cam.pitch = 0.26;
  cam.target.copy(player.pos).add(new THREE.Vector3(0, 1.45, 0));
  updateHUD();
}

function teleport(i) {
  const cp = level.checkpoints[i];
  if (!cp) return;
  player.reset(cp.pos, cp.yaw); cam.yaw = cp.yaw;
  cam.target.copy(player.pos).add(new THREE.Vector3(0, 1.45, 0));
}

function startGame() {
  audio.init();
  $('title').classList.remove('show');
  $('finish').classList.remove('show');
  $('hud').classList.add('show');
  document.body.classList.add('playing');
  input.enabled = true;
  if (state === 'finish') resetRun();
  cam.yaw = player.yaw; cam.pitch = 0.26;
  player.emote = null;
  state = 'play';
  toast('Chegue ao <b>PORTAL</b> no fim dos telhados', 3.2);
  if (!isTouch && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* ok */ } }
}

function setPause(p) {
  if (p && state === 'play') { state = 'pause'; $('pause').classList.add('show'); audio.pause(true); if (document.exitPointerLock) document.exitPointerLock(); }
  else if (!p && state === 'pause') { state = 'play'; $('pause').classList.remove('show'); audio.pause(false); if (!isTouch) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* ok */ } } }
}
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state === 'play' && !isTouch && !params.has('auto')) setPause(true);
});

function respawn(countFall) {
  if (countFall) { falls++; audio.fall(); }
  $('fade').classList.add('on');
  respawnT = 0.35;
  setTimeout(() => {
    const cp = cpIndex >= 0 ? level.checkpoints[cpIndex] : null;
    const p = cp ? cp.pos : level.start.pos, y = cp ? cp.yaw : level.start.yaw;
    player.reset(p, y); cam.yaw = y; cam.pitch = 0.26;
    cam.target.copy(player.pos).add(new THREE.Vector3(0, 1.45, 0));
    $('fade').classList.remove('on');
  }, 260);
}

function rankFor(t, frac) {
  if (t < 150 && frac >= 0.85) return 'S';
  if (t < 200 && frac >= 0.6) return 'A';
  if (t < 280) return 'B';
  return 'C';
}

function finishRun() {
  state = 'finish';
  player.emote = 'victory';
  audio.finish();
  input.enabled = false;
  if (document.exitPointerLock) document.exitPointerLock();
  const frac = seedsGot / level.seeds.length;
  const rank = rankFor(runTime, frac);
  $('fTime').textContent = fmt(runTime);
  $('fSeeds').textContent = `${seedsGot}/${level.seeds.length}`;
  $('fFalls').textContent = falls;
  $('fRank').textContent = rank;
  $('fRank').className = 'rank r' + rank;
  let rec = false;
  if (!best || runTime < best.time) { best = { time: runTime, rank }; rec = true; try { localStorage.setItem('rastax.best', JSON.stringify(best)); } catch { /* sem storage */ } }
  $('fBest').textContent = rec ? 'NOVO RECORDE!' : `Recorde: ${fmt(best.time)}`;
  sendRun({ time: runTime, seeds: seedsGot, rank });
  $('hud').classList.remove('show');
  document.body.classList.remove('playing');
  setTimeout(() => $('finish').classList.add('show'), 900);
  for (let i = 0; i < 4; i++) setTimeout(() => fx.burst(player.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), new THREE.Color().setHSL(Math.random() * 0.35, 1, 0.6).multiplyScalar(3), 40, 7), i * 250);
}

function updateHUD() {
  $('timer').textContent = fmt(runTime);
  $('seedCount').textContent = seedsGot;
  $('cpCount').textContent = Math.max(0, cpIndex + 1);
}

// ---------- câmera ----------
const tmpV = new THREE.Vector3(), off = new THREE.Vector3();
let viewShift = 0;
function updateCamera(dt) {
  const lk = input.consumeLook();
  if (state === 'play') { cam.yaw -= lk.x; cam.pitch = clamp(cam.pitch + lk.y, -0.5, 1.05); }
  const hs = player.hs;
  const now = performance.now();
  if (state === 'play' && now - input.lastLookTime > 1300 && hs > 1.5 && player.state !== 'climb') {
    const d = angDiff(cam.yaw, player.yaw);
    if (Math.abs(d) < 1.9) cam.yaw += d * (1 - Math.exp(-dt * 1.3 * Math.min(hs / 6, 1.4)));
  }
  // na escolha do personagem a câmera fica de frente para ele, balançando de leve
  if (state === 'title') cam.yaw += angDiff(cam.yaw, player.yaw + Math.sin(worldTime * 0.45) * 0.4) * (1 - Math.exp(-dt * 3));
  else if (state === 'finish') cam.yaw += dt * 0.18;

  const tp = player.root.position;
  cam.target.x = damp(cam.target.x, tp.x, 16, dt);
  cam.target.z = damp(cam.target.z, tp.z, 16, dt);
  cam.target.y = damp(cam.target.y, tp.y + 1.45, player.state === 'climb' ? 6 : 9, dt);

  const pitch = state === 'title' ? 0.12 : state === 'finish' ? 0.5 : cam.pitch;
  const cp = Math.cos(pitch);
  const sign = state === 'title' || state === 'finish' ? -1 : 1; // no título a câmera olha o rosto
  off.set(-Math.sin(cam.yaw) * cp * sign, Math.sin(pitch), -Math.cos(cam.yaw) * cp * sign);
  let dist = (state === 'title' ? 3.5 : state === 'finish' ? 6.8 : cam.dist) + clamp(hs - PHYS.RUN, 0, 4) * 0.25;
  ray.set(cam.target, off); ray.far = dist + 0.4;
  const hit = ray.intersectObjects(level.solids, false)[0];
  if (hit) dist = Math.max(0.7, hit.distance - 0.35);
  cam.cur = dist < cam.cur ? dist : damp(cam.cur, dist, 4, dt);
  camera.position.copy(cam.target).addScaledVector(off, cam.cur);
  if (cam.shake > 0) {
    cam.shake = Math.max(0, cam.shake - dt * 2.5);
    const s = cam.shake * cam.shake * 0.35;
    camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; camera.position.z += (Math.random() - 0.5) * s;
  }
  tmpV.copy(cam.target);
  if (state === 'title') tmpV.y -= 0.35;
  camera.lookAt(tmpV);
  // tela larga: empurra o personagem para a direita, longe do painel da esquerda
  const shiftT = state === 'title' && innerWidth > 760 ? 0.17 : 0;
  viewShift = damp(viewShift, shiftT, 5, dt);
  if (viewShift > 0.002) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * viewShift, 0, innerWidth, innerHeight);
  else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  const fov = 62 + clamp((hs - PHYS.RUN) / 3, 0, 1) * 9 + (player.airTime > 0.3 ? 2 : 0);
  cam.fov = damp(cam.fov, fov, 4, dt);
  if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  sky.position.copy(camera.position);

  // sol acompanha o jogador para as sombras ficarem nítidas perto dele
  sun.target.position.copy(tp);
  sun.position.copy(tp).addScaledVector(sunDir, 90);
  rim.target.position.copy(tp);
  rim.position.copy(tp).add(new THREE.Vector3(-sunDir.x * 40, 25, -sunDir.z * 40));
}

// ---------- jogo ----------
const pc = new THREE.Vector3();
const SEED_COLS = [new THREE.Color(0.3, 2.8, 0.9), new THREE.Color(3, 2.2, 0.3), new THREE.Color(3, 0.4, 0.3)];
function handleEvents() {
  for (const e of player.ev) {
    if (e.type === 'jump') { audio.jump(); fx.puff(player.pos, 3, 0.6, 1.2); }
    else if (e.type === 'vault') audio.vault();
    else if (e.type === 'land') {
      const p = clamp((-e.v - 6) / 18, 0, 1);
      if (e.air > 0.25) { audio.land(p); fx.puff(player.pos, 4 + Math.round(p * 8), 0.7 + p, 1.5 + p * 2); cam.shake = Math.max(cam.shake, p * 0.9); }
    } else if (e.type === 'step') { audio.footstep(); if (player.hs > PHYS.RUN + 1) fx.puff(player.pos, 1, 0.4, 0.6); }
    else if (e.type === 'climb') audio.climb();
    else if (e.type === 'bounce') { audio.bounce(); level.bouncePad(e.box); fx.burst(player.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Color(0.3, 2.8, 0.9), 30, 5); cam.shake = 0.5; }
  }
  player.ev.length = 0;
}

function play(dt) {
  const inp = input.poll();
  if (inp.pause) { setPause(true); return; }
  if (inp.mute) toggleMute();
  if (inp.respawn) respawn(false);
  if (respawnT > 0) { respawnT -= dt; inp.x = inp.y = 0; inp.jumpPressed = false; }

  gameTime += dt; runTime += dt;
  level.update(dt, gameTime);
  player.update(dt, inp, cam.yaw, level.boxes);
  handleEvents();

  pc.copy(player.pos); pc.y += 0.95;
  for (let i = 0; i < level.seeds.length; i++) {
    const s = level.seeds[i];
    if (s.taken) continue;
    if (s.pos.distanceToSquared(pc) < 1.25) {
      level.takeSeed(i); seedsGot++; audio.collect();
      fx.burst(s.pos, SEED_COLS[s.c], 18, 3.5);
      const el = $('seedBox'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
  }
  for (const cp of level.checkpoints) {
    if (cp.idx <= cpIndex) continue;
    const dx = cp.pos.x - player.pos.x, dz = cp.pos.z - player.pos.z;
    if (dx * dx + dz * dz < 2.7 * 2.7 && Math.abs(cp.pos.y - player.pos.y) < 2.5) {
      cpIndex = cp.idx; level.activateCP(cp); audio.checkpoint();
      toast(`CHECKPOINT <b>${cp.idx + 1}/${level.checkpoints.length}</b>`, 2, 'cp');
      fx.burst(cp.pos.clone().add(new THREE.Vector3(0, 1, 0)), new THREE.Color(0.3, 2.6, 0.8), 40, 5);
    }
  }
  for (const h of level.hints) {
    if (h.done) continue;
    if (h.pos.distanceTo(player.pos) < h.r) { h.done = true; toast(h.text, 3.2, 'hint'); }
  }
  const f = level.finish;
  if (f && Math.hypot(f.pos.x - player.pos.x, f.pos.z - player.pos.z) < f.r && Math.abs(f.pos.y - player.pos.y) < 3) finishRun();
  if (respawnT <= 0 && (player.pos.y < player.lastGroundY - 22 || player.pos.y < BASE + 6)) respawn(true);

  audio.intensity(clamp(player.hs / PHYS.SPRINT, 0, 1));
  $('speed').style.opacity = clamp((player.hs - PHYS.RUN - 0.5) / 2.5, 0, 1) * 0.85;
  updateHUD();
}

function toggleMute() {
  audio.setMuted(!audio.muted);
  $('btnMute').textContent = audio.muted ? '🔇' : '🔊';
}

let last = performance.now(), pickDir = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  if (state === 'loading') return;
  worldTime += dt;
  sky.material.uniforms.time.value = worldTime;
  if (state === 'play') play(dt);
  else {
    const inp = input.poll();
    if (state === 'pause' && inp.pause) setPause(false);
    // setas, A/D ou direcional do controle trocam o personagem na tela inicial
    const dir = state === 'title' && Math.abs(inp.x) > 0.6 ? Math.sign(inp.x) : 0;
    if (dir && dir !== pickDir && !uiBusyNow()) selectChar(charIdx + dir);
    pickDir = dir;
    level.update(dt, gameTime);
    if (state === 'title' || state === 'finish') player.update(dt, { x: 0, y: 0, jump: false, jumpPressed: false, sprint: false }, cam.yaw, level.boxes);
    player.ev.length = 0;
  }
  if (state !== 'pause') {
    player.animate(dt);
    fx.update(dt, camera.position);
  }
  updateCamera(dt);
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').className = ''; }
  composer.render();
});

// ---------- ranking (Clerk + /api/ranking) ----------
// só a cidade padrão (seed 7) entra no ranking global
const rankedLevel = !params.has('seed') || Number(params.get('seed')) === 7;
function syncAccount() {
  const u = Rank.currentUser();
  const auth = Rank.authAvailable();
  $('btnLogin').hidden = !auth || !!u;
  $('btnUser').hidden = !u;
  if (u) {
    $('userAv').src = u.imageUrl || '';
    $('userName').textContent = u.username || u.firstName || 'Rasta';
  }
  if ($('rankPanel').classList.contains('show')) drawBoard();
}
function drawBoard() {
  Rank.renderBoard($('rankList'), fmt);
  const u = Rank.currentUser();
  $('rankHint').textContent = !Rank.authAvailable() ? 'Ranking offline.' : u ? '' : 'Entre com sua conta para aparecer no ranking.';
}
function openRank() {
  audio.click();
  $('rankPanel').classList.add('show');
  drawBoard();
  Rank.refreshTop().then(drawBoard);
}
function showSubmit(res) {
  const el = $('fSubmit');
  if (!res) { el.textContent = ''; return; }
  if (res.status === 'saved') {
    el.innerHTML = res.improved ? `Ranking global: <b>#${res.position}</b> 🏆` : `Seu melhor no ranking: ${fmt(res.best)} (#${res.position})`;
  } else if (res.status === 'pending') {
    el.innerHTML = 'Entre para salvar este tempo no TOP 10.<br><button id="btnLoginSave" class="btn sm">ENTRAR E SALVAR</button>';
    $('btnLoginSave').addEventListener('click', () => Rank.signIn());
  } else if (res.status === 'error') el.textContent = res.error;
  else el.textContent = '';
}
async function sendRun(run) {
  showSubmit(null);
  if (!rankedLevel) { $('fSubmit').textContent = 'Cidade personalizada: fora do ranking.'; return; }
  $('fSubmit').textContent = 'Enviando para o ranking…';
  showSubmit(await Rank.submitRun(run));
}
Rank.onRankingChange((res) => { syncAccount(); if (res && res.status) showSubmit(res); });
Rank.initRanking().then(syncAccount);
$('btnRank').addEventListener('click', openRank);
$('btnRank2').addEventListener('click', openRank);
$('btnRankClose').addEventListener('click', () => { audio.click(); $('rankPanel').classList.remove('show'); });
$('btnLogin').addEventListener('click', () => { audio.click(); Rank.signIn(); });
$('btnUser').addEventListener('click', () => Rank.openProfile());
const uiBusyNow = () => $('rankPanel').classList.contains('show') || !!document.querySelector('.cl-modalBackdrop');
const uiBusy = (e) => $('rankPanel').classList.contains('show') || e.target.closest?.('input, textarea, [contenteditable], .cl-rootBox, .cl-modalBackdrop') || document.querySelector('.cl-modalBackdrop');

// ---------- UI ----------
$('btnPlay').addEventListener('click', () => { audio.click(); startGame(); });
$('chPrev').addEventListener('click', () => selectChar(charIdx - 1));
$('chNext').addEventListener('click', () => selectChar(charIdx + 1));
$('btnChar').addEventListener('click', backToTitle);
$('btnResume').addEventListener('click', () => setPause(false));
$('btnRestart').addEventListener('click', () => { $('pause').classList.remove('show'); audio.pause(false); resetRun(); state = 'play'; if (!isTouch) { try { canvas.requestPointerLock(); } catch { /* ok */ } } });
$('btnAgain').addEventListener('click', () => { audio.click(); startGame(); });
$('btnMute').addEventListener('click', (e) => { e.stopPropagation(); audio.init(); toggleMute(); });
$('btnPauseT').addEventListener('click', () => setPause(true));
addEventListener('keydown', (e) => {
  if (uiBusy(e)) { if (e.code === 'Escape') $('rankPanel').classList.remove('show'); return; }
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
  else if (state === 'finish' && e.code === 'Enter' && $('finish').classList.contains('show')) startGame();
});

boot().catch((err) => {
  console.error(err);
  setLoading(1, 'Erro ao carregar: ' + err.message);
});
