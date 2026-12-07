// Índice das fases do RASTAX: 6 da história (letras CRYPTORASTAS), 14 desafios, 2 de deslize (22–23)
// e o bônus Alto Dourado (n = 21, sempre por último).
// Cada fase é um arquivo de configuração em js/levels/ — o motor (js/level.js) só lê essas configurações.
import fase1 from './levels/fase1.js';
import fase2 from './levels/fase2.js';
import fase3 from './levels/fase3.js';
import fase4 from './levels/fase4.js';
import fase5 from './levels/fase5.js';
import fase6 from './levels/fase6.js';
import bonus from './levels/bonus.js';
import { DESAFIOS } from './levels/desafios.js';
import { EXTRAS } from './levels/extras.js';
import blockchain from './levels/blockchain.js';
import { mulberry32 } from './level.js';
export { THEMES, mixTheme } from './levels/themes.js';
import { MUSICAS, MENU_MUSICA } from './levels/musicas.js';
export { MENU_MUSICA } from './levels/musicas.js';

// formato usado pelo jogo (main.js) a partir da configuração de cada fase
const norm = (c) => ({
  ...c,
  name: c.nome,
  theme: c.ceu,
  seq: c.obstaculos,
  story: c.n <= 6 && !c.blockchain,
  // toda fase tem o nome inteiro CRYPTORASTAS (12 letras) para pegar
  letras: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  // ranking: chaves por fase. 201–221 = ranking zerado com as letras e desafios novos; 222–223 = fases de deslize
  // (os tempos de 101–121 e 1–20 continuam guardados nas chaves de antes)
  rankId: c.blockchain ? 224 : c.bonus ? 221 : 200 + c.n,
  label: c.blockchain ? 'BLOCKCHAIN' : c.bonus ? 'BÔNUS' : `FASE ${String(c.n).padStart(2, '0')}`,
  // conta para liberar o BLOCKCHAIN (todas as fases, menos bônus e o próprio)
  principal: !c.bonus && !c.blockchain,
  // música da fase (Audius) e palavras dos murais
  musica: c.blockchain ? { ...MENU_MUSICA, murais: c.murais } : MUSICAS[c.bonus ? 'bonus' : c.n] || null,
});

// as fases 22–23 (deslize) entram antes do bônus, que continua sendo a última da lista
// novos desafios de pulo (sorteados nas fases e espalhados nas fases escritas à mão)
const NOVOS = ['cascata', 'piscante', 'trampolins', 'postes'];
// Fases escritas à mão (1–6, 22, 23 e bônus): ganham um trecho a mais antes da chegada,
// com os novos desafios de pulo e os obstáculos da própria fase.
function aumenta(d, blocos) {
  const seq = [...d.obstaculos];
  const fim = seq.lastIndexOf('finish');
  if (fim < 1) return d;
  const rnd = mulberry32(d.seed * 31 + 5);
  const proprios = [];
  for (const c of d.obstaculos) if (!['roof', 'CP', 'turn', 'finish'].includes(c) && !c.startsWith('letra') && !proprios.includes(c)) proprios.push(c);
  const extra = ['CP'];
  const k0 = Math.floor(rnd() * NOVOS.length);
  for (let i = 0; i < blocos; i++) {
    let novo = NOVOS[(k0 + i) % NOVOS.length];
    if (novo === 'piscante' && d.diff < 0.2) novo = 'postes'; // na primeira fase, sem blocos que somem
    extra.push(novo, 'roof');
    if (proprios.length) extra.push(proprios[Math.floor(rnd() * proprios.length) % proprios.length], 'roof');
    if (i === 0) extra.push('turn');
    extra.push(i % 2 === 1 || i === blocos - 1 ? 'CP' : 'roof');
    if (extra[extra.length - 1] === 'CP') extra.push('roof');
  }
  seq.splice(fim, 0, ...extra);
  return { ...d, obstaculos: seq, tempoAlvo: d.tempoAlvo > 0 ? Math.round(d.tempoAlvo * (1 + 0.14 * blocos)) : d.tempoAlvo };
}

const maiores = (d) => (d.n <= 6 || (d.n >= 21 && !d.blockchain) ? aumenta(d, d.bonus ? 2 : 3) : d);
// o bônus e o mapa secreto BLOCKCHAIN ficam no fim da lista
export const LEVELS = [fase1, fase2, fase3, fase4, fase5, fase6, ...DESAFIOS, ...EXTRAS, bonus, blockchain].map(maiores).map(norm);
export const BONUS_INDEX = LEVELS.findIndex((l) => l.bonus);
export const BLOCKCHAIN_INDEX = LEVELS.findIndex((l) => l.blockchain);

// estrelas de dificuldade (1–5) para a interface
export const stars = (lv) => Math.max(1, Math.min(5, lv.estrelas || 1 + Math.round(lv.diff * 4)));
