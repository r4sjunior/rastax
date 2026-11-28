# RASTAX — Parkour nos Telhados

Jogo de parkour 3D no navegador (Three.js), com um rasta voxel correndo, pulando e escalando pelos telhados de uma cidade ao pôr do sol.

- **Jogar local:** `JOGAR.bat` (ou `node tools/serve.mjs 5173`) e abra http://localhost:5173
- **Controles:** WASD mover · Mouse câmera · Espaço pular · Shift correr · R checkpoint · M som · Esc pausa. Controle PS/Xbox e toque no celular também funcionam.
- **Personagem:** `ME003/` — skin rasta (Tripo) com as animações do avatar VoxEdit `ME002/` retargetadas (ver `ME003/LEIA-ME.md`). Visualizador em `/ME003/viewer.html`.

Sem build: HTML + JS puro, three@0.170.0 via CDN.

## Ranking TOP 10 (online)

- Login com **Clerk** (botão ENTRAR na tela inicial). Ao terminar a fase, o tempo vai para `POST /api/ranking`; sem login, o tempo fica guardado e é enviado assim que o jogador entra.
- Backend: `api/ranking.js` (Vercel Function) — valida o token do Clerk, guarda o melhor tempo de cada jogador num ZSET do **Upstash Redis**. Só a cidade padrão (seed 7) entra no ranking.
- Variáveis: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (ou `CLERK_PUBLISHABLE_KEY`), `KV_REST_API_URL`, `KV_REST_API_TOKEN` — criadas automaticamente pelas integrações do Vercel Marketplace.
- Local com API: `vercel env pull` e `vercel dev`. O `tools/serve.mjs` serve só o estático (ranking aparece como offline).
