using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace Rastax
{
    // RASTAX — orquestra tudo: telas, câmera, céu, regras da corrida e interface (port de js/main.js).
    public partial class Game : MonoBehaviour
    {
        enum State { Loading, Intro, Title, Play, Pause, Finish }
        State state = State.Loading;

        Camera cam; Light sun, rim; Material skyMat;
        Level level; Player player; readonly GameInput input = new GameInput(); Sound snd; Fx fx;
        readonly Dictionary<int, CharacterRig> rigs = new Dictionary<int, CharacterRig>();
        int faseIdx, charIdx; bool charLoading;
        LevelDef Lv => Levels.All[faseIdx];
        // prefixo das chaves salvas: o teste automático usa as suas, sem tocar no progresso de quem joga
        static readonly string P = System.Array.IndexOf(System.Environment.GetCommandLineArgs(), "-rastaxtest") >= 0 ? "teste." : "";

        // corrida
        int cpIndex = -1, falls, seedsGot;
        float runTime, gameTime, worldTime, respawnT, resetAt = -1, fade;
        readonly HashSet<int> pending = new HashSet<int>();
        HashSet<int> letterSet = new HashSet<int>(), phaseSet = new HashSet<int>();
        (float time, string rank)? best;

        // câmera
        float camYaw, camPitch = 0.26f, camDist = 5.4f, camCur = 5.4f, shake, fov = 62;
        Vector3 camTarget;

        // tema / efeitos do céu
        Theme baseTheme; float baseSun, dawnAcc, apagaoT; float neblina = 1;
        Color ambSky, ambEq, ambGround;

        // interface
        string bigLetter; float bigLetterT;
        string finishRank = "C"; bool finishRecord; string finishStory = "";
        bool paused => state == State.Pause;
        Faixa nowPlaying; float nowPlayingT; bool musicPaused; int beatN = -1;

        // ======================================================================
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            // o jogo só sobe sozinho na cena principal (a cena de teste de rede tem o seu próprio fluxo)
            if (UnityEngine.SceneManagement.SceneManager.GetActiveScene().name != "Main") return;
            if (FindFirstObjectByType<Game>() == null) new GameObject("RASTAX").AddComponent<Game>();
        }

        void Awake()
        {
            Application.targetFrameRate = 120;
            QualitySettings.shadowDistance = 90;
            QualitySettings.shadowCascades = 2;
            // o jogo monta a própria câmera e luz: desliga as que vierem na cena
            foreach (var c in FindObjectsByType<Camera>(FindObjectsSortMode.None)) c.gameObject.SetActive(false);
            foreach (var l in FindObjectsByType<Light>(FindObjectsSortMode.None)) l.gameObject.SetActive(false);

            var cgo = new GameObject("Camera"); cgo.tag = "MainCamera";
            cam = cgo.AddComponent<Camera>();
            cam.nearClipPlane = 0.15f; cam.farClipPlane = 3200; cam.fieldOfView = 62;
            cam.clearFlags = CameraClearFlags.Skybox;
            cgo.AddComponent<AudioListener>();

            sun = new GameObject("Sol").AddComponent<Light>();
            sun.type = LightType.Directional; sun.shadows = LightShadows.Soft; sun.shadowStrength = 0.8f; sun.shadowBias = 0.04f; sun.shadowNormalBias = 0.3f;
            rim = new GameObject("Contraluz").AddComponent<Light>();
            rim.type = LightType.Directional; rim.shadows = LightShadows.None;

            skyMat = new Material(Mats.Sky);
            RenderSettings.skybox = skyMat;
            RenderSettings.fog = true; RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.ambientMode = AmbientMode.Trilight;

            snd = gameObject.AddComponent<Sound>();
            snd.ext.onTrack = f => { nowPlaying = f; nowPlayingT = 6; };
            LoadCfg();
            fx = new GameObject("Fx").AddComponent<Fx>();
            player = new Player();

            charIdx = Mathf.Clamp(PlayerPrefs.GetInt(P + "rastax.char", 0), 0, Characters.All.Length - 1);
            faseIdx = Mathf.Clamp(PlayerPrefs.GetInt(P + "rastax.faseIdx", 0), 0, Levels.All.Count - 1);
            letterSet = LoadSet(P + "rastax.letters");
            if (Locked(faseIdx)) faseIdx = 0;
            RefreshChain();
            snd.muted = PlayerPrefs.GetInt(P + "rastax.mute", 0) == 1;

            LoadFase(faseIdx);
            snd.SetMusic("menu");
            SelectChar(charIdx, true);
        }

        // ---------- persistência ----------
        static HashSet<int> LoadSet(string key)
        {
            var s = PlayerPrefs.GetString(key, "");
            var set = new HashSet<int>();
            foreach (var p in s.Split(',')) if (int.TryParse(p, out int v) && v >= 0 && v < 12) set.Add(v);
            return set;
        }
        static void SaveSet(string key, HashSet<int> set) { PlayerPrefs.SetString(key, string.Join(",", set.OrderBy(x => x))); PlayerPrefs.Save(); }
        bool BonusUnlocked() => letterSet.Count >= 12;
        // BLOCKCHAIN: todas as fases principais concluídas, cada uma com as 12 letras de CRYPTORASTAS
        int chainDone, chainTotal;
        void RefreshChain()
        {
            chainDone = chainTotal = 0;
            foreach (var l in Levels.All)
            {
                if (!l.Principal) continue;
                chainTotal++;
                if (LoadSet(P + "rastax.letters.r" + l.RankId).Count >= 12) chainDone++; // letras só gravam ao concluir a fase
            }
        }
        bool BlockchainUnlocked() => chainTotal > 0 && chainDone >= chainTotal;
        bool Locked(int idx)
        {
            var l = Levels.All[idx];
            return l.blockchain ? !BlockchainUnlocked() : l.bonus && !BonusUnlocked();
        }
        string LockText(LevelDef l) => l.blockchain ? $"{Story.BlockchainTrancada} · {chainDone}/{chainTotal}" : Story.BonusTrancada;
        (float, string)? LoadBest(int rankId)
        {
            string k = P + "rastax.best2.r" + rankId;
            if (!PlayerPrefs.HasKey(k)) return null;
            return (PlayerPrefs.GetFloat(k), PlayerPrefs.GetString(k + ".rank", "C"));
        }

        // ---------- personagem ----------
        async void SelectChar(int i, bool first = false)
        {
            charIdx = (i + Characters.All.Length) % Characters.All.Length;
            PlayerPrefs.SetInt(P + "rastax.char", charIdx);
            int want = charIdx;
            if (!rigs.TryGetValue(want, out var rig))
            {
                charLoading = true;
                rig = await CharacterRig.Load(Characters.All[want]);
                charLoading = false;
                if (rig == null) { Toast("Não consegui carregar o rasta " + Characters.All[want].nome, 3); if (first) GoTitleOrIntro(); return; }
                rigs[want] = rig;
                if (want != charIdx) { rig.gameObject.SetActive(false); return; } // trocou de novo enquanto carregava
            }
            player.SetRig(rig);
            if (first) GoTitleOrIntro();
        }

        void GoTitleOrIntro()
        {
            state = State.Title;
            // intro do jogo (3 telas, só na primeira vez)
            if (PlayerPrefs.GetInt(P + "rastax.intro", 0) == 0) ShowStory(Story.Intro, null, () => { PlayerPrefs.SetInt(P + "rastax.intro", 1); PlayerPrefs.Save(); });
        }

        // ---------- fase ----------
        void LoadFase(int i)
        {
            faseIdx = i;
            PlayerPrefs.SetInt(P + "rastax.faseIdx", i);
            var lv = Lv;
            phaseSet = LoadSet(P + "rastax.letters.r" + lv.RankId);
            level?.Dispose();
            level = new Level(lv, phaseSet);
            level.cam = cam.transform;
            level.par = lv.tempoAlvo > 0 ? lv.tempoAlvo : Mathf.Max(45, Mathf.Round(level.length * (150f / 595f) * (1 + 0.3f * lv.diff)));
            level.onFlash = () => snd.Play("thunder", 0.8f, Random.Range(0.8f, 1.1f));
            neblina = lv.neblina > 0 ? lv.neblina : 1;
            baseTheme = Themes.Get(lv.ceu);
            ApplyTheme(baseTheme, true);
            fx.SetRain(lv.clima == "chuva", cam.transform);
            player.gScale = lv.gravidade > 0 ? lv.gravidade : 1;
            player.sMul = lv.velocidade > 0 ? lv.velocidade : 1;
            best = LoadBest(lv.RankId);
            ResetRun();
        }

        void ApplyTheme(Theme th, bool full)
        {
            skyMat.SetColor("_Zen", th.zen); skyMat.SetColor("_Mid", th.mid); skyMat.SetColor("_Hor", th.hor); skyMat.SetColor("_Low", th.low);
            skyMat.SetColor("_Glow", th.glow); skyMat.SetFloat("_Disc", th.disc);
            skyMat.SetColor("_CloudA", Color.Lerp(th.low, th.mid, 0.6f)); skyMat.SetColor("_CloudB", Color.Lerp(th.hor, th.glow, 0.5f));
            skyMat.SetVector("_SunDir", th.sunDir);
            RenderSettings.fogColor = th.fog;
            RenderSettings.fogStartDistance = th.fogNear * neblina; RenderSettings.fogEndDistance = th.fogFar * neblina;
            sun.color = th.sun; baseSun = th.sunInt * 0.42f; sun.intensity = baseSun;
            sun.transform.rotation = Quaternion.LookRotation(-th.sunDir);
            rim.color = th.rim; rim.intensity = 0.35f;
            rim.transform.rotation = Quaternion.LookRotation(new Vector3(th.sunDir.x, -0.5f, th.sunDir.z));
            float k = th.hemiInt * 0.75f;
            ambSky = th.hemiSky * k; ambGround = th.hemiGround * k; ambEq = Color.Lerp(th.hemiSky, th.hemiGround, 0.5f) * k;
            RenderSettings.ambientSkyColor = ambSky; RenderSettings.ambientEquatorColor = ambEq; RenderSettings.ambientGroundColor = ambGround;
            cam.backgroundColor = th.fog;
            if (full) DynamicGI.UpdateEnvironment();
        }

        void ResetRun()
        {
            cpIndex = -1; falls = 0; seedsGot = 0; runTime = 0; gameTime = 0;
            pending.Clear();
            level.ResetSeeds(); level.ResetCPs(); level.ResetHints(); level.ResetDynamic(); level.ResetLetters();
            player.Reset(level.startPos, level.startYaw);
            player.emote = "vibe";
            camYaw = level.startYaw; camPitch = 0.26f;
            camTarget = player.pos + Vector3.up * 1.45f;
            respawnT = 0; resetAt = -1; fade = 0;
        }

        void StartGame()
        {
            // celular no navegador: tela cheia ao começar (o navegador só deixa a partir de um toque)
            if (GameInput.TouchMode && !Application.isEditor) Screen.fullScreen = true;
            if (Locked(faseIdx)) { Toast($"<b>{LockText(Lv)}</b>", 2.8f); snd.Play("back"); return; }
            if (storyLines != null) return;
            snd.Play("click");
            var lv = Lv;
            // fala de abertura da fase: automática só na primeira vez
            string seenKey = P + "rastax.seen.f" + lv.RankId;
            if (PlayerPrefs.GetInt(seenKey, 0) == 0 && !string.IsNullOrEmpty(lv.abertura))
            {
                ShowStory(new[] { lv.abertura }, $"{lv.Label} · {lv.nome}", () => { PlayerPrefs.SetInt(seenKey, 1); PlayerPrefs.Save(); BeginPlay(); });
                return;
            }
            BeginPlay();
        }

        void BeginPlay()
        {
            sub = Sub.None;
            ResetRun();
            state = State.Play;
            player.emote = null;
            snd.SetMusic("run", Musicas.Da(Lv)?.id);
            LockCursor();
            dicaAt = 3.4f;
            Toast(level.letters.Any(L => !phaseSet.Contains(L.idx)) ? "Chegue ao <b>PORTAL</b> · pegue as letras <b>CRYPTORASTAS</b>" : "Chegue ao <b>PORTAL</b> no fim dos telhados", 3.2f);
        }

        int pauseFrame = -1; // o ESC/Start que abriu a pausa não pode ser lido de novo pelo menu no mesmo quadro
        void SetPause(bool p)
        {
            if (p && state == State.Play) { state = State.Pause; pauseFrame = Time.frameCount; focus = 0; sub = Sub.None; Cursor.lockState = CursorLockMode.None; Cursor.visible = true; snd.Play("click"); }
            else if (!p && state == State.Pause) { sub = Sub.None; state = State.Play; LockCursor(); snd.Play("click"); }
        }

        void BackToTitle()
        {
            state = State.Title;
            sub = Sub.None;
            ResetRun();
            snd.SetMusic("menu");
            Cursor.lockState = CursorLockMode.None; Cursor.visible = true;
            focus = 0;
        }

        void Respawn(bool countFall, bool sound = true)
        {
            if (countFall) { falls++; if (sound) snd.Play("fall"); }
            level.ResetDynamic();
            respawnT = 0.35f;
            resetAt = 0.26f;
        }
        void DoRespawnReset()
        {
            var cp = cpIndex >= 0 ? level.checkpoints[cpIndex] : null;
            var p = cp != null ? cp.pos : level.startPos; float y = cp != null ? cp.yaw : level.startYaw;
            player.Reset(p, y); camYaw = y; camPitch = 0.26f;
            camTarget = player.pos + Vector3.up * 1.45f;
        }

        string RankFor(float t, float frac)
        {
            float par = level.par > 0 ? level.par : 150;
            if (t < par && frac >= 0.85f) return "S";
            if (t < par * 1.33f && frac >= 0.6f) return "A";
            if (t < par * 1.87f) return "B";
            return "C";
        }

        void FinishRun()
        {
            state = State.Finish;
            focus = 0;
            player.emote = "victory";
            snd.Play("finish"); snd.SetMusic("menu"); snd.Intensity(0);
            Cursor.lockState = CursorLockMode.None; Cursor.visible = true;
            float frac = level.seeds.Count > 0 ? seedsGot / (float)level.seeds.Count : 1;
            finishRank = RankFor(runTime, frac);
            var lv = Lv;
            finishRecord = best == null || runTime < best.Value.time;
            if (finishRecord)
            {
                best = (runTime, finishRank);
                PlayerPrefs.SetFloat(P + "rastax.best2.r" + lv.RankId, runTime);
                PlayerPrefs.SetString(P + "rastax.best2.r" + lv.RankId + ".rank", finishRank);
            }
            // letras: só contam ao terminar a fase
            int before = letterSet.Count;
            int run = pending.Count;
            finishRun = new HashSet<int>(pending);
            foreach (var k in pending) { letterSet.Add(k); phaseSet.Add(k); }
            SaveSet(P + "rastax.letters", letterSet); SaveSet(P + "rastax.letters.r" + lv.RankId, phaseSet);
            pending.Clear();
            bool chainWas = BlockchainUnlocked();
            RefreshChain();
            bool chainNow = !chainWas && BlockchainUnlocked();
            bool completed = before < 12 && letterSet.Count == 12;
            finishStory = (lv.fim ?? "") + (string.IsNullOrEmpty(lv.fim) ? "" : " · ") + (run == 12 ? "NOME COMPLETO!" : $"{run}/12 letras");
            System.Action chainStory = () => { snd.Play("unlock"); ShowStory(Story.BlockchainLiberada, "BLOCKCHAIN", null); };
            if (completed) { snd.Play("word"); ShowStory(Story.PalavraCompleta, "CRYPTORASTAS", chainNow ? chainStory : null); }
            else if (chainNow) chainStory();
            for (int i = 0; i < 4; i++) fx.Burst(player.pos + Vector3.up * 2.5f, Color.HSVToRGB(Random.value * 0.35f, 1, 1) * 2, 40, 7);
            PlayerPrefs.Save();
        }

        // 00:00.00 (igual à web)
        static string Fmt(float t) { int m = (int)(t / 60), s = (int)(t % 60), c = (int)(t * 100 % 100); return $"{m:00}:{s:00}.{c:00}"; }

        // ======================================================================
        void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 1f / 20);
            worldTime += dt;
            if (GameInput.Clicked() && state == State.Play && Cursor.lockState != CursorLockMode.Locked) LockCursor();
            input.uiU = u; input.uiVW = VW; input.uiVH = VH;
            input.touchPlaying = state == State.Play && storyLines == null && !autopilot;
            input.UpdateTouch();

            switch (state)
            {
                case State.Play: if (storyLines == null) Play(dt); break;
                case State.Pause: break;
                default: IdleWorld(dt); break;
            }
            UpdateUI(dt);
            if (state != State.Pause) { player.Animate(dt); HandleEvents(); }
            UpdateCamera(dt);
            UpdateSkyFx(dt);
            fx.Follow(cam.transform);
            if (bigLetterT > 0) bigLetterT -= dt;
            if (nowPlayingT > 0) nowPlayingT -= Time.unscaledDeltaTime;
            if (paused != musicPaused) { musicPaused = paused; snd.Pause(paused); } // pausa: a música para junto
            fade = Mathf.MoveTowards(fade, respawnT > 0.09f ? 1 : 0, dt * 6);
        }

        void IdleWorld(float dt)
        {
            gameTime += dt;
            level.Update(dt, gameTime);
            player.Update(dt, new PlayerInput(), camYaw, level.boxes);
        }

        void ChangeFase(int d)
        {
            int i = (faseIdx + d + Levels.All.Count) % Levels.All.Count;
            LoadFase(i);
            snd.Play("click");
        }

        void ToggleMute() { snd.muted = !snd.muted; PlayerPrefs.SetInt(P + "rastax.mute", snd.muted ? 1 : 0); }

        // no celular não existe cursor para prender (e o pointer lock do navegador atrapalharia o toque)
        void LockCursor()
        {
            if (GameInput.TouchMode) return;
            Cursor.lockState = CursorLockMode.Locked; Cursor.visible = false;
        }
        bool HasNext() { int nx = faseIdx + 1; return nx < Levels.All.Count && !Locked(nx); }
        // ---------- corrida ----------
        void Play(float dt)
        {
            var inp = input.Poll(out bool pause, out bool respawn, out bool mute);
            if (autopilot) inp = AutoPilot(dt);
            if (pause) { SetPause(true); return; }
            if (mute) ToggleMute();
            if (respawn && respawnT <= 0) Respawn(false);
            if (respawnT > 0) { respawnT -= dt; inp.x = inp.y = 0; inp.jumpPressed = inp.slidePressed = false; }
            if (resetAt >= 0) { resetAt -= dt; if (resetAt < 0) DoRespawnReset(); }

            gameTime += dt;
            runTime += dt;
            level.Update(dt, gameTime);
            player.ext = level.WindAt(player.pos, gameTime);
            if (Lv.vento > 0)
            {
                float k = Lv.vento * (0.45f + 0.55f * Mathf.Max(0, Mathf.Sin(gameTime * 0.8f) * Mathf.Sin(gameTime * 0.31f + 1)));
                float a = gameTime * 0.07f + faseIdx;
                player.ext += new Vector3(Mathf.Cos(a) * k, 0, Mathf.Sin(a) * k);
            }
            player.Update(dt, inp, camYaw, level.boxes);
            if (player.wall.HasValue && PlayerPrefs.GetInt(P + "rastax.seen.wallkick", 0) == 0)
            { PlayerPrefs.SetInt(P + "rastax.seen.wallkick", 1); Toast("Na parede: <b>ESPAÇO</b> para saltar dela", 2.8f); }
            if (player.ground != null && level.StepOn(player.ground)) snd.Play("tile", 0.7f);

            if (respawnT <= 0)
            {
                var hz = level.HazardAt(player.pos);
                if (hz != null)
                {
                    snd.Play(hz.laser ? "laser" : "drone");
                    fx.Burst(player.pos + Vector3.up, hz.laser ? new Color(1, 0.2f, 0.2f) * 2 : new Color(1, 0.9f, 0.4f) * 2, 30, 5);
                    Toast(Story.Pego, 2);
                    shake = 0.6f;
                    Respawn(true, false);
                }
            }
            var ring = level.RingAt(player.pos);
            if (ring != null)
            {
                player.vel += ring.dir * 11; player.vel.y = Mathf.Max(player.vel.y, 9);
                snd.Play("bounce"); fx.Burst(ring.pos, new Color(1, 0.85f, 0.3f) * 2, 30, 5); shake = 0.3f;
            }
            foreach (var L in level.letters)
            {
                if (L.got) continue;
                if ((L.pos - (player.pos + Vector3.up * 0.9f)).sqrMagnitude < 1.6f * 1.6f)
                {
                    L.got = true; pending.Add(L.idx);
                    snd.Play("letter");
                    fx.Burst(L.pos, new Color(1, 0.85f, 0.3f) * 2, 50, 6);
                    bigLetter = L.ch.ToString(); bigLetterT = 1.15f;
                    if (pending.Count == 12) Toast("<b>CRYPTORASTAS</b> completo!", 2.6f, true);
                }
            }
            var pc = player.pos + Vector3.up * 0.95f;
            for (int i = 0; i < level.seeds.Count; i++)
            {
                var sd = level.seeds[i];
                if (sd.taken) continue;
                if ((sd.pos - pc).sqrMagnitude < 1.25f)
                {
                    level.TakeSeed(i); seedsGot++; snd.Collect();
                    Color c = sd.c == 0 ? new Color(0.3f, 1, 0.5f) : sd.c == 1 ? new Color(1, 0.85f, 0.3f) : new Color(1, 0.35f, 0.3f);
                    fx.Burst(sd.pos, c * 2, 18, 3.5f);
                }
            }
            foreach (var cp in level.checkpoints)
            {
                if (cp.idx <= cpIndex) continue;
                float dx = cp.pos.x - player.pos.x, dz = cp.pos.z - player.pos.z;
                if (dx * dx + dz * dz < 2.7f * 2.7f && Mathf.Abs(cp.pos.y - player.pos.y) < 2.5f)
                {
                    cpIndex = cp.idx; level.ActivateCP(cp); snd.Play("checkpoint");
                    Toast($"CHECKPOINT <b>{cp.idx + 1}/{level.checkpoints.Count}</b>", 2, true);
                    fx.Burst(cp.pos + Vector3.up, new Color(0.3f, 1, 0.5f) * 2, 40, 5);
                }
            }
            foreach (var h in level.hints)
            {
                if (h.done) continue;
                if (Vector3.Distance(h.pos, player.pos) < h.r) { h.done = true; Toast(h.text, 3.2f); }
            }
            var f = level.finish;
            if (f != null && new Vector2(f.pos.x - player.pos.x, f.pos.z - player.pos.z).magnitude < f.r && Mathf.Abs(f.pos.y - player.pos.y) < 3) { FinishRun(); return; }
            if (respawnT <= 0 && (player.pos.y < player.lastGroundY - 22 || player.pos.y < Level.BASE + 6)) Respawn(true);
            snd.Intensity(Mathf.Clamp01(player.hs / Player.SPRINT));
        }

        void HandleEvents()
        {
            foreach (var e in player.ev)
            {
                switch (e.type)
                {
                    case "jump": snd.Play("jump", 0.8f); fx.Puff(player.pos, 3, 0.6f, 1.2f); break;
                    case "walljump": snd.Play("jump"); snd.Play("vault"); fx.Puff(player.pos + new Vector3(-e.nx * 0.35f, 1, -e.nz * 0.35f), 6, 0.8f, 1.6f); shake = Mathf.Max(shake, 0.25f); break;
                    case "vault": snd.Play("vault"); break;
                    case "slide": snd.Play("slide"); fx.Puff(player.pos, 5, 0.5f, 1.4f); break;
                    case "land":
                        float p = Mathf.Clamp01((-e.v - 6) / 18);
                        if (e.air > 0.25f) { snd.Play("land", 0.5f + p * 0.5f); fx.Puff(player.pos, 4 + Mathf.RoundToInt(p * 8), 0.7f + p, 1.5f + p * 2); shake = Mathf.Max(shake, p * 0.9f); }
                        break;
                    case "step": if (state == State.Play) { snd.Play("step", 0.6f, Random.Range(0.85f, 1.15f)); if (player.hs > Player.RUN + 1) fx.Puff(player.pos, 1, 0.4f, 0.6f); } break;
                    case "climb": snd.Play("climb"); break;
                    case "bounce":
                        snd.Play(e.box.power > 0 ? "trampoline" : "bounce"); level.BouncePad(e.box);
                        fx.Burst(player.pos + Vector3.up * 0.3f, new Color(0.3f, 1, 0.5f) * 2, 30, 5); shake = 0.5f; break;
                }
            }
            player.ev.Clear();
        }

        // ---------- câmera ----------
        static float Damp(float a, float b, float lambda, float dt) => Mathf.Lerp(a, b, 1 - Mathf.Exp(-lambda * dt));
        void UpdateCamera(float dt)
        {
            bool playing = state == State.Play;
            var lk = input.ConsumeLook(dt, playing);
            if (playing) { camYaw += lk.x; camPitch = Mathf.Clamp(camPitch + lk.y, -0.5f, 1.05f); }
            float hs = player.hs;
            // sem mexer na câmera, ela vai se alinhando atrás do rasta
            if (playing && Time.time - input.lastLookTime > 1.3f && hs > 1.5f && !player.climbing)
            {
                float d = Player.AngDiff(camYaw, player.yaw);
                if (Mathf.Abs(d) < 1.9f) camYaw += d * (1 - Mathf.Exp(-dt * 1.3f * Mathf.Min(hs / 6, 1.4f)));
            }
            bool front = state == State.Title || state == State.Intro || state == State.Loading;
            if (front) camYaw += Player.AngDiff(camYaw, player.yaw + Mathf.Sin(worldTime * 0.45f) * 0.4f) * (1 - Mathf.Exp(-dt * 3));
            else if (state == State.Finish) camYaw += dt * 0.18f;

            var tp = player.root.transform.position;
            camTarget.x = Damp(camTarget.x, tp.x, 16, dt);
            camTarget.z = Damp(camTarget.z, tp.z, 16, dt);
            camTarget.y = Damp(camTarget.y, tp.y + 1.45f, player.climbing ? 6 : 9, dt);

            float pitch = front ? 0.12f : state == State.Finish ? 0.5f : camPitch;
            float cp = Mathf.Cos(pitch);
            float sign = front || state == State.Finish ? -1 : 1; // no título a câmera olha o rosto
            var off = new Vector3(-Mathf.Sin(camYaw) * cp * sign, Mathf.Sin(pitch), -Mathf.Cos(camYaw) * cp * sign);
            float dist = (front ? 3.5f : state == State.Finish ? 6.8f : camDist) + Mathf.Clamp(hs - Player.RUN, 0, 4) * 0.25f;
            // não atravessa prédios
            float hit = float.MaxValue;
            foreach (var b in level.boxes)
            {
                if (b.max.x - b.min.x < 0.5f && b.max.z - b.min.z < 0.5f) continue; // postes finos
                if (b.Raycast(camTarget, off, dist + 0.4f, out float dd) && dd > 0 && dd < hit) hit = dd;
            }
            if (hit < float.MaxValue) dist = Mathf.Max(0.7f, hit - 0.35f);
            camCur = dist < camCur ? dist : Damp(camCur, dist, 4, dt);
            var pos = camTarget + off * camCur;
            if (Calm) shake = 0;
            if (shake > 0)
            {
                shake = Mathf.Max(0, shake - dt * 2.5f);
                float s = shake * shake * 0.35f;
                pos += new Vector3(Random.value - 0.5f, Random.value - 0.5f, Random.value - 0.5f) * s;
            }
            // na tela inicial o rasta fica à direita, longe do painel
            var look = camTarget;
            if (front)
            {
                look.y -= 0.35f;
                var right = Vector3.Cross(Vector3.up, (look - pos).normalized).normalized;
                look -= right * 1.1f;
            }
            cam.transform.position = pos;
            cam.transform.rotation = Quaternion.LookRotation(look - pos);
            float fv = 62 + Mathf.Clamp01((hs - Player.RUN) / 3) * 9 + (player.airTime > 0.3f ? 2 : 0);
            fov = Damp(fov, fv, 4, dt);
            cam.fieldOfView = fov;
        }

        // ---------- céu: amanhecer da fase 6, relâmpago e apagão ----------
        void UpdateSkyFx(float dt)
        {
            var lv = Lv;
            if (!string.IsNullOrEmpty(lv.ceuFinal) && level.pathPts.Count > 1)
            {
                dawnAcc += dt;
                if (dawnAcc > 0.2f)
                {
                    dawnAcc = 0;
                    int bi = 0; float bd = float.MaxValue;
                    for (int i = 0; i < level.pathPts.Count; i++) { float d = (new Vector2(level.pathPts[i].x - player.pos.x, level.pathPts[i].z - player.pos.z)).sqrMagnitude; if (d < bd) { bd = d; bi = i; } }
                    float k = state == State.Finish ? 1 : state == State.Play || state == State.Pause ? Mathf.Min(1, bi / (float)(level.pathPts.Count - 1)) : 0;
                    ApplyTheme(baseTheme.Mix(Themes.Get(lv.ceuFinal), k), false);
                }
            }
            float flash = level.Flash;
            skyMat.SetFloat("_Flash", flash * 0.6f);
            float dark = 1;
            // efeitos da música: pulso de luz e tremor na batida (bpm da faixa da fase)
            var mus = Musicas.Da(lv);
            if (mus != null && mus.bpm > 0 && (lv.pulso > 0 || lv.tremor > 0) && !Calm)
            {
                float st = snd.ext.SongTime;
                float beat = (st >= 0 ? st : worldTime) * mus.bpm / 60;
                float env = Mathf.Exp(-(beat % 1) * 7);
                if (lv.pulso > 0) dark *= 1 + lv.pulso * 0.35f * env;
                int bn = Mathf.FloorToInt(beat);
                if (lv.tremor > 0 && state == State.Play && bn != beatN && bn % 2 == 0) shake = Mathf.Max(shake, lv.tremor);
                beatN = bn;
            }
            if (lv.apagao > 0 && state == State.Play)
            {
                apagaoT += dt;
                float ph = apagaoT % lv.apagao;
                if (ph > lv.apagao - 1.6f) dark = 0.12f;
            }
            sun.intensity = baseSun * dark + flash * 1.2f;
            RenderSettings.ambientSkyColor = ambSky * dark + Color.white * flash * 0.5f;
            RenderSettings.ambientEquatorColor = ambEq * dark;
            RenderSettings.ambientGroundColor = ambGround * dark;
        }

    }
}
