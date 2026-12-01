// Fase 3 — Antenas da Lua (★★★): drones com cone de luz, torres de antena, plataformas girando e trechos escuros.
import { STORY } from '../story.js';

export default {
  n: 3, id: 'fase3', nome: 'Antenas da Lua', estrelas: 3,
  abertura: STORY.fases[3].abertura, fim: STORY.fases[3].fim,
  ceu: 'lua', clima: 'estrelas', trilha: 'f3',
  paleta: ['#5a6e9a', '#3e4f78', '#7a8cb8', '#4a5a80', '#8a96c0', '#33406a', '#6878a8', '#9aa6cc'],
  telhado: '#7a84a0',
  obstaculos: [
    'roof', 'drone', 'roof', 'CP',
    'antena', 'giro', 'roof', 'letra', 'CP',
    'turn', 'escuro', 'roof', 'drone', 'roof', 'CP',
    'giro', 'roof', 'letra!', 'antena', 'CP',
    'turn', 'escuro', 'drone', 'roof', 'finish',
  ],
  letras: [4, 5], // T, O
  sementes: 'auto', tempoAlvo: 195, seed: 303, diff: 0.4,
};
