# RASTAX — Parkour nos Telhados

Jogo de parkour 3D no navegador (Three.js), com um rasta voxel correndo, pulando e escalando pelos telhados de uma cidade ao pôr do sol.

- **Jogar local:** `JOGAR.bat` (ou `node tools/serve.mjs 5173`) e abra http://localhost:5173
- **Controles:** WASD mover · Mouse câmera · Espaço pular · Shift correr · R checkpoint · M som · Esc pausa. Controle PS/Xbox e toque no celular também funcionam.
- **Personagem:** `ME003/` — skin rasta (Tripo) com as animações do avatar VoxEdit `ME002/` retargetadas (ver `ME003/LEIA-ME.md`). Visualizador em `/ME003/viewer.html`.
- **Retratos da seleção:** imagens estáticas em `assets/retratos/<id>.webp` — o jogo só baixa o modelo 3D do rasta escolhido. Mudou um personagem? Abra `http://localhost:5173/?retratos`: o jogo renderiza os 8 retratos e baixa os arquivos `.webp` para você copiar para `assets/retratos/`.

- **Fases:** 20 fases (`js/levels.js`) com 5 climas (pôr do sol, noite, amanhecer, tempestade, neon) e dificuldade crescente — vãos maiores, pilares menores, vigas finas, plataformas mais rápidas e trechos novos (torre, escadaria, zigue-zague, salto até a borda, plataforma dupla). ↑/↓ escolhem a fase na tela inicial; `?fase=N` abre direto.
- **Música:** tudo gerado em tempo real (`js/audio.js`): reggae no menu e tema drum & bass a 174 BPM na corrida, com o baixo abrindo conforme a velocidade.

Sem build: HTML + JS puro, three@0.170.0 via CDN.

## Modo online (até 5 jogadores)

- Botão **🌐 ONLINE**: criar sala (código de 4 letras, ou link `?sala=CODIGO`) ou entrar com o código. O dono da sala escolhe a fase e inicia; todos largam juntos depois de uma contagem regressiva.
- `api/online.js` (Vercel Function + Upstash Redis): sala, presença, sinalização WebRTC e chegadas. As posições em tempo real vão direto entre os navegadores (WebRTC data channel); se a conexão direta falhar, passam pelo servidor num ritmo menor.
- O tempo da corrida online vem do relógio do servidor; tempos online também entram no TOP 10 da fase.

## Ranking TOP 10 (online)

- Login com **Clerk** (botão ENTRAR na tela inicial). Ao terminar a fase, o tempo vai para `POST /api/ranking?fase=N`; sem login, o tempo fica guardado e é enviado assim que o jogador entra. Cada fase tem o seu TOP 10 (a fase 1 mantém o ranking antigo).
- Backend: `api/ranking.js` (Vercel Function) — valida o token do Clerk, guarda o melhor tempo de cada jogador num ZSET do **Upstash Redis**. Cidades avulsas (`?seed=N`) ficam fora do ranking.
- Variáveis: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (ou `CLERK_PUBLISHABLE_KEY`), `KV_REST_API_URL`, `KV_REST_API_TOKEN` — criadas automaticamente pelas integrações do Vercel Marketplace.
- Local com API: `vercel env pull` e `vercel dev`. O `tools/serve.mjs` serve só o estático (ranking aparece como offline).

## Versão Roblox

Port completo para o Roblox Studio em [`roblox/`](roblox/README.md): as mesmas 20 fases, parkour com escalada, sementes, checkpoints, ranking TOP 10 (DataStore) e salas online de até 5 jogadores.
