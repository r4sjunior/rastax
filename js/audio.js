// Trilhas geradas em tempo real + efeitos — sem arquivos de áudio (Web Audio API).
// Uma trilha por fase, com crossfade na troca:
//   menu  reggae de praia ensolarado (86 BPM)      f1    roots one drop (72)
//   f2    ska / rocksteady com metais (105)         f3    dub minimalista, muito eco (66)
//   f4    steppers dub com trovões (76)             f5    digital dub / dancehall 8-bit (90)
//   f6    nyabinghi que cresce até a banda cheia    bonus remix festivo dos temas (96)
//   race  drum & bass com sotaque reggae (174) — fases de desafio
import { AudiusMusic } from './musica.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

// ---------- material musical ----------
// reggae de praia: Sol maior, 8 compassos
const BEACH = [
  { root: 43, chord: [55, 59, 62] }, { root: 48, chord: [55, 60, 64] }, { root: 50, chord: [54, 57, 62] }, { root: 48, chord: [55, 60, 64] },
  { root: 43, chord: [55, 59, 62] }, { root: 52, chord: [55, 59, 64] }, { root: 48, chord: [55, 60, 64] }, { root: 50, chord: [54, 57, 62] },
];
const BEACH_BASS = [[0, 0, 0.3], [3, 7, 0.12], [4, 12, 0.14], [6, 9, 0.12], [8, 0, 0.26], [10, 4, 0.12], [11, 7, 0.12], [14, 2, 0.12]];
// melodia do steel drum: [compasso, passo, nota, duração em passos]
const BEACH_MEL = [
  [0, 0, 74, 2], [0, 2, 76, 2], [0, 4, 79, 4], [0, 10, 76, 2], [0, 12, 74, 4],
  [1, 0, 72, 2], [1, 2, 74, 2], [1, 4, 76, 6], [1, 12, 74, 2], [1, 14, 72, 2],
  [2, 0, 74, 4], [2, 6, 69, 2], [2, 8, 74, 4], [2, 12, 78, 4],
  [3, 0, 76, 6], [3, 8, 74, 2], [3, 10, 72, 2], [3, 12, 71, 4],
  [4, 0, 74, 2], [4, 2, 76, 2], [4, 4, 79, 4], [4, 10, 81, 2], [4, 12, 79, 4],
  [5, 0, 76, 4], [5, 4, 79, 2], [5, 6, 76, 2], [5, 8, 74, 4], [5, 12, 71, 4],
  [6, 0, 72, 4], [6, 4, 74, 2], [6, 6, 76, 2], [6, 8, 79, 6],
  [7, 0, 78, 4], [7, 4, 76, 2], [7, 6, 74, 2], [7, 8, 69, 4], [7, 12, 74, 4],
];
// roots one drop: Lá menor - Sol - Fá - Sol
const ROOTS = [
  { root: 57, chord: [57, 60, 64], minor: true }, { root: 55, chord: [55, 59, 62] },
  { root: 53, chord: [53, 57, 60] }, { root: 55, chord: [55, 59, 62] },
];
const ROOTS_BASS = [[2, 0, 0.36], [4, 0, 0.16], [6, 7, 0.32], [8, 12, 0.18], [10, 10, 0.2], [11, 12, 0.14], [12, 7, 0.36], [15, 3, 0.12]];
const ROOTS_MEL = [[0, 0, 69, 6], [0, 8, 72, 4], [0, 12, 74, 4], [1, 0, 76, 8], [1, 10, 74, 2], [1, 12, 72, 4], [2, 0, 72, 4], [2, 4, 69, 4], [2, 8, 67, 8], [3, 0, 69, 12]];
// ska: Dó - Fá - Sol - Dó
const SKA = [{ root: 36, chord: [60, 64, 67], walk: [0, 4, 7, 9] }, { root: 41, chord: [60, 65, 69], walk: [0, 4, 7, 9] }, { root: 43, chord: [59, 62, 67], walk: [0, 4, 7, 5] }, { root: 36, chord: [60, 64, 67], walk: [0, 7, 4, 0] }];
const SKA_HORN = [[0, 0, 72, 3], [0, 4, 76, 3], [0, 8, 79, 6], [1, 0, 77, 3], [1, 4, 76, 3], [1, 8, 74, 6], [2, 0, 74, 2], [2, 2, 76, 2], [2, 4, 77, 2], [2, 6, 79, 2], [2, 8, 81, 4], [2, 12, 79, 4], [3, 0, 76, 4], [3, 4, 74, 4], [3, 8, 72, 7]];
// dub: Ré menor
const DUB = [{ root: 38, chord: [62, 65, 69] }, { root: 38, chord: [62, 65, 69] }, { root: 43, chord: [62, 67, 70] }, { root: 45, chord: [61, 64, 69] }];
// steppers: Mi menor - Mi menor - Dó - Ré
const STEP = [{ root: 40, chord: [64, 67, 71] }, { root: 40, chord: [64, 67, 71] }, { root: 36, chord: [64, 67, 72] }, { root: 38, chord: [62, 66, 69] }];
const STEP_BASS = [0, 0, 12, 0, 7, 0, 12, 10];
// digital (sleng teng): Lá menor
const DIGI = [{ root: 45, chord: [69, 72, 76] }, { root: 45, chord: [69, 72, 76] }, { root: 43, chord: [67, 71, 74] }, { root: 41, chord: [65, 69, 72] }];
const DIGI_RIFF = [[0, 0, 3], [3, 0, 2], [6, 12, 2], [8, 10, 2], [10, 7, 2], [12, 0, 1], [13, 3, 1], [14, 5, 2]];
// nyabinghi: Lá menor, hino que entra quando a banda está cheia
const NYA = [{ root: 45, chord: [57, 60, 64] }, { root: 41, chord: [57, 60, 65] }, { root: 43, chord: [55, 59, 62] }, { root: 45, chord: [57, 60, 64] }];
const NYA_MEL = [[0, 0, 76, 4], [0, 4, 79, 4], [0, 8, 81, 8], [1, 0, 79, 4], [1, 4, 76, 4], [1, 8, 74, 8], [2, 0, 74, 4], [2, 4, 76, 4], [2, 8, 79, 4], [2, 12, 76, 4], [3, 0, 81, 12]];
// corrida (drum & bass)
const RACE_BARS = [{ root: 45, chord: [57, 60, 64] }, { root: 41, chord: [53, 57, 60] }, { root: 48, chord: [55, 60, 64] }, { root: 43, chord: [55, 59, 62] }];
const REESE = [[0, 0, 6], [6, 0, 2], [8, 0, 3], [11, 12, 2], [14, 7, 2]];
const LEAD = [[0, 4], [3, 3], [6, 4], [8, 6], [11, 5], [14, 4], [16, 3], [19, 2], [22, 3], [24, 4], [27, 1], [30, 0]];

// bpm, swing (fração do primeiro 16 avo de cada par) e volume de cada trilha
const TRACKS = {
  menu: { bpm: 86, swing: 0.56, vol: 0.4 },
  f1: { bpm: 72, swing: 0.55, vol: 0.4 },
  f2: { bpm: 105, swing: 0.52, vol: 0.36 },
  f3: { bpm: 66, swing: 0.55, vol: 0.42 },
  f4: { bpm: 76, swing: 0.5, vol: 0.38 },
  f5: { bpm: 90, swing: 0.5, vol: 0.34 },
  f6: { bpm: 80, swing: 0.54, vol: 0.4 },
  bonus: { bpm: 96, swing: 0.55, vol: 0.38 },
  race: { bpm: 174, swing: 0.5, vol: 0.36 },
};

export class GameAudio {
  constructor() { this.ctx = null; this.muted = false; this.vol = { master: 1, music: 1, sfx: 1 }; this.hoverT = 0; this.combo = 0; this.comboT = 0; this.mode = 'menu'; this.drive = 0; this.tracks = []; this.ext = null; this.song = null; this.onTrack = () => {}; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C());
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9 * this.vol.master;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = this.vol.music; this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.75 * this.vol.sfx; this.sfx.connect(this.master);

    // delay dub com filtro no feedback
    this.delay = c.createDelay(2); this.delay.delayTime.value = 0.5;
    this.fb = c.createGain(); this.fb.gain.value = 0.45;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
    this.delay.connect(lp); lp.connect(hp); hp.connect(this.fb); this.fb.connect(this.delay);
    const wet = c.createGain(); wet.gain.value = 0.55; hp.connect(wet); wet.connect(this.music);
    this.send = c.createGain(); this.send.gain.value = 1; this.send.connect(this.delay);

    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.out = this.music;
    this.timer = setInterval(() => this.schedule(), 25);
    // trilha: playlist do Audius (js/musica.js); a música gerada entra se ele falhar ou demorar
    if (!/[?&]musica=gerada/.test(location.search)) {
      try {
        const ext = (this.ext = new AudiusMusic(c, this.music));
        ext.mode = this.mode; ext.song = this.song;
        ext.onActive = () => this.fadeProcedural();
        ext.onFail = (wasPlaying) => { if (!this.liveTracks()) this.startTrack(this.mode, c.currentTime + 0.06, wasPlaying); };
        ext.onTrack = (t) => this.onTrack(t);
        setTimeout(() => { if (!ext.active && !this.liveTracks()) this.startTrack(this.mode, c.currentTime + 0.06, true); }, 4000);
        return;
      } catch (e) { console.warn('[música]', e); this.ext = null; }
    }
    this.startTrack(this.mode, c.currentTime + 0.15, false);
  }

  liveTracks() { return this.tracks.some((tr) => !tr.dying); }
  // some com as trilhas geradas (crossfade de ~1,5 s)
  fadeProcedural() {
    const t = this.ctx.currentTime;
    for (const tr of this.tracks) {
      if (tr.dying) continue;
      tr.dying = t + 1.6;
      tr.gain.gain.cancelScheduledValues(t);
      tr.gain.gain.setValueAtTime(Math.max(0.0001, tr.gain.gain.value), t);
      tr.gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    }
  }

  startTrack(name, at, fade = true) {
    const c = this.ctx, def = TRACKS[name] || TRACKS.menu;
    const gain = c.createGain();
    gain.connect(this.music);
    const t = c.currentTime;
    if (fade) { gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(def.vol, t + 1.4); } else gain.gain.value = def.vol;
    const tr = { name, def, gain, step: 0, next: at, sixt: 60 / def.bpm / 4, dying: 0 };
    this.tracks.push(tr);
    // eco no tempo da trilha nova (3 semicolcheias); dub e steppers ecoam mais
    this.delay.delayTime.setTargetAtTime(tr.sixt * 3, t, 0.2);
    this.fb.gain.setTargetAtTime(name === 'f3' ? 0.62 : name === 'f4' ? 0.52 : 0.45, t, 0.3);
    return tr;
  }

  // troca a trilha com crossfade (a antiga some em ~1,5 s enquanto a nova entra)
  // tempo (s) da faixa do Audius tocando agora, ou null (música gerada / sem áudio)
  songTime() {
    const e = this.ext;
    return e && e.active && e.cur && !e.cur.el.paused ? e.cur.el.currentTime : null;
  }

  // mode: trilha gerada (fallback) · song: id da faixa da fase no Audius
  setMusic(mode, song = null) {
    if (mode === this.mode && song === this.song) return;
    const procChange = mode !== this.mode;
    this.mode = mode; this.song = song;
    if (!this.ctx) return;
    if (this.ext && !this.ext.failed) {
      this.ext.setMode(mode, song);
      if (this.ext.active || !this.liveTracks()) return; // Audius tocando (ou ainda chegando)
    }
    if (!procChange) return;
    this.fadeProcedural();
    this.startTrack(mode, this.ctx.currentTime + 0.06, true);
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9 * this.vol.master, this.ctx.currentTime, 0.05); }
  // volumes das configurações (0–1): geral, música e efeitos. Valem já e também antes do áudio abrir.
  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9 * this.vol.master, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music, t, 0.05);
    this.sfx.gain.setTargetAtTime(0.75 * this.vol.sfx, t, 0.05);
  }
  pause(p) { if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); if (this.ext) this.ext.pause(p); }
  intensity(v) { this.drive = v; }

  schedule() {
    const c = this.ctx;
    for (const tr of this.tracks) {
      while (tr.next < c.currentTime + 0.12) {
        if (tr.dying && tr.next > tr.dying) break;
        this.out = tr.gain;
        this.playTrack(tr, tr.step, tr.next);
        const sw = tr.def.swing;
        tr.next += tr.sixt * (tr.step % 2 === 0 ? sw * 2 : (1 - sw) * 2);
        tr.step++;
      }
    }
    // tira as trilhas que já sumiram
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const tr = this.tracks[i];
      if (tr.dying && c.currentTime > tr.dying + 0.3) { tr.gain.disconnect(); this.tracks.splice(i, 1); }
    }
  }

  playTrack(tr, st, t) {
    const n = tr.name;
    if (n === 'menu') this.playBeach(st, t);
    else if (n === 'f1') this.playRoots(st, t);
    else if (n === 'f2') this.playSka(st, t);
    else if (n === 'f3') this.playDub(st, t);
    else if (n === 'f4') this.playSteppers(st, t);
    else if (n === 'f5') this.playDigital(st, t);
    else if (n === 'f6') this.playNyabinghi(st, t);
    else if (n === 'bonus') this.playFesta(st, t);
    else this.playRace(st % 512, t, tr.sixt);
  }

  // ---------- menu: reggae de praia ----------
  // 24 compassos: intro (4) · groove com melodia (8) · breakdown (4) · melodia com segunda voz (8)
  playBeach(st, t, festa = false) {
    const barN = Math.floor(st / 16) % 24, s = st % 16;
    const bar = BEACH[barN % 8];
    const intro = barN < 4, brk = barN >= 12 && barN < 16, second = barN >= 16;
    if (!intro && !brk) {
      if (s === 0 || s === 8) this.kick(t, s === 0 ? 0.9 : 1);
      if (s === 8) this.rim(t, 0.5);
      if (s === 14 && barN % 4 === 3) this.rim(t, 0.3);
    } else if (brk && s === 8) { this.kick(t, 0.8); this.rim(t, 0.6); }
    this.hat(t, s % 4 === 2 ? 0.5 : s % 2 === 0 ? 0.28 : 0.1);
    if (s === 4 || s === 12) this.skank(t, bar.chord, intro ? 0.6 : 1);
    if (!brk && s % 4 >= 2) this.organ(t, bar.chord, 0.8);
    if (!intro || barN >= 2) for (const [ps, semi, dur] of BEACH_BASS) if (ps === s) this.bass(t, bar.root + semi - 12, dur, brk ? 0.7 : 1);
    if (!intro) {
      const mb = (barN - 4) % 8;
      for (const [b, ps, m, len] of BEACH_MEL) if (b === mb && ps === s) {
        if (brk) { if (ps % 8 === 0) this.steel(t, m, 0.5, 0.6, 0.9); continue; }
        this.steel(t, m, len * 0.09 + 0.25, 1);
        if (second || festa) this.steel(t + 0.005, m - 5, len * 0.09 + 0.2, 0.45);
      }
    }
    if (barN === 4 && s === 0) this.crash(t);
  }

  // ---------- fase 1: roots one drop ----------
  playRoots(st, t) {
    const barN = Math.floor(st / 16) % 16, s = st % 16;
    const bar = ROOTS[barN % 4];
    if (s === 8) { this.kick(t); this.rim(t, 0.5); }
    if (barN % 4 === 3 && s === 14) this.rim(t, 0.25);
    this.hat(t, s % 2 === 0 ? (s % 4 === 2 ? 0.55 : 0.3) : 0.1);
    if (s === 4 || s === 12) this.skank(t, bar.chord);
    if (barN % 4 === 3 && s === 13) this.skank(t, bar.chord, 0.6);
    if (s % 4 === 2 || s % 4 === 3) this.organ(t, bar.chord);
    for (const [ps, semi, dur] of ROOTS_BASS) if (ps === s) this.bass(t, bar.root - 24 + (!bar.minor && semi === 3 ? 4 : semi), dur);
    // melódica entra na segunda metade
    if (barN >= 8) for (const [b, ps, m, len] of ROOTS_MEL) if (b === barN % 4 && ps === s) this.melodica(t, m, len * 0.2);
  }

  // ---------- fase 2: ska / rocksteady ----------
  playSka(st, t) {
    const barN = Math.floor(st / 16) % 16, s = st % 16;
    const bar = SKA[barN % 4];
    if (s === 0 || s === 8) this.kick(t, 0.85);
    if (s === 4 || s === 12) this.snare(t, 0.7);
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.45 : 0.3);
    if (s % 4 === 2) this.skank(t, bar.chord, 0.95, 2400);
    if (s % 4 === 0) this.bass(t, bar.root + bar.walk[s / 4], 0.18, 0.95);
    // metais: frase nos compassos 4–15, com segunda voz uma oitava abaixo
    if (barN >= 4) for (const [b, ps, m, len] of SKA_HORN) if (b === barN % 4 && ps === s) { this.horn(t, m, len * 0.13, 1); this.horn(t, m - 12, len * 0.13, 0.5); }
    if (barN < 4 && (s === 6 || s === 14) && barN % 2 === 1) this.horn(t, bar.chord[2] + 12, 0.12, 0.6);
    if (barN === 4 && s === 0) this.crash(t);
  }

  // ---------- fase 3: dub minimalista ----------
  playDub(st, t) {
    const barN = Math.floor(st / 16) % 16, s = st % 16;
    const bar = DUB[barN % 4];
    const quiet = barN % 8 >= 6; // silêncios: só baixo e eco
    if (s === 0) this.sub(t, bar.root - 12, 60 / 66 * 3.4);
    if (s === 10 && barN % 2 === 0) this.sub(t, bar.root - 12 + 7, 0.4);
    if (!quiet) {
      if (s === 8) { this.kick(t, 0.9); this.rim(t, 0.7, 0.9); }
      if (s === 6 || s === 14) this.hat(t, 0.18);
      if (s === 12 && barN % 2 === 1) this.skank(t, bar.chord, 0.8, 1500, 1.2);
      if (s === 4 && barN % 4 === 2) this.organ(t, bar.chord, 1.2);
    } else if (s === 12 && barN % 8 === 7) this.rim(t, 0.8, 1.2);
    if (barN % 16 === 12 && s === 0) this.dubSiren(t);
  }

  // ---------- fase 4: steppers dub com trovão ----------
  playSteppers(st, t) {
    const barN = Math.floor(st / 16) % 16, s = st % 16;
    const bar = STEP[barN % 4];
    if (s % 4 === 0) this.kick(t, 1);
    if (s === 8) this.rim(t, 0.6);
    this.hat(t, s % 2 === 0 ? 0.22 : 0.12);
    if (s % 2 === 0) this.bass(t, bar.root - 12 + STEP_BASS[s / 2], 0.12, 0.85);
    if (s === 4 || s === 12) this.skank(t, bar.chord, 0.6, 1100);
    if (barN % 4 === 0 && s === 0) this.pad(t, bar.chord.map((m) => m - 12), 60 / 76 * 4 * 0.95, 0.6);
    if (barN % 8 === 0 && s === 0) this.thunder(t, 0.5);
  }

  // ---------- fase 5: digital dub / dancehall 8-bit ----------
  playDigital(st, t) {
    const barN = Math.floor(st / 16) % 16, s = st % 16;
    const bar = DIGI[barN % 4];
    if (s === 0 || s === 8) this.kick(t, 1.05);
    if (s === 6 || s === 14) this.chip(t, 0.7);
    if (s === 3 || s === 11) this.chip(t, 0.35);
    if (s % 2 === 0) this.hat(t, 0.25);
    for (const [ps, semi, len] of DIGI_RIFF) if (ps === s) this.square8(t, bar.root - 12 + semi, len * 0.15, 0.9, 900);
    if (barN >= 4 && barN % 8 < 6) this.square8(t, bar.chord[s % 3] + 12 + (s >= 8 ? 12 : 0), 0.07, 0.32, 3000);
    if (s === 15 && barN % 4 === 3) this.zap(t);
  }

  // ---------- fase 6: nyabinghi crescendo ----------
  playNyabinghi(st, t) {
    const barAll = Math.floor(st / 16), barN = barAll % 16, s = st % 16;
    const lv = Math.min(4, Math.floor(barAll / 8)); // cresce a cada 8 compassos e fica na banda cheia
    const bar = NYA[barN % 4];
    if (s === 0 || s === 8) this.funde(t, 1);
    const rep = [2, 3, 6, 10, 11, 14];
    if (rep.includes(s) || (barN % 2 === 1 && s === 15)) this.repeater(t, s % 4 === 2 ? 0.8 : 0.5);
    this.hat(t, s % 2 === 0 ? 0.18 : 0.08);
    if (lv >= 1) for (const [ps, semi, dur] of ROOTS_BASS) if (ps === s) this.bass(t, bar.root - 12 + (semi === 3 ? 3 : semi), dur, 0.8);
    if (lv >= 2) { if (s === 4 || s === 12) this.skank(t, bar.chord, 0.8); if (s % 4 >= 2) this.organ(t, bar.chord, 0.8); }
    if (lv >= 3) {
      if (s === 8) { this.kick(t, 0.9); this.rim(t, 0.5); }
      for (const [b, ps, m, len] of NYA_MEL) if (b === barN % 4 && ps === s) { this.steel(t, m, len * 0.1 + 0.25, 0.9); if (lv >= 4) this.horn(t, m - 12, len * 0.16, 0.6); }
    }
    if (barAll % 8 === 0 && s === 0 && lv >= 3) this.crash(t);
  }

  // ---------- bônus: remix festivo (8 compassos de cada tema) ----------
  playFesta(st, t) {
    const sec = Math.floor(st / 128) % 4, s = st % 16;
    const barN = Math.floor(st / 16) % 8;
    const bar = BEACH[barN];
    if (s === 0 || s === 8) this.kick(t, 1);
    if (s === 4 || s === 12) { if (sec === 1) this.snare(t, 0.6); else this.skank(t, bar.chord, 0.9); }
    if (s === 8) this.rim(t, 0.5);
    this.hat(t, s % 2 === 0 ? 0.35 : 0.12);
    for (const [ps, semi, dur] of BEACH_BASS) if (ps === s) this.bass(t, bar.root + semi - 12, dur, 1);
    for (const [b, ps, m, len] of BEACH_MEL) if (b === barN && ps === s) {
      if (sec === 0) this.steel(t, m, len * 0.09 + 0.25, 1);
      else if (sec === 1) { this.horn(t, m, len * 0.12, 1); this.horn(t, m - 12, len * 0.12, 0.5); }
      else if (sec === 2) this.square8(t, m, len * 0.1, 0.6, 3200);
      else { this.steel(t, m, len * 0.09 + 0.25, 0.9); this.horn(t, m - 12, len * 0.12, 0.5); }
    }
    if (sec === 2 && s % 2 === 0) this.square8(t, bar.chord[(s / 2) % 3] + 24, 0.06, 0.25, 3600);
    if (sec === 3 && (s === 2 || s === 10)) this.repeater(t, 0.6);
    if (st % 128 === 0) this.crash(t);
  }

  // ---------- corrida (drum & bass) ----------
  // compassos 0–3 intro · 4–15 drop · 16–19 breakdown · 20–31 drop 2 (com lead)
  playRace(st, t, sixt) {
    const barN = Math.floor(st / 16), s = st % 16;
    const bar = RACE_BARS[barN % 4];
    const intro = barN < 4, brk = barN >= 16 && barN < 20, drop2 = barN >= 20;
    const drums = !intro && !brk;
    if ((barN === 4 || barN === 20) && s === 0) this.crash(t);
    if ((barN === 3 || barN === 19) && s === 0) this.riser(t, sixt * 16);
    if (drums) {
      if (s === 0 || s === 10 || (s === 7 && barN % 2 === 1)) this.kick(t, 1.1);
      if (s === 4 || s === 12) this.snare(t, 1);
      if (s === 15 || (s === 9 && barN % 2 === 0) || (s === 2 && barN % 4 === 3)) this.snare(t, 0.3);
      if (barN % 8 === 7 && s >= 12) this.snare(t, 0.35 + (s - 12) * 0.15);
    } else if (intro && barN >= 2 && s % 4 === 0) this.kick(t, 0.5);
    this.hat(t, s % 2 === 0 ? (s % 4 === 2 ? 0.75 : 0.45) : (drums ? 0.25 : 0.12));
    if (drums && (s === 6 || s === 14)) this.openHat(t);
    if (s === 4 || s === 12 || (drop2 && s === 14)) this.skank(t, bar.chord, intro ? 0.5 : 0.85);
    if (!intro || barN >= 2) for (const [ps, semi, len] of REESE) if (ps === s) this.reese(t, bar.root - 12 + semi, len * sixt, brk ? 0.4 : 1);
    if (brk && s === 0) this.pad(t, bar.chord, sixt * 16);
    if ((brk || intro) && s % 2 === 0) this.pluck(t, bar.chord[(s / 2) % 3] + 12 + (s >= 8 ? 12 : 0), intro ? 0.05 : 0.08);
    if (drop2) {
      const ls = (barN % 2) * 16 + s;
      for (const [p, deg] of LEAD) if (p === ls) this.lead(t, 69 + PENTA[deg], sixt * 2.6);
    }
  }

  // ================= instrumentos (tocam em this.out = ganho da trilha) =================
  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  noiseSrc(t, dur) {
    const n = this.ctx.createBufferSource(); n.buffer = this.noise;
    n.start(t, Math.random() * 0.5, dur + 0.05);
    return n;
  }
  toSend(g, amt) { const s = this.ctx.createGain(); s.gain.value = amt; g.connect(s); s.connect(this.send); }
  kick(t, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(v > 1 ? 160 : 130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    this.env(g, t, 0.004, 0.95 * Math.min(v, 1), v > 1 ? 0.26 : 0.38);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.45);
  }
  rim(t, v, send = 0.35) {
    const c = this.ctx, n = this.noiseSrc(t, 0.08), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 4;
    this.env(g, t, 0.002, 0.5 * v, 0.07);
    n.connect(f); f.connect(g); g.connect(this.out);
    this.toSend(g, send);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.value = 820;
    this.env(og, t, 0.001, 0.18 * v, 0.035); o.connect(og); og.connect(this.out); o.start(t); o.stop(t + 0.06);
  }
  hat(t, v) {
    const c = this.ctx, n = this.noiseSrc(t, 0.05), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 7200;
    this.env(g, t, 0.001, 0.16 * v, 0.04);
    n.connect(f); f.connect(g); g.connect(this.out);
  }
  snare(t, v) {
    const c = this.ctx, n = this.noiseSrc(t, 0.2), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    this.env(g, t, 0.002, 0.42 * v, 0.16);
    n.connect(f); f.connect(g); g.connect(this.out);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
    this.env(og, t, 0.001, 0.3 * v, 0.09); o.connect(og); og.connect(this.out); o.start(t); o.stop(t + 0.12);
    if (v > 0.8) this.toSend(g, 0.18);
  }
  openHat(t) {
    const c = this.ctx, n = this.noiseSrc(t, 0.2), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 6500;
    this.env(g, t, 0.002, 0.07, 0.18);
    n.connect(f); f.connect(g); g.connect(this.out);
  }
  crash(t) {
    const c = this.ctx, n = this.noiseSrc(t, 1.6), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 3500;
    this.env(g, t, 0.003, 0.16, 1.5);
    n.connect(f); f.connect(g); g.connect(this.out);
    this.toSend(g, 0.3);
  }
  riser(t, dur) {
    const c = this.ctx, n = this.noiseSrc(t, dur), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.out);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.04, t + dur * 0.95); og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(og); og.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  reese(t, m, dur, v = 1) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    const cut = 260 + 900 * this.drive; // o filtro abre com a velocidade do jogador
    f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(cut * 2.6, t); f.frequency.exponentialRampToValueAtTime(cut, t + Math.min(dur, 0.25));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.01);
    g.gain.setValueAtTime(0.28 * v, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    f.connect(g); g.connect(this.out);
    const sub = c.createOscillator(), sg = c.createGain(); sub.type = 'sine'; sub.frequency.value = mtof(m - 12); sg.gain.value = 0.9;
    sub.connect(sg); sg.connect(g);
    for (const det of [-14, 14]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.08); }
    sub.start(t); sub.stop(t + dur + 0.08);
  }
  pad(t, notes, dur, v = 1) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2400, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * v, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.out);
    this.toSend(g, 0.3);
    for (const m of notes) for (const det of [-9, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.05); }
  }
  pluck(t, m, v) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator();
    o.type = 'square'; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.12);
    this.env(g, t, 0.002, v, 0.14);
    o.connect(f); f.connect(g); g.connect(this.out);
    this.toSend(g, 0.5);
    o.start(t); o.stop(t + 0.2);
  }
  lead(t, m, dur) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(1400, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.out);
    this.toSend(g, 0.45);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 6; lg.gain.value = 9; lfo.connect(lg);
    for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; lg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + dur + 0.02); }
    lfo.start(t); lfo.stop(t + dur + 0.02);
  }
  skank(t, notes, v = 1, freq = 1500, send = 0.45) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
    this.env(g, t, 0.003, 0.11 * v, 0.12);
    f.connect(g); g.connect(this.out);
    this.toSend(g, send);
    for (const m of notes) for (const det of [-7, 7]) {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = mtof(m + 12); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + 0.2);
    }
  }
  organ(t, notes, v = 1) {
    const c = this.ctx, g = c.createGain();
    this.env(g, t, 0.01, 0.022 * v, 0.09);
    g.connect(this.out);
    for (const m of notes) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m); o.connect(g); o.start(t); o.stop(t + 0.14); }
  }
  bass(t, m, dur, v = 1) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2;
    const d = dur * 1.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.012);
    g.gain.setValueAtTime(0.5 * v, t + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.09);
    f.connect(g); g.connect(this.out);
    const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = mtof(m);
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(m + 12);
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o1.connect(f); o2.connect(g2); g2.connect(f);
    for (const o of [o1, o2]) { o.start(t); o.stop(t + d + 0.12); }
  }
  // baixo de dub: senoide funda e longa
  sub(t, m, dur) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = mtof(m);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.03);
    g.gain.setValueAtTime(0.6, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  // steel drum: parciais quase harmônicas com ataque rápido
  steel(t, m, dur, v = 1, send = 0.35) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.085 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    this.toSend(g, send);
    const f0 = mtof(m);
    [[1, 1], [2, 0.55], [2.98, 0.22], [4.1, 0.1]].forEach(([r, a]) => {
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f0 * r; og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.02);
    });
  }
  // metal (trompete/trombone sintético)
  horn(t, m, dur, v = 1) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.05); f.frequency.exponentialRampToValueAtTime(1300, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * v, t + 0.03); g.gain.setValueAtTime(0.05 * v, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    f.connect(g); g.connect(this.out);
    this.toSend(g, 0.2);
    for (const det of [-5, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.08); }
  }
  melodica(t, m, dur) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator();
    o.type = 'square'; o.frequency.value = mtof(m);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune);
    f.type = 'lowpass'; f.frequency.value = 1800;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.04, t + 0.05); g.gain.setValueAtTime(0.035, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.out);
    this.toSend(g, 0.5);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
  }
  // 8-bit: onda quadrada seca
  square8(t, m, dur, v = 1, cut = 2000) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator();
    o.type = 'square'; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * v, t + 0.003); g.gain.setValueAtTime(0.08 * v, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // caixa digital (ruído curto e chiado)
  chip(t, v) {
    const c = this.ctx, n = this.noiseSrc(t, 0.08), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 2500;
    this.env(g, t, 0.001, 0.3 * v, 0.07);
    n.connect(f); f.connect(g); g.connect(this.out);
  }
  zap(t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.18);
    this.env(g, t, 0.002, 0.05, 0.18);
    o.connect(g); g.connect(this.out); this.toSend(g, 0.4); o.start(t); o.stop(t + 0.22);
  }
  // nyabinghi: tambor grave (funde) e repetidor
  funde(t, v) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.2);
    this.env(g, t, 0.006, 0.8 * v, 0.5);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.6);
  }
  repeater(t, v) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(190, t + 0.07);
    this.env(g, t, 0.002, 0.25 * v, 0.12);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.16);
    const n = this.noiseSrc(t, 0.03), f = this.ctx.createBiquadFilter(), ng = this.ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 3000; this.env(ng, t, 0.001, 0.12 * v, 0.03);
    n.connect(f); f.connect(ng); ng.connect(this.out);
  }
  dubSiren(t) {
    const c = this.ctx, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(900, t + 1.6);
    l.frequency.value = 6; lg.gain.value = 60; l.connect(lg); lg.connect(o.frequency);
    this.env(g, t, 0.05, 0.05, 1.6);
    o.connect(g); g.connect(this.out); this.toSend(g, 0.9);
    o.start(t); l.start(t); o.stop(t + 1.8); l.stop(t + 1.8);
  }
  thunder(t, v = 1, dest = this.out) {
    const c = this.ctx, n = this.noiseSrc(t, 2.8), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + 2.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    n.connect(f); f.connect(g); g.connect(dest);
  }

  // ================= efeitos =================
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  tone(type, f0, f1, dur, vol, send = 0, delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(this.sfx);
    if (send) { const s = c.createGain(); s.gain.value = send; g.connect(s); s.connect(this.send); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  burst(freq, type, dur, vol, q = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = this.noiseSrc(t, dur), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    this.env(g, t, 0.004, vol, dur);
    n.connect(f); f.connect(g); g.connect(this.sfx);
  }
  jump() { this.tone('triangle', 260, 620, 0.13, 0.22); this.burst(1800, 'bandpass', 0.12, 0.12); }
  vault() { this.burst(900, 'bandpass', 0.18, 0.15); }
  // deslizar: chiado de tecido no telhado, descendo
  slide() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, n = this.noiseSrc(t, 0.5), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.45); this.env(g, t, 0.01, 0.2, 0.45); n.connect(f); f.connect(g); g.connect(this.sfx); }
  land(p) { this.burst(380, 'lowpass', 0.14 + p * 0.1, 0.25 + p * 0.4); this.tone('sine', 110, 45, 0.16, 0.2 + p * 0.4); }
  footstep() { if (!this.ctx) return; this.burst(600 + Math.random() * 500, 'lowpass', 0.05, 0.09); }
  climb() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const n = this.noiseSrc(t, 0.5); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.45); const g = c.createGain(); this.env(g, t, 0.05, 0.16, 0.45); n.connect(f); f.connect(g); g.connect(this.sfx); }
  bounce() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.35); l.frequency.value = 18; lg.gain.value = 40; l.connect(lg); lg.connect(o.frequency); this.env(g, t, 0.005, 0.35, 0.45); o.connect(g); g.connect(this.sfx); const s = c.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(this.send); o.start(t); l.start(t); o.stop(t + 0.5); l.stop(t + 0.5); }
  // trampolim (toldo): boing de lona
  trampoline() { this.tone('triangle', 90, 420, 0.32, 0.3, 0.3); this.burst(500, 'lowpass', 0.12, 0.2); }
  collect() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (t - this.comboT > 1.6) this.combo = 0;
    this.comboT = t;
    const n = PENTA[Math.min(this.combo, PENTA.length - 1)];
    this.combo++;
    for (const [k, dt] of [[0, 0], [12, 0.06]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = mtof(81 + n + k);
      g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(0.2, t + dt + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.35);
      o.connect(g); g.connect(this.sfx); const s = c.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(this.send);
      o.start(t + dt); o.stop(t + dt + 0.4);
    }
  }
  siren(dur = 1.2, vol = 0.16) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(500, t); o.frequency.exponentialRampToValueAtTime(900, t + dur);
    l.frequency.setValueAtTime(5, t); l.frequency.linearRampToValueAtTime(9, t + dur); lg.gain.value = 140;
    l.connect(lg); lg.connect(o.frequency);
    f.type = 'lowpass'; f.frequency.value = 2400;
    this.env(g, t, 0.03, vol, dur);
    o.connect(f); f.connect(g); g.connect(this.sfx);
    const s = c.createGain(); s.gain.value = 0.8; g.connect(s); s.connect(this.send);
    o.start(t); l.start(t); o.stop(t + dur + 0.1); l.stop(t + dur + 0.1);
  }
  checkpoint() { this.siren(1.0, 0.13); this.tone('sine', 660, 990, 0.3, 0.15, 0.4); }
  fall() { this.tone('sine', 700, 70, 0.9, 0.22, 0.3); }
  finish() { this.siren(1.8, 0.16); [0, 3, 7, 12, 15, 19].forEach((n, i) => this.tone('triangle', mtof(69 + n), mtof(69 + n) * 1.001, 0.4, 0.17, 0.4, i * 0.11)); }
  click() { this.tone('square', 900, 600, 0.05, 0.06); }
  // menus: passar o mouse num botão (bem baixinho, no máximo ~12 por segundo) e fechar/voltar
  hover() { if (!this.ctx) return; const t = this.ctx.currentTime; if (t - this.hoverT < 0.08) return; this.hoverT = t; this.tone('sine', 1400, 1250, 0.03, 0.025); }
  back() { this.tone('square', 600, 380, 0.06, 0.05); }
  count(n) {
    if (n > 0) this.tone('square', 660, 660, 0.14, 0.12);
    else { this.tone('square', 1320, 1320, 0.45, 0.14, 0.3); this.siren(0.6, 0.1); }
  }
  // letra do nome: sino subindo em arpejo
  letter() { [0, 4, 7, 12, 16].forEach((n, i) => this.tone('sine', mtof(76 + n), mtof(76 + n) * 1.002, 0.55, 0.16, 0.5, i * 0.07)); this.tone('triangle', mtof(52), mtof(52), 0.6, 0.12, 0, 0); }
  // palavra completa: fanfarra
  wordComplete() {
    [[0, 0], [4, 0.14], [7, 0.28], [12, 0.42], [7, 0.62], [12, 0.76], [16, 0.9], [19, 1.1]].forEach(([n, d]) => { this.tone('sawtooth', mtof(67 + n), mtof(67 + n), 0.35, 0.07, 0.3, d); this.tone('sine', mtof(79 + n), mtof(79 + n), 0.4, 0.1, 0.4, d); });
    this.siren(1.4, 0.1);
  }
  // fase bônus liberada: acorde brilhante subindo
  unlock() { [0, 7, 12, 16, 19, 24].forEach((n, i) => this.tone('triangle', mtof(60 + n), mtof(60 + n) * 1.003, 1.2, 0.12, 0.6, i * 0.09)); }
  // drone detectou: alarme de dois tons
  droneAlert() { for (let i = 0; i < 3; i++) { this.tone('square', 880, 880, 0.12, 0.1, 0, i * 0.24); this.tone('square', 660, 660, 0.12, 0.1, 0, i * 0.24 + 0.12); } }
  laserZap() { this.tone('sawtooth', 2400, 180, 0.3, 0.14, 0.3); this.burst(3000, 'highpass', 0.15, 0.12); }
  tileBreak() { this.burst(1400, 'bandpass', 0.18, 0.25, 2); this.tone('sine', 150, 50, 0.3, 0.2); }
  thunderSfx() { if (!this.ctx) return; this.thunder(this.ctx.currentTime, 0.9, this.sfx); }
}
