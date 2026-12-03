// Fase 1 — Lá Vem a Tribo (tutorial, ★): ensina pulo, corrida, escalada e checkpoint.
import { STORY } from '../story.js';

export default {
  n: 1, id: 'fase1', nome: 'Lá Vem a Tribo', estrelas: 1,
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
  // efeitos da música (Macka B · dem ah come, 156 bpm): luz pulsando na batida, fase de aprender
  pulso: 0.2, dica: 'A Tribo está chegando: aprenda o caminho',
  sementes: 'auto', tempoAlvo: 150, seed: 7, diff: 0,
};
