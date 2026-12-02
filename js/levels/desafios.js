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

// o bairro dá a base; `visual` traz o clima da música (céu, partículas, cores) e os desafios
// temáticos dela (especiais = obstáculos que mais aparecem, gravidade, relâmpago, ilhas flutuantes).
const L = (n, nome, bairro, diff, sections, seed, visual = {}) => {
  const b = BAIRROS[bairro];
  return {
    n, id: 'fase' + n, nome, estrelas: 1 + Math.round(diff * 4), ...b, ...visual,
    obstaculos: makeSeq(seed, diff, sections, visual.especiais || b.especiais), letras: [], sementes: 'auto', tempoAlvo: 0, seed, diff,
  };
};

// fase → música (js/levels/musicas.js): nome e clima inspirados na faixa
export const DESAFIOS = [
  L(7, 'Sonho Cripto', 'aurora', 0.3, 6, 77, { ceu: 'sonho', clima: 'sonho', paleta: ['#d8b8f0', '#f0c0d8', '#b8c8f8', '#f8d8c0', '#c8a8e0', '#e0d0f8'], telhado: '#c8b8d0', especiais: ['anel', 'bounce', 'giro', 'elevador'], flutuante: true, gravidade: 0.85, dica: 'Sonho: ilhas no céu e pulo leve' }),
  L(8, 'Jah Quer Saber', 'favela', 0.35, 6, 88, { ceu: 'jah', clima: 'poeira', paleta: ['#e8c060', '#5aa050', '#d8604a', '#f0d890', '#4a8a5a', '#c89850'], telhado: '#b8a070', especiais: ['varal', 'toldo', 'tanks', 'stairs'] }),
  L(9, 'Dub Estranho', 'neon', 0.4, 6, 93, { ceu: 'estranho', clima: 'estranho', paleta: ['#6a5a8a', '#4a7a4a', '#8a6aa8', '#3a5a3a', '#a0c070', '#5a4a70'], telhado: '#5a6058', especiais: ['escuro', 'giro', 'drone', 'laser'], dica: 'Luzes piscando: pule no tempo certo' }),
  L(10, 'Raiz Profunda', 'barro', 0.45, 7, 104, { ceu: 'raiz', clima: 'poeira', paleta: ['#8a6a48', '#6a7a48', '#a8805a', '#5a4a30', '#9aa070', '#7a5a3a'], telhado: '#7a6a50', especiais: ['climb', 'subida', 'tanks', 'mureta'] }),
  L(11, 'Rocha do Trovão', 'tempestade', 0.5, 7, 117, { ceu: 'rock', clima: 'chuva', paleta: ['#a87058', '#8a6a60', '#c8906a', '#6a5048', '#b8a090', '#905040'], telhado: '#7a6a64', especiais: ['raio', 'telhas', 'vento', 'liso'], relampago: true, dica: 'O relâmpago revela o caminho' }),
  L(12, 'Cidade Submersa', 'lua', 0.55, 7, 128, { ceu: 'fundo', clima: 'bolhas', paleta: ['#2a8a90', '#3aa0a0', '#1a6a78', '#50b8b0', '#2a7090', '#60c8c0'], telhado: '#3a7a80', especiais: ['anel', 'bounce', 'mover', 'giro'], gravidade: 0.7, dica: 'Debaixo d’água: o pulo fica leve' }),
  L(13, 'Reis Digitais', 'torres', 0.6, 7, 139, { ceu: 'reis', clima: 'reis', paleta: ['#6a3a90', '#e0b040', '#8a50b0', '#c09030', '#4a2a6a', '#f0d070'], telhado: '#7a6090', especiais: ['elevador', 'laser', 'outdoor', 'anel'] }),
  L(14, 'CryptoRasta Town', 'neon', 0.65, 7, 142, { ceu: 'fogo', clima: 'brasa', paleta: ['#c83a20', '#e86a30', '#a02818', '#f0a040', '#7a2014', '#e05028'], telhado: '#6a3a30', especiais: ['telhas', 'laser', 'vento', 'outdoor'], dica: 'Telhas em brasa desabam: não pare' }),
  L(15, 'Chuva Mansa', 'chuva', 0.7, 8, 151, { ceu: 'chuvarosa', clima: 'chuva', paleta: ['#c8a0b8', '#90a0c0', '#e0b0c0', '#7a8aa8', '#d8c0d0', '#a890b0'], telhado: '#8a8098', especiais: ['liso', 'calha', 'varal', 'toldo'], relampago: false, dica: 'Telhado molhado escorrega' }),
  L(16, 'Respeita-te', 'tempestade', 0.75, 8, 166, { ceu: 'respeito', clima: 'chuva', paleta: ['#6a5a8a', '#8a6a9a', '#4a3a6a', '#a08ab8', '#5a4a78', '#c0a8d0'], telhado: '#6a6078', especiais: ['vento', 'raio', 'telhas', 'liso'], relampago: true, dica: 'Vento do furacão empurra' }),
  L(17, 'Madrugada Tranquila', 'noite', 0.8, 8, 173, { ceu: 'chill', clima: 'estrelas', paleta: ['#3a6a7a', '#5a8a90', '#2a4a5a', '#e0b070', '#4a7a8a', '#80a8a8'], telhado: '#4a5a64', especiais: ['escuro', 'drone', 'varal', 'toldo'], dica: 'Madrugada: as luzes apagam' }),
  L(18, 'Femina Ganja', 'aurora', 0.86, 8, 181, { ceu: 'femina', clima: 'ganja', paleta: ['#f0a0c0', '#70c070', '#f8c8d8', '#50a050', '#e080a8', '#a8e0a0'], telhado: '#c8a8b0', especiais: ['subida', 'varal', 'toldo', 'anel'] }),
  L(19, 'Slim Ting', 'torres', 0.93, 8, 199, { ceu: 'slim', clima: 'digital', paleta: ['#d0dce8', '#a8c0d8', '#e8f0f8', '#90a8c0', '#c0d8e8', '#b8c8d8'], telhado: '#a8b4c0', especiais: ['beam', 'pillars', 'laser', 'elevador'], dica: 'Vigas finas: equilíbrio' }),
  L(20, 'Sorry Man', 'lua', 1.0, 9, 207, { ceu: 'sorry', clima: 'estrelas', paleta: ['#7a6aa8', '#9a88c8', '#5a4a88', '#b8a8e0', '#6a5a98', '#c8b8f0'], telhado: '#6a6488', especiais: ['subida', 'giro', 'drone', 'anel'], gravidade: 0.85, dica: 'Gravidade da lua: pulo longo' }),
];
