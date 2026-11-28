import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { makeTextures } from './textures.js';
import { createSky, setSkyTheme } from './sky.js';
import { buildLevel, BASE } from './level.js';
import { LEVELS, THEMES, stars } from './levels.js';
import { Online } from './online.js';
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
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
const envSky = createSky(50, sunDir);
envScene.add(envSky);
scene.environment = pmrem.fromScene(envScene, 0.04).texture;
scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0x9fb0ff, 0x6b4a3a, 0.85);
scene.add(hemi);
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
let T = null;
const online = new Online();

// ---------- fases ----------
const customSeed = params.has('seed') ? Number(params.get('seed')) || 7 : 0; // ?seed=N: cidade avulsa, fora do ranking
let faseIdx = 0;
{
  let f = Number(params.get('fase'));
  if (!f) { try { f = Number(localStorage.getItem('rastax.fase')); } catch { f = 0; } }
  if (f >= 1 && f <= LEVELS.length) faseIdx = f - 1;
}
const bestKey = (n) => (n === 1 ? 'rastax.best' : `rastax.best.f${n}`);
function loadBest(n) { try { return JSON.parse(localStorage.getItem(bestKey(n)) || 'null'); } catch { return null; } }
// tempo-alvo do rank S: proporcional ao comprimento do percurso (fase 1 ≈ 150 s)
const PAR_PER_M = 150 / 595;
function applyTheme(th) {
  setSkyTheme(sky, th); setSkyTheme(envSky, th);
  sunDir.fromArray(th.sunDir).normalize();
  scene.fog.color.setHex(th.fog); scene.fog.near = th.fogNear; scene.fog.far = th.fogFar;
  sun.color.setHex(th.sun); sun.intensity = th.sunInt;
  hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround); hemi.intensity = th.hemiInt;
  rim.color.setHex(th.rim);
  renderer.toneMappingExposure = th.exposure;
  scene.environmentIntensity = th.env;
  const old = scene.environment;
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  if (old) old.dispose();
}
function loadFase(i) {
  faseIdx = i;
  const lv = LEVELS[i];
  const th = THEMES[lv.theme];
  if (level) level.dispose();
  level = buildLevel(scene, T, customSeed ? { seed: customSeed, theme: th } : { seed: lv.seed, seq: lv.seq, diff: lv.diff, theme: th });
  level.par = Math.max(45, Math.round(level.length * PAR_PER_M * (1 + 0.3 * lv.diff)));
  applyTheme(th);
  $('cpTotal').textContent = level.checkpoints.length;
  $('seedTotal').textContent = level.seeds.length;
  best = loadBest(lv.n);
  Rank.setFase(lv.n);
  try { localStorage.setItem('rastax.fase', String(lv.n)); } catch { /* sem storage */ }
  if (player) resetRun();
  drawFasePicker();
}
let faseTimer = 0;
function selectFase(i) {
  if (state !== 'title' && state !== 'finish') return;
  if (online.active && !online.isHost) return;
  i = (i + LEVELS.length) % LEVELS.length;
  faseIdx = i;
  drawFasePicker(true);
  clearTimeout(faseTimer);
  // reconstrói só quando o jogador parar de trocar
  faseTimer = setTimeout(() => {
    loadFase(i);
    if (state === 'finish') backToTitle();
    if (online.active && online.isHost) online.setFase(i + 1).catch((e) => toast(e.message));
  }, 220);
  audio.click();
}
function drawFasePicker(pending = false) {
  const lv = LEVELS[faseIdx];
  $('faseNum').textContent = `FASE ${String(lv.n).padStart(2, '0')}`;
  $('faseStars').textContent = '★'.repeat(stars(lv)) + '☆'.repeat(5 - stars(lv));
  $('faseName').textContent = customSeed ? `Cidade ${customSeed}` : lv.name;
  const b = loadBest(lv.n);
  $('faseBest').textContent = b ? `Recorde ${fmt(b.time)} · rank ${b.rank}` : THEMES[lv.theme].name;
  $('tagLine').textContent = `PARKOUR NOS TELHADOS · ${THEMES[lv.theme].name.toUpperCase()}`;
  $('fasePick').classList.toggle('busy', pending);
  const locked = online.active && !online.isHost;
  $('fasePick').classList.toggle('locked', locked);
  $('bestLine').textContent = '';
}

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
  T = makeTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  setLoading(0.12, 'Erguendo os prédios…');
  loadFase(faseIdx);
  fx = new FX(scene, T);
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
  state = 'title';
  $('title').classList.add('show');
  drawFasePicker();
  if (params.has('auto')) startGame();
  preloadAllChars();
  if (params.get('sala')) openOnline(params.get('sala'));
  window.__rastax = { get player() { return player; }, get level() { return level; }, selectChar, selectFase, loadFase, online, remotes, cam, get state() { return state; }, teleport, startGame, input, audio };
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
    online.char = c.id;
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
  audio.setMusic('menu');
  $('finish').classList.remove('show');
  $('hud').classList.remove('show');
  $('countdown').className = '';
  document.body.classList.remove('playing');
  input.enabled = false;
  onlineRace = false;
  resetRun();
  player.emote = 'vibe';
  state = 'title';
  $('title').classList.add('show');
  for (const r of remotes.values()) { r.player.root.visible = false; r.tag.visible = false; }
  drawFasePicker();
  drawLobby();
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
  if (online.active) return; // na sala quem inicia é o dono, para todos
  audio.init();
  audio.setMusic('race');
  onlineRace = false;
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
  const par = level.par || 150;
  if (t < par && frac >= 0.85) return 'S';
  if (t < par * 1.33 && frac >= 0.6) return 'A';
  if (t < par * 1.87) return 'B';
  return 'C';
}

function finishRun() {
  state = 'finish';
  player.emote = 'victory';
  audio.finish();
  audio.setMusic('menu');
  const wasOnline = onlineRace;
  if (wasOnline) { myFinish = runTime; online.finish(raceId, runTime); }
  $('finish').classList.toggle('online', wasOnline);
  drawResults();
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
  if (!best || runTime < best.time) { best = { time: runTime, rank }; rec = true; try { localStorage.setItem(bestKey(LEVELS[faseIdx].n), JSON.stringify(best)); } catch { /* sem storage */ } }
  $('fBest').textContent = rec ? 'NOVO RECORDE!' : `Recorde: ${fmt(best.time)}`;
  $('fFase').textContent = `FASE ${String(LEVELS[faseIdx].n).padStart(2, '0')} · ${LEVELS[faseIdx].name}`;
  $('btnNext').hidden = wasOnline || faseIdx >= LEVELS.length - 1;
  sendRun({ time: runTime, seeds: seedsGot, rank, fase: LEVELS[faseIdx].n });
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
  if (state === 'play' || state === 'countdown') { cam.yaw -= lk.x; cam.pitch = clamp(cam.pitch + lk.y, -0.5, 1.05); }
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
  const shiftT = state === 'title' && innerWidth > 760 ? (online.active ? 0.02 : 0.17) : 0;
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

  gameTime += dt;
  runTime = onlineRace ? Math.max(0, (online.serverNow() - raceStartAt) / 1000) : runTime + dt;
  level.update(dt, gameTime);
  player.update(dt, inp, cam.yaw, level.boxes);
  handleEvents();
  if (onlineRace) sendMyState(dt);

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

let last = performance.now(), pickDir = 0, pickDirY = 0;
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
    // ←/→ trocam o personagem e ↑/↓ a fase na tela inicial (teclado ou controle)
    const dir = state === 'title' && Math.abs(inp.x) > 0.6 ? Math.sign(inp.x) : 0;
    if (dir && dir !== pickDir && !uiBusyNow()) selectChar(charIdx + dir);
    pickDir = dir;
    const dirY = state === 'title' && Math.abs(inp.y) > 0.6 ? Math.sign(inp.y) : 0;
    if (dirY && dirY !== pickDirY && !uiBusyNow()) selectFase(faseIdx - dirY);
    pickDirY = dirY;
    if (state === 'countdown') tickCountdown();
    level.update(dt, gameTime);
    if (state === 'title' || state === 'finish' || state === 'countdown') player.update(dt, { x: 0, y: 0, jump: false, jumpPressed: false, sprint: false }, cam.yaw, level.boxes);
    player.ev.length = 0;
  }
  if (remotes.size) updateRemotes(dt);
  if (state !== 'pause') {
    player.animate(dt);
    fx.update(dt, camera.position);
  }
  updateCamera(dt);
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').className = ''; }
  composer.render();
});

// ---------- ranking (Clerk + /api/ranking) ----------
// cada fase tem o seu TOP 10; cidades avulsas (?seed=N) ficam de fora
const rankedLevel = !customSeed;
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
  $('rankTitle').textContent = `TOP 10 · FASE ${String(LEVELS[faseIdx].n).padStart(2, '0')}`;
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
const uiBusyNow = () => $('rankPanel').classList.contains('show') || $('onlinePanel').classList.contains('show') || !!document.querySelector('.cl-modalBackdrop');
const uiBusy = (e) => $('rankPanel').classList.contains('show') || e.target.closest?.('input, textarea, [contenteditable], .cl-rootBox, .cl-modalBackdrop') || document.querySelector('.cl-modalBackdrop');

// ---------- UI ----------
$('btnPlay').addEventListener('click', () => { audio.click(); startGame(); });
$('chPrev').addEventListener('click', () => selectChar(charIdx - 1));
$('chNext').addEventListener('click', () => selectChar(charIdx + 1));
$('btnChar').addEventListener('click', backToTitle);
$('btnResume').addEventListener('click', () => setPause(false));
$('btnRestart').addEventListener('click', () => { $('pause').classList.remove('show'); audio.pause(false); resetRun(); state = 'play'; if (!isTouch) { try { canvas.requestPointerLock(); } catch { /* ok */ } } });
$('btnAgain').addEventListener('click', () => { audio.click(); startGame(); });
$('btnNext').addEventListener('click', () => { audio.click(); loadFase(Math.min(LEVELS.length - 1, faseIdx + 1)); state = 'title'; startGame(); });
$('faPrev').addEventListener('click', () => selectFase(faseIdx - 1));
$('faNext').addEventListener('click', () => selectFase(faseIdx + 1));
$('btnOnline').addEventListener('click', () => openOnline());
$('btnOnClose').addEventListener('click', () => { audio.click(); $('onlinePanel').classList.remove('show'); });
$('btnCreate').addEventListener('click', () => onlineAction('create'));
$('btnJoin').addEventListener('click', () => onlineAction('join'));
$('onCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') onlineAction('join'); });
$('btnStart').addEventListener('click', () => { audio.click(); online.start().catch((e) => toast(e.message)); });
$('btnLeave').addEventListener('click', leaveRoom);
$('btnLobby').addEventListener('click', backToTitle);
$('btnCopy').addEventListener('click', () => {
  const url = `${location.origin}${location.pathname}?sala=${online.code}`;
  navigator.clipboard?.writeText(url).then(() => toast('Link da sala copiado!', 1.6), () => toast(`Código: <b>${online.code}</b>`, 2));
});
$('btnMute').addEventListener('click', (e) => { e.stopPropagation(); audio.init(); toggleMute(); });
$('btnPauseT').addEventListener('click', () => setPause(true));
addEventListener('keydown', (e) => {
  if (uiBusy(e)) { if (e.code === 'Escape') $('rankPanel').classList.remove('show'); return; }
  if (state === 'title' && !online.active && !uiBusyNow() && (e.code === 'Enter' || e.code === 'Space')) startGame();
  else if (state === 'finish' && e.code === 'Enter' && $('finish').classList.contains('show')) startGame();
});

// ---------- modo online ----------
const remotes = new Map();   // pid → { player, tag, char, snaps, delay, fin, cp, name }
let onlineRace = false, raceId = 0, raceStartAt = 0, myFinish = null, lastCount = 99, sendAcc = 0;

function myName() {
  let n = '';
  try { n = localStorage.getItem('rastax.name') || ''; } catch { /* ok */ }
  const u = Rank.currentUser();
  return n || (u && (u.username || u.firstName)) || `Rasta${Math.floor(100 + Math.random() * 900)}`;
}
function openOnline(code = '') {
  audio.click();
  if (online.active) return;
  $('onName').value = myName();
  if (code) $('onCode').value = String(code).toUpperCase().slice(0, 4);
  $('onMsg').textContent = '';
  $('onlinePanel').classList.add('show');
}
async function onlineAction(op) {
  const name = $('onName').value.trim() || myName();
  try { localStorage.setItem('rastax.name', name); } catch { /* ok */ }
  const code = $('onCode').value.trim().toUpperCase();
  if (op === 'join' && code.length !== 4) { $('onMsg').textContent = 'Digite o código de 4 letras da sala.'; return; }
  $('onMsg').textContent = op === 'create' ? 'Criando sala…' : 'Entrando…';
  for (const b of ['btnCreate', 'btnJoin']) $(b).disabled = true;
  try {
    online.char = CHARS[charIdx].id;
    if (op === 'create') await online.create(name, CHARS[charIdx].id, LEVELS[faseIdx].n);
    else await online.join(code, name, CHARS[charIdx].id);
    $('onlinePanel').classList.remove('show');
    audio.init();
    toast(op === 'create' ? `Sala <b>${online.code}</b> criada — mande o código para a galera` : `Você entrou na sala <b>${online.code}</b>`, 3);
  } catch (e) {
    $('onMsg').textContent = /HTTP 404|Failed to fetch|Unexpected/i.test(e.message) && location.hostname === 'localhost'
      ? 'Servidor online indisponível aqui (use "vercel dev" ou o site publicado).' : e.message;
  }
  for (const b of ['btnCreate', 'btnJoin']) $(b).disabled = false;
}
function leaveRoom() {
  audio.click();
  online.leave();
  clearRemotes();
  if (state !== 'title') backToTitle();
  toast('Você saiu da sala', 1.6);
}
function clearRemotes() {
  for (const r of remotes.values()) { scene.remove(r.player.root); scene.remove(r.tag); r.player.mixer.stopAllAction(); r.tag.material.map.dispose(); r.tag.material.dispose(); }
  remotes.clear();
}

online.onError = (msg) => { toast(msg, 3); clearRemotes(); if (state !== 'title') backToTitle(); drawLobby(); };
online.onRoom = (room) => {
  document.body.classList.toggle('inroom', !!room);
  if (!room) { clearRemotes(); drawLobby(); drawFasePicker(); return; }
  // quem não é o dono segue a fase escolhida na sala
  if (!online.isHost && room.fase !== LEVELS[faseIdx].n && (state === 'title' || state === 'finish')) loadFase(room.fase - 1);
  // saiu alguém: tira o boneco
  for (const id of [...remotes.keys()]) if (!room.players.some((p) => p.id === id)) { const r = remotes.get(id); scene.remove(r.player.root); scene.remove(r.tag); remotes.delete(id); }
  for (const p of room.players) { const r = remotes.get(p.id); if (r && p.finish != null && r.fin == null) remoteFinished(p.id, p.finish); }
  for (const p of room.players) if (p.id !== online.pid) ensureRemote(p).catch(() => {});
  if (room.status === 'race' && room.race !== raceId && state !== 'loading') beginOnlineRace(room);
  drawLobby();
  if (state === 'finish') drawResults();
};
online.onState = (id, st, viaRelay) => {
  const r = remotes.get(id);
  if (!r || st.r !== raceId) return;
  r.delay = viaRelay ? 450 : 130;
  r.snaps.push({ t: performance.now(), ...st });
  if (r.snaps.length > 40) r.snaps.splice(0, r.snaps.length - 40);
  r.cp = st.cp;
};
online.onMsg = (id, m) => { if (m.k === 'fin' && m.race === raceId) remoteFinished(id, m.time); };

function remoteFinished(id, time) {
  const r = remotes.get(id);
  if (!r || r.fin != null) return;
  r.fin = time;
  const pos = 1 + [...remotes.values()].filter((x) => x !== r && x.fin != null && x.fin < time).length + (myFinish != null && myFinish < time ? 1 : 0);
  if (state === 'play' || state === 'finish') toast(`<b>${esc(r.name)}</b> chegou em ${pos}º — ${fmt(time)}`, 2.6);
  if (state === 'finish') drawResults();
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function drawLobby() {
  const room = online.room;
  const show = !!room && state === 'title';
  $('lobby').classList.toggle('show', show);
  if (!room) return;
  $('lobCode').textContent = room.code;
  $('lobList').innerHTML = room.players.map((p) => {
    const ch = CHARS.find((c) => c.id === p.char) || CHARS[0];
    const ci = CHARS.indexOf(ch);
    const img = thumbs[ci] ? `<img src="${thumbs[ci]}" alt="">` : '<i class="noav"></i>';
    return `<li class="${p.id === online.pid ? 'me' : ''}">${img}<span class="nm">${esc(p.name)}${p.host ? ' 👑' : ''}</span><span class="rk">${ch.name}</span></li>`;
  }).join('') + (room.players.length < 5 ? `<li class="empty">${5 - room.players.length} vaga(s) — código <b>${room.code}</b></li>` : '');
  const lv = LEVELS[room.fase - 1];
  $('lobFase').innerHTML = `FASE ${String(lv.n).padStart(2, '0')} · <b>${esc(lv.name)}</b>`;
  const racing = room.status === 'race';
  $('btnStart').hidden = !online.isHost;
  $('btnStart').disabled = racing;
  $('lobHint').textContent = racing ? 'Corrida em andamento…' : online.isHost ? 'Escolha a fase e o personagem, depois inicie.' : 'Esperando o dono da sala iniciar…';
}

// posição inicial lado a lado conforme a vaga do jogador na sala
function slotPos(slot) {
  const s = level.start, side = (slot - 2) * 1.3;
  return s.pos.clone().add(new THREE.Vector3(Math.cos(s.yaw) * side, 0, -Math.sin(s.yaw) * side));
}

const remotePending = new Map();
function ensureRemote(p) {
  const r = remotes.get(p.id);
  if (r && r.char === p.char) { r.name = p.name; return Promise.resolve(r); }
  const key = p.id + ':' + p.char;
  if (!remotePending.has(key)) remotePending.set(key, makeRemote(p).finally(() => remotePending.delete(key)));
  return remotePending.get(key);
}
async function makeRemote(p) {
  let r = remotes.get(p.id);
  const ch = CHARS.find((c) => c.id === p.char) || CHARS[0];
  let gltf;
  try { gltf = await loadChar(ch); } catch { gltf = await loadChar(CHARS[0]); }
  if (r) { scene.remove(r.player.root); scene.remove(r.tag); }
  if (!online.room || !online.room.players.some((x) => x.id === p.id)) return null; // saiu enquanto carregava
  const pl = new Player({ scene: cloneSkinned(gltf.scene), animations: gltf.animations }, scene);
  const tag = nameTag(p.name);
  scene.add(tag);
  // só aparece durante a corrida; se trocou de boneco no meio, herda a posição
  const keep = r && r.player.root.visible && onlineRace;
  pl.root.visible = keep; tag.visible = keep;
  r = { player: pl, tag, char: p.char, snaps: r ? r.snaps : [], delay: 130, fin: r ? r.fin : null, cp: r ? r.cp : -1, name: p.name };
  remotes.set(p.id, r);
  return r;
}
function nameTag(name) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(20,8,18,.72)';
  g.beginPath(); g.roundRect(8, 10, 240, 44, 22); g.fill();
  g.font = '700 26px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffc61a'; g.fillText(name.slice(0, 16), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }));
  sp.scale.set(1.6, 0.4, 1);
  sp.renderOrder = 20;
  return sp;
}

async function beginOnlineRace(room) {
  raceId = room.race; raceStartAt = room.startAt; myFinish = null; lastCount = 99;
  if (room.fase !== LEVELS[faseIdx].n) loadFase(room.fase - 1);
  $('title').classList.remove('show'); $('finish').classList.remove('show'); $('pause').classList.remove('show'); $('onlinePanel').classList.remove('show');
  $('lobby').classList.remove('show');
  resetRun();
  const me = online.me();
  const sp = slotPos(me ? me.slot : 0);
  player.reset(sp, level.start.yaw);
  player.emote = null;
  cam.yaw = level.start.yaw; cam.pitch = 0.26;
  onlineRace = true;
  state = 'countdown';
  input.enabled = true;
  $('hud').classList.add('show');
  document.body.classList.add('playing');
  audio.init(); audio.setMusic('race');
  // bonecos dos outros, já nas posições de largada
  for (const p of room.players) {
    if (p.id === online.pid) continue;
    const r = await ensureRemote(p);
    if (!r) continue;
    r.fin = null; r.cp = -1; r.snaps.length = 0; r.name = p.name;
    const q = slotPos(p.slot);
    r.snaps.push({ t: performance.now(), p: [q.x, q.y, q.z], y: level.start.yaw, hs: 0, vy: 0, g: 1, air: 0, s: 'm', r: raceId, cp: -1 });
    r.player.root.visible = true; r.tag.visible = true;
  }
}
addEventListener('pagehide', () => online.leaveBeacon());
function tickCountdown() {
  const ms = raceStartAt - online.serverNow();
  const n = Math.ceil(ms / 1000);
  const el = $('countdown');
  if (ms <= 0) {
    state = 'play';
    audio.count(0);
    el.textContent = 'VAI!'; el.className = 'show go';
    setTimeout(() => { if ($('countdown').classList.contains('go')) $('countdown').className = ''; }, 900);
    toast('Chegue ao <b>PORTAL</b> antes da galera!', 2.6);
    return;
  }
  if (n !== lastCount && n <= 5) {
    lastCount = n;
    if (n <= 3) audio.count(n);
    el.textContent = n; el.className = 'show'; void el.offsetWidth; el.className = 'show pop';
  }
}

const r2 = (v) => Math.round(v * 100) / 100;
function sendMyState(dt) {
  sendAcc += dt;
  if (sendAcc < 1 / 15) return;
  sendAcc = 0;
  const p = player, c = p.climb;
  online.sendState({
    r: raceId, p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], y: r2(p.yaw), hs: r2(p.hs), vy: r2(p.vel.y),
    g: p.ground ? 1 : 0, air: r2(p.airTime), s: p.state === 'climb' ? 'c' : 'm',
    ...(c ? { ck: c.kind, ct: r2(c.t), ts: r2(c.ts) } : {}), cp: cpIndex,
  });
}

const GROUND = { type: 'solid' };
const ra = new THREE.Vector3(), rb = new THREE.Vector3();
let boardAcc = 0;
function updateRemotes(dt) {
  const now = performance.now();
  for (const r of remotes.values()) {
    const pl = r.player, sn = r.snaps;
    if (!sn.length || !pl.root.visible) continue;
    const rt = now - r.delay;
    let a = sn[0], b = sn[sn.length - 1];
    for (let i = sn.length - 1; i > 0; i--) if (sn[i - 1].t <= rt) { a = sn[i - 1]; b = sn[i]; break; }
    const k = b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1) : 1;
    ra.fromArray(a.p); rb.fromArray(b.p);
    pl.pos.lerpVectors(ra, rb, k);
    pl.root.position.copy(pl.pos);
    pl.yaw = a.y + angDiff(a.y, b.y) * k;
    pl.hs = b.hs; pl.vel.y = b.vy; pl.ground = b.g ? GROUND : null; pl.airTime = b.air; pl.time += dt;
    if (b.s === 'c' && b.ck) {
      pl.state = 'climb';
      pl.climb = { kind: b.ck, t: b.ct + Math.max(0, rt - b.t) / 1000 * (b.ts || 1), ts: b.ts || 1, dur: b.ck === 'climb' ? pl.climbDur : pl.dur.mantle };
    } else { pl.state = 'move'; pl.climb = null; }
    pl.emote = r.fin != null ? 'victory' : null;
    pl.animate(dt);
    r.tag.position.set(pl.pos.x, pl.pos.y + 2.25, pl.pos.z);
    r.tag.visible = pl.root.visible;
  }
  boardAcc += dt;
  if (onlineRace && boardAcc > 0.25) { boardAcc = 0; drawRaceBoard(); }
}

// classificação ao vivo: quem chegou (por tempo) e depois quem passou mais checkpoints
function standings() {
  const rows = [{ id: online.pid, name: online.me()?.name || 'Você', fin: myFinish, cp: cpIndex, me: true }];
  for (const [id, r] of remotes) if (online.room?.players.some((p) => p.id === id)) rows.push({ id, name: r.name, fin: r.fin, cp: r.cp, me: false });
  return rows.sort((a, b) => (a.fin != null) !== (b.fin != null) ? (a.fin != null ? -1 : 1) : a.fin != null ? a.fin - b.fin : b.cp - a.cp);
}
function drawRaceBoard() {
  const tot = level.checkpoints.length;
  $('raceBoard').innerHTML = standings().map((r, i) => `<div class="${r.me ? 'me' : ''}"><b>${i + 1}º</b> ${esc(r.name)} <span>${r.fin != null ? fmt(r.fin) : `CP ${Math.max(0, r.cp + 1)}/${tot}`}</span></div>`).join('');
}
function drawResults() {
  if (!onlineRace && !$('finish').classList.contains('online')) return;
  const tot = level.checkpoints.length;
  $('fResults').innerHTML = standings().map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="pos p${i + 1}">${i + 1}</span><span class="nm">${esc(r.name)}</span><b class="tm">${r.fin != null ? fmt(r.fin) : `correndo · CP ${Math.max(0, r.cp + 1)}/${tot}`}</b></li>`).join('');
}

boot().catch((err) => {
  console.error(err);
  setLoading(1, 'Erro ao carregar: ' + err.message);
});
