// Trilha reggae "one drop" gerada em tempo real + efeitos — sem arquivos de áudio.
const BPM = 76;
const SIXT = 60 / BPM / 4;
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
  constructor() { this.ctx = null; this.muted = false; this.combo = 0; this.comboT = 0; }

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
    this.timer = setInterval(() => this.schedule(), 25);
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05); }
  pause(p) { if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); }
  intensity(v) { if (this.music) this.music.gain.setTargetAtTime(0.32 + v * 0.12, this.ctx.currentTime, 0.4); }

  schedule() {
    const c = this.ctx;
    while (this.next < c.currentTime + 0.12) {
      this.play(this.step, this.next);
      const swing = this.step % 2 === 0 ? 1.1 : 0.9;
      this.next += SIXT * swing;
      this.step = (this.step + 1) % 64;
    }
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

  kick(t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    this.env(g, t, 0.004, 0.95, 0.38);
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
}
