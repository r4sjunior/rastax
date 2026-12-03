import * as THREE from 'three';

// Texturas 100% procedurais (canvas) — nada de imagem externa.

function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export const RASTA = { green: '#1d9a4f', gold: '#ffc61a', red: '#e0262b' };

export function makeTextures(aniso = 4) {
  const r = mulberry(1337);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const tex = (c, srgb = true) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };

  // ---------- Fachada: 4x4 janelas por tile ----------
  const fc = cv(512, 512), fe = cv(512, 512);
  const g = fc.getContext('2d'), ge = fe.getContext('2d');
  g.fillStyle = '#ece5d9'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const d = r() < 0.5;
    g.fillStyle = d ? `rgba(70,50,40,${r() * 0.07})` : `rgba(255,255,255,${r() * 0.1})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 46; i++) {
    g.fillStyle = `rgba(90,60,45,${0.03 + r() * 0.05})`;
    g.fillRect(r() * 512, r() * 512 - 200, 2 + r() * 7, 140 + r() * 400);
  }
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 512, 512);
  const S = 128;
  for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
    const x = cx * S, y = cy * S;
    g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, y + S - 9, S, 9);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y + S - 11, S, 2);
    const wx = x + 30, wy = y + 22, ww = 68, wh = 76;
    // sombra do recuo + moldura
    g.fillStyle = 'rgba(40,25,20,0.25)'; g.fillRect(wx - 7, wy - 7, ww + 14, wh + 16);
    g.fillStyle = '#faf6ee'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 12);
    const lit = r() < 0.4;
    if (lit) {
      const col = pick(['#ffd08a', '#ffbd6b', '#ffe4b3', '#ff9e58', '#ffcf9e']);
      g.fillStyle = col; g.fillRect(wx, wy, ww, wh);
      ge.fillStyle = col; ge.fillRect(wx, wy, ww, wh);
      const cw = ww * (0.2 + r() * 0.25);
      g.fillStyle = pick(['rgba(160,40,30,0.55)', 'rgba(30,120,60,0.5)', 'rgba(200,150,20,0.5)']);
      g.fillRect(wx, wy, cw, wh);
      ge.fillStyle = 'rgba(0,0,0,0.55)'; ge.fillRect(wx, wy, cw, wh);
    } else {
      const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
      gr.addColorStop(0, '#34405a'); gr.addColorStop(1, '#121822');
      g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = 'rgba(255,220,190,0.10)';
      g.beginPath(); g.moveTo(wx, wy + wh * 0.6); g.lineTo(wx + ww * 0.6, wy); g.lineTo(wx + ww * 0.85, wy); g.lineTo(wx, wy + wh * 0.9); g.fill();
    }
    g.fillStyle = '#faf6ee';
    g.fillRect(wx + ww / 2 - 2, wy, 4, wh);
    g.fillRect(wx, wy + wh * 0.4, ww, 3);
    ge.fillStyle = '#000';
    ge.fillRect(wx + ww / 2 - 2, wy, 4, wh); ge.fillRect(wx, wy + wh * 0.4, ww, 3);
    if (r() < 0.28) { // venezianas
      const sc = pick(['#2f7a52', '#2a5d8a', '#a8432f', '#c59a2a']);
      for (const sx of [wx - 20, wx + ww + 5]) {
        g.fillStyle = sc; g.fillRect(sx, wy - 2, 15, wh + 4);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        for (let k = 0; k < wh; k += 7) g.fillRect(sx, wy + k, 15, 2);
      }
    }
    if (r() < 0.32) { // varanda
      g.fillStyle = '#2d2d33'; g.fillRect(wx - 12, wy + wh + 4, ww + 24, 5);
      for (let k = 0; k <= ww + 24; k += 8) g.fillRect(wx - 12 + k, wy + wh - 16, 2, 20);
      g.fillRect(wx - 12, wy + wh - 18, ww + 24, 3);
    }
  }
  const facade = { map: tex(fc), emissive: tex(fe) };

  // ---------- Telhado / laje ----------
  const rc = cv(256, 256), rg = rc.getContext('2d');
  rg.fillStyle = '#a49b90'; rg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    rg.fillStyle = r() < 0.5 ? `rgba(40,30,25,${r() * 0.12})` : `rgba(255,250,240,${r() * 0.12})`;
    rg.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 7; i++) {
    const gx = r() * 256, gy = r() * 256, rad = 20 + r() * 50;
    const gr = rg.createRadialGradient(gx, gy, 0, gx, gy, rad);
    gr.addColorStop(0, 'rgba(50,40,35,0.22)'); gr.addColorStop(1, 'rgba(50,40,35,0)');
    rg.fillStyle = gr; rg.fillRect(0, 0, 256, 256);
  }
  rg.fillStyle = 'rgba(40,30,25,0.35)';
  for (let k = 0; k < 256; k += 64) { rg.fillRect(k, 0, 2, 256); rg.fillRect(0, k, 256, 2); }
  const roof = tex(rc);

  // ---------- Rua vista de cima (chão da cidade) ----------
  const sc = cv(512, 512), se = cv(512, 512);
  const sg = sc.getContext('2d'), sge = se.getContext('2d');
  sg.fillStyle = '#121218'; sg.fillRect(0, 0, 512, 512);
  sge.fillStyle = '#000'; sge.fillRect(0, 0, 512, 512);
  sg.fillStyle = '#25252d'; sg.fillRect(0, 0, 512, 70); sg.fillRect(0, 0, 70, 512);
  sg.fillStyle = '#3b3b45'; sg.fillRect(0, 70, 512, 6); sg.fillRect(70, 0, 6, 512);
  sg.fillStyle = '#b8902d';
  for (let k = 0; k < 512; k += 36) { sg.fillRect(k, 33, 18, 3); sg.fillRect(33, k, 3, 18); }
  for (let i = 0; i < 40; i++) { // telhadinhos escuros dos prédios baixos
    sg.fillStyle = `rgba(${40 + r() * 30},${30 + r() * 25},${30 + r() * 30},1)`;
    sg.fillRect(90 + r() * 380, 90 + r() * 380, 20 + r() * 60, 20 + r() * 60);
  }
  const glow = (ctx, x, y, rad, col) => {
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (let k = 20; k < 512; k += 64) {
    for (const ctx of [sg, sge]) { glow(ctx, k, 74, 16, 'rgba(255,190,110,0.95)'); glow(ctx, 74, k, 16, 'rgba(255,190,110,0.95)'); }
  }
  for (let i = 0; i < 14; i++) {
    const along = r() * 512, lane = r() < 0.5;
    const col = r() < 0.5 ? 'rgba(255,60,40,1)' : 'rgba(255,245,220,1)';
    for (const ctx of [sg, sge]) {
      if (lane) { glow(ctx, along, 22, 5, col); glow(ctx, along + 8, 22, 5, col); }
      else { glow(ctx, 48, along, 5, col); glow(ctx, 48, along + 8, 5, col); }
    }
  }
  for (let i = 0; i < 60; i++) {
    const x = 90 + r() * 410, y = 90 + r() * 410;
    for (const ctx of [sg, sge]) glow(ctx, x, y, 3, 'rgba(255,200,130,0.9)');
  }
  const street = { map: tex(sc), emissive: tex(se) };

  // ---------- Bandeira: verde / dourado / vermelho ----------
  const flc = cv(256, 160), flg = flc.getContext('2d');
  [RASTA.green, RASTA.gold, RASTA.red].forEach((c, i) => { flg.fillStyle = c; flg.fillRect(0, i * 53.3, 256, 54); });
  for (let i = 0; i < 2500; i++) { flg.fillStyle = `rgba(0,0,0,${r() * 0.06})`; flg.fillRect(r() * 256, r() * 160, 2, 1); }
  const flag = tex(flc);

  // faixa vertical (pano pendurado na fachada)
  const bc = cv(64, 256), bg = bc.getContext('2d');
  [RASTA.green, RASTA.gold, RASTA.red].forEach((c, i) => { bg.fillStyle = c; bg.fillRect(i * 21.3, 0, 22, 256); });
  bg.fillStyle = 'rgba(0,0,0,0.25)'; bg.fillRect(0, 0, 64, 6);
  const banner = tex(bc);

  const murals = makeMurals(['RASTAX', 'SOBE!', 'PAZ & AMOR', 'VOA ALTO', 'UNIÃO'], 1337, aniso);

  // ---------- Sprite de brilho ----------
  const gc = cv(64, 64), gg = gc.getContext('2d');
  const gr = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(gc); glowTex.colorSpace = THREE.SRGBColorSpace;

  // fumaça (puff)
  const pc = cv(64, 64), pg = pc.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const x = 20 + r() * 24, y = 20 + r() * 24, rad = 10 + r() * 12;
    const g2 = pg.createRadialGradient(x, y, 0, x, y, rad);
    g2.addColorStop(0, 'rgba(255,255,255,0.55)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
    pg.fillStyle = g2; pg.fillRect(0, 0, 64, 64);
  }
  const puffTex = new THREE.CanvasTexture(pc); puffTex.colorSpace = THREE.SRGBColorSpace;

  return { facade, roof, street, flag, banner, murals, glowTex, puffTex };
}

// ---------- Murais ----------
// 5 murais (listras, raios de sol, folhas) com as palavras da fase — cada fase pinta os seus
// (palavras da música da fase, js/levels/musicas.js). O texto encolhe para caber.
// sujeira/desgaste dos murais: 5.000 pontinhos desenhados uma vez (antes: 25 mil fillRect por troca de fase)
let grime = null;
function muralGrime() {
  if (grime) return grime;
  grime = cv(512, 256);
  const g = grime.getContext('2d'), r = mulberry(4242);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.fillRect(r() * 512, r() * 256, 2, 2); }
  return grime;
}

export function makeMurals(words, seed = 1337, aniso = 4) {
  const r = mulberry(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const font = (px) => `${px}px Bungee, Impact, 'Arial Black', sans-serif`;
  const murals = [];
  for (let m = 0; m < 5; m++) {
    const mc = cv(512, 256), mg = mc.getContext('2d');
    if (m % 3 === 0) { // listras diagonais
      const cols = [RASTA.green, RASTA.gold, RASTA.red];
      for (let k = -300; k < 800; k += 60) {
        mg.fillStyle = cols[((((k / 60) | 0) % 3) + 3) % 3];
        mg.beginPath(); mg.moveTo(k, 0); mg.lineTo(k + 60, 0); mg.lineTo(k - 140, 256); mg.lineTo(k - 200, 256); mg.fill();
      }
    } else if (m % 3 === 1) { // raios de sol
      mg.fillStyle = '#2a1a2e'; mg.fillRect(0, 0, 512, 256);
      const cols = [RASTA.red, RASTA.gold, RASTA.green];
      for (let k = 0; k < 24; k++) {
        mg.fillStyle = cols[k % 3];
        const a0 = (k / 24) * Math.PI * 2, a1 = ((k + 0.5) / 24) * Math.PI * 2;
        mg.beginPath(); mg.moveTo(256, 230); mg.lineTo(256 + Math.cos(a0) * 700, 230 + Math.sin(a0) * 700); mg.lineTo(256 + Math.cos(a1) * 700, 230 + Math.sin(a1) * 700); mg.fill();
      }
      mg.fillStyle = '#ffdf6b'; mg.beginPath(); mg.arc(256, 230, 70, 0, Math.PI * 2); mg.fill();
    } else { // folhas / ondas
      mg.fillStyle = '#123d2a'; mg.fillRect(0, 0, 512, 256);
      for (let k = 0; k < 40; k++) {
        mg.save(); mg.translate(r() * 512, r() * 256); mg.rotate(r() * Math.PI);
        mg.fillStyle = pick([RASTA.green, '#3fc072', '#0f6b38', RASTA.gold]);
        mg.beginPath(); mg.ellipse(0, 0, 40 + r() * 40, 9 + r() * 8, 0, 0, Math.PI * 2); mg.fill();
        mg.restore();
      }
    }
    const w = String(words[m % words.length] || 'RASTAX');
    let px = w.length > 7 ? 64 : 92;
    mg.font = font(px);
    while (px > 28 && mg.measureText(w).width > 470) { px -= 4; mg.font = font(px); }
    mg.textAlign = 'center'; mg.textBaseline = 'middle';
    mg.lineJoin = 'round'; mg.lineWidth = Math.max(8, px * 0.17); mg.strokeStyle = '#141014'; mg.strokeText(w, 256, 120);
    mg.fillStyle = '#fff8ea'; mg.fillText(w, 256, 120);
    mg.fillStyle = 'rgba(255,248,234,0.9)';
    for (let k = 0; k < 9; k++) { const x = 90 + r() * 330; mg.fillRect(x, 150, 4, 10 + r() * 40); }
    mg.drawImage(muralGrime(), 0, 0); // desgaste (ruído gerado uma vez só e reaproveitado)
    const t = new THREE.CanvasTexture(mc);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    murals.push(t);
  }
  return murals;
}
