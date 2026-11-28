// Trilhas geradas em tempo real + efeitos — sem arquivos de áudio.
// menu: reggae "one drop" (76 BPM) · corrida: tema drum & bass com sotaque reggae (174 BPM)
const BPM = 76;
const SIXT = 60 / BPM / 4;
const RACE_SIXT = 60 / 174 / 4;
// Am - F - C - G (uma por compasso)
const RACE_BARS = [
  { root: 45, chord: [57, 60, 64] },
  { root: 41, chord: [53, 57, 60] },
  { root: 48, chord: [55, 60, 64] },
  { root: 43, chord: [55, 59, 62] },
];
// baixo reese: [passo, semitom acima da tônica, duração em passos]
const REESE = [[0, 0, 6], [6, 0, 2], [8, 0, 3], [11, 12, 2], [14, 7, 2]];
// melodia do lead (passo → grau da pentatônica de Lá menor), 2 compassos
const LEAD = [[0, 4], [3, 3], [6, 4], [8, 6], [11, 5], [14, 4], [16, 3], [19, 2], [22, 3], [24, 4], [27, 1], [30, 0]];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Am - G - F - G
const BARS = [
  { root: 57, chord: [57, 60, 64], minor: true },
  { root: 55, chord: [55, 59, 62], minor: false },
  { root: 53, chord: [53, 57, 60], minor: false },
  { root: 55, chord: [55, 59, 62], minor: false },
];
const BASS = [[2, 0, 0.36], [4, 0, 0.16], [6, 7, 0.32], [8, 12, 0.18], [10, 10, 0.2], [11, 12, 0.14], [12, 7, 0.36], [15, 3, 0.12]];
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

export class GameAudio {
  constructor() { this.ctx = null; this.muted = false; this.combo = 0; this.comboT = 0; this.mode = 'menu'; this.drive = 0; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = (this.ctx = new C());
    this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    this.master.connect(comp); comp.connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.4; this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.75; this.sfx.connect(this.master);

    // delay dub com filtro no feedback
    this.delay = c.createDelay(2); this.delay.delayTime.value = SIXT * 3;
    const fb = c.createGain(); fb.gain.value = 0.45;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
    this.delay.connect(lp); lp.connect(hp); hp.connect(fb); fb.connect(this.delay);
    const wet = c.createGain(); wet.gain.value = 0.55; hp.connect(wet); wet.connect(this.master);
    this.send = c.createGain(); this.send.gain.value = 1; this.send.connect(this.delay);

    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.step = 0; this.next = c.currentTime + 0.15;
    if (this.mode === 'race') this.delay.delayTime.value = RACE_SIXT * 3;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  // troca a trilha: 'menu' (reggae) ou 'race' (tema da corrida)
  setMusic(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setValueAtTime(0.0001, t);
    this.music.gain.exponentialRampToValueAtTime(mode === 'race' ? 0.36 : 0.4, t + 0.35);
    this.delay.delayTime.setValueAtTime(mode === 'race' ? RACE_SIXT * 3 : SIXT * 3, t);
    this.step = 0; this.next = t + 0.06;
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05); }
  pause(p) { if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); }
  intensity(v) {
    this.drive = v;
    if (this.music && this.mode !== 'race') this.music.gain.setTargetAtTime(0.32 + v * 0.12, this.ctx.currentTime, 0.4);
  }

  schedule() {
    const c = this.ctx;
    while (this.next < c.currentTime + 0.12) {
      if (this.mode === 'race') {
        this.playRace(this.step, this.next);
        this.next += RACE_SIXT;
        this.step = (this.step + 1) % 512; // 32 compassos
      } else {
        this.play(this.step % 64, this.next);
        const swing = this.step % 2 === 0 ? 1.1 : 0.9;
        this.next += SIXT * swing;
        this.step = (this.step + 1) % 64;
      }
    }
  }

  // ---------- tema da corrida ----------
  // compassos 0–3 intro · 4–15 drop · 16–19 breakdown · 20–31 drop 2 (com lead)
  playRace(st, t) {
    const barN = Math.floor(st / 16), s = st % 16;
    const bar = RACE_BARS[barN % 4];
    const intro = barN < 4, brk = barN >= 16 && barN < 20, drop2 = barN >= 20;
    const drums = !intro && !brk;
    if ((barN === 4 || barN === 20) && s === 0) this.crash(t);
    if ((barN === 3 || barN === 19) && s === 0) this.riser(t, RACE_SIXT * 16);
    // break estilo jungle
    if (drums) {
      if (s === 0 || s === 10 || (s === 7 && barN % 2 === 1)) this.kick(t, 1.1);
      if (s === 4 || s === 12) this.snare(t, 1);
      if (s === 15 || (s === 9 && barN % 2 === 0) || (s === 2 && barN % 4 === 3)) this.snare(t, 0.3);
      if (barN % 8 === 7 && s >= 12) this.snare(t, 0.35 + (s - 12) * 0.15);
    } else if (intro && barN >= 2 && s % 4 === 0) this.kick(t, 0.5);
    this.hat(t, s % 2 === 0 ? (s % 4 === 2 ? 0.75 : 0.45) : (drums ? 0.25 : 0.12));
    if (drums && (s === 6 || s === 14)) this.openHat(t);
    // stab de reggae no contratempo
    if (s === 4 || s === 12 || (drop2 && s === 14)) this.skank(t, bar.chord, intro ? 0.5 : 0.85);
    // baixo
    if (!intro || barN >= 2) for (const [ps, semi, len] of REESE) if (ps === s) this.reese(t, bar.root - 12 + semi, len * RACE_SIXT, brk ? 0.4 : 1);
    // pad e arpejo no breakdown/intro, lead no drop 2
    if (brk && s === 0) this.pad(t, bar.chord, RACE_SIXT * 16);
    if ((brk || intro) && s % 2 === 0) {
      const n = bar.chord[(s / 2) % 3] + 12 + (s >= 8 ? 12 : 0);
      this.pluck(t, n, intro ? 0.05 : 0.08);
    }
    if (drop2) {
      const ls = (barN % 2) * 16 + s;
      for (const [p, deg] of LEAD) if (p === ls) this.lead(t, 69 + PENTA[deg], RACE_SIXT * 2.6);
    }
  }
  snare(t, v) {
    const c = this.ctx, n = this.noiseSrc(t, 0.2), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    this.env(g, t, 0.002, 0.42 * v, 0.16);
    n.connect(f); f.connect(g); g.connect(this.music);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.08);
    this.env(og, t, 0.001, 0.3 * v, 0.09); o.connect(og); og.connect(this.music); o.start(t); o.stop(t + 0.12);
    if (v > 0.8) { const sg = c.createGain(); sg.gain.value = 0.18; g.connect(sg); sg.connect(this.send); }
  }
  openHat(t) {
    const c = this.ctx, n = this.noiseSrc(t, 0.2), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 6500;
    this.env(g, t, 0.002, 0.07, 0.18);
    n.connect(f); f.connect(g); g.connect(this.music);
  }
  crash(t) {
    const c = this.ctx, n = this.noiseSrc(t, 1.6), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 3500;
    this.env(g, t, 0.003, 0.16, 1.5);
    n.connect(f); f.connect(g); g.connect(this.music);
    const s = c.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(this.send);
  }
  riser(t, dur) {
    const c = this.ctx, n = this.noiseSrc(t, dur), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + dur * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.music);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.04, t + dur * 0.95); og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(og); og.connect(this.music); o.start(t); o.stop(t + dur + 0.02);
  }
  reese(t, m, dur, v = 1) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    // o filtro abre com a velocidade do jogador
    const cut = 260 + 900 * this.drive;
    f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(cut * 2.6, t); f.frequency.exponentialRampToValueAtTime(cut, t + Math.min(dur, 0.25));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32 * v, t + 0.01);
    g.gain.setValueAtTime(0.28 * v, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    f.connect(g); g.connect(this.music);
    const sub = c.createOscillator(), sg = c.createGain(); sub.type = 'sine'; sub.frequency.value = mtof(m - 12); sg.gain.value = 0.9;
    sub.connect(sg); sg.connect(g);
    for (const det of [-14, 14]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.08); }
    sub.start(t); sub.stop(t + dur + 0.08);
  }
  pad(t, notes, dur) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2400, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.music);
    const s = c.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(this.send);
    for (const m of notes) for (const det of [-9, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.05); }
  }
  pluck(t, m, v) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator();
    o.type = 'square'; o.frequency.value = mtof(m);
    f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.12);
    this.env(g, t, 0.002, v, 0.14);
    o.connect(f); f.connect(g); g.connect(this.music);
    const s = c.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(this.send);
    o.start(t); o.stop(t + 0.2);
  }
  lead(t, m, dur) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(1400, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.075, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.music);
    const s = c.createGain(); s.gain.value = 0.45; g.connect(s); s.connect(this.send);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 6; lg.gain.value = 9; lfo.connect(lg);
    for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; lg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + dur + 0.02); }
    lfo.start(t); lfo.stop(t + dur + 0.02);
  }

  play(st, t) {
    const bar = BARS[Math.floor(st / 16)];
    const s = st % 16;
    const barIdx = Math.floor(st / 16);
    if (s === 8) { this.kick(t); this.rim(t, 0.5); }
    if (barIdx === 3 && s === 14) this.rim(t, 0.25);
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.55 : 0.3);
    else this.hat(t, 0.1);
    if (s === 4 || s === 12) this.skank(t, bar.chord);
    if (barIdx === 3 && s === 13) this.skank(t, bar.chord, 0.6);
    if (s % 4 === 2 || s % 4 === 3) this.organ(t, bar.chord);
    for (const [ps, semi, dur] of BASS) {
      if (ps === s) {
        let n = semi;
        if (!bar.minor && n === 3) n = 4;
        this.bass(t, bar.root - 24 + n, dur);
      }
    }
  }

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

  kick(t, v = 1) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(v > 1 ? 160 : 130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    this.env(g, t, 0.004, 0.95 * Math.min(v, 1), v > 1 ? 0.26 : 0.38);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.45);
  }
  rim(t, v) {
    const c = this.ctx, n = this.noiseSrc(t, 0.08), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 4;
    this.env(g, t, 0.002, 0.5 * v, 0.07);
    n.connect(f); f.connect(g); g.connect(this.music);
    const s = c.createGain(); s.gain.value = 0.35; g.connect(s); s.connect(this.send);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; o.frequency.value = 820;
    this.env(og, t, 0.001, 0.18 * v, 0.035); o.connect(og); og.connect(this.music); o.start(t); o.stop(t + 0.06);
  }
  hat(t, v) {
    const c = this.ctx, n = this.noiseSrc(t, 0.05), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 7200;
    this.env(g, t, 0.001, 0.16 * v, 0.04);
    n.connect(f); f.connect(g); g.connect(this.music);
  }
  skank(t, notes, v = 1) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.9;
    this.env(g, t, 0.003, 0.11 * v, 0.12);
    f.connect(g); g.connect(this.music);
    const s = c.createGain(); s.gain.value = 0.45; g.connect(s); s.connect(this.send);
    for (const m of notes) for (const det of [-7, 7]) {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = mtof(m + 12); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + 0.2);
    }
  }
  organ(t, notes) {
    const c = this.ctx, g = c.createGain();
    this.env(g, t, 0.01, 0.022, 0.09);
    g.connect(this.music);
    for (const m of notes) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m); o.connect(g); o.start(t); o.stop(t + 0.14); }
  }
  bass(t, m, dur) {
    const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2;
    const d = dur * 1.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.012);
    g.gain.setValueAtTime(0.5, t + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.09);
    f.connect(g); g.connect(this.music);
    const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = mtof(m);
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(m + 12);
    const g2 = c.createGain(); g2.gain.value = 0.25;
    o1.connect(f); o2.connect(g2); g2.connect(f);
    for (const o of [o1, o2]) { o.start(t); o.stop(t + d + 0.12); }
  }

  // ---------- SFX ----------
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  tone(type, f0, f1, dur, vol, send = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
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
  land(p) { this.burst(380, 'lowpass', 0.14 + p * 0.1, 0.25 + p * 0.4); this.tone('sine', 110, 45, 0.16, 0.2 + p * 0.4); }
  footstep() { if (!this.ctx) return; this.burst(600 + Math.random() * 500, 'lowpass', 0.05, 0.09); }
  climb() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const n = this.noiseSrc(t, 0.5); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.45); const g = c.createGain(); this.env(g, t, 0.05, 0.16, 0.45); n.connect(f); f.connect(g); g.connect(this.sfx); }
  bounce() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(720, t + 0.35); l.frequency.value = 18; lg.gain.value = 40; l.connect(lg); lg.connect(o.frequency); this.env(g, t, 0.005, 0.35, 0.45); o.connect(g); g.connect(this.sfx); const s = c.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(this.send); o.start(t); l.start(t); o.stop(t + 0.5); l.stop(t + 0.5); }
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
  finish() { this.siren(1.8, 0.16); [0, 3, 7, 12, 15, 19].forEach((n, i) => setTimeout(() => this.tone('triangle', mtof(69 + n), mtof(69 + n) * 1.001, 0.4, 0.17, 0.4), i * 110)); }
  click() { this.tone('square', 900, 600, 0.05, 0.06); }
  // contagem regressiva: 3, 2, 1 = bip curto · 0 = VAI!
  count(n) {
    if (n > 0) this.tone('square', 660, 660, 0.14, 0.12);
    else { this.tone('square', 1320, 1320, 0.45, 0.14, 0.3); this.siren(0.6, 0.1); }
  }
}
