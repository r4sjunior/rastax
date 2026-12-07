// BLOCKCHAIN — o mapa secreto: só abre depois de completar CRYPTORASTAS (12 letras) em todas as fases.
// Blocos da corrente flutuando no escuro, ligados por elos dourados; os blocos "sendo minerados"
// (desafio 'piscante') aparecem e somem no ritmo.
export default {
  n: 24, id: 'blockchain', blockchain: true, nome: 'Bloco Gênese', estrelas: 5,
  abertura: 'Bloco gênese. 10.422 rastas gravados na corrente, um bloco depois do outro. One Love inna Decentralized Style.',
  fim: 'Bloco minerado. O nome da Tribo está na blockchain pra sempre.',
  ceu: 'blockchain', clima: 'digital', trilha: 'f5', flutuante: true, metal: true, gravidade: 0.94,
  paleta: ['#2c3a5e', '#3a2a5e', '#1f4a48', '#463c66', '#2a4a5e', '#4a3050'], telhado: '#34405e',
  murais: ['BLOCKCHAIN', 'GENESIS', 'ONE LOVE', 'HODL', '0XJAH'],
  obstaculos: [
    'roof', 'roof', 'postes', 'roof', 'letra', 'CP',
    'piscante', 'roof', 'laser', 'roof', 'cascata', 'letra', 'CP',
    'turn', 'trampolins', 'roof', 'piscante', 'roof', 'mover2', 'letra!', 'CP',
    'zig', 'roof', 'elevador', 'roof', 'piscante', 'letra', 'CP',
    'turn', 'anel', 'roof', 'postes', 'roof', 'laser', 'piscante', 'letra!', 'CP',
    'cascata', 'roof', 'drone', 'roof', 'trampolins', 'roof', 'CP',
    'turn', 'piscante', 'roof', 'leap', 'roof', 'finish',
  ],
  letras: [], sementes: 'auto', tempoAlvo: 0,
  pulso: 0.32, dica: 'Blocos minerados somem no ritmo', seed: 1024, diff: 0.78,
};
