// Fases 22–23 — feitas para o DESLIZE: vãos baixos ('baixo') e a sequência 'rasteira'
// (desliza, passa a mureta, desliza). Roteiro escrito à mão (não sorteado) para a curva ficar justa:
// a 22 apresenta o vão sozinho, depois combina com o que o jogador já sabe; a 23 junta tudo com
// vãos duplos (dificuldade ≥ 0,5), laser, drone e telhas. As fases 1–21 não mudam (nem o ranking delas).
export const EXTRAS = [
  {
    n: 22, id: 'fase22', nome: 'Rasteira', estrelas: 3,
    abertura: 'Babilônia baixou faixas listradas nos telhados para parar a Tribo. Rasta não para: passa por baixo.',
    ceu: 'crepusculo', clima: 'varal', trilha: 'f2',
    paleta: ['#f26d7d', '#ffd166', '#06d6a0', '#4cc9f0', '#f4a261', '#b388eb'], telhado: '#b89a8a',
    obstaculos: [
      'roof', 'roof', 'baixo', 'roof', 'CP',
      'mureta', 'roof', 'climb', 'roof', 'baixo', 'CP',
      'turn', 'roof', 'rasteira', 'roof', 'CP',
      'bounce', 'roof', 'baixo', 'gapLong', 'roof', 'CP',
      'toldo', 'roof', 'turn', 'rasteira', 'roof', 'finish',
    ],
    letras: [], sementes: 'auto', tempoAlvo: 0, seed: 222, diff: 0.45,
    pulso: 0.15, dica: 'Faixa listrada: deslize por baixo',
  },
  {
    n: 23, id: 'fase23', nome: 'Por Baixo da Babilônia', estrelas: 5,
    abertura: 'O último bloqueio: faixas em dobro, lasers e drones. Deslize na hora certa e a cidade é da Tribo.',
    ceu: 'neon', clima: 'digital', trilha: 'race',
    paleta: ['#cfa6de', '#f0a9a0', '#a3bbdc', '#f2c64c', '#86cdbd'], telhado: '#8a7a98',
    obstaculos: [
      'roof', 'roof', 'baixo', 'roof', 'laser', 'CP',
      'rasteira', 'roof', 'mover', 'roof', 'baixo', 'CP',
      'turn', 'telhas', 'roof', 'baixo', 'tower', 'CP',
      'drone', 'roof', 'rasteira', 'gapLong', 'CP',
      'mover2', 'roof', 'turn', 'baixo', 'roof', 'leap', 'roof', 'finish',
    ],
    letras: [], sementes: 'auto', tempoAlvo: 0, seed: 233, diff: 0.9,
    pulso: 0.25, dica: 'Faixas em dobro: um deslize na hora passa as duas',
  },
];
