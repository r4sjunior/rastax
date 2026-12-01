// Fase 1 — Telhados ao Pôr do Sol (tutorial, ★): ensina pulo, corrida, escalada e checkpoint.
import { STORY } from '../story.js';

export default {
  n: 1, id: 'fase1', nome: 'Telhados ao Pôr do Sol', estrelas: 1,
  abertura: STORY.fases[1].abertura, fim: STORY.fases[1].fim,
  ceu: 'pordosol', clima: 'poeira', trilha: 'f1',
  paleta: ['#e8b48a', '#d9825a', '#c96a4a', '#f0c890', '#b85a48', '#e8a070', '#f3d9a8', '#cf7a5a'], // barro e lajes
  telhado: '#c99478',
  // lista de obstáculos (componentes de js/level.js); checkpoint = CP; letra = moderada, letra! = difícil
  obstaculos: [
    'roof', 'mureta', 'roof', 'tanks', 'CP',
    'roof', 'climb', 'roof', 'letra', 'pillars', 'CP',
    'roof', 'turn', 'beam', 'roof', 'climb', 'CP',
    'bounce', 'roof', 'letra!', 'gapLong', 'roof', 'CP',
    'mureta', 'turn', 'roof', 'leap', 'roof', 'finish',
  ],
  letras: [0, 1], // C, R
  sementes: 'auto', tempoAlvo: 150, seed: 7, diff: 0,
};
