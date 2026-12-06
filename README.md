# RASTAX — versão Unity

Parkour nos telhados com os rastas da Tribo **CryptoRastas**, em **Unity 6 (6000.2.6f1)**.
A versão web antiga (Three.js) está guardada na tag `web-v1` e na branch `web-legado`.

## Abrir e jogar
1. Unity Hub → **Add project from disk** → a pasta deste repositório.
2. Abra a cena `Assets/Scenes/Main.unity` e aperte **Play** (o jogo se monta sozinho nessa cena).
3. Menu **RASTAX → Configurar projeto** refaz a cena/Build Settings; **RASTAX → Gerar jogo (Windows)** gera `Build/Windows/RASTAX.exe`.

## Navegador e celular (https://rastax.vercel.app)
- Menu **RASTAX → Gerar jogo (WebGL)** gera `Build/WebGL` (página própria em `Assets/WebGLTemplates/Rastax`,
  Brotli, `vercel.json` com os cabeçalhos e o vínculo do projeto). Publicar: `vercel deploy Build/WebGL --prod`.
- O `vercel.json` da raiz desliga o deploy automático pelo git: o código Unity no `main` não é um site,
  e um push publicaria uma página vazia.
- No celular: joystick à esquerda, arrastar à direita gira a câmera, botões PULO / CORRER (liga-desliga) / DESLIZA,
  interface 1,5× maior, tela cheia ao jogar e aviso para deitar o celular. `?toque=1` no endereço força esse modo no PC.

## Controles
WASD mover · mouse câmera (clique para prender o cursor) · Espaço pular · Shift correr · C ou Ctrl deslizar (correndo) ·
R volta ao checkpoint · M som · Esc pausa (no título, Esc abre "Sair do jogo?"; no navegador não há "Sair").
Controle PS/Xbox: analógicos, A/✕ pula, RB/R1/L3 corre, B/◯ desliza, Y/△ checkpoint, Start pausa.
No título: ↑/↓ escolhe a fase, ←/→ escolhe o rasta, Enter joga.

## Conteúdo
- **23 fases + bônus All Time High + mapa secreto BLOCKCHAIN**, geradas por seed (mulberry32) + roteiro de obstáculos.
  As fases da história (1–6, 22, 23 e o bônus) ganharam um trecho a mais; os desafios 7–20 ganharam 2 seções.
- **Desafios de pulo**: telhado, escalada, torre, escadaria, zigue-zague, pilares, viga, plataformas móveis, pad, salto longo,
  mureta, caixas d'água, varal, toldo, drone, antena, plataformas girando, telhado liso, calha, telhas que caem, relâmpago,
  laser, elevador, ventilador, outdoor, subida longa, anel dourado, vão baixo, rasteira e os novos
  **cascata** (blocos descendo), **postes** (pulos curtos e precisos), **trampolins em cadeia** e **blocos piscantes**.
- **BLOCKCHAIN** (mapa secreto): libera ao concluir **todas as fases principais com as 12 letras CRYPTORASTAS em cada uma**.
  Blocos flutuantes ligados por correntes douradas, blocos sendo "minerados" que aparecem e somem, cubos de dados no céu
  com a criptografia de cada bloco (hash, nonce, Merkle, dump hex) e o tema oficial *Welcome the Crypto*.
  "One Love inna Decentralized Style."
- **Física própria do rasta** (AABB): coyote time, buffer e pulo variável, degrau, subida de borda, escalada,
  salto na parede, deslize, vento, telha escorregadia, gravidade/velocidade da fase.
- **Os 8 rastas** (`Assets/StreamingAssets/Personagens/*.glb`) com glTFast e animações misturadas por peso.
- Música da playlist CryptoRastas Family (Audius) por fase; efeitos sonoros sintetizados como na versão web
  (sementes sobem de nota em sequência, assobio de queda, sino das letras, sirene do checkpoint, eco dub).
- Menu, HUD, narrativa, pausa, chegada, configurações e créditos (fontes Bungee e Rubik). Murais com as palavras das músicas.

## Multiplayer (base) — Netcode for GameObjects + Unity Relay
Pacotes: `com.unity.netcode.gameobjects` 2.14.0, `com.unity.services.authentication` 3.9.1, `com.unity.services.relay` 1.2.0.
- `Assets/Scripts/Networking/RelayManager.cs` — Unity Services + login anônimo, `CreateRelayAsync(max)` → código de 6 caracteres,
  `JoinRelayAsync(código)`, `Leave()`.
- `Assets/Scripts/Networking/PlayerNetworkController.cs` — jogador de teste: só o dono (IsOwner) move (WASD/setas).
- `Assets/Scripts/Networking/RedeTesteUI.cs` — botões Criar sala / Entrar.
- Menu **RASTAX → Rede → Criar cena de teste** monta `Assets/Scenes/RedeTeste.unity` e o prefab `Assets/Prefabs/Rede/JogadorRede.prefab`.

Para funcionar: vincule o projeto ao Unity Cloud (**Edit → Project Settings → Services**), ative o **Relay** no
Unity Dashboard (cloud.unity.com → seu projeto → Multiplayer → Relay) e teste com duas instâncias (build + editor, ou Multiplayer Play Mode).
Observação: o pacote Relay avulso está descontinuado pela Unity; o sucessor é `com.unity.services.multiplayer`.

## Estrutura
- `Assets/Scripts/Data` — fases (`Levels.cs`), climas (`Themes.cs`), músicas (`Musicas.cs`).
- `Assets/Scripts/Game/Level.cs` — gerador de fase. `Player.cs` — física e animação. `Game.cs`/`GameUI.cs` — telas e regras.
- `Assets/Scripts/Game/Sound.cs` + `SfxSynth.cs` — efeitos; `Musica.cs` — trilha do Audius.
- `Assets/Scripts/Core` — malhas, materiais, murais, texturas de criptografia, texto em textura.
- `Assets/Scripts/Networking` — base do multiplayer.

Teste automático: `RASTAX.exe -rastaxtest -rastaxout <pasta>` gera todas as fases, joga a Fase 01 no piloto automático,
testa o deslize, tira capturas e grava `relatorio.txt` (usa chaves salvas próprias, "teste.*": não mexe no seu progresso).
