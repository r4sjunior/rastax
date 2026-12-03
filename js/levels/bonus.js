// Fase Bônus — Alto Dourado: só com as 12 letras. Ilhas flutuantes, gravidade leve, anéis de impulso e sementes douradas.
import { STORY } from '../story.js';

export default {
  n: 21, id: 'bonus', bonus: true, nome: 'All Time High', estrelas: 3,
  abertura: STORY.fases.bonus.abertura, fim: STORY.fases.bonus.fim,
  ceu: 'dourado', clima: 'ouro', trilha: 'bonus', flutuante: true, gravidade: 0.72, dourado: true,
  paleta: ['#fff1c8', '#ffe2a0', '#f6d48a', '#fff8e4', '#f0c878', '#ffe9b8', '#f8dca0', '#fff4d6'],
  telhado: '#f0dcb0',
  obstaculos: [
    'roof', 'anel', 'roof', 'anel', 'roof', 'CP',
    'bounce', 'roof', 'anel', 'pillars', 'CP',
    'turn', 'anel', 'roof', 'giro', 'roof', 'CP',
    'anel', 'roof', 'anel', 'roof', 'finish',
  ],
  letras: [],
  // efeitos da música (Tuff Like Iron · All Time High, 144 bpm): tudo dourado pulsando no topo
  pulso: 0.3, dica: 'All time high: ilhas no céu, gravidade leve',
  sementes: 'auto', tempoAlvo: 150, seed: 777, diff: 0.3,
};
