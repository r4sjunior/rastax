// Fase 6 — Alto de Sião (★★★★★): junta tudo numa subida final; o céu vai da madrugada ao amanhecer.
import { STORY } from '../story.js';

export default {
  n: 6, id: 'fase6', nome: 'Alto de Sião', estrelas: 5,
  abertura: STORY.fases[6].abertura, fim: STORY.fases[6].fim,
  ceu: 'madrugada', ceuFinal: 'siao', clima: 'amanhecer', trilha: 'f6', subida: true,
  paleta: ['#c8a0b8', '#a88aa8', '#e0b8a0', '#9a7c98', '#f0d0b0', '#b894a8', '#d8b0b0', '#8a7090'],
  telhado: '#b0a0a8',
  obstaculos: [
    'roof', 'varal', 'roof', 'drone', 'CP',
    'telhas', 'roof', 'laser', 'letra', 'CP',
    'turn', 'vento', 'subida', 'CP',
    'outdoor', 'roof', 'letra!', 'elevador', 'roof', 'CP',
    'turn', 'subida', 'roof', 'finish',
  ],
  letras: [10, 11], // A, S
  sementes: 'auto', tempoAlvo: 240, seed: 606, diff: 0.82,
};
