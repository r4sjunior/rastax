# ME003 — skin rasta (Tripo) + animações do ME002 (VoxEdit)

- `ME003.glb` — malha/texturas/rig Mixamo da skin rasta com **31 clipes** do ME002 retargetados
  (idle, walk, run, sprint, jumpRise/Hover/Fall, jumpFwd*, land, fall, climb, mantle, edgeRecover,
  slide, victory, vibe, danças, wave…) + os 2 clipes originais do Tripo (`tripo_run`, `tripo_climb`).
- `ME003_todas_animacoes.glb` — mesma skin com **as 198 animações** do ME002.
- `viewer.html` — visualizador (abra pelo servidor: `JOGAR.bat` e depois http://localhost:5173/ME003/viewer.html).

## Regerar
```
python ME003/tools/exportar_me002.py ME002 me002.json
node ME003/tools/retarget.mjs tripo_convert_40122a40-....glb me002.json ME003/ME003.glb game   # ou full
```
(`retarget.mjs` precisa do pacote `three` instalado.)

Como funciona: cada osso do VoxEdit (Hip, Belly, Chest, Head, braços, pernas) é mapeado para o osso
Mixamo equivalente; a rotação é transferida no espaço do mundo, compensando a diferença entre a
T-pose do VoxEdit e a pose de repouso da skin (braços para baixo). Dedos, pescoço e ombros seguem os pais.
