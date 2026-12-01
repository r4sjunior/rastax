// Fases 7–20 — Desafios: refeitas com os obstáculos novos. Cada uma mistura as mecânicas de um "bairro"
// (clima, paleta, trilha e conjunto de obstáculos), ficando mais difícil a cada fase.
import { mulberry32 } from '../level.js';

// Monta seções de trechos que terminam num checkpoint; os obstáculos do bairro entram com a dificuldade.
function makeSeq(seed, D, sections, special) {
  const rnd = mulberry32(seed * 7919 + 13);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const pool = ['roof', 'climb', 'pillars', 'beam', 'mover', 'bounce', 'gapLong', 'mureta', 'stairs', 'zig', ...special];
  if (D >= 0.3) pool.push('tower', 'leap', ...special);
  if (D >= 0.5) pool.push('mover2', 'subida', ...special);
  const seq = ['roof', 'roof'];
  let prev = '';
  for (let i = 0; i < sections; i++) {
    const n = 3 + Math.round(D * 2) + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      let c = pick(pool);
      for (let t = 0; t < 4 && c === prev; t++) c = pick(pool);
      seq.push(c);
      prev = c;
      if (c !== 'roof' && rnd() > 0.35 + D * 0.5) { seq.push('roof'); prev = 'roof'; }
    }
    if (i % 2 === 1) seq.push('turn');
    seq.push('roof', 'CP');
  }
  seq.push('roof', 'turn', 'roof', D > 0.5 ? 'leap' : 'gapLong', 'roof', 'finish');
  return seq;
}

// bairros: clima + paleta + trilha + obstáculos característicos
const BAIRROS = {
  barro: { ceu: 'pordosol', clima: 'poeira', trilha: 'f1', paleta: ['#e8b48a', '#d9825a', '#c96a4a', '#f0c890', '#b85a48', '#e8a070'], especiais: ['tanks', 'mureta'] },
  favela: { ceu: 'crepusculo', clima: 'varal', trilha: 'f2', paleta: ['#f26d7d', '#ffd166', '#06d6a0', '#4cc9f0', '#f4a261', '#b388eb'], especiais: ['varal', 'toldo'] },
  lua: { ceu: 'lua', clima: 'estrelas', trilha: 'f3', paleta: ['#5a6e9a', '#3e4f78', '#7a8cb8', '#4a5a80', '#8a96c0'], especiais: ['drone', 'giro', 'antena', 'escuro'] },
  chuva: { ceu: 'chuva', clima: 'chuva', trilha: 'f4', relampago: true, paleta: ['#5f7470', '#4a5e5c', '#708a86', '#3e504e', '#86a09a'], especiais: ['liso', 'telhas', 'calha', 'raio'] },
  torres: { ceu: 'torres', clima: 'digital', trilha: 'f5', metal: true, paleta: ['#9fb8cc', '#7c96ac', '#b8ccd8', '#6a8298', '#cfdbe4'], especiais: ['laser', 'elevador', 'vento', 'outdoor'] },
  neon: { ceu: 'neon', clima: 'digital', trilha: 'race', paleta: ['#cfa6de', '#f0a9a0', '#a3bbdc', '#f2c64c', '#86cdbd'], especiais: ['laser', 'giro', 'outdoor', 'drone'] },
  noite: { ceu: 'noite', clima: 'estrelas', trilha: 'f3', paleta: ['#a3bbdc', '#cfa6de', '#eee7dc', '#86cdbd', '#f0a9a0'], especiais: ['drone', 'escuro', 'varal'] },
  tempestade: { ceu: 'tempestade', clima: 'chuva', trilha: 'f4', relampago: true, paleta: ['#9a9aa8', '#7a7a88', '#b0aab8', '#6a6878', '#c8c0c8'], especiais: ['raio', 'telhas', 'vento', 'liso'] },
  aurora: { ceu: 'aurora', clima: 'amanhecer', trilha: 'f6', paleta: ['#f3d9a8', '#cfa6de', '#f0a9a0', '#eee7dc', '#a3bbdc'], especiais: ['subida', 'varal', 'elevador', 'telhas'] },
};

const L = (n, nome, bairro, diff, sections, seed) => {
  const b = BAIRROS[bairro];
  return {
    n, id: 'fase' + n, nome, estrelas: 1 + Math.round(diff * 4), ...b,
    obstaculos: makeSeq(seed, diff, sections, b.especiais), letras: [], sementes: 'auto', tempoAlvo: 0, seed, diff,
  };
};

export const DESAFIOS = [
  L(7, 'Escada pro Céu', 'aurora', 0.3, 6, 77),
  L(8, 'Zigue-Zague Jah', 'favela', 0.35, 6, 88),
  L(9, 'Plataformas Errantes', 'neon', 0.4, 6, 93),
  L(10, 'Raiz Profunda', 'barro', 0.45, 7, 104),
  L(11, 'Trovão Rasta', 'tempestade', 0.5, 7, 117),
  L(12, 'Lua Cheia', 'lua', 0.55, 7, 128),
  L(13, 'Elevação', 'torres', 0.6, 7, 139),
  L(14, 'Cidade Elétrica', 'neon', 0.65, 7, 142),
  L(15, 'Fio da Navalha', 'chuva', 0.7, 8, 151),
  L(16, 'Olho do Furacão', 'tempestade', 0.75, 8, 166),
  L(17, 'Madrugada Sem Fim', 'noite', 0.8, 8, 173),
  L(18, 'Sião Dourada', 'aurora', 0.86, 8, 181),
  L(19, 'Sobrecarga', 'torres', 0.93, 8, 199),
  L(20, 'Monte Zion', 'lua', 1.0, 9, 207),
];
