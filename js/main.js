import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BloomLite, FinalPass } from './post.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { makeTextures, makeMurals } from './textures.js';
import { createSky, setSkyTheme } from './sky.js';
import { buildLevel, BASE } from './level.js';
import { LEVELS, THEMES, stars, mixTheme, BONUS_INDEX, BLOCKCHAIN_INDEX, MENU_MUSICA } from './levels.js';
import { STORY, WORD } from './story.js';
import { CHARACTERS } from './characters.js';
import { Weather } from './weather.js';
import { Online } from './online.js';
import { Player, PHYS, angDiff } from './player.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { FX } from './fx.js';
import { Quality, CHOICES, PROFILES } from './quality.js';
import { loadSettings, saveSettings, DEFAULTS } from './settings.js';
import * as Rank from './ranking.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// celular/tablet: o ponteiro principal é o dedo. Notebook com tela de toque continua no modo desktop
// (mouse, pointer lock e qualidade alta) e só mostra os botões de toque se a tela for tocada.
const isTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer: fine)').matches);
// vibração curta no celular (Android; o Safari do iPhone não tem a API e ignora). Calada quando o som está mudo.
const buzz = (pat) => { if (isTouch && cfg.vibrar && navigator.vibrate && !(audio && audio.muted)) { try { navigator.vibrate(pat); } catch { /* ok */ } } };
const params = new URLSearchParams(location.search);
// preferências do jogador (painel CONFIGURAÇÕES): volumes, câmera, tremor, FPS, botões de toque, vibração
const cfg = loadSettings();
if (isTouch) document.body.classList.add('touch');
else addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setSize(innerWidth, innerHeight);
// ler o log de cada shader compilado obriga o navegador a esperar a GPU terminar de compilar (trava a
// troca de fase); só vale a pena para depurar (?debug)
renderer.debug.checkShaderErrors = params.has('debug');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // o perfil de qualidade troca (js/quality.js)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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
let envRT = pmrem.fromScene(envScene, 0.04); // guardado para liberar o render target inteiro ao trocar de céu
scene.environment = envRT.texture;
scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0x9fb0ff, 0x6b4a3a, 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc596, 3.3);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 220 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0x8fb0ff, 1.1);
scene.add(rim, rim.target);

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
const composer = new EffectComposer(renderer, rt);
// compila os shaders da cena do jeito que o quadro desenha: com pós-processamento a cena vai para o
// render target do composer (sem tone mapping, cor linear). Compilar sem ele gera outras variantes e o
// 1º quadro recompila tudo (~1 s de engasgo ao trocar de fase).
function compileScene(async = false) {
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(Q.p.post ? composer.readBuffer : null);
  try { return async ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera); } finally { renderer.setRenderTarget(prev); }
}
composer.addPass(new RenderPass(scene, camera));
// bloom leve + passada final única (bloom, tone mapping, sRGB e FXAA) — ver js/post.js
const bloom = new BloomLite(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.5, 0.55, 0.92);
composer.addPass(bloom);
const finalPass = new FinalPass(bloom);
composer.addPass(finalPass);

// perfis de qualidade (resolução, sombra, bloom, MSAA, partículas) — ver js/quality.js
const Q = new Quality({ renderer, composer, bloom, finalPass, sun, scene, isTouch, onChange: (q) => drawQuality(q) });
function drawQuality(q = Q) {
  const seg = document.getElementById('cfQual');
  if (!seg) return;
  for (const b of seg.children) b.classList.toggle('on', b.dataset.q === q.choice);
  document.getElementById('cfQualInfo').textContent = `Agora: ${q.label} · resolução ${Math.round(q.pixelRatio() * 100)}%` + (q.auto ? ' · ajusta sozinho se pesar' : '');
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  Q.resize();
});

// ---------- estado ----------
const input = new Input(canvas);
const audio = new GameAudio();
// faixa nova da playlist: crédito no rodapé por alguns segundos (link para a faixa no Audius)
let npTimer = 0;
audio.onTrack = (t) => {
  const el = $('nowPlaying');
  el.textContent = '';
  const b = document.createElement('b'); b.textContent = '♪ ' + t.title;
  const sm = document.createElement('small'); sm.textContent = (t.artist ? t.artist + ' · ' : '') + 'Audius';
  el.append(b, sm);
  el.href = t.url; el.title = 'Ouvir no Audius';
  el.classList.add('show');
  clearTimeout(npTimer);
  npTimer = setTimeout(() => el.classList.remove('show'), 6000);
};
let level, player, fx;
let state = 'loading';
let gameTime = 0, runTime = 0, worldTime = 0;
let cpIndex = -1, falls = 0, seedsGot = 0;
let respawnT = 0;
const cam = { yaw: 0, pitch: 0.26, dist: 5.4, cur: 5.4, target: new THREE.Vector3(), shake: 0, fov: 62 };
let best = null;
let T = null;
const online = new Online();
let weather = null;
let flashT = 0;

// ---------- progresso: letras do nome CRYPTORASTAS (localStorage, sempre em try/catch) ----------
const LETTERS_KEY = 'rastax.letras', SEEN_KEY = 'rastax.visto';
function loadLetters() {
  try {
    const v = JSON.parse(localStorage.getItem(LETTERS_KEY) || '[]');
    return new Set(Array.isArray(v) ? v.filter((n) => Number.isInteger(n) && n >= 0 && n < WORD.length) : []);
  } catch { return new Set(); }
}
function saveLetters() { try { localStorage.setItem(LETTERS_KEY, JSON.stringify([...letterSet].sort((a, b) => a - b))); } catch { /* sem storage: vale só nesta sessão */ } }
let letterSet = loadLetters();
const pending = new Set(); // letras pegas nesta corrida: só contam ao terminar a fase
const bonusUnlocked = () => letterSet.size >= WORD.length;
// cada fase tem o nome inteiro (12 letras): progresso e melhor pontuação guardados por fase.
// Pontos: cada bolinha (semente) e cada letra vale 1 ponto; pegar o nome CRYPTORASTAS
// completo numa corrida multiplica tudo por 1.000.
const MULT_NOME = 1000;
const phaseLettersKey = (r) => `rastax.letras.r${r}`, ptsKey = (r) => `rastax.pts.r${r}`;
function loadPhaseLetters(r) {
  try {
    const v = JSON.parse(localStorage.getItem(phaseLettersKey(r)) || '[]');
    return new Set(Array.isArray(v) ? v.filter((n) => Number.isInteger(n) && n >= 0 && n < WORD.length) : []);
  } catch { return new Set(); }
}
function savePhaseLetters(r, set) { try { localStorage.setItem(phaseLettersKey(r), JSON.stringify([...set].sort((a, b) => a - b))); } catch { /* ok */ } }
const loadPts = (r) => { try { return Math.max(0, Number(localStorage.getItem(ptsKey(r))) || 0); } catch { return 0; } };
let phaseSet = new Set(); // letras já salvas da fase atual
// BLOCKCHAIN (mapa secreto): abre quando todas as fases têm CRYPTORASTAS inteiro (letras só gravam ao concluir)
function chainCount() {
  let done = 0, total = 0;
  for (const l of LEVELS) if (l.principal) { total++; if (loadPhaseLetters(l.rankId).size >= WORD.length) done++; }
  return { done, total };
}
const blockchainUnlocked = () => { const c = chainCount(); return c.total > 0 && c.done >= c.total; };
// fase trancada (bônus sem as 12 letras / BLOCKCHAIN sem todas as fases completas)
const lockedIdx = (i) => (i === BONUS_INDEX && !bonusUnlocked()) || (i === BLOCKCHAIN_INDEX && !blockchainUnlocked());
const lockText = (i) => { if (i !== BLOCKCHAIN_INDEX) return STORY.bonusTrancada; const c = chainCount(); return `${STORY.blockchainTrancada} · ${c.done}/${c.total}`; };
const runPoints = () => (seedsGot + pending.size) * (pending.size === WORD.length ? MULT_NOME : 1);
const drawPts = () => { $('ptsCount').textContent = runPoints().toLocaleString('pt-BR'); };
let seen = {};
try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch { seen = {}; }
function markSeen(k) { seen[k] = 1; try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* ok */ } }

// ---------- fases ----------
const customSeed = params.has('seed') ? Number(params.get('seed')) || 7 : 0; // ?seed=N: cidade avulsa, fora do ranking
let faseIdx = 0;
{
  let f = Number(params.get('fase'));
  if (!f) { try { f = Number(localStorage.getItem('rastax.fase')); } catch { f = 0; } }
  const i = LEVELS.findIndex((l) => l.n === f);
  if (i >= 0 && !lockedIdx(i)) faseIdx = i;
}
// recorde local por fase (chaves novas; as das fases antigas ficam guardadas)
const bestKey = (rankId) => `rastax.best.r${rankId}`;
function loadBest(rankId) { try { return JSON.parse(localStorage.getItem(bestKey(rankId)) || 'null'); } catch { return null; } }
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
  // libera o render target do mapa de ambiente anterior (só .texture.dispose() deixava 1 textura por troca)
  const old = envRT;
  envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  old.dispose();
}
// só a luz e o céu (sem refazer o mapa de ambiente): usado no amanhecer da fase 6
function applyThemeLite(th) {
  setSkyTheme(sky, th);
  sunDir.fromArray(th.sunDir).normalize();
  scene.fog.color.setHex(th.fog); scene.fog.near = th.fogNear; scene.fog.far = th.fogFar;
  sun.color.setHex(th.sun); sun.intensity = th.sunInt;
  hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround); hemi.intensity = th.hemiInt;
  rim.color.setHex(th.rim);
  baseExposure = th.exposure;
}
let baseExposure = 1, dawnK = -1, dawnAcc = 0;
function loadFase(i) {
  faseIdx = i;
  const lv = LEVELS[i];
  const th = THEMES[lv.theme];
  phaseSet = loadPhaseLetters(lv.rankId);
  // a fase anterior só é liberada depois que a nova existir: os materiais novos reaproveitam os shaders
  // já compilados (liberar antes descartava os programas e o 1º quadro recompilava tudo: ~1 s de engasgo)
  const oldLevel = level;
  // murais com as palavras da música da fase
  const murals = !customSeed && lv.musica && lv.musica.murais ? makeMurals(lv.musica.murais, lv.seed, ANISO) : undefined;
  level = buildLevel(scene, T, customSeed ? { seed: customSeed, theme: th } : {
    murals,
    seed: lv.seed, seq: lv.seq, diff: lv.diff, theme: th, palette: lv.paleta, metal: lv.metal, rise: lv.subida, float: lv.flutuante,
    gold: lv.dourado, lightning: lv.relampago, roofColor: lv.telhado, letters: lv.letras, taken: phaseSet, chain: lv.blockchain, aniso: ANISO,
  });
  if (oldLevel) { compileScene(); oldLevel.dispose(); }
  Q.settle();
  level.par = lv.tempoAlvo || Math.max(45, Math.round(level.length * PAR_PER_M * (1 + 0.3 * lv.diff)));
  level.lettersOff = online.active;
  level.onFlash = () => { flashT = 1; setTimeout(() => { if (state !== 'loading') audio.thunderSfx(); }, 350 + Math.random() * 500); };
  applyTheme(th);
  baseExposure = th.exposure; dawnK = -1;
  if (weather) weather.set(lv.clima);
  if (player) { player.gScale = lv.gravidade || 1; player.sMul = customSeed ? 1 : lv.velocidade || 1; }
  // neblina da música (mais fechada)
  if (!customSeed && lv.neblina) { scene.fog.near *= lv.neblina; scene.fog.far *= lv.neblina; }
  beatN = -1; apagaoT = 0;
  $('cpTotal').textContent = level.checkpoints.length;
  $('seedTotal').textContent = level.seeds.length;
  best = loadBest(lv.rankId);
  Rank.setFase(lv.rankId);
  try { localStorage.setItem('rastax.fase', String(lv.n)); } catch { /* sem storage */ }
  if (player) resetRun();
  drawFasePicker();
  drawWords();
}
let faseTimer = 0;
function selectFase(i) {
  if (state !== 'title' && state !== 'finish') return;
  if (online.active && !online.isHost) return;
  i = (i + LEVELS.length) % LEVELS.length;
  // no online o dono só escolhe a bônus e o BLOCKCHAIN se já liberou
  if (online.active) { const d = i > faseIdx || (faseIdx === LEVELS.length - 1 && i === 0) ? 1 : -1; for (let k = 0; k < LEVELS.length && lockedIdx(i); k++) i = (i + d + LEVELS.length) % LEVELS.length; }
  faseIdx = i;
  drawFasePicker(true);
  clearTimeout(faseTimer);
  // reconstrói só quando o jogador parar de trocar
  faseTimer = setTimeout(() => {
    loadFase(i);
    if (state === 'finish') backToTitle();
    if (online.active && online.isHost) online.setFase(LEVELS[i].n).catch((e) => toast(e.message));
  }, 220);
  audio.click();
}
const isLocked = (i = faseIdx) => lockedIdx(i) && !(online.active && !online.isHost);
function drawFasePicker(pending = false) {
  const lv = LEVELS[faseIdx];
  const locked = isLocked();
  $('faseNum').textContent = lv.label;
  $('faseStars').textContent = '★'.repeat(stars(lv)) + '☆'.repeat(5 - stars(lv));
  $('faseName').textContent = customSeed ? `Cidade ${customSeed}` : (locked ? '🔒 ' : '') + lv.name;
  $('faseSong').textContent = !customSeed && lv.musica ? `♪ ${lv.musica.artista} — ${lv.musica.titulo}` : '';
  const b = loadBest(lv.rankId);
  const ps = loadPhaseLetters(lv.rankId), bp = loadPts(lv.rankId);
  const got = lv.letras.filter((k) => ps.has(k)).length;
  const lettersTxt = lv.letras.length ? ` · letras ${got}/${lv.letras.length}${bp ? ` · ${bp.toLocaleString('pt-BR')} pts` : ''}` : '';
  $('faseBest').textContent = locked ? lockText(faseIdx) : (b ? `Recorde ${fmt(b.time)} · rank ${b.rank}` : THEMES[lv.theme].name) + lettersTxt;
  $('fasePick').classList.toggle('lockedbonus', locked);
  $('btnPlay').disabled = locked;
  $('fasePick').classList.toggle('done', lv.letras.length > 0 && got === lv.letras.length);
  $('tagLine').textContent = (lv.blockchain ? 'MAPA SECRETO' : lv.story ? 'A HISTÓRIA' : lv.bonus ? 'FASE BÔNUS' : 'DESAFIO') + ' · ' + (lv.dica || THEMES[lv.theme].name).toUpperCase();
  $('fasePick').classList.toggle('busy', pending);
  $('fasePick').classList.toggle('locked', online.active && !online.isHost);
  $('bestLine').textContent = '';
  drawContinue();
}

// ---------- personagens ----------
// RASTA 01 é a skin original (ME003); 02–08 vêm de Personagens/RASTA0N/RASTA0N.glb (só os clipes do jogo)
// retratos: imagens estáticas (assets/retratos/) — o modelo 3D só baixa quando o personagem é escolhido.
// Para refazer os retratos depois de mudar um personagem: abra o jogo com ?retratos (ver README).
const CHARS = CHARACTERS.map((c) => ({ ...c, name: c.nome, portrait: `assets/retratos/${c.id}.webp` }));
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
  T = makeTextures(ANISO);
  setLoading(0.12, 'Erguendo os prédios…');
  fx = new FX(scene, T);
  weather = new Weather(scene, fx, isTouch);
  Q.extra.push((k) => { fx.setDensity(k); weather.setDensity(k); });
  fx.setDensity(Q.p.particles); weather.setDensity(Q.p.particles);
  drawQuality();
  loadFase(faseIdx);
  const prog = (e) => { if (e.total) setLoading(0.15 + 0.8 * (e.loaded / e.total), 'Chamando o rasta…'); };
  let gltf;
  try { gltf = await loadChar(CHARS[charIdx], prog); } catch (err) {
    console.warn('personagem falhou, voltando ao RASTA 01', err);
    charIdx = 0; gltf = await loadChar(CHARS[0], prog);
  }
  player = new Player(gltf, scene);
  player.emote = 'vibe';
  player.gScale = LEVELS[faseIdx].gravidade || 1; player.sMul = customSeed ? 1 : LEVELS[faseIdx].velocidade || 1;
  buildCharThumbs();
  drawCharPicker();
  resetRun();
  setLoading(0.97, 'Afinando o sound system…');
  // compila os shaders em paralelo com a tela de carregamento ainda visível (sem travar a página)
  try { await compileScene(true); } catch { compileScene(); }
  setLoading(1, 'Pronto!');
  $('loading').classList.add('hide');
  state = 'title';
  drawFasePicker();
  drawWords();
  // intro da história: só na primeira vez (pula com qualquer tecla ou toque)
  if (!seen.intro && !params.has('auto') && !params.get('sala')) showStory(STORY.intro, () => { markSeen('intro'); $('title').classList.add('show'); });
  else $('title').classList.add('show');
  if (params.has('auto')) startGame();
  if (params.has('retratos')) renderAllPortraits();
  if (params.get('sala')) openOnline(params.get('sala'));
  window.__rastax = { get player() { return player; }, get level() { return level; }, selectChar, selectFase, loadFase, online, remotes, cam, get state() { return state; }, teleport, startGame, input, audio, get letters() { return letterSet; }, pending, finishRun, LEVELS, get story() { return storyQ; }, Q };
}

// ---------- seleção de personagem (tela inicial) ----------
let charBusy = false, charWant = -1;
// miniaturas: retratos estáticos (sem baixar os modelos). Se a imagem faltar, fica o número.
const thumbs = CHARS.map((c) => c.portrait);
// ?retratos: gera os retratos de novo (busto, de frente) num renderer à parte, que é liberado no fim.
// O resultado fica em window.__retratos (id → dataURL webp) e cada um é baixado como arquivo.
let thumbR = null, thumbScene, thumbCam;
const TW = 256, TH = 320;
async function renderAllPortraits() {
  const out = {};
  for (const c of CHARS) {
    try { out[c.id] = makeThumb(await loadChar(c)); } catch (err) { console.warn('retrato falhou', c.id, err); }
  }
  thumbR.dispose(); thumbR.forceContextLoss(); thumbR = null;
  window.__retratos = out;
  for (const [id, url] of Object.entries(out)) { const a = document.createElement('a'); a.href = url; a.download = `${id}.webp`; a.click(); }
  console.log('[retratos] prontos:', Object.keys(out).join(', '));
}
function makeThumb(gltf) {
  if (!thumbR) {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.setPixelRatio(1); thumbR.setSize(TW, TH);
    thumbR.toneMapping = THREE.ACESFilmicToneMapping;
    thumbScene = new THREE.Scene();
    thumbScene.add(new THREE.HemisphereLight(0xffe6cc, 0x4a2a3a, 1.5));
    const key = new THREE.DirectionalLight(0xffc596, 2.6); key.position.set(1.6, 2.6, 4);
    const back = new THREE.DirectionalLight(0x8fb0ff, 1.4); back.position.set(-2, 2, -3);
    thumbScene.add(key, back);
    thumbCam = new THREE.PerspectiveCamera(30, TW / TH, 0.1, 50);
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
  const url = thumbR.domElement.toDataURL('image/webp', 0.9);
  thumbScene.remove(m);
  mixer.stopAllAction();
  return url;
}
function buildCharThumbs() {
  const wrap = $('chThumbs');
  wrap.textContent = '';
  CHARS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'chthumb';
    b.title = c.name;
    b.setAttribute('aria-label', c.name);
    const img = new Image();
    img.alt = c.name; img.decoding = 'async';
    img.onerror = () => { b.textContent = String(i + 1).padStart(2, '0'); thumbs[i] = null; if (i === charIdx) drawCharPicker($('charPick').classList.contains('busy')); };
    img.src = c.portrait;
    b.appendChild(img);
    b.addEventListener('click', () => selectChar(i));
    // mouse em cima: já começa a baixar o modelo (a troca fica mais rápida)
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') loadChar(c).catch(() => {}); });
    wrap.appendChild(b);
  });
}
function drawCharPicker(loading = false) {
  $('chName').textContent = CHARS[charIdx].name;
  $('chBio').textContent = CHARS[charIdx].bio || '';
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
}
function swapPlayer(gltf) {
  const old = player;
  if (old.model === gltf.scene) return;
  old.mixer.stopAllAction();
  old.mixer.uncacheRoot(old.model);
  scene.remove(old.root);
  player = new Player(gltf, scene);
  player.gScale = LEVELS[faseIdx].gravidade || 1; player.sMul = customSeed ? 1 : LEVELS[faseIdx].velocidade || 1;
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
  $('pause').classList.remove('show');
  $('fade').classList.remove('on'); respawnT = 0;
  clearRunFx();
  document.body.classList.remove('playing');
  input.enabled = false;
  onlineRace = false;
  resetRun();
  player.emote = 'vibe';
  state = 'title';
  $('title').classList.add('show');
  for (const r of remotes.values()) { r.player.root.visible = false; r.tag.visible = false; }
  level.lettersOff = online.active;
  drawFasePicker();
  drawWords();
  drawLobby();
}

// some com o que é só da corrida (linhas de velocidade, aviso, letra grande) e solta o ritmo da trilha
function clearRunFx() {
  $('speed').style.opacity = hudLast.speed = '0';
  $('bigLetter').classList.remove('show');
  $('toast').className = ''; toastTimer = 0;
  audio.intensity(0);
}

function resetRun() {
  cpIndex = -1; falls = 0; seedsGot = 0; runTime = 0;
  level.resetSeeds(); level.resetCPs(); level.resetHints(); level.resetDynamic(); level.resetLetters();
  pending.clear();
  $('ptsCount').textContent = '0';
  player.ext.set(0, 0, 0);
  drawWords();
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
  if (storyQ) return;
  const lv = LEVELS[faseIdx];
  if (isLocked()) { toast(`🔒 <b>${lockText(faseIdx)}</b>`, 2.4); return; }
  audio.init();
  audio.setMusic(lv.trilha, lv.musica && lv.musica.id);
  // fala de abertura da fase: automática só na primeira vez
  if (!seen['f' + lv.n] && !params.has('auto') && lv.abertura) {
    $('title').classList.remove('show'); $('finish').classList.remove('show');
    showStory([lv.abertura], () => { markSeen('f' + lv.n); beginPlay(); }, { title: `${lv.label} · ${lv.name}` });
    return;
  }
  beginPlay();
}
function beginPlay() {
  const lv = LEVELS[faseIdx];
  Q.settle();
  onlineRace = false;
  level.lettersOff = false;
  $('title').classList.remove('show');
  $('finish').classList.remove('show');
  $('hud').classList.add('show');
  document.body.classList.add('playing');
  input.enabled = true;
  if (state === 'finish') resetRun();
  cam.yaw = player.yaw; cam.pitch = 0.26;
  player.emote = null;
  state = 'play';
  newTicket();
  if (lv.dica) setTimeout(() => { if (state === 'play') toast(`<b>${lv.dica}</b>`, 3); }, 3400);
  toast(!online.active && lv.letras.some((k) => !phaseSet.has(k)) ? 'Chegue ao <b>PORTAL</b> · pegue as letras <b>CRYPTORASTAS</b>' : 'Chegue ao <b>PORTAL</b> no fim dos telhados', 3.2);
  if (!isTouch && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* ok */ } }
}

// ranking: ticket do servidor quando a corrida começa de verdade (o tempo é conferido com o relógio dele)
function newTicket() { if (rankedLevel && !onlineRace) Rank.startTicket(LEVELS[faseIdx].rankId); }

const lockPointer = () => { if (!isTouch && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* ok */ } } };
function setPause(p) {
  if (p && state === 'play') {
    state = 'pause';
    const lv = LEVELS[faseIdx];
    $('pauseFase').textContent = `${lv.label} · ${lv.name} · ${fmt(runTime)}`;
    // corrida online: não dá para reiniciar sozinho; o menu volta para a sala
    $('btnRestart').hidden = onlineRace;
    $('btnMenu').textContent = onlineRace ? 'VOLTAR À SALA' : 'MENU PRINCIPAL';
    $('pause').classList.add('show'); audio.pause(true); audio.back();
    $('speed').style.opacity = hudLast.speed = '0'; // linhas de velocidade voltam sozinhas ao continuar
    if (document.exitPointerLock) document.exitPointerLock();
    // sem foco automático: quem pausou segurando ESPAÇO soltaria a tecla em cima do CONTINUAR
  } else if (!p && state === 'pause') {
    if (subPanel()) return; // configurações/sair abertos por cima: fecha eles primeiro
    state = 'play'; $('pause').classList.remove('show'); audio.pause(false); audio.click(); blurUi();
    lockPointer();
  }
}
// REINICIAR FASE: tudo do zero (tempo, sementes, letras desta corrida, checkpoints e obstáculos)
function restartRun() {
  if (state !== 'pause' || onlineRace) return;
  $('pause').classList.remove('show'); audio.pause(false); audio.click(); blurUi();
  $('fade').classList.remove('on'); respawnT = 0;
  clearRunFx();
  resetRun();
  cam.yaw = player.yaw;
  state = 'play';
  newTicket();
  lockPointer();
}
// MENU PRINCIPAL: encerra a corrida (nada continua rodando) e volta à tela inicial
function goMenu() {
  if (state !== 'pause') return;
  audio.pause(false);
  backToTitle();
}
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state === 'play' && !isTouch && !params.has('auto')) setPause(true);
});

function respawn(countFall, sound = true) {
  if (countFall) { falls++; if (sound) audio.fall(); }
  level.resetDynamic();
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
  $('speed').style.opacity = hudLast.speed = '0'; audio.intensity(0);
  player.emote = 'victory';
  audio.finish(); buzz([30, 60, 30, 60, 80]);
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
  const lv = LEVELS[faseIdx];
  if (!best || runTime < best.time) { best = { time: runTime, rank }; rec = true; try { localStorage.setItem(bestKey(lv.rankId), JSON.stringify(best)); } catch { /* sem storage */ } }
  $('fBest').textContent = rec ? 'NOVO RECORDE!' : `Recorde: ${fmt(best.time)}`;
  $('fFase').textContent = `${lv.label} · ${lv.name}`;
  // letras: só contam agora, ao terminar a fase (e nunca no online)
  const before = letterSet.size;
  const chainWas = blockchainUnlocked();
  const run = new Set(pending), pts = wasOnline ? 0 : runPoints();
  if (!wasOnline) {
    for (const k of pending) { letterSet.add(k); phaseSet.add(k); }
    savePhaseLetters(lv.rankId, phaseSet);
  }
  pending.clear();
  if (letterSet.size !== before) saveLetters();
  const completed = before < WORD.length && letterSet.size === WORD.length;
  const bestPts = loadPts(lv.rankId), ptsRec = pts > bestPts;
  if (ptsRec) { try { localStorage.setItem(ptsKey(lv.rankId), String(pts)); } catch { /* ok */ } }
  $('fPts').textContent = pts.toLocaleString('pt-BR');
  $('fPtsBox').hidden = wasOnline;
  $('fStory').textContent = (lv.fim || '') + (wasOnline ? '' : `${lv.fim ? ' · ' : ''}${run.size === WORD.length ? 'NOME COMPLETO! ×1.000' : `${run.size}/12 letras`}${ptsRec ? ' · recorde de pontos' : bestPts ? ` · melhor ${bestPts.toLocaleString('pt-BR')}` : ''}`);
  $('fLetters').innerHTML = !wasOnline && lv.letras.length ? lv.letras.map((k) => `<span class="${run.has(k) ? 'got' : phaseSet.has(k) ? 'old' : 'miss'}">${run.has(k) || phaseSet.has(k) ? WORD[k] : '?'}</span>`).join('') : '';
  const next = faseIdx + 1;
  $('btnNext').hidden = wasOnline || next >= LEVELS.length || lockedIdx(next);
  const chainNow = !chainWas && blockchainUnlocked();
  sendRun({ time: runTime, seeds: seedsGot, rank, fase: lv.rankId });
  drawWords();
  drawFasePicker();
  // palavra completa e final da fase 6: telas especiais por cima do CHEGOU!
  const after = [];
  if (!wasOnline && lv.n === 6 && !seen.final6) after.push(() => showStory([STORY.finalFase6], () => { markSeen('final6'); runAfter(); }));
  if (completed) after.push(() => { audio.wordComplete(); setTimeout(() => audio.unlock(), 1300); showStory(STORY.palavraCompleta, runAfter, { word: true }); });
  if (chainNow) after.push(() => { audio.unlock(); showStory(STORY.blockchainLiberada, runAfter); });
  const runAfter = () => { const f = after.shift(); if (f) f(); };
  if (after.length) setTimeout(runAfter, 1700);
  $('hud').classList.remove('show');
  document.body.classList.remove('playing');
  setTimeout(() => $('finish').classList.add('show'), 900);
  for (let i = 0; i < 4; i++) setTimeout(() => fx.burst(player.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), new THREE.Color().setHSL(Math.random() * 0.35, 1, 0.6).multiplyScalar(3), 40, 7), i * 250);
}

// câmera não atravessa prédio: raio contra as caixas de colisão grossas (prédios, telhados, caixas d'água).
// Antes era um raycast nos triângulos das malhas fundidas da cidade, todo quadro — no celular custava ~5% do quadro.
function camRayBoxes(o, d, far) {
  let best = Infinity;
  for (const b of level.boxes) {
    const mn = b.min, mx = b.max;
    if (mx.x - mn.x < 1.6 || mx.z - mn.z < 1.6 || mx.y - mn.y < 0.5) continue; // postes, cordas, bordas finas
    let t0 = 0, t1 = far, ok = true;
    for (const ax of ['x', 'y', 'z']) {
      const od = o[ax], dd = d[ax];
      if (Math.abs(dd) < 1e-8) { if (od < mn[ax] || od > mx[ax]) { ok = false; break; } continue; }
      let ta = (mn[ax] - od) / dd, tb = (mx[ax] - od) / dd;
      if (ta > tb) { const k = ta; ta = tb; tb = k; }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) { ok = false; break; }
    }
    // origem dentro da caixa (t0 = 0) não conta: igual ao raycast antigo, que não via a face de dentro
    if (ok && t0 > 0 && t0 < best) best = t0;
  }
  return best;
}
// só mexe no DOM quando o texto muda (escrever todo quadro obrigava o navegador a refazer o layout)
const hudLast = {};
function setText(id, v) { v = String(v); if (hudLast[id] !== v) { hudLast[id] = v; $(id).textContent = v; } }
function updateHUD() {
  setText('timer', fmt(runTime));
  setText('seedCount', seedsGot);
  setText('cpCount', Math.max(0, cpIndex + 1));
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
  const hitD = camRayBoxes(cam.target, off, dist + 0.4);
  if (hitD < Infinity) dist = Math.max(0.7, hitD - 0.35);
  cam.cur = dist < cam.cur ? dist : damp(cam.cur, dist, 4, dt);
  camera.position.copy(cam.target).addScaledVector(off, cam.cur);
  if (cam.shake > 0 && !cfg.tremor) cam.shake = 0;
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
    else if (e.type === 'walljump') {
      audio.jump(); audio.vault(); buzz(14);
      fx.puff(pc.set(player.pos.x - e.nx * 0.35, player.pos.y + 1, player.pos.z - e.nz * 0.35), 6, 0.8, 1.6);
      cam.shake = Math.max(cam.shake, 0.25);
    }
    else if (e.type === 'vault') audio.vault();
    else if (e.type === 'slide') { audio.slide(); buzz(12); fx.puff(player.pos, 5, 0.5, 1.4); }
    else if (e.type === 'land') {
      const p = clamp((-e.v - 6) / 18, 0, 1);
      if (e.air > 0.25) { audio.land(p); if (p > 0.35) buzz(Math.round(10 + p * 25)); fx.puff(player.pos, 4 + Math.round(p * 8), 0.7 + p, 1.5 + p * 2); cam.shake = Math.max(cam.shake, p * 0.9); }
    } else if (e.type === 'step') { audio.footstep(); if (player.hs > PHYS.RUN + 1) fx.puff(player.pos, 1, 0.4, 0.6); }
    else if (e.type === 'climb') audio.climb();
    else if (e.type === 'bounce') { if (e.box.power) audio.trampoline(); else audio.bounce(); level.bouncePad(e.box); fx.burst(player.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), new THREE.Color(0.3, 2.8, 0.9), 30, 5); cam.shake = 0.5; }
  }
  player.ev.length = 0;
}

function play(dt) {
  const inp = input.poll(dt);
  if (inp.pause) { setPause(true); return; }
  if (inp.mute) toggleMute();
  if (inp.respawn) respawn(false);
  if (respawnT > 0) { respawnT -= dt; inp.x = inp.y = 0; inp.jumpPressed = inp.slidePressed = false; }

  gameTime += dt;
  runTime = onlineRace ? Math.max(0, (online.serverNow() - raceStartAt) / 1000) : runTime + dt;
  level.update(dt, gameTime, camera.position);
  player.ext.copy(level.windAt(player.pos, gameTime));
  // vento da música: rajadas que vão e voltam, girando devagar
  const lvw = LEVELS[faseIdx].vento;
  if (lvw && !customSeed) {
    const k = lvw * (0.45 + 0.55 * Math.max(0, Math.sin(gameTime * 0.8) * Math.sin(gameTime * 0.31 + 1)));
    const a = gameTime * 0.07 + faseIdx;
    player.ext.x += Math.cos(a) * k; player.ext.z += Math.sin(a) * k;
  }
  player.update(dt, inp, cam.yaw, level.boxes);
  // primeira vez encostando numa parede alta no ar: ensina o salto na parede
  if (player.wall && !seen.wallkick && !onlineRace) { markSeen('wallkick'); toast(`Na parede: <b>${isTouch ? 'PULO' : 'ESPAÇO'}</b> para saltar dela`, 2.8, 'hint'); }
  handleEvents();
  if (player.ground && level.stepOn(player.ground)) audio.tileBreak();
  // perigos: drone (cone de luz) ou laser ligado devolvem ao último sound system
  if (respawnT <= 0) {
    const hz = level.hazardAt(player.pos);
    if (hz) {
      if (hz.type === 'laser') audio.laserZap(); else audio.droneAlert();
      buzz(60);
      fx.burst(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), hz.type === 'laser' ? new THREE.Color(3, 0.3, 0.3) : new THREE.Color(3, 2.6, 1), 30, 5);
      toast(STORY.pego, 2, 'hint');
      cam.shake = 0.6;
      respawn(true, false);
    }
  }
  const ring = level.ringAt(player.pos);
  if (ring) {
    player.vel.addScaledVector(ring.dir, 11); player.vel.y = Math.max(player.vel.y, 9);
    audio.bounce(); fx.burst(ring.pos, new THREE.Color(3, 2.4, 0.6), 30, 5); cam.shake = 0.3;
  }
  // letras do nome (só no modo solo)
  if (!onlineRace) for (const L of level.letters) {
    if (L.got) continue; // as já salvas (apagadas) também valem pontos de novo
    if (L.pos.distanceToSquared(pc.copy(player.pos).setY(player.pos.y + 0.9)) < 1.6 * 1.6) {
      L.got = true; pending.add(L.idx);
      audio.letter(); buzz(25);
      fx.burst(L.pos, new THREE.Color(3, 2.4, 0.4), 50, 6);
      bigLetter(L.ch);
      drawWords();
      drawPts();
      $('ptsBox').classList.remove('bump'); void $('ptsBox').offsetWidth; $('ptsBox').classList.add('bump');
      if (pending.size === WORD.length) toast('<b>CRYPTORASTAS</b> completo! Pontos ×1.000', 2.6, 'cp');
    }
  }
  if (onlineRace) sendMyState(dt);

  pc.copy(player.pos); pc.y += 0.95;
  for (let i = 0; i < level.seeds.length; i++) {
    const s = level.seeds[i];
    if (s.taken) continue;
    if (s.pos.distanceToSquared(pc) < 1.25) {
      level.takeSeed(i); seedsGot++; drawPts(); audio.collect();
      fx.burst(s.pos, SEED_COLS[s.c], 18, 3.5);
      const el = $('seedBox'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
  }
  for (const cp of level.checkpoints) {
    if (cp.idx <= cpIndex) continue;
    const dx = cp.pos.x - player.pos.x, dz = cp.pos.z - player.pos.z;
    if (dx * dx + dz * dz < 2.7 * 2.7 && Math.abs(cp.pos.y - player.pos.y) < 2.5) {
      cpIndex = cp.idx; level.activateCP(cp); audio.checkpoint(); buzz([18, 50, 18]);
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
  { const so = (Math.round(clamp((player.hs - PHYS.RUN - 0.5) / 2.5, 0, 1) * 0.85 * 20) / 20).toFixed(2); if (hudLast.speed !== so) { hudLast.speed = so; $('speed').style.opacity = so; } }
  updateHUD();
}

function toggleMute() {
  audio.setMuted(!audio.muted);
  $('btnMute').textContent = audio.muted ? '🔇' : '🔊';
}

let last = performance.now(), pickDir = 0, pickDirY = 0;
// ?fps: medidor na tela (FPS, tempo de frame, perfil e resolução) para comparar antes/depois
let fpsEl = null;
function setFpsMeter(on) {
  if (on && !fpsEl) fpsEl = Object.assign(document.body.appendChild(document.createElement('div')), { id: 'fpsMeter' });
  else if (!on && fpsEl) { fpsEl.remove(); fpsEl = null; }
}
let fpsAcc = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  // celular travado em 30 FPS (js/quality.js): pula este quadro da tela sem atualizar nada
  if (Q.cap && now - last < Q.capMs) return;
  const rawDt = (now - last) / 1000;
  const dt = Math.min(rawDt, 1 / 20);
  last = now;
  Q.tick(rawDt);
  if (fpsEl && (fpsAcc += rawDt) > 0.5) { fpsAcc = 0; fpsEl.textContent = `${Math.round(Q.fps)} FPS · ${(Q.ft * 1000).toFixed(1)} ms · ${Q.label}${Q.cap ? ` · trava ${Q.cap}` : ''} · res ${Math.round(Q.pixelRatio() * 100)}%`; }
  if (state === 'loading') return;
  worldTime += dt;
  sky.material.uniforms.time.value = worldTime;
  if (storyQ) tickStory(dt);
  if (state === 'play' && !storyQ) play(dt);
  else {
    const inp = input.poll(dt);
    if (storyQ) { if (inp.jumpPressed || inp.pause) advanceStory(); inp.x = inp.y = 0; }
    if (inp.pause || inp.nav.b) { if (!menuBack() && state === 'pause') setPause(false); }
    else menuNav(inp.nav);
    // controle na tela inicial: A joga
    if (state === 'title' && inp.nav.a && !storyQ && !online.active && !uiBusyNow() && $('title').classList.contains('show')) startGame();
    // ←/→ trocam o personagem e ↑/↓ a fase na tela inicial (teclado ou controle)
    const dir = state === 'title' && !storyQ && Math.abs(inp.x) > 0.6 ? Math.sign(inp.x) : 0;
    if (dir && dir !== pickDir && !uiBusyNow()) selectChar(charIdx + dir);
    pickDir = dir;
    const dirY = state === 'title' && !storyQ && Math.abs(inp.y) > 0.6 ? Math.sign(inp.y) : 0;
    if (dirY && dirY !== pickDirY && !uiBusyNow()) selectFase(faseIdx - dirY);
    pickDirY = dirY;
    if (state === 'countdown') tickCountdown();
    level.update(dt, gameTime, camera.position);
    if (state === 'title' || state === 'finish' || state === 'countdown') player.update(dt, { x: 0, y: 0, jump: false, jumpPressed: false, sprint: false }, cam.yaw, level.boxes);
    player.ev.length = 0;
  }
  if (remotes.size) updateRemotes(dt);
  if (state !== 'pause') {
    player.animate(dt);
    fx.update(dt, camera.position);
    weather.update(dt, camera.position);
  }
  updateCamera(dt);
  updateSkyFx(dt);
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').className = ''; }
  if (!glLost) { Q.beforeRender(); if (Q.p.post) composer.render(); else renderer.render(scene, camera); }
});

// ---------- robustez: GPU perdida e aba em segundo plano ----------
// celular sem memória pode derrubar o contexto WebGL: espera ele voltar e refaz o mapa de ambiente
let glLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  glLost = true;
  if (state === 'play') setPause(true);
  toast('Recuperando os gráficos…', 30);
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  glLost = false;
  if (level) applyTheme(THEMES[LEVELS[faseIdx].theme]);
  toast('Gráficos de volta!', 1.6);
}, false);
// aba escondida ou app em segundo plano: pausa a corrida solo e cala o som
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play' && !onlineRace) setPause(true);
    audio.pause(true);
  } else if (state !== 'pause') audio.pause(false);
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
  $('rankTitle').textContent = `TOP 10 · ${LEVELS[faseIdx].label}`;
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
const uiBusyNow = () => !!subPanel() || $('rankPanel').classList.contains('show') || $('onlinePanel').classList.contains('show') || !!document.querySelector('.cl-modalBackdrop');
const uiBusy = (e) => uiBusyNow() || e.target.closest?.('input, textarea, [contenteditable], .cl-rootBox, .cl-modalBackdrop') || document.querySelector('.cl-modalBackdrop');

// ---------- UI ----------
$('btnPlay').addEventListener('click', () => { audio.click(); startGame(); });
$('chPrev').addEventListener('click', () => selectChar(charIdx - 1));
$('chNext').addEventListener('click', () => selectChar(charIdx + 1));
$('btnChar').addEventListener('click', backToTitle);
$('btnResume').addEventListener('click', () => setPause(false));
$('btnRestart').addEventListener('click', restartRun);
$('btnMenu').addEventListener('click', goMenu);
$('btnQuit').addEventListener('click', openQuit);
$('btnContinue').addEventListener('click', () => {
  const i = continueTarget();
  if (i < 0 || state !== 'title' || storyQ) return;
  audio.click();
  clearTimeout(faseTimer);
  if (i !== faseIdx) loadFase(i);
  startGame();
});
$('btnCredits').addEventListener('click', openCredits);
$('btnAgain').addEventListener('click', () => { audio.click(); startGame(); });
$('btnNext').addEventListener('click', () => { if (storyQ) return; audio.click(); loadFase(Math.min(LEVELS.length - 1, faseIdx + 1)); state = 'title'; startGame(); });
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
for (const id of ['btnQual', 'btnQual2']) $(id).addEventListener('click', (e) => { e.stopPropagation(); openSettings(); });
addEventListener('keydown', (e) => {
  if (uiBusy(e)) { if (e.code === 'Escape') $('rankPanel').classList.remove('show'); return; }
  if (storyQ) { if (storyQ.t > 0.3) advanceStory(); e.preventDefault(); return; }
  // tecla num botão focado (navegação pelo teclado): o próprio botão responde
  if (e.target.closest?.('button')) return;
  if (state === 'title' && !online.active && !uiBusyNow() && (e.code === 'Enter' || e.code === 'Space')) startGame();
  else if (state === 'finish' && e.code === 'Enter' && $('finish').classList.contains('show')) startGame();
});

// ---------- menus: configurações, créditos, sair e navegação por controle/teclado ----------
const SUBS = ['bye', 'quitPanel', 'settings', 'credits'];
function subPanel() { for (const id of SUBS) if ($(id).classList.contains('show')) return $(id); return null; }
const blurUi = () => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); };
// foca o primeiro botão do painel (controle e teclado já começam navegando)
function focusFirst(panel) {
  const el = panel.querySelector('button:not([hidden]):not(:disabled), input');
  if (el) { try { el.focus({ preventScroll: true }); } catch { /* ok */ } }
}
function openPanel(id, first = null) {
  $(id).classList.add('show');
  if (first) { try { first.focus({ preventScroll: true }); } catch { /* ok */ } } else focusFirst($(id));
}
function closePanel(id) {
  if (!$(id).classList.contains('show')) return;
  $(id).classList.remove('show'); audio.back(); blurUi();
  // voltou para a pausa: o foco volta para ela
  if (state === 'pause' && !subPanel()) focusFirst($('pause'));
  else if (state === 'title' && !subPanel()) blurUi();
}
// ESC / B do controle: fecha o painel de cima; na pausa sem painel por cima, continua a corrida
function menuBack() {
  const top = subPanel();
  if (top) { if (top.id === 'bye') return true; closePanel(top.id); return true; }
  if ($('rankPanel').classList.contains('show')) { audio.back(); $('rankPanel').classList.remove('show'); blurUi(); return true; }
  if ($('onlinePanel').classList.contains('show')) { audio.back(); $('onlinePanel').classList.remove('show'); blurUi(); return true; }
  return false;
}
const NAV = ['bye', 'quitPanel', 'settings', 'credits', 'rankPanel', 'onlinePanel', 'pause', 'finish'];
function menuNav(n) {
  if (!n || (!n.dx && !n.dy && !n.a) || storyQ) return;
  let panel = null;
  for (const id of NAV) if ($(id).classList.contains('show')) { panel = $(id); break; }
  if (!panel) return;
  const items = [...panel.querySelectorAll('button, input[type=range]')].filter((el) => !el.disabled && el.offsetParent !== null);
  if (!items.length) return;
  let i = items.indexOf(document.activeElement);
  const cur = items[i];
  if (n.dx && cur && cur.type === 'range') {
    cur.value = Number(cur.value) + n.dx * (Number(cur.step) || 1);
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const d = n.dy || n.dx;
  if (d) {
    i = i < 0 ? 0 : (i + d + items.length) % items.length;
    items[i].focus({ preventScroll: true });
    items[i].scrollIntoView({ block: 'nearest' });
    audio.hover();
  } else if (n.a) {
    if (cur) cur.click(); else items[0].focus();
  }
}
// som ao passar o mouse nos botões
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const b = e.target.closest?.('button');
  if (b && b !== e.relatedTarget?.closest?.('button') && !b.disabled) audio.hover();
});

// CONFIGURAÇÕES
function openSettings() { audio.click(); drawSettings(); openPanel('settings'); }
const RANGE_IDS = { cfGeral: 'geral', cfMusica: 'musica', cfEfeitos: 'efeitos', cfSens: 'sens', cfBotoes: 'botoes' };
const TOG_IDS = { cfTremor: 'tremor', cfFps: 'fps', cfInvY: 'invY', cfVib: 'vibrar' };
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsOk = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
function drawSettings() {
  for (const [id, k] of Object.entries(RANGE_IDS)) { $(id).value = cfg[k]; $(id + 'V').textContent = cfg[k] + '%'; }
  for (const [id, k] of Object.entries(TOG_IDS)) $(id).setAttribute('aria-pressed', String(!!cfg[k]));
  $('cfFull').setAttribute('aria-pressed', String(!!fsEl()));
  $('cfFullRow').hidden = !fsOk;
  $('cfVibRow').hidden = !navigator.vibrate;
  drawQuality();
}
function applySettings() {
  audio.setVolumes({ master: cfg.geral / 100, music: cfg.musica / 100, sfx: cfg.efeitos / 100 });
  input.lookMul = cfg.sens / 100; input.invY = cfg.invY;
  $('touch').style.setProperty('--k', String(cfg.botoes / 100));
  setFpsMeter(cfg.fps || params.has('fps'));
}
for (const [id, k] of Object.entries(RANGE_IDS)) {
  $(id).addEventListener('input', () => {
    cfg[k] = Number($(id).value); $(id + 'V').textContent = cfg[k] + '%';
    applySettings(); saveSettings(cfg);
    if (k === 'efeitos' || k === 'geral') audio.click(); // ouve o volume novo
  });
}
for (const [id, k] of Object.entries(TOG_IDS)) {
  $(id).addEventListener('click', () => {
    cfg[k] = !cfg[k]; $(id).setAttribute('aria-pressed', String(cfg[k]));
    applySettings(); saveSettings(cfg); audio.click();
    if (k === 'vibrar' && cfg.vibrar) buzz(30);
  });
}
// qualidade: AUTO e os perfis (ver js/quality.js)
for (const c of CHOICES) {
  const b = document.createElement('button');
  b.dataset.q = c; b.textContent = c === 'auto' ? 'AUTO' : PROFILES[c].label;
  b.addEventListener('click', () => { audio.click(); Q.set(c); });
  $('cfQual').appendChild(b);
}
// tela cheia; no celular também trava a tela deitada (quando o navegador deixa)
$('cfFull').addEventListener('click', async () => {
  audio.click();
  try {
    if (fsEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const de = document.documentElement;
      await (de.requestFullscreen || de.webkitRequestFullscreen).call(de, { navigationUI: 'hide' });
      if (isTouch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    }
  } catch { toast('Tela cheia indisponível neste navegador', 2); }
});
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => $('cfFull').setAttribute('aria-pressed', String(!!fsEl())));
$('cfReset').addEventListener('click', () => { Object.assign(cfg, DEFAULTS); saveSettings(cfg); applySettings(); Q.set('auto'); drawSettings(); audio.click(); });
$('cfClose').addEventListener('click', () => closePanel('settings'));
applySettings();

// CRÉDITOS (as músicas vêm das próprias fases)
function openCredits() {
  audio.click();
  if (!$('credText').childElementCount) {
    const songs = [MENU_MUSICA, ...LEVELS.map((l) => l.musica)].filter(Boolean);
    const seenSong = new Set();
    const li = songs.filter((m) => !seenSong.has(m.id) && seenSong.add(m.id)).map((m) => `<li><b>${esc(m.artista)}</b> — ${esc(m.titulo)}</li>`).join('');
    $('credText').innerHTML = `
      <h3>RASTAX</h3><ul><li>Parkour nos telhados com os rastas da Tribo <b>CryptoRastas</b>.</li></ul>
      <h3>PERSONAGENS</h3><ul><li>Os ${CHARS.length} rastas da coleção CryptoRastas.</li></ul>
      <h3>TRILHA</h3><ul><li>Playlist <b>CryptoRastas Family</b> (Digitaldubs), tocada pelo Audius:</li>${li}</ul>
      <h3>TECNOLOGIA</h3><ul><li><b>three.js</b> (gráficos 3D) · <b>Audius</b> (música) · <b>Clerk</b> (login) · <b>Upstash</b> (ranking e salas) · <b>Vercel</b> (site)</li><li>Fontes <b>Bungee</b> e <b>Rubik</b> (Google Fonts)</li></ul>
      <h3>JAH GUIA</h3><ul><li>Obrigado por jogar. One love!</li></ul>`;
  }
  openPanel('credits');
}
$('credClose').addEventListener('click', () => closePanel('credits'));

// SAIR: no navegador não dá para fechar a aba à força — confirma e mostra a tela de despedida
function openQuit() { audio.click(); openPanel('quitPanel', $('quitNo')); } // foco no CANCELAR (Enter sem querer não sai)
$('quitNo').addEventListener('click', () => closePanel('quitPanel'));
$('quitYes').addEventListener('click', () => {
  $('quitPanel').classList.remove('show');
  if (online.active) { online.leave(); clearRemotes(); }
  if (state === 'pause') goMenu(); else if (state !== 'title') backToTitle();
  $('title').classList.remove('show');
  openPanel('bye');
  audio.pause(true);
  // app instalado (tela inicial) ou janela aberta por script: aí o navegador deixa fechar
  try { window.close(); } catch { /* aba normal: fica a despedida */ }
});
$('byeBack').addEventListener('click', () => {
  $('bye').classList.remove('show'); blurUi();
  audio.pause(false); audio.click();
  $('title').classList.add('show');
});

// CONTINUAR: primeira fase (na ordem) ainda sem recorde, se o jogador já tem algum progresso
function continueTarget() {
  if (customSeed || online.active) return -1;
  if (!LEVELS.some((l) => loadBest(l.rankId))) return -1;
  for (let i = 0; i < LEVELS.length; i++) if (!isLocked(i) && !loadBest(LEVELS[i].rankId)) return i;
  return -1;
}
function drawContinue() {
  const i = continueTarget();
  $('btnContinue').hidden = i < 0 || i === faseIdx;
  if (i >= 0) $('btnContinue').textContent = `CONTINUAR ▶ ${LEVELS[i].label}`;
}

// ---------- narrativa (telas com fade; pulam com qualquer tecla, toque ou botão) ----------
let storyQ = null;
function showStory(lines, done, opt = {}) {
  storyQ = { lines, i: 0, done, t: 0, opt };
  $('story').classList.toggle('word', !!opt.word);
  $('story').classList.add('show');
  input.enabled = false;
  renderStory();
}
function renderStory() {
  const q = storyQ, el = $('storyText');
  el.classList.remove('in'); void el.offsetWidth;
  el.innerHTML = (q.opt.title ? `<small>${esc(q.opt.title)}</small>` : '') + (q.opt.word && q.i === 0 ? wordHtml(true) : '') + `<span>${esc(q.lines[q.i])}</span>`;
  el.classList.add('in');
  q.t = 0;
}
function advanceStory() {
  const q = storyQ;
  if (!q || q.t < 0.3) return;
  q.i++;
  audio.click();
  if (q.i < q.lines.length) { renderStory(); return; }
  storyQ = null;
  $('story').classList.remove('show');
  if (q.done) q.done();
}
function tickStory(dt) {
  storyQ.t += dt;
  if (storyQ.t > 5.5) { storyQ.t = 1; advanceStory(); } // segue sozinho se ninguém tocar
}
$('story').addEventListener('pointerdown', (e) => { e.preventDefault(); audio.init(); advanceStory(); });

// letra grande no centro (~1 s)
function bigLetter(ch) {
  const el = $('bigLetter');
  el.textContent = ch;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

// palavra CRYPTORASTAS: acesa (salva), piscando (pega nesta corrida) ou apagada
// set: letras salvas (menu: o progresso geral; na corrida: as da fase)
// hud: acesa = pega nesta corrida, meio apagada = já salva antes nesta fase
function wordHtml(all = false, set = letterSet, hud = false) {
  const cls = (i) => (hud ? (pending.has(i) ? 'on' : set.has(i) ? 'old' : '') : all || set.has(i) ? 'on' : pending.has(i) ? 'pend' : '');
  return `<span class="wordrow">${[...WORD].map((c, i) => `<i class="${cls(i)}">${c}</i>`).join('')}</span>`;
}
function drawWords() {
  if (!$('hudWord')) return;
  $('hudWord').innerHTML = wordHtml(false, phaseSet, true);
  $('hudWord').hidden = onlineRace || online.active;
  $('menuWord').innerHTML = wordHtml() + `<b>${letterSet.size}/${WORD.length}</b>`;
}

// relâmpago (clarão + trovão) e o céu da fase 6 indo da madrugada ao amanhecer
function updateSkyFx(dt) {
  const lv = LEVELS[faseIdx];
  if (lv.ceuFinal && (state === 'play' || state === 'title' || state === 'finish')) {
    dawnAcc += dt;
    if (dawnAcc > 0.25) {
      dawnAcc = 0;
      // progresso pelo ponto do percurso mais perto do jogador
      const pts = level.pathPts;
      let bi = 0, bd = Infinity;
      for (let i = 0; i < pts.length; i += 2) { const d = (pts[i].x - player.pos.x) ** 2 + (pts[i].z - player.pos.z) ** 2; if (d < bd) { bd = d; bi = i; } }
      const k = state === 'finish' ? 1 : Math.min(1, bi / Math.max(1, pts.length - 1));
      if (Math.abs(k - dawnK) > 0.01) { dawnK = dawnK < 0 ? k : dawnK + (k - dawnK) * 0.35; applyThemeLite(mixTheme(THEMES[lv.ceu], THEMES[lv.ceuFinal], dawnK)); }
    }
  }
  flashT = Math.max(0, flashT - dt * 2.2);
  const f = level.flash || 0;
  // efeitos da música: pulso de luz e tremor na batida (bpm da faixa), apagões
  let mul = 1;
  const playing = state === 'play' || state === 'countdown';
  if (!customSeed && lv.musica && lv.musica.bpm && (lv.pulso || lv.tremor)) {
    const t = audio.songTime() ?? worldTime;
    const beat = t * lv.musica.bpm / 60;
    const env = Math.exp(-(beat % 1) * 7);
    if (lv.pulso && !calm()) mul *= 1 + lv.pulso * 0.35 * env;
    const bn = Math.floor(beat);
    if (lv.tremor && !calm() && playing && bn !== beatN && bn % 2 === 0) cam.shake = Math.max(cam.shake, lv.tremor);
    beatN = bn;
  }
  if (!customSeed && lv.apagao && playing) {
    apagaoT += dt;
    // escurece e volta suave (sem piscar: flashes acima de 3/s são risco de crise fotossensível)
    const d = (apagaoT % (lv.apagao + 1.6)) - lv.apagao;
    if (d > 0) mul *= 1 - 0.75 * Math.max(0, Math.min(1, d / 0.35, (1.6 - d) / 0.45));
  }
  renderer.toneMappingExposure = baseExposure * mul * (1 + Math.max(f, flashT) * 1.4);
}
let beatN = -1, apagaoT = 0;
// acessibilidade: com "reduzir movimento" no sistema, sem tremor nem pulso de luz na batida
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
// …ou com "Tremor e luz na batida" desligado nas configurações (aí também sem tremor de impacto)
const calm = () => REDUCED_MOTION || !cfg.tremor;
const faseIndexOf = (n) => Math.max(0, LEVELS.findIndex((l) => l.n === n));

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
  if (!online.isHost && room.fase !== LEVELS[faseIdx].n && (state === 'title' || state === 'finish')) loadFase(faseIndexOf(room.fase));
  if (level) level.lettersOff = true;
  drawWords();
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
  // linha do tempo no relógio do servidor, pela hora em que o outro ENVIOU (at): oscilação da rede não vira tranco.
  // Pelo servidor (relay) a mesma amostra pode vir repetida em vários polls: descarta.
  const t = Number.isFinite(st.at) ? st.at : online.serverNow();
  const lastS = r.snaps[r.snaps.length - 1];
  if (lastS && t <= lastS.t) return;
  // atraso de exibição adaptativo: quanto a amostra demorou para chegar + o intervalo entre amostras.
  // P2P fica ~100–150 ms; pelo servidor (~2–4 amostras/s, ~600 ms de idade) passa de 1 s — sem isso o
  // remoto ficava sem dado novo e andava aos saltos. Sobe rápido quando a rede piora, desce devagar.
  const lag = online.serverNow() - t;
  const gap = lastS ? Math.min(t - lastS.t, 1000) : (viaRelay ? 450 : 67);
  r.lag = r.lag == null ? lag : lag > r.lag ? r.lag * 0.5 + lag * 0.5 : r.lag * 0.95 + lag * 0.05;
  r.gap = r.gap == null ? gap : r.gap * 0.8 + gap * 0.2;
  r.delayGoal = clamp(r.lag + r.gap * 1.15 + 30, 100, 1600);
  if (r.snaps.length < 3) r.delay = r.delayGoal;
  // Estava sem dado novo (remoto parado no fim da extrapolação: largada depois da contagem, troca
  // P2P ↔ servidor). Em vez de pular até a amostra nova, ancora no ponto MOSTRADO agora, um intervalo
  // normal antes dela, e recua a linha do tempo até a âncora: o remoto segue na velocidade real e o
  // atraso volta ao normal sozinho (encolhe devagar).
  if (r.starved && lastS && lastS.s !== 'c' && r.rt > lastS.t) {
    const ta = Math.max(lastS.t + 1, t - Math.max(r.gap || 0, 100) - 150);
    if (t > ta) {
      const q = r.player.pos;
      r.snaps.push({ ...lastS, p: [q.x, q.y, q.z], t: ta });
      r.delay = online.serverNow() - ta;
    }
  }
  r.starved = false;
  r.snaps.push({ ...st, t });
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
  const lv = LEVELS[faseIndexOf(room.fase)];
  $('lobFase').innerHTML = `${lv.label} · <b>${esc(lv.name)}</b>`;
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
  if (room.fase !== LEVELS[faseIdx].n) loadFase(faseIndexOf(room.fase));
  level.lettersOff = true;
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
  audio.init(); audio.setMusic(LEVELS[faseIdx].trilha, LEVELS[faseIdx].musica && LEVELS[faseIdx].musica.id);
  // bonecos dos outros, já nas posições de largada
  for (const p of room.players) {
    if (p.id === online.pid) continue;
    const r = await ensureRemote(p);
    if (!r) continue;
    r.fin = null; r.cp = -1; r.snaps.length = 0; r.name = p.name;
    const q = slotPos(p.slot);
    r.snaps.push({ t: online.serverNow(), p: [q.x, q.y, q.z], y: level.start.yaw, hs: 0, vy: 0, g: 1, air: 0, s: 'm', r: raceId, cp: -1 });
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
    r: raceId, at: Math.round(online.serverNow()), p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], y: r2(p.yaw), hs: r2(p.hs), vy: r2(p.vel.y),
    g: p.ground ? 1 : 0, air: r2(p.airTime), s: p.state === 'climb' ? 'c' : 'm', ...(p.slide ? { sl: 1 } : {}),
    ...(c ? { ck: c.kind, ct: r2(c.t), ts: r2(c.ts) } : {}), cp: cpIndex,
  });
}

const GROUND = { type: 'solid' };
const ra = new THREE.Vector3(), rb = new THREE.Vector3();
let boardAcc = 0;
function updateRemotes(dt) {
  const now = online.serverNow();
  for (const r of remotes.values()) {
    const pl = r.player, sn = r.snaps;
    if (!sn.length || !pl.root.visible) continue;
    // muda o atraso aos poucos (um degrau direto faria o remoto voltar ou pular no tempo):
    // cresce rápido quando a rede piora, encolhe devagar quando melhora
    if (r.delayGoal != null) r.delay += (r.delayGoal - r.delay) * Math.min(1, dt * (r.delayGoal > r.delay ? 2.5 : 0.6));
    const rt = now - r.delay;
    r.rt = rt; r.starved = rt > sn[sn.length - 1].t;
    let a = sn[0], b = sn[sn.length - 1];
    for (let i = sn.length - 1; i > 0; i--) if (sn[i - 1].t <= rt) { a = sn[i - 1]; b = sn[i]; break; }
    // pacote atrasado: segue a última velocidade por até 150 ms em vez de congelar e dar um pulo depois
    // (não na escalada, que tem trajetória própria)
    const ext = rt > b.t && sn.length > 1 && b.s !== 'c' ? 0.15 * 1000 : 0;
    if (ext) a = sn[sn.length - 2];
    ra.fromArray(a.p); rb.fromArray(b.p);
    // renasceu / teleporte entre duas amostras: aparece direto no lugar novo em vez de voar até lá
    // >10 m na horizontal ou subida >12 m (renascer); queda livre rápida pelo relay é movimento normal
    const warp = (rb.x - ra.x) ** 2 + (rb.z - ra.z) ** 2 > 100 || rb.y - ra.y > 12;
    const k = warp ? (rt >= b.t ? 1 : 0)
      : b.t > a.t ? clamp((rt - a.t) / (b.t - a.t), 0, 1 + ext / (b.t - a.t)) : 1;
    pl.pos.lerpVectors(ra, rb, k);
    pl.root.position.copy(pl.pos);
    pl.yaw = a.y + angDiff(a.y, b.y) * k;
    pl.hs = b.hs; pl.vel.y = b.vy; pl.ground = b.g ? GROUND : null; pl.airTime = b.air; pl.time += dt;
    if (b.s === 'c' && b.ck) {
      pl.state = 'climb';
      pl.climb = { kind: b.ck, t: b.ct + Math.max(0, rt - b.t) / 1000 * (b.ts || 1), ts: b.ts || 1, dur: b.ck === 'climb' ? pl.climbDur : pl.dur.mantle };
    } else { pl.state = 'move'; pl.climb = null; }
    pl.slide = b.sl && pl.state !== 'climb' ? (pl.slide || { t: 0 }) : null;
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
