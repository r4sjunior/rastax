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
export { THEMES, mixTheme } from './levels/themes.js';
import { MUSICAS } from './levels/musicas.js';
export { MENU_MUSICA } from './levels/musicas.js';

// formato usado pelo jogo (main.js) a partir da configuração de cada fase
const norm = (c) => ({
  ...c,
  name: c.nome,
  theme: c.ceu,
  seq: c.obstaculos,
  story: c.n <= 6,
  // toda fase tem o nome inteiro CRYPTORASTAS (12 letras) para pegar
  letras: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  // ranking: chaves por fase. 201–221 = ranking zerado com as letras e desafios novos; 222–223 = fases de deslize
  // (os tempos de 101–121 e 1–20 continuam guardados nas chaves de antes)
  rankId: c.bonus ? 221 : 200 + c.n,
  label: c.bonus ? 'BÔNUS' : `FASE ${String(c.n).padStart(2, '0')}`,
  // música da fase (Audius) e palavras dos murais
  musica: MUSICAS[c.bonus ? 'bonus' : c.n] || null,
});

// as fases 22–23 (deslize) entram antes do bônus, que continua sendo a última da lista
export const LEVELS = [fase1, fase2, fase3, fase4, fase5, fase6, ...DESAFIOS, ...EXTRAS, bonus].map(norm);
export const BONUS_INDEX = LEVELS.length - 1;

// estrelas de dificuldade (1–5) para a interface
export const stars = (lv) => Math.max(1, Math.min(5, lv.estrelas || 1 + Math.round(lv.diff * 4)));
