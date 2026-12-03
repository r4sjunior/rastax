// Fase 4 — Mundo Rasta na Chuva (★★★): telhado liso, calhas, telhas que caem e relâmpagos que revelam o caminho.
import { STORY } from '../story.js';

export default {
  n: 4, id: 'fase4', nome: 'Mundo Rasta na Chuva', estrelas: 3,
  abertura: STORY.fases[4].abertura, fim: STORY.fases[4].fim,
  ceu: 'chuva', clima: 'chuva', trilha: 'f4', relampago: true,
  paleta: ['#5f7470', '#4a5e5c', '#708a86', '#3e504e', '#86a09a', '#56686a', '#647c80', '#9ab0aa'],
  telhado: '#5a6668',
  obstaculos: [
    'roof', 'liso', 'roof', 'CP',
    'calha', 'roof', 'telhas', 'roof', 'letra', 'CP',
    'turn', 'raio', 'roof', 'liso', 'CP',
    'telhas', 'roof', 'letra!', 'calha', 'roof', 'CP',
    'turn', 'raio', 'roof', 'telhas', 'roof', 'finish',
  ],
  letras: [6, 7], // R, A
  // efeitos da música (Anthony B · World A CryptoRasta, 163 bpm, desafiadora): rajadas de vento com a tempestade
  vento: 2, dica: 'Babilônia treme: chuva, raio e rajadas de vento',
  sementes: 'auto', tempoAlvo: 195, seed: 404, diff: 0.5,
};
