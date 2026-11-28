// As 20 fases do RASTAX: clima (tema visual), dificuldade e roteiro de trechos.
import { DEFAULT_SEQ, mulberry32 } from './level.js';

// ---------- climas ----------
// cores do céu em sRGB; o shader converte para linear
export const THEMES = {
  pordosol: {
    name: 'Pôr do sol',
    sky: { zen: [0.13, 0.15, 0.38], mid: [0.80, 0.40, 0.42], hor: [1.0, 0.68, 0.40], low: [0.36, 0.20, 0.28], glow: [1.0, 0.50, 0.22], cloudA: [0.48, 0.28, 0.40], cloudB: [1.0, 0.60, 0.38], disc: 1 },
    sunDir: [0.8, 0.2, 0.55], sun: 0xffc596, sunInt: 3.3, hemiSky: 0x9fb0ff, hemiGround: 0x6b4a3a, hemiInt: 0.85, rim: 0x8fb0ff,
    fog: 0xdd9077, fogNear: 80, fogFar: 380, exposure: 1.0, env: 0.55, window: 0xffb070, windowInt: 1.5, mountTop: '#5d3a58', mountBot: '#2b1c30',
  },
  noite: {
    name: 'Noite',
    sky: { zen: [0.02, 0.03, 0.10], mid: [0.06, 0.08, 0.22], hor: [0.20, 0.16, 0.34], low: [0.06, 0.05, 0.10], glow: [0.55, 0.65, 1.0], cloudA: [0.06, 0.07, 0.16], cloudB: [0.35, 0.40, 0.65], disc: 0.35 },
    sunDir: [-0.5, 0.45, 0.6], sun: 0x9fb4ff, sunInt: 1.5, hemiSky: 0x4a5aa8, hemiGround: 0x2a1e30, hemiInt: 0.9, rim: 0xff70c8,
    fog: 0x1c1a3a, fogNear: 60, fogFar: 330, exposure: 1.15, env: 0.35, window: 0xffc480, windowInt: 2.6, mountTop: '#1d1a3a', mountBot: '#0b0a16',
  },
  aurora: {
    name: 'Amanhecer',
    sky: { zen: [0.30, 0.45, 0.80], mid: [0.75, 0.62, 0.80], hor: [1.0, 0.80, 0.62], low: [0.45, 0.38, 0.48], glow: [1.0, 0.75, 0.55], cloudA: [0.70, 0.58, 0.72], cloudB: [1.0, 0.85, 0.70], disc: 1 },
    sunDir: [-0.7, 0.18, -0.6], sun: 0xffd9b8, sunInt: 3.0, hemiSky: 0xb8c8ff, hemiGround: 0x7a6060, hemiInt: 1.0, rim: 0xffb0d0,
    fog: 0xe6c2c0, fogNear: 90, fogFar: 420, exposure: 0.95, env: 0.65, window: 0xffd6a0, windowInt: 0.7, mountTop: '#8a7aa0', mountBot: '#4a3e58',
  },
  tempestade: {
    name: 'Tempestade',
    sky: { zen: [0.10, 0.11, 0.15], mid: [0.25, 0.25, 0.32], hor: [0.42, 0.40, 0.45], low: [0.15, 0.14, 0.18], glow: [0.6, 0.65, 0.8], cloudA: [0.16, 0.16, 0.22], cloudB: [0.40, 0.42, 0.52], disc: 0.15 },
    sunDir: [0.3, 0.55, -0.7], sun: 0xc8d4ff, sunInt: 1.8, hemiSky: 0x8a96b8, hemiGround: 0x3a3438, hemiInt: 1.0, rim: 0x9ad0ff,
    fog: 0x4a4a5a, fogNear: 45, fogFar: 260, exposure: 1.05, env: 0.4, window: 0xffe0a0, windowInt: 1.9, mountTop: '#33323f', mountBot: '#17161d',
  },
  neon: {
    name: 'Neon',
    sky: { zen: [0.08, 0.02, 0.18], mid: [0.40, 0.06, 0.45], hor: [0.95, 0.25, 0.60], low: [0.20, 0.04, 0.22], glow: [1.0, 0.30, 0.75], cloudA: [0.22, 0.05, 0.30], cloudB: [0.95, 0.35, 0.80], disc: 0.8 },
    sunDir: [0.1, 0.12, 1.0], sun: 0xff8ad8, sunInt: 2.4, hemiSky: 0x7a5aff, hemiGround: 0x3a1040, hemiInt: 0.95, rim: 0x40e0ff,
    fog: 0x5a1a5a, fogNear: 60, fogFar: 340, exposure: 1.05, env: 0.5, window: 0xff7ae0, windowInt: 2.2, mountTop: '#4a1050', mountBot: '#1a0520',
  },
};

// ---------- roteiro ----------
// Monta seções de trechos que terminam num checkpoint; trechos difíceis entram com a dificuldade.
function makeSeq(seed, D, sections) {
  const rnd = mulberry32(seed * 7919 + 13);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const pool = ['roof', 'climb', 'pillars', 'beam', 'mover', 'bounce', 'gapLong', 'drop'];
  if (D >= 0.1) pool.push('stairs');
  if (D >= 0.2) pool.push('zig', 'climb');
  if (D >= 0.3) pool.push('tower', 'leap');
  if (D >= 0.45) pool.push('mover2', 'zig', 'pillars');
  if (D >= 0.65) pool.push('tower', 'leap', 'beam', 'mover2');
  const seq = ['roof', 'roof'];
  let prev = '';
  for (let i = 0; i < sections; i++) {
    const n = 3 + Math.round(D * 2) + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      let c = pick(pool);
      // sem repetir o mesmo trecho (e nunca dois "drop" ou "bounce" seguidos)
      for (let t = 0; t < 4 && c === prev; t++) c = pick(pool);
      seq.push(c);
      prev = c;
      // descanso curto entre obstáculos nas fases fáceis
      if (c !== 'roof' && rnd() > 0.35 + D * 0.5) { seq.push('roof'); prev = 'roof'; }
    }
    // vira a cada seção para o percurso não ir longe demais numa direção só
    if (i % 2 === 1) seq.push('turn');
    seq.push('roof', 'CP');
  }
  seq.push('roof', 'turn', 'roof', D > 0.5 ? 'leap' : 'gapLong', 'roof', 'finish');
  return seq;
}

const L = (n, name, theme, diff, sections, seed) => ({ n, name, theme, diff, seed, seq: makeSeq(seed, diff, sections) });

export const LEVELS = [
  { n: 1, name: 'Telhados ao Pôr do Sol', theme: 'pordosol', diff: 0, seed: 7, seq: DEFAULT_SEQ },
  L(2, 'Varal de Luzes', 'noite', 0.05, 5, 21),
  L(3, 'Amanhecer Dub', 'aurora', 0.1, 5, 33),
  L(4, 'Vigas e Pilares', 'pordosol', 0.15, 5, 48),
  L(5, 'Neon Babilônia', 'neon', 0.2, 6, 55),
  L(6, 'Tempestade de Lata', 'tempestade', 0.25, 6, 61),
  L(7, 'Escada pro Céu', 'aurora', 0.3, 6, 77),
  L(8, 'Zigue-Zague Jah', 'noite', 0.35, 6, 88),
  L(9, 'Plataformas Errantes', 'neon', 0.4, 6, 93),
  L(10, 'Raiz Profunda', 'pordosol', 0.45, 7, 104),
  L(11, 'Trovão Rasta', 'tempestade', 0.5, 7, 117),
  L(12, 'Lua Cheia', 'noite', 0.55, 7, 128),
  L(13, 'Elevação', 'aurora', 0.6, 7, 139),
  L(14, 'Cidade Elétrica', 'neon', 0.65, 7, 142),
  L(15, 'Fio da Navalha', 'pordosol', 0.7, 8, 151),
  L(16, 'Olho do Furacão', 'tempestade', 0.75, 8, 166),
  L(17, 'Madrugada Sem Fim', 'noite', 0.8, 8, 173),
  L(18, 'Sião Dourada', 'aurora', 0.86, 8, 181),
  L(19, 'Sobrecarga', 'neon', 0.93, 8, 199),
  L(20, 'Monte Zion', 'tempestade', 1.0, 9, 207),
];

// estrelas de dificuldade (1–5) para a interface
export const stars = (lv) => 1 + Math.round(lv.diff * 4);
