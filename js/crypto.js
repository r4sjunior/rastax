// Faces "criptografadas" dos blocos do BLOCKCHAIN: cabeçalho do bloco (número, hash anterior, hash,
// nonce, raiz de Merkle), um dump hexadecimal, um "QR" de dados e o lema da coleção no rodapé.
// 4 variantes 512×512, desenhadas no canvas uma vez por fase (liberadas no dispose da fase).
import * as THREE from 'three';
import { mulberry32 } from './level.js';

const HEX = '0123456789abcdef';

export function cryptoTextures(aniso = 4) {
  const out = [];
  for (let v = 0; v < 4; v++) {
    const r = mulberry32(4096 + v * 977);
    const hex = (n) => { let s = ''; for (let i = 0; i < n; i++) s += HEX[Math.floor(r() * 16) % 16]; return s; };
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#07140f'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#0f2a20';
    for (let k = 0; k < 512; k += 32) { g.fillRect(k, 0, 1, 512); g.fillRect(0, k, 512, 1); }
    g.strokeStyle = '#8a6a12'; g.lineWidth = 16; g.strokeRect(0, 0, 512, 512);
    // "QR" de dados
    const qx = 392, qy = 160, cs = 12;
    for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
      const corner = (cx < 2 && cy < 2) || (cx > 5 && cy < 2) || (cx < 2 && cy > 5);
      if (!corner && r() < 0.5) continue;
      g.fillStyle = corner ? '#ffc61a' : '#3cff8a';
      g.fillRect(qx + cx * cs + 1, qy + cy * cs + 1, cs - 1, cs - 1);
    }
    g.textBaseline = 'alphabetic';
    const block = 10422 - v * 1337;
    g.fillStyle = '#ffc61a'; g.font = "38px Bungee, Impact, 'Arial Black', sans-serif";
    g.fillText(`BLOCK #${String(block).padStart(5, '0')}`, 26, 62);
    g.fillStyle = '#3cff8a'; g.font = "600 21px 'Courier New', monospace";
    const lines = [
      'PREV    0x' + hex(20),
      'HASH    0x0000' + hex(16),
      'NONCE   ' + Math.floor(r() * 90000000 + 10000000),
      'MERKLE  0x' + hex(20),
      'SHA-256 · TX 10.422 RASTAS',
    ];
    lines.forEach((t, i) => g.fillText(t, 26, 118 + i * 30));
    g.fillStyle = '#1f9a55'; g.font = "19px 'Courier New', monospace";
    for (let k = 0; k < 6; k++) {
      let t = ((k + v * 6) * 16).toString(16).padStart(4, '0') + '  ';
      for (let b = 0; b < 8; b++) t += hex(2) + ' ';
      g.fillText(t, 26, 286 + k * 26);
    }
    g.font = "26px Bungee, Impact, 'Arial Black', sans-serif";
    g.fillStyle = '#ff3b30'; g.fillText('ONE LOVE', 26, 478);
    g.fillStyle = '#ffc61a'; g.fillText('CRYPTORASTAS', 186, 478);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = aniso;
    out.push(tex);
  }
  return out;
}
