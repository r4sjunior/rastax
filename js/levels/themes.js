// Céus, luz e névoa de cada clima (cores do céu em sRGB; o shader converte para linear).
export const THEMES = {
  pordosol: {
    name: 'Pôr do sol',
    sky: { zen: [0.13, 0.15, 0.38], mid: [0.80, 0.40, 0.42], hor: [1.0, 0.68, 0.40], low: [0.36, 0.20, 0.28], glow: [1.0, 0.50, 0.22], cloudA: [0.48, 0.28, 0.40], cloudB: [1.0, 0.60, 0.38], disc: 1 },
    sunDir: [0.8, 0.2, 0.55], sun: 0xffc596, sunInt: 3.3, hemiSky: 0x9fb0ff, hemiGround: 0x6b4a3a, hemiInt: 0.85, rim: 0x8fb0ff,
    fog: 0xdd9077, fogNear: 80, fogFar: 380, exposure: 1.0, env: 0.55, window: 0xffb070, windowInt: 1.5, mountTop: '#5d3a58', mountBot: '#2b1c30',
  },
  // fase 2: crepúsculo rosa e azul sobre a favela
  crepusculo: {
    name: 'Crepúsculo',
    sky: { zen: [0.16, 0.20, 0.52], mid: [0.62, 0.40, 0.72], hor: [1.0, 0.62, 0.70], low: [0.30, 0.22, 0.40], glow: [1.0, 0.55, 0.65], cloudA: [0.42, 0.32, 0.62], cloudB: [1.0, 0.66, 0.78], disc: 0.7 },
    sunDir: [-0.7, 0.1, 0.65], sun: 0xffb6c8, sunInt: 2.4, hemiSky: 0x9fa8ff, hemiGround: 0x6a4060, hemiInt: 1.0, rim: 0x80c8ff,
    fog: 0xc888a8, fogNear: 70, fogFar: 360, exposure: 1.05, env: 0.55, window: 0xffc890, windowInt: 1.9, mountTop: '#5a3c70', mountBot: '#251a38',
  },
  noite: {
    name: 'Noite',
    sky: { zen: [0.02, 0.03, 0.10], mid: [0.06, 0.08, 0.22], hor: [0.20, 0.16, 0.34], low: [0.06, 0.05, 0.10], glow: [0.55, 0.65, 1.0], cloudA: [0.06, 0.07, 0.16], cloudB: [0.35, 0.40, 0.65], disc: 0.35 },
    sunDir: [-0.5, 0.45, 0.6], sun: 0x9fb4ff, sunInt: 1.5, hemiSky: 0x4a5aa8, hemiGround: 0x2a1e30, hemiInt: 0.9, rim: 0xff70c8,
    fog: 0x1c1a3a, fogNear: 60, fogFar: 330, exposure: 1.15, env: 0.35, window: 0xffc480, windowInt: 2.6, mountTop: '#1d1a3a', mountBot: '#0b0a16',
  },
  // fase 3: noite azul com lua cheia
  lua: {
    name: 'Lua cheia',
    sky: { zen: [0.01, 0.03, 0.12], mid: [0.04, 0.10, 0.28], hor: [0.12, 0.22, 0.42], low: [0.03, 0.05, 0.12], glow: [0.85, 0.92, 1.0], cloudA: [0.05, 0.08, 0.18], cloudB: [0.45, 0.55, 0.80], disc: 0.9 },
    sunDir: [0.4, 0.38, -0.82], sun: 0xb8ccff, sunInt: 1.7, hemiSky: 0x3a5ab0, hemiGround: 0x18203a, hemiInt: 0.85, rim: 0x70a8ff,
    fog: 0x0e1a36, fogNear: 50, fogFar: 300, exposure: 1.2, env: 0.3, window: 0x9fd0ff, windowInt: 1.4, mountTop: '#14203e', mountBot: '#060a16',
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
  // fase 4: chuva forte, cinza e verde-azulado, neon refletindo
  chuva: {
    name: 'Chuva',
    sky: { zen: [0.08, 0.12, 0.13], mid: [0.18, 0.26, 0.27], hor: [0.30, 0.40, 0.40], low: [0.10, 0.14, 0.15], glow: [0.5, 0.75, 0.75], cloudA: [0.12, 0.17, 0.18], cloudB: [0.32, 0.42, 0.44], disc: 0.08 },
    sunDir: [0.2, 0.6, -0.7], sun: 0xb0e0dc, sunInt: 1.5, hemiSky: 0x7aa0a4, hemiGround: 0x243034, hemiInt: 1.05, rim: 0x40ffd0,
    fog: 0x3a4c50, fogNear: 35, fogFar: 220, exposure: 1.1, env: 0.55, window: 0x50ffd8, windowInt: 2.2, mountTop: '#22302f', mountBot: '#0c1414',
  },
  neon: {
    name: 'Neon',
    sky: { zen: [0.08, 0.02, 0.18], mid: [0.40, 0.06, 0.45], hor: [0.95, 0.25, 0.60], low: [0.20, 0.04, 0.22], glow: [1.0, 0.30, 0.75], cloudA: [0.22, 0.05, 0.30], cloudB: [0.95, 0.35, 0.80], disc: 0.8 },
    sunDir: [0.1, 0.12, 1.0], sun: 0xff8ad8, sunInt: 2.4, hemiSky: 0x7a5aff, hemiGround: 0x3a1040, hemiInt: 0.95, rim: 0x40e0ff,
    fog: 0x5a1a5a, fogNear: 60, fogFar: 340, exposure: 1.05, env: 0.5, window: 0xff7ae0, windowInt: 2.2, mountTop: '#4a1050', mountBot: '#1a0520',
  },
  // fase 5: torres espelhadas, frio e metálico
  torres: {
    name: 'Torres do Sistema',
    sky: { zen: [0.10, 0.16, 0.26], mid: [0.30, 0.42, 0.55], hor: [0.62, 0.74, 0.82], low: [0.18, 0.22, 0.28], glow: [0.75, 0.90, 1.0], cloudA: [0.30, 0.38, 0.48], cloudB: [0.70, 0.82, 0.92], disc: 0.5 },
    sunDir: [-0.4, 0.45, 0.8], sun: 0xd8ecff, sunInt: 2.6, hemiSky: 0xa8c8ff, hemiGround: 0x2a3440, hemiInt: 1.0, rim: 0x40f0ff,
    fog: 0x6a8296, fogNear: 60, fogFar: 330, exposure: 1.0, env: 0.9, window: 0x80e8ff, windowInt: 1.6, mountTop: '#3a4a5c', mountBot: '#141a22',
  },
  // fase 6: madrugada que vira amanhecer conforme o rasta sobe (o jogo mistura os dois)
  madrugada: {
    name: 'Madrugada',
    sky: { zen: [0.02, 0.03, 0.10], mid: [0.08, 0.08, 0.24], hor: [0.32, 0.20, 0.36], low: [0.06, 0.05, 0.12], glow: [0.9, 0.55, 0.5], cloudA: [0.08, 0.08, 0.20], cloudB: [0.45, 0.35, 0.55], disc: 0.3 },
    sunDir: [-0.7, 0.05, -0.6], sun: 0xa8b4ff, sunInt: 1.3, hemiSky: 0x4a50a0, hemiGround: 0x2a1e30, hemiInt: 0.9, rim: 0xffa0c0,
    fog: 0x221c3a, fogNear: 60, fogFar: 340, exposure: 1.15, env: 0.35, window: 0xffc480, windowInt: 2.4, mountTop: '#221c40', mountBot: '#0a0816',
  },
  siao: {
    name: 'Amanhecer em Sião',
    sky: { zen: [0.26, 0.45, 0.85], mid: [0.72, 0.65, 0.82], hor: [1.0, 0.82, 0.55], low: [0.50, 0.40, 0.45], glow: [1.0, 0.80, 0.45], cloudA: [0.72, 0.62, 0.70], cloudB: [1.0, 0.88, 0.62], disc: 1 },
    sunDir: [-0.7, 0.22, -0.6], sun: 0xffe2b0, sunInt: 3.2, hemiSky: 0xb8d0ff, hemiGround: 0x806858, hemiInt: 1.05, rim: 0xffd090,
    fog: 0xf0d0b0, fogNear: 90, fogFar: 440, exposure: 0.95, env: 0.7, window: 0xffe0a0, windowInt: 0.6, mountTop: '#9a88a8', mountBot: '#544660',
  },
  // ---------- climas das músicas (fases 7–20, ver js/levels/musicas.js) ----------
  // 7 · Crypto Dreamin: sonho em lilás e pêssego
  sonho: {
    name: 'Sonho Cripto',
    sky: { zen: [0.35, 0.38, 0.75], mid: [0.78, 0.62, 0.90], hor: [1.0, 0.80, 0.85], low: [0.50, 0.42, 0.60], glow: [1.0, 0.75, 0.90], cloudA: [0.75, 0.65, 0.90], cloudB: [1.0, 0.88, 0.95], disc: 0.8 },
    sunDir: [0.6, 0.25, 0.7], sun: 0xffd8f0, sunInt: 2.6, hemiSky: 0xc8b8ff, hemiGround: 0x7a6080, hemiInt: 1.1, rim: 0xffb8f0,
    fog: 0xd8b8e0, fogNear: 80, fogFar: 400, exposure: 1.0, env: 0.65, window: 0xffd0f0, windowInt: 1.0, mountTop: '#9a80b8', mountBot: '#4a3a60',
  },
  // 8 · Jah I Wanna Know: fim de tarde roots, dourado e verde
  jah: {
    name: 'Roots Dourado',
    sky: { zen: [0.20, 0.30, 0.45], mid: [0.85, 0.62, 0.35], hor: [1.0, 0.82, 0.45], low: [0.40, 0.32, 0.20], glow: [1.0, 0.75, 0.30], cloudA: [0.55, 0.45, 0.30], cloudB: [1.0, 0.78, 0.42], disc: 1 },
    sunDir: [-0.6, 0.22, 0.7], sun: 0xffd890, sunInt: 3.1, hemiSky: 0xb0c890, hemiGround: 0x6a5030, hemiInt: 0.95, rim: 0x90ffb0,
    fog: 0xd8b070, fogNear: 80, fogFar: 390, exposure: 1.0, env: 0.6, window: 0xffc860, windowInt: 1.4, mountTop: '#4a5a30', mountBot: '#22281a',
  },
  // 9 · Stranger Dubs: noite estranha, verde ácido e roxo
  estranho: {
    name: 'Dub Estranho',
    sky: { zen: [0.05, 0.02, 0.10], mid: [0.20, 0.08, 0.30], hor: [0.45, 0.85, 0.35], low: [0.08, 0.12, 0.06], glow: [0.6, 1.0, 0.4], cloudA: [0.15, 0.10, 0.22], cloudB: [0.55, 0.95, 0.45], disc: 0.5 },
    sunDir: [0.2, 0.15, 0.95], sun: 0xa0ff90, sunInt: 1.8, hemiSky: 0x7a50c0, hemiGround: 0x1a3018, hemiInt: 0.95, rim: 0x80ff60,
    fog: 0x2a3a28, fogNear: 45, fogFar: 260, exposure: 1.1, env: 0.4, window: 0x90ff70, windowInt: 2.2, mountTop: '#2a1a40', mountBot: '#0a0612',
  },
  // 10 · In Search Of Roots: entardecer de terra e mata
  raiz: {
    name: 'Raiz',
    sky: { zen: [0.12, 0.16, 0.22], mid: [0.45, 0.40, 0.30], hor: [0.85, 0.62, 0.38], low: [0.25, 0.20, 0.14], glow: [1.0, 0.60, 0.30], cloudA: [0.35, 0.30, 0.22], cloudB: [0.85, 0.58, 0.36], disc: 0.8 },
    sunDir: [0.75, 0.15, 0.6], sun: 0xffb070, sunInt: 2.6, hemiSky: 0x98b080, hemiGround: 0x4a3820, hemiInt: 0.95, rim: 0x80d090,
    fog: 0x8a6a48, fogNear: 60, fogFar: 330, exposure: 1.05, env: 0.5, window: 0xffb060, windowInt: 1.8, mountTop: '#2e3a22', mountBot: '#14180e',
  },
  // 11 · CryptoRastaRock: tempestade cor de ferrugem
  rock: {
    name: 'Rocha do Trovão',
    sky: { zen: [0.12, 0.10, 0.10], mid: [0.32, 0.26, 0.24], hor: [0.62, 0.42, 0.30], low: [0.16, 0.12, 0.10], glow: [1.0, 0.55, 0.30], cloudA: [0.20, 0.16, 0.15], cloudB: [0.55, 0.40, 0.32], disc: 0.25 },
    sunDir: [0.5, 0.4, -0.75], sun: 0xffc8a0, sunInt: 1.9, hemiSky: 0x9a8a88, hemiGround: 0x3a2c28, hemiInt: 1.0, rim: 0xffa060,
    fog: 0x4a3c38, fogNear: 45, fogFar: 260, exposure: 1.05, env: 0.4, window: 0xffb070, windowInt: 2.0, mountTop: '#3a2e2a', mountBot: '#16110f',
  },
  // 12 · Jilly Underwater: cidade no fundo do mar, luz vindo de cima
  fundo: {
    name: 'Fundo do Mar',
    sky: { zen: [0.00, 0.10, 0.18], mid: [0.02, 0.30, 0.40], hor: [0.10, 0.60, 0.62], low: [0.01, 0.12, 0.16], glow: [0.4, 0.95, 0.9], cloudA: [0.03, 0.22, 0.30], cloudB: [0.30, 0.80, 0.82], disc: 0.35 },
    sunDir: [0.1, 0.85, 0.3], sun: 0x80f0e8, sunInt: 1.9, hemiSky: 0x40c0c8, hemiGround: 0x0a2a30, hemiInt: 1.15, rim: 0x60ffe0,
    fog: 0x0e4a54, fogNear: 25, fogFar: 200, exposure: 1.1, env: 0.5, window: 0x60fff0, windowInt: 2.0, mountTop: '#0a3038', mountBot: '#021014',
  },
  // 13 · Digikal Kings: roxo real e ouro
  reis: {
    name: 'Reis Digitais',
    sky: { zen: [0.10, 0.04, 0.22], mid: [0.40, 0.18, 0.55], hor: [1.0, 0.72, 0.35], low: [0.20, 0.10, 0.25], glow: [1.0, 0.80, 0.35], cloudA: [0.30, 0.15, 0.42], cloudB: [1.0, 0.75, 0.40], disc: 0.9 },
    sunDir: [-0.5, 0.2, 0.85], sun: 0xffd080, sunInt: 2.8, hemiSky: 0xa080e0, hemiGround: 0x402850, hemiInt: 1.0, rim: 0xffd060,
    fog: 0x5a3070, fogNear: 60, fogFar: 340, exposure: 1.0, env: 0.7, window: 0xffd060, windowInt: 1.8, mountTop: '#3a1a50', mountBot: '#140822',
  },
  // 14 · CryptoRasta Town (Capleton): cidade em brasa
  fogo: {
    name: 'Cidade em Brasa',
    sky: { zen: [0.15, 0.02, 0.02], mid: [0.60, 0.12, 0.05], hor: [1.0, 0.45, 0.12], low: [0.25, 0.05, 0.03], glow: [1.0, 0.50, 0.10], cloudA: [0.35, 0.06, 0.04], cloudB: [1.0, 0.42, 0.15], disc: 1 },
    sunDir: [0.3, 0.12, 0.95], sun: 0xff9050, sunInt: 2.8, hemiSky: 0xff8060, hemiGround: 0x401008, hemiInt: 0.95, rim: 0xffc040,
    fog: 0x6a1a10, fogNear: 50, fogFar: 300, exposure: 1.0, env: 0.45, window: 0xffa040, windowInt: 2.4, mountTop: '#4a0e08', mountBot: '#180403',
  },
  // 15 · Little Girl: chuva mansa, rosa e azul
  chuvarosa: {
    name: 'Chuva Mansa',
    sky: { zen: [0.14, 0.14, 0.24], mid: [0.42, 0.36, 0.50], hor: [0.85, 0.62, 0.70], low: [0.20, 0.18, 0.26], glow: [1.0, 0.70, 0.80], cloudA: [0.30, 0.28, 0.40], cloudB: [0.80, 0.62, 0.72], disc: 0.3 },
    sunDir: [-0.4, 0.4, 0.8], sun: 0xffc8d8, sunInt: 1.8, hemiSky: 0xa8a0d0, hemiGround: 0x3a3040, hemiInt: 1.05, rim: 0xff90c0,
    fog: 0x6a5a70, fogNear: 40, fogFar: 240, exposure: 1.1, env: 0.5, window: 0xffb0d0, windowInt: 2.0, mountTop: '#3a3048', mountBot: '#16121c',
  },
  // 16 · Respeita-te: furacão roxo
  respeito: {
    name: 'Furacão Roxo',
    sky: { zen: [0.06, 0.04, 0.12], mid: [0.22, 0.14, 0.32], hor: [0.45, 0.30, 0.52], low: [0.10, 0.07, 0.14], glow: [0.8, 0.55, 1.0], cloudA: [0.14, 0.10, 0.22], cloudB: [0.45, 0.32, 0.58], disc: 0.15 },
    sunDir: [0.3, 0.55, -0.7], sun: 0xc8b0ff, sunInt: 1.8, hemiSky: 0x8a78c0, hemiGround: 0x2a2238, hemiInt: 1.0, rim: 0xd090ff,
    fog: 0x3a2c4a, fogNear: 40, fogFar: 250, exposure: 1.05, env: 0.4, window: 0xd8a0ff, windowInt: 2.0, mountTop: '#2a2038', mountBot: '#100c16',
  },
  // 17 · Chill Guy: madrugada calma, azul-petróleo com janelas quentes
  chill: {
    name: 'Madrugada Tranquila',
    sky: { zen: [0.03, 0.08, 0.14], mid: [0.08, 0.22, 0.32], hor: [0.30, 0.45, 0.50], low: [0.05, 0.10, 0.14], glow: [0.6, 0.9, 0.9], cloudA: [0.07, 0.16, 0.22], cloudB: [0.35, 0.55, 0.60], disc: 0.6 },
    sunDir: [-0.5, 0.45, 0.6], sun: 0xa0e0e0, sunInt: 1.6, hemiSky: 0x4a8aa0, hemiGround: 0x1a2a30, hemiInt: 0.95, rim: 0xffc890,
    fog: 0x16323c, fogNear: 55, fogFar: 320, exposure: 1.15, env: 0.35, window: 0xffd090, windowInt: 2.4, mountTop: '#14303a', mountBot: '#061014',
  },
  // 18 · Femina Ganja Riddim: amanhecer rosa com morros verdes
  femina: {
    name: 'Femina Ganja',
    sky: { zen: [0.30, 0.40, 0.65], mid: [0.90, 0.55, 0.70], hor: [1.0, 0.78, 0.70], low: [0.45, 0.35, 0.42], glow: [1.0, 0.65, 0.75], cloudA: [0.70, 0.50, 0.65], cloudB: [1.0, 0.80, 0.82], disc: 1 },
    sunDir: [-0.7, 0.2, -0.6], sun: 0xffc8d8, sunInt: 3.0, hemiSky: 0xc0e0b0, hemiGround: 0x6a5060, hemiInt: 1.05, rim: 0x90ff90,
    fog: 0xe0b0c0, fogNear: 80, fogFar: 410, exposure: 0.95, env: 0.65, window: 0xffd0e0, windowInt: 0.8, mountTop: '#6a8a60', mountBot: '#3a4a34',
  },
  // 19 · Slim Ting Riddim: meio-dia limpo, prata e ciano
  slim: {
    name: 'Céu Limpo',
    sky: { zen: [0.15, 0.35, 0.70], mid: [0.45, 0.65, 0.88], hor: [0.85, 0.92, 0.98], low: [0.40, 0.48, 0.55], glow: [0.9, 0.95, 1.0], cloudA: [0.70, 0.78, 0.88], cloudB: [0.95, 0.97, 1.0], disc: 1 },
    sunDir: [0.4, 0.6, 0.6], sun: 0xffffff, sunInt: 3.0, hemiSky: 0xc0e0ff, hemiGround: 0x5a6470, hemiInt: 1.1, rim: 0x80f0ff,
    fog: 0xb8d0e0, fogNear: 90, fogFar: 450, exposure: 0.95, env: 1.0, window: 0xc0f0ff, windowInt: 0.6, mountTop: '#7a90a8', mountBot: '#3a4858',
  },
  // 20 · Sorry Man: lua violeta, relaxada
  sorry: {
    name: 'Lua Violeta',
    sky: { zen: [0.04, 0.02, 0.12], mid: [0.14, 0.08, 0.30], hor: [0.40, 0.28, 0.55], low: [0.06, 0.04, 0.12], glow: [0.9, 0.85, 1.0], cloudA: [0.10, 0.06, 0.22], cloudB: [0.50, 0.42, 0.70], disc: 0.9 },
    sunDir: [-0.4, 0.4, -0.8], sun: 0xd0c0ff, sunInt: 1.7, hemiSky: 0x6a58b0, hemiGround: 0x1c1430, hemiInt: 0.9, rim: 0xff90d0,
    fog: 0x241a40, fogNear: 50, fogFar: 300, exposure: 1.2, env: 0.3, window: 0xffc0f0, windowInt: 1.6, mountTop: '#24183e', mountBot: '#0a0616',
  },
  // BLOCKCHAIN: noite verde-esmeralda de terminal, com brilho dourado no horizonte
  blockchain: {
    name: 'Blockchain',
    sky: { zen: [0.01, 0.02, 0.05], mid: [0.03, 0.09, 0.13], hor: [0.10, 0.50, 0.34], low: [0.02, 0.05, 0.06], glow: [1.0, 0.80, 0.25], cloudA: [0.026, 0.074, 0.102], cloudB: [0.55, 0.65, 0.295], disc: 0.6 },
    sunDir: [-0.3, 0.45, 0.85], sun: 0xd8ffe4, sunInt: 2.8, hemiSky: 0x6ad8c0, hemiGround: 0x203040, hemiInt: 1.25, rim: 0xffc840,
    fog: 0x0a2a24, fogNear: 60, fogFar: 360, exposure: 1.2, env: 0.4, window: 0x40ff90, windowInt: 2.2, mountTop: '#0e2a24', mountBot: '#030a08',
  },
  // bônus: céu dourado com ilhas entre nuvens
  dourado: {
    name: 'Alto Dourado',
    sky: { zen: [0.55, 0.42, 0.22], mid: [1.0, 0.78, 0.40], hor: [1.0, 0.92, 0.62], low: [0.95, 0.86, 0.70], glow: [1.0, 0.85, 0.45], cloudA: [1.0, 0.86, 0.62], cloudB: [1.0, 0.96, 0.82], disc: 1 },
    sunDir: [0.5, 0.35, 0.8], sun: 0xffe0a0, sunInt: 3.4, hemiSky: 0xffe8b0, hemiGround: 0xc09060, hemiInt: 1.2, rim: 0xfff0c0,
    fog: 0xffe2b0, fogNear: 80, fogFar: 460, exposure: 0.9, env: 0.8, window: 0xffe8a0, windowInt: 0.8, mountTop: '#e8c890', mountBot: '#c8a070',
  },
};

// mistura dois climas (fase 6: madrugada → amanhecer)
const lerp = (a, b, k) => a + (b - a) * k;
const lerpHex = (a, b, k) => {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, k)) << 16) | (Math.round(lerp(ag, bg, k)) << 8) | Math.round(lerp(ab, bb, k));
};
export function mixTheme(a, b, k) {
  const o = { ...a, sky: {} };
  for (const key of Object.keys(a.sky)) o.sky[key] = Array.isArray(a.sky[key]) ? a.sky[key].map((v, i) => lerp(v, b.sky[key][i], k)) : lerp(a.sky[key], b.sky[key], k);
  o.sunDir = a.sunDir.map((v, i) => lerp(v, b.sunDir[i], k));
  for (const key of ['sun', 'hemiSky', 'hemiGround', 'rim', 'fog']) o[key] = lerpHex(a[key], b[key], k);
  for (const key of ['sunInt', 'hemiInt', 'fogNear', 'fogFar', 'exposure', 'env']) o[key] = lerp(a[key], b[key], k);
  return o;
}
