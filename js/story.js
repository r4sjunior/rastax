// Todos os textos da narrativa do RASTAX num lugar só — edite aqui sem mexer na lógica.
// Mundo: Babilônia é a cidade de baixo (Sistema, drones, muros); os telhados são da Tribo.
// As 12 letras do nome C-R-Y-P-T-O-R-A-S-T-A-S se espalharam pelos telhados.

export const WORD = 'CRYPTORASTAS';

export const STORY = {
  // intro do jogo (3 telas, só na primeira vez)
  intro: [
    'Babilônia tomou as ruas.',
    'E apagou o nosso nome.',
    'Os telhados ainda são nossos. Corre, rasta.',
  ],

  // abertura e linha de fim de cada fase da história (n = número da fase)
  fases: {
    1: { abertura: 'Os CryptoRastas estão chegando. Aprende o caminho.', fim: 'A Tribo chegou. As primeiras letras são nossas.' },
    2: { abertura: 'Bam bam! Roupa no varal também é chão.', fim: 'A favela dançou e abriu caminho pra Tribo.' },
    3: { abertura: 'Rumo à lua. Aqui em cima o pulo vai longe.', fim: 'Passou debaixo do olho de Babilônia, a caminho da lua.' },
    4: { abertura: 'O mundo é rasta. Nem a chuva de Babilônia segura.', fim: 'A chuva lavou o caminho.' },
    5: { abertura: 'Dread digital: agora é dentro da casa deles.', fim: 'O Sistema não segura a Tribo.' },
    6: { abertura: 'Vai sem medo. Último telhado antes do amanhecer.', fim: 'A cidade lembrou de nós. Amanheceu.' },
    bonus: { abertura: 'All time high: aqui o nome da Tribo brilha pra sempre.', fim: 'O nome da Tribo brilha no ponto mais alto.' },
  },

  // palavra completa (tela especial) e final da fase 6
  palavraCompleta: ['CRYPTORASTAS. O nome voltou.', 'O caminho para o Alto Dourado está aberto.'],
  finalFase6: 'A cidade lembrou de nós. Amanheceu.',

  // interface
  pular: 'toque ou aperte qualquer tecla',
  bonusTrancada: 'Complete CRYPTORASTAS',
  blockchainTrancada: 'Complete todas as fases com CRYPTORASTAS inteiro',
  blockchainLiberada: ['Todas as fases. Todas as letras.', 'O bloco gênese abriu: BLOCKCHAIN liberado.'],
  letraNova: 'Letra do nome recuperada!',
  letraFaltando: 'Termine a fase para a letra contar.',
  pego: 'Babilônia te viu! Volta pro sound system.',
  online: 'No online as letras ficam de fora.',
};
