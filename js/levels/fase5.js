// Fase 5 — Torres do Sistema (★★★★): lasers temporizados, elevadores de vidro, ventiladores e outdoors giratórios.
import { STORY } from '../story.js';

export default {
  n: 5, id: 'fase5', nome: 'Torres do Sistema', estrelas: 4,
  abertura: STORY.fases[5].abertura, fim: STORY.fases[5].fim,
  ceu: 'torres', clima: 'digital', trilha: 'f5', metal: true,
  paleta: ['#9fb8cc', '#7c96ac', '#b8ccd8', '#6a8298', '#cfdbe4', '#8aa4b8', '#5c7488', '#a8bccb'], // vidro espelhado
  telhado: '#8a98a4',
  obstaculos: [
    'roof', 'laser', 'roof', 'CP',
    'elevador', 'roof', 'vento', 'letra', 'CP',
    'turn', 'outdoor', 'roof', 'laser', 'CP',
    'elevador', 'vento', 'letra!', 'roof', 'outdoor', 'CP',
    'turn', 'laser', 'roof', 'finish',
  ],
  letras: [8, 9], // S, T
  sementes: 'auto', tempoAlvo: 205, seed: 505, diff: 0.65,
};
