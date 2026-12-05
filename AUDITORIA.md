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
5. **Conexão direta que cai no meio da corrida agora reabre sozinha**: o relay assume na hora (antes esperava o poll lento
   agendado, até 2,5 s sem posição) e quem fez a oferta tenta de novo em 0,8 / 2,5 / 5 / 10 s. Medido: P2P de volta em ~1,5–1,9 s.
5b. Atraso de exibição **adaptativo** (idade + intervalo das amostras): P2P ~150 ms, relay ~1 s. Antes o relay usava 600 ms
   fixos para amostras que chegavam com ~620 ms → remoto parado e aos saltos. Relay também passou a ~3 posições/s (era ~2).
   Quando falta dado (largada, troca P2P ↔ relay) o remoto segue do ponto mostrado na velocidade real, sem pular; renascer
   (teleporte) aparece direto no lugar novo em vez de "voar" até lá. Medido no site: 0 trancos pelo relay, 0 na P2P.
6. O aviso de chegada pelo data channel é não confiável (`maxRetransmits: 0`); o servidor também registra, então não se perde
   o resultado, só o aviso instantâneo.

### Jogabilidade
7. Faltava mecânica de recuperação no ar. **Novo: salto na parede** — no ar, encostado numa parede alta, PULO dá impulso
   para longe dela (uma vez por parede até pisar no chão). Dica aparece na primeira vez.
8. Já existiam e estão bons: coyote time, buffer de pulo, pulo variável, subida de degrau, mantle/escalada, plataformas móveis,
   pads, vento, telha escorregadia.
9. **Novo: deslizar** — C no teclado, B/bolinha no controle, botão DESLIZA no celular. Só no chão e embalado (>3,5 m/s):
   +15% de velocidade (teto 8% acima do sprint), corpo cai para 0,95 m por 0,75 s, perde velocidade aos poucos e corrige pouco
   a direção. Pular sai do deslize; embaixo de algo baixo ele segue se arrastando até caber em pé. Intervalo de 0,35 s entre
   deslizes (emendar não fica mais rápido que o sprint). Aparece para os outros no online. Ctrl foi evitado de propósito
   (Ctrl+W com o W segurado fecharia a aba). As fases atuais não têm obstáculo baixo — dá para criar um (ver próximos passos).

### Experiência / interface
10. Bios dos personagens eram texto provisório (“Bio de uma linha do personagem N.”) visível na seleção → escondidas até os
    textos reais serem definidos em `js/characters.js`.
11. Vibração (Android) adicionada: salto na parede, aterrissagem forte, letra, checkpoint, perigo e chegada. Desliga junto
    com o som. O Safari do iPhone não tem a API.

### Desempenho
12. Física e memória estão folgadas. O custo está na GPU (sombra + bloom). O Auto do celular começa no MÉDIO e desce para o
    LEVE sozinho se pesar; o LEVE agora tem as cores certas.

## Próximas melhorias (prioridade)
1. Obstáculo baixo (passar deslizando) nas fases — só em fases novas ou com RNG separado, para não mudar o traçado
   (e o ranking) das fases que já existem.
2. Bios reais dos 8 rastas (texto do dono do projeto).
3. Teste real em iPhone (Safari) e Android de entrada: toque, notch, aquecimento.
