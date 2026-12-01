# RASTAX — versão Roblox

Port do jogo web para o Roblox Studio: as mesmas 20 fases (mesmo gerador e mesmos seeds), parkour nos telhados, sementes, checkpoints, plataformas móveis, pads de pulo, climas, rank S/A/B/C, ranking TOP 10 e salas online de até 5 jogadores.

## Estrutura

| Arquivo | Vai para | O que faz |
|---|---|---|
| `src/ReplicatedStorage/RastaxShared/Config.luau` | ModuleScript | fases, climas, física, sons, rank |
| `src/ServerStorage/RastaxGen/LevelGen.luau` | ModuleScript | port de `js/level.js` + `js/levels.js` (gera só dados, em metros) |
| `src/ServerStorage/RastaxGen/Builder.luau` | ModuleScript | dados → Parts (1 m = 3 studs) |
| `src/ServerScriptService/RastaxServer.server.luau` | Script | salas, corrida sincronizada, recordes e TOP 10 (DataStore) |
| `src/StarterPlayer/StarterPlayerScripts/RastaxClient.client.luau` | LocalScript | menu, HUD, parkour, sementes, checkpoints, climas, online |
| `tools/sync.luau` | barra de comando | copia os scripts acima para o place aberto |
| `tools/build.luau` | barra de comando | (re)constrói as fases em `Workspace.Rastax.Levels` |

As fases ficam salvas no place (grade 5 × 4, ~26 mil peças). Cada fase tem atributos (`StartPos`, `Par`, `Seeds`, `CPs`, `Theme`…) e pastas `Seeds`, `Checkpoints`, `Movers`, `Pads`, `Hints` e o modelo `Finish`, que o cliente lê.

## Editar e sincronizar

1. Na raiz do repositório: `node tools/serve.mjs 5179`
2. Na barra de comando do Studio:
   ```lua
   loadstring(game:GetService("HttpService"):GetAsync("http://localhost:5179/roblox/tools/sync.luau"))()
   loadstring(game:GetService("HttpService"):GetAsync("http://localhost:5179/roblox/tools/build.luau"))() -- só se mudar o gerador
   ```
   `_G.RASTAX_ONLY = 3` ou `_G.RASTAX_RANGE = {1, 10}` antes do build reconstroem só parte das fases.

## Como funciona

- **Parkour:** corrida 19,8 studs/s, sprint (Shift / L3 / botão CORRER) 29,4, gravidade 78 — a mesma física do web. Correndo contra uma parede de até ~8 studs o rasta escala; no ar, agarra bordas e sobe. Pulo curto ao soltar o Espaço e queda mais pesada, como no original.
- **Plataformas móveis:** cada cliente move as plataformas pelo relógio do servidor (`GetServerTimeNow`), então todos veem igual; quem está em cima é levado junto.
- **Online:** no Roblox todo servidor já é multiplayer. O botão ONLINE cria uma sala com código de 4 letras (até 5 jogadores do mesmo servidor); o dono escolhe a fase e inicia, todos largam juntos após a contagem e o tempo oficial vem do relógio do servidor. Fora de sala é singleplayer (outros jogadores aparecem como fantasmas sem colisão).
- **Ranking:** `OrderedDataStore` por fase (`RastaxTop_F<n>`) + recordes pessoais em `RastaxProfile_v1`. O servidor confere o tempo do solo com o tempo que ele viu passar.

## Para publicar

- File → Publish to Roblox.
- Game Settings → Security → **Enable Studio Access to API Services** (para o ranking funcionar também nos testes do Studio).
- Game Settings → Places → número máximo de jogadores por servidor (ex.: 10 — as salas têm até 5).

## Personagens (RASTA 01–08)

O menu tem a escolha de personagem entre os 8 RASTAs (rigs R15 próprios, com as animações padrão do Roblox); o avatar padrão do jogador não é usado. A escolha fica salva no perfil. Cigarro e cachimbo entram na malha da cabeça (faixa de atlas no pé da textura); a fumaça vira `ParticleEmitter` + luz laranja num `Attachment` "Brasa" na cabeça, na posição `fx.ember` do JSON.

1. `node roblox/tools/rig-r15.mjs <original.glb> roblox/personagens/r15/RASTA0N.glb` separa o personagem nas 15 peças do R15 (osso dominante), abaixa os braços, normaliza a altura (5,4 studs) e grava as juntas em `RASTA0N.json`. Precisa de `@gltf-transform/core`, `@gltf-transform/extensions` e `pngjs`. O RASTA 01 vem de `assets/rasta.glb` (= `ME003/ME003.glb`); os outros de `Personagens/RASTA0N/RASTA0N.glb`.
2. No Studio, **Importar** cada `roblox/personagens/r15/RASTA0N.glb` (não os originais) e mover para `Workspace.RastaxImport`.
3. Barra de comando: `loadstring(game:GetService("HttpService"):GetAsync("http://localhost:5179/roblox/tools/rigs.luau"))()` monta os rigs em `ReplicatedStorage.RastaxChars` (corrige escala e o giro que o importador aplica). Depois os modelos importados podem ir para o `ServerStorage`.

O servidor desliga o `CharacterAutoLoads` e cria o personagem ele mesmo (`Char` remote para trocar); o LocalScript `RastaxChars/Animate` é copiado para cada RASTA.
