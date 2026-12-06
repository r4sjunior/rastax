using System.Collections;
using System.Diagnostics;
using System.IO;
using System.Text;
using UnityEngine;
using Debug = UnityEngine.Debug;

namespace Rastax
{
    // Teste automático: RASTAX.exe -rastaxtest -rastaxout <pasta>
    // Gera as 23 fases (medindo o tempo), carrega o rasta, tira capturas e corre com um piloto automático.
    public partial class Game
    {
        bool autopilot, apSlide; int apIdx; float apJumpHold;
        readonly StringBuilder report = new StringBuilder();

        static string Arg(string name)
        {
            var a = System.Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length; i++) if (a[i] == name) return i + 1 < a.Length ? a[i + 1] : "";
            return null;
        }

        void Start()
        {
            if (Arg("-rastaxtest") != null) StartCoroutine(SelfTest(Arg("-rastaxout") ?? Application.persistentDataPath));
        }

        void Log(string s) { report.AppendLine(s); Debug.Log("RASTAX-TEST " + s); }

        IEnumerator Shot(string dir, string name)
        {
            yield return new WaitForEndOfFrame();
            var tex = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(dir, name + ".jpg"), tex.EncodeToJPG(85));
            Destroy(tex);
            Log("captura " + name);
        }

        IEnumerator SelfTest(string dir)
        {
            Directory.CreateDirectory(dir);
            PlayerPrefs.SetInt(P + "rastax.intro", 1);
            Log($"tela {Screen.width}x{Screen.height} · {SystemInfo.graphicsDeviceName}");
            // todas as fases
            for (int i = 0; i < Levels.All.Count; i++)
            {
                var sw = Stopwatch.StartNew();
                LoadFase(i);
                sw.Stop();
                var lv = Levels.All[i];
                Log($"{lv.Label} {lv.nome}: {sw.ElapsedMilliseconds} ms · colisores {level.boxes.Count} · sementes {level.seeds.Count} · CPs {level.checkpoints.Count} · letras {level.letters.Count} · percurso {level.length:0} m · alvo {level.par:0} s · chegada {(level.finish != null ? "ok" : "FALTA")}");
                yield return null;
            }
            LoadFase(0);
            float t0 = Time.time;
            while (state != State.Title && Time.time - t0 < 40) yield return null;
            File.WriteAllBytes(Path.Combine(dir, "cripto0.png"), CryptoTex.All[0].EncodeToPNG());
            Log($"rasta carregado: {(player.rig != null ? "sim" : "NÃO")} em {Time.time - t0:0.0} s · estado {state}");
            t0 = Time.time;
            while (!snd.ext.active && !snd.ext.failed && Time.time - t0 < 90) yield return null;
            Log($"música do menu: {(snd.ext.active ? nowPlaying?.titulo + " em " + (Time.time - t0).ToString("0.0") + " s" : "FALHOU (música gerada)")}");
            yield return new WaitForSeconds(1.5f);
            yield return Shot(dir, "1-titulo");
            Log("parado no título, clipes: " + (player.rig != null ? player.rig.ActiveStates() : "-"));
            var mur = Murals.Make(Musicas.PorFase[1].murais, 7);
            for (int i = 0; i < 2; i++) File.WriteAllBytes(Path.Combine(dir, $"mural{i}.png"), mur[i].EncodeToPNG());
            OpenSub(Sub.Settings); yield return new WaitForSeconds(0.3f); yield return Shot(dir, "1b-config");
            OpenSub(Sub.Credits); yield return new WaitForSeconds(0.3f); yield return Shot(dir, "1c-creditos");
            CloseSub();
            PlayerPrefs.DeleteKey(P + "rastax.seen.f" + Lv.RankId);
            StartGame();
            yield return new WaitForSeconds(1.2f);
            if (storyLines != null) { yield return Shot(dir, "1d-abertura"); while (storyLines != null) AdvanceStory(); }
            yield return new WaitForSeconds(1.2f);
            t0 = Time.time;
            while (nowPlaying?.id != Musicas.Da(Lv)?.id && Time.time - t0 < 60) yield return null;
            Log($"música da fase: {nowPlaying?.titulo} ({nowPlaying?.artista}) em {Time.time - t0:0.0} s · tempo na faixa {snd.ext.SongTime:0.0} s");
            yield return Shot(dir, "2-largada");
            autopilot = true; apIdx = 0;
            for (int k = 0; k < 16; k++)
            {
                yield return new WaitForSeconds(8);
                Log($"t={runTime:0.0}s pos={player.pos} chão={(player.ground != null)} trecho {apIdx}/{level.pathPts.Count} ({(apIdx < level.pathTag.Count ? level.pathTag[apIdx] : "-")}) · CP {cpIndex + 1}/{level.checkpoints.Count} · sementes {seedsGot} · quedas {falls} · estado {state}");
                if (k == 1) yield return Shot(dir, "3-corrida");
                if (k == 6 || k == 8) yield return Shot(dir, "3d-trecho-novo-" + k);
                if (k == 2) { SetPause(true); yield return new WaitForSeconds(0.3f); yield return Shot(dir, "3b-pausa"); SetPause(false); }
                if (state == State.Finish) { yield return new WaitForSeconds(1.5f); yield return Shot(dir, "3c-chegada"); }
                if (state != State.Play) break;
            }
            autopilot = false;

            foreach (int fi in new[] { 3, 4, 8, Levels.BonusIndex, Levels.BlockchainIndex })
            {
                LoadFase(fi);
                if (fi == Levels.BonusIndex || fi == Levels.BlockchainIndex) { ResetRun(); state = State.Play; } else { StartGame(); while (storyLines != null) AdvanceStory(); }
                if (fi == Levels.BlockchainIndex) { yield return new WaitForSeconds(1.5f); yield return Shot(dir, "4-blockchain-largada"); }
                autopilot = true; apIdx = 0;
                yield return new WaitForSeconds(fi == Levels.BlockchainIndex ? 9 : 5);
                Log($"{Lv.Label}: pos={player.pos} trecho {apIdx} · quedas {falls}");
                yield return Shot(dir, "4-" + Lv.id);
                if (fi == 3)
                {
                    // deslize: o piloto aperta C assim que estiver no chão e embalado
                    apSlide = true; float ts = Time.time;
                    while (!player.sliding && Time.time - ts < 6) yield return null;
                    apSlide = false;
                    yield return new WaitForSeconds(0.15f);
                    Log($"deslize: {(player.sliding ? "SIM" : "NÃO")} · altura {player.h:0.00} · vel {player.hs:0.0} · clipes {player.rig?.ActiveStates()}");
                    yield return Shot(dir, "4b-deslize");
                    yield return new WaitForSeconds(1.2f);
                    Log($"depois do deslize: deslizando={player.sliding} · altura {player.h:0.00}");
                }
                autopilot = false;
            }
            BackToTitle();
            LoadFase(Levels.BlockchainIndex); yield return new WaitForSeconds(1.5f);
            Log($"menu no BLOCKCHAIN: trancado={Locked(faseIdx)} · {LockText(Lv)}");
            yield return Shot(dir, "5-blockchain-menu");
            File.WriteAllText(Path.Combine(dir, "relatorio.txt"), report.ToString());
            yield return new WaitForSeconds(0.5f);
            Application.Quit();
        }

        // piloto automático simples: segue os pontos do percurso, corre e pula na borda
        PlayerInput AutoPilot(float dt)
        {
            var p = new PlayerInput { sprint = true };
            if (apSlide && player.ground != null && player.hs > 4) p.slidePressed = true;
            var pts = level.pathPts;
            if (pts.Count == 0) return p;
            var pos = player.pos;
            // avança o alvo quando passa perto
            while (apIdx < pts.Count - 1 && new Vector2(pts[apIdx].x - pos.x, pts[apIdx].z - pos.z).magnitude < 2.5f) apIdx++;
            for (int i = apIdx + 1; i < Mathf.Min(pts.Count, apIdx + 4); i++)
                if (new Vector2(pts[i].x - pos.x, pts[i].z - pos.z).magnitude < new Vector2(pts[apIdx].x - pos.x, pts[apIdx].z - pos.z).magnitude) apIdx = i;
            Vector3 target = apIdx < pts.Count ? pts[apIdx] : level.finish.pos;
            var d = new Vector3(target.x - pos.x, 0, target.z - pos.z);
            if (d.sqrMagnitude < 0.01f) return p;
            d.Normalize();
            float fx = Mathf.Sin(camYaw), fz = Mathf.Cos(camYaw), rx = Mathf.Cos(camYaw), rz = -Mathf.Sin(camYaw);
            p.y = d.x * fx + d.z * fz; p.x = d.x * rx + d.z * rz;
            // pula se não há chão logo à frente
            if (player.ground != null)
            {
                var a = pos + d * 1.1f;
                bool support = false;
                foreach (var b in level.boxes)
                    if (a.x > b.min.x && a.x < b.max.x && a.z > b.min.z && a.z < b.max.z && b.max.y > pos.y - 1.2f && b.max.y < pos.y + 0.6f) { support = true; break; }
                if (!support) { p.jumpPressed = true; apJumpHold = 0.35f; }
            }
            if (apJumpHold > 0) { apJumpHold -= dt; p.jump = true; }
            return p;
        }
    }
}
