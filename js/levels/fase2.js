// Fase 2 — Varais do Crepúsculo (★★): favela vertical, varais pendulares, toldos-trampolim e vigas.
import { STORY } from '../story.js';

export default {
  n: 2, id: 'fase2', nome: 'Varais do Crepúsculo', estrelas: 2,
  abertura: STORY.fases[2].abertura, fim: STORY.fases[2].fim,
  ceu: 'crepusculo', clima: 'varal', trilha: 'f2',
  paleta: ['#f26d7d', '#ffd166', '#06d6a0', '#4cc9f0', '#f4a261', '#b388eb', '#ef476f', '#8ecae6'], // casas coloridas
  telhado: '#b8a8a8',
  obstaculos: [
    'roof', 'varal', 'roof', 'CP',
    'toldo', 'roof', 'beam', 'roof', 'letra', 'CP',
    'turn', 'stairs', 'roof', 'varal', 'roof', 'CP',
    'toldo', 'roof', 'letra!', 'zig', 'roof', 'CP',
    'turn', 'beam', 'roof', 'varal', 'roof', 'finish',
  ],
  letras: [2, 3], // Y, P
  sementes: 'auto', tempoAlvo: 175, seed: 202, diff: 0.2,
};
