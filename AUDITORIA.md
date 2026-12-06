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

## Segunda rodada (05/12/2026)

### Bug corrigido
13. **Fases 7–20 abriam com a tela "undefined"** na primeira vez (o desafio não tem texto de abertura e o jogo mostrava
    a palavra `undefined`). Reproduzido na versão publicada; agora a fase sem abertura começa direto.

### Desempenho (medido: PC, Chromium com GPU, perfil ALTO, 1280×720, sem limite de 60 FPS)
14. Brilhos das letras: 6 sprites por letra viraram 1 objeto de pontos (mesmo tamanho na tela). Hélices dos drones:
    4 malhas viraram 1 (disco liso girando no próprio eixo não muda nada na tela).
| | Fase 1 | Fase 6 | Fase 12 | Fase 20 | Bônus |
|---|---|---|---|---|---|
| Draw calls antes → depois | 175 → 117 | 224 → 159 | 233 → 174 | 343 → 250 | 173 → 116 |
    - Tempo de quadro na mesma hora, antes/depois alternados (2 rodadas): fase 1 igual (~5 ms, dentro da variação);
      fase 20 ~6,3 → ~5,8 ms (~+10% FPS). No PC a GPU é o limite (preenchimento), então o ganho aparece mais no celular,
      onde cada draw call custa CPU — isso é estimativa, não medido em aparelho.
    - Carregamento até a corrida: ~2,3 s nos dois (sem mudança). 48 trocas de fase seguidas: geometrias (79),
      texturas (38) e shaders (30) constantes → sem vazamento.

### Fases novas (22 e 23) — feitas para o deslize
15. Obstáculo novo **vão baixo**: faixa listrada com 1,15 m de vão — em pé bate, deslizando passa; pular não passa
    (a borda fica a 4,2 m: com 3,4 m o rasta agarrava a borda no pulo e passava por cima — achado no teste). Linha neon
    no chão marca onde deslizar e uma semente embaixo premia quem passa rente. Combinação **rasteira**: desliza, passa a
    mureta, desliza de novo. Na dificuldade alta o vão vem em dobro (um deslize na hora passa os dois).
16. Fase 22 "Rasteira" (★★★) apresenta o vão sozinho e depois combina com escalada, trampolim e toldo; fase 23
    "Por Baixo da Babilônia" (★★★★★) junta vãos duplos, laser, drone, telhas e plataformas móveis. Roteiro escrito à mão.
    As fases 1–21 não mudaram (nem o ranking delas): ids novos 222–223 no ranking e no online. Música: sorteada da
    playlist da Tribo (dá para fixar uma faixa em `js/levels/musicas.js`).

### Menus e navegação
17. **Configurações** (salvas no navegador): volume geral, música e efeitos; qualidade (Auto/Baixo/Leve/Médio/Alto/Ultra);
    tela cheia (no celular tenta travar deitado); tremor e luz na batida; mostrar FPS; sensibilidade e inversão da câmera;
    no celular, tamanho dos botões de toque (80–140%) e vibração. Botão PADRÃO.
18. **Pausa** completa: CONTINUAR, REINICIAR FASE, CONFIGURAÇÕES, MENU PRINCIPAL (encerra a corrida e limpa HUD, linhas de
    velocidade e avisos) e SAIR (confirma; no navegador mostra a despedida em vez de fechar a aba à força). No online,
    "VOLTAR À SALA" e sem reiniciar.
19. Tela inicial: **CONTINUAR ▶ FASE N** (primeira fase sem recorde) e **CRÉDITOS** (músicas tiradas das próprias fases).
20. Navegação sem mouse: setas/direcional mudam o foco, ←/→ ajustam os controles deslizantes, A confirma, B/ESC volta.
    Som ao passar o mouse e ao fechar. Painéis escondidos saem do Tab.
21. **Game over**: não existe derrota no RASTAX (cair volta ao checkpoint e conta queda). Uma tela de derrota pediria vidas
    ou tempo-limite, o que mudaria a identidade do jogo — fica de fora de propósito.

### Testes feitos nesta rodada
- Menus (28 verificações, todas OK): abrir/fechar com clique e ESC, volumes salvos e aplicados, qualidade, teclado nos
  controles, pausa congela o rasta, reiniciar volta ao início, menu principal encerra a corrida e nada segue rodando,
  sair/cancelar/despedida/voltar, ESC na configuração pausada volta à pausa, continuar abre a fase certa.
- Vão baixo: deslizando passa, em pé e pulando bloqueia, um deslize passa o vão duplo.
- Celular deitado 844×390 (simulado): opções do celular aparecem, botões a 140% sem sobreposição, pausa cabe na tela.
- Não testado aqui: corrida online com as mudanças (precisa do servidor publicado) e aparelho real (iPhone/Android).

## Próximas melhorias (prioridade)
1. Testar online (sala com 2 pessoas) depois de publicar: pausa "VOLTAR À SALA" e fases 22–23 escolhidas pelo dono.
2. Bios reais dos 8 rastas (texto do dono do projeto).
3. Teste real em iPhone (Safari) e Android de entrada: toque, notch, aquecimento.
