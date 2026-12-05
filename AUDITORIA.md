# RASTAX — Auditoria técnica (04/12/2026)

Medições feitas no próprio jogo (Playwright + Chromium com GPU, servidor local e produção).

## Arquitetura
- HTML + JS puro, three@0.170.0 por importmap, sem build. ~6.500 linhas.
- `js/main.js` (orquestra telas, câmera, HUD, online), `js/player.js` (física AABB própria, escalada, animação),
  `js/level.js` (fase procedural por seed + temas), `js/quality.js` (perfis e Auto), `js/online.js` (WebRTC em malha + relay),
  `api/online.js` e `api/ranking.js` (Vercel Functions + Upstash Redis + Clerk).

## Números medidos
| | Fase 1 | Fase 6 | Fase 12 | Fase 20 |
|---|---|---|---|---|
| Colisores (AABB) | 101 | 89 | 250 | 311 |
| Física por quadro | 0,04 ms | 0,03 ms | 0,06 ms | 0,05 ms |
| Quadro p50 / p95 (PC, ALTO) | 21 / 27 ms | 18 / 20 ms | 17 / 19 ms | 19 / 21 ms |

- ~175 draw calls e ~88 mil triângulos por quadro (com sombra e bloom).
- 80 trocas de fase seguidas: heap estável em ~63 MB, geometrias/texturas/shaders sem crescer → **sem vazamento**.
- Produção (`rastax.vercel.app`): nenhum recurso com erro. Localmente só `/api/*` dá 404 (normal sem `vercel dev`).

## Problemas encontrados

### Críticos (corrigidos)
1. **Visual “estranho” no celular** (regressão de `ea5dcd4`): o perfil LEVE desliga o pós-processamento e o shader do céu
   não convertia a cor → céu vermelho saturado, neons e moedas sem brilho. Corrigido em `d89ec86`.
2. **Tela de chegada cortada no celular deitado**: em 844×390 os botões JOGAR DE NOVO / PRÓXIMA FASE ficavam fora da tela
   e o nome da música cobria o que sobrava. Agora os painéis são compactos em tela baixa e roláveis.
3. **iPhone deitado**: joystick, botões e HUD não respeitavam a área do notch (`safe-area-inset-left/right`).

### Multiplayer
4. Posições dos adversários eram carimbadas na hora em que **chegavam**: oscilação da rede virava tranco. Pelo relay a
   mesma amostra chegava repetida. Agora cada amostra leva a hora do servidor em que foi **enviada** (`at`), repetidas são
   descartadas e um pacote atrasado é coberto por até 150 ms de extrapolação.
5. Se a conexão direta cai no meio da corrida, o jogo passa para o relay (ok), mas **não tenta reabrir a P2P** — próximo passo.
6. O aviso de chegada pelo data channel é não confiável (`maxRetransmits: 0`); o servidor também registra, então não se perde
   o resultado, só o aviso instantâneo.

### Jogabilidade
7. Faltava mecânica de recuperação no ar. **Novo: salto na parede** — no ar, encostado numa parede alta, PULO dá impulso
   para longe dela (uma vez por parede até pisar no chão). Dica aparece na primeira vez.
8. Já existiam e estão bons: coyote time, buffer de pulo, pulo variável, subida de degrau, mantle/escalada, plataformas móveis,
   pads, vento, telha escorregadia.
9. Próximo passo: **slide** (os 8 modelos já têm o clipe `slide`), precisa de botão no celular e regra de colisão baixa.

### Experiência / interface
10. Bios dos personagens eram texto provisório (“Bio de uma linha do personagem N.”) visível na seleção → escondidas até os
    textos reais serem definidos em `js/characters.js`.
11. Vibração (Android) adicionada: salto na parede, aterrissagem forte, letra, checkpoint, perigo e chegada. Desliga junto
    com o som. O Safari do iPhone não tem a API.

### Desempenho
12. Física e memória estão folgadas. O custo está na GPU (sombra + bloom). O Auto do celular começa no MÉDIO e desce para o
    LEVE sozinho se pesar; o LEVE agora tem as cores certas.

## Próximas melhorias (prioridade)
1. Reabrir a conexão P2P quando cair no meio da corrida.
2. Slide (botão no celular, tecla C / Ctrl, botão B do controle).
3. Bios reais dos 8 rastas (texto do dono do projeto).
4. Teste real em iPhone (Safari) e Android de entrada: toque, notch, aquecimento.
