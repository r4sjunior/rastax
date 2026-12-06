using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.Networking;

namespace Rastax
{
    // Trilha do jogo igual à versão web (js/musica.js): playlist "CryptoRastas Family" (Digitaldubs) no Audius.
    // Menu: o tema oficial ("Welcome the Crypto"). Cada fase toca a sua faixa em repetição; fases sem faixa
    // (ou se ela sumir da playlist) tocam outra ao acaso. Troca com crossfade de 1,6 s.
    // As faixas baixadas ficam guardadas no disco (persistentDataPath/musicas), então da segunda vez entram na hora.
    // Enquanto a faixa baixa (ou se o Audius não responder) toca a música gerada (Sound.cs).
    public class Musica : MonoBehaviour
    {
        const string API = "https://api.audius.co/v1", APP = "RASTAX";
        const float FADE = 1.6f;

        class Deck { public AudioSource src; public float gain, target; public string id; }
        readonly Deck[] decks = new Deck[2];
        Deck cur;
        public bool active, failed;
        public float volume = 1;          // volume final (geral × música × mudo), vem do Sound
        public Action<Faixa> onTrack = _ => { };
        public Action onActive = () => { }, onFail = () => { };

        string mode = "menu", song;
        readonly Dictionary<string, Faixa> byId = new Dictionary<string, Faixa>();
        readonly List<Faixa> pool = new List<Faixa>(), bag = new List<Faixa>();
        readonly Dictionary<string, AudioClip> loaded = new Dictionary<string, AudioClip>();
        string wanted; int errors; bool paused;
        string CacheDir => Path.Combine(Application.persistentDataPath, "musicas");

        void Awake()
        {
            for (int i = 0; i < 2; i++)
            {
                var s = gameObject.AddComponent<AudioSource>();
                s.loop = true; s.playOnAwake = false; s.volume = 0; s.priority = 0;
                decks[i] = new Deck { src = s };
            }
            // faixas conhecidas (js/levels/musicas.js); a playlist do Audius completa a sacola
            Add(Musicas.Menu);
            foreach (var f in Musicas.PorFase.Values) { Add(f); pool.Add(f); }
            StartCoroutine(LoadPlaylist());
        }
        void Add(Faixa f) { if (!byId.ContainsKey(f.id)) byId[f.id] = f; }

        [Serializable] class PlUser { public string name; }
        [Serializable] class PlTrack { public string id, title, permalink; public bool is_streamable = true, is_stream_gated; public PlUser user; }
        [Serializable] class PlTracks { public PlTrack[] data; }
        [Serializable] class PlId { public string id; }
        [Serializable] class PlIds { public PlId[] data; }

        IEnumerator LoadPlaylist()
        {
            string idUrl = $"{API}/playlists/by_permalink/digitaldubs/cryptorastas-family-playlist?app_name={APP}";
            using (var r = UnityWebRequest.Get(idUrl))
            {
                r.timeout = 12;
                yield return r.SendWebRequest();
                if (r.result != UnityWebRequest.Result.Success) yield break; // sem lista: usa as faixas conhecidas
                var ids = JsonUtility.FromJson<PlIds>(r.downloadHandler.text);
                if (ids?.data == null || ids.data.Length == 0) yield break;
                using (var t = UnityWebRequest.Get($"{API}/playlists/{ids.data[0].id}/tracks?app_name={APP}"))
                {
                    t.timeout = 12;
                    yield return t.SendWebRequest();
                    if (t.result != UnityWebRequest.Result.Success) yield break;
                    var tr = JsonUtility.FromJson<PlTracks>(t.downloadHandler.text);
                    if (tr?.data == null) yield break;
                    foreach (var x in tr.data)
                    {
                        if (string.IsNullOrEmpty(x.id) || !x.is_streamable || x.is_stream_gated || byId.ContainsKey(x.id)) continue;
                        if (System.Text.RegularExpressions.Regex.IsMatch(x.title ?? "", "welcome the crypto", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) continue;
                        var f = new Faixa(x.id, 0, (x.title ?? "").Trim(), x.user?.name ?? "", new string[0]);
                        Add(f); pool.Add(f);
                    }
                }
            }
        }

        // menu: tema · fase: a faixa dela (ou uma da sacola embaralhada)
        Faixa Pick()
        {
            if (mode == "menu") return Musicas.Menu;
            if (song != null && byId.TryGetValue(song, out var own)) return own;
            if (bag.Count == 0)
            {
                bag.AddRange(pool);
                for (int i = bag.Count - 1; i > 0; i--) { int j = UnityEngine.Random.Range(0, i + 1); (bag[i], bag[j]) = (bag[j], bag[i]); }
            }
            var f = bag[bag.Count - 1]; bag.RemoveAt(bag.Count - 1);
            return f;
        }

        public void SetMode(string m, string songId)
        {
            mode = m; song = songId;
            if (failed) return;
            // fase sem faixa: mantém a que já está tocando se ela não for o tema
            if (m != "menu" && songId == null && cur != null && cur.id != null && cur.id != Musicas.Menu.id) return;
            var next = Pick();
            if (next == null || (cur != null && cur.id == next.id) || wanted == next.id) return;
            StartCoroutine(Play(next));
        }

        IEnumerator Play(Faixa f)
        {
            wanted = f.id;
            if (!loaded.TryGetValue(f.id, out var clip))
            {
#if UNITY_WEBGL && !UNITY_EDITOR
                // navegador: sem disco; o próprio navegador guarda em cache. O Audius libera CORS (allow-origin *).
                using (var r = UnityWebRequestMultimedia.GetAudioClip($"{API}/tracks/{f.id}/stream?app_name={APP}", AudioType.MPEG))
                {
                    r.timeout = 90;
                    yield return r.SendWebRequest();
                    clip = r.result == UnityWebRequest.Result.Success ? DownloadHandlerAudioClip.GetContent(r) : null;
                    if (clip == null) Debug.LogWarning($"[música] {f.titulo}: {r.error}");
                }
                // no WebGL o navegador decodifica o MP3 depois: espera ficar pronto antes de medir a duração
                if (clip != null)
                {
                    if (clip.loadState == AudioDataLoadState.Unloaded) clip.LoadAudioData();
                    float t0 = Time.realtimeSinceStartup;
                    while ((clip.loadState == AudioDataLoadState.Loading || clip.loadState == AudioDataLoadState.Unloaded) && Time.realtimeSinceStartup - t0 < 30) yield return null;
                    if (clip.loadState == AudioDataLoadState.Failed) { Debug.LogWarning($"[música] {f.titulo}: não decodificou"); clip = null; }
                }
                if (clip == null || clip.length < 5) { Debug.LogWarning($"[música] {f.titulo}: clipe vazio ({(clip ? clip.length : 0)} s)"); TrackError(); yield break; }
#else
                Directory.CreateDirectory(CacheDir);
                string file = Path.Combine(CacheDir, f.id + ".mp3");
                if (!File.Exists(file) || new FileInfo(file).Length < 20000)
                {
                    string tmp = file + ".part";
                    using (var r = new UnityWebRequest($"{API}/tracks/{f.id}/stream?app_name={APP}", "GET", new DownloadHandlerFile(tmp) { removeFileOnAbort = true }, null))
                    {
                        r.timeout = 90;
                        yield return r.SendWebRequest();
                        if (r.result != UnityWebRequest.Result.Success) { Debug.LogWarning($"[música] {f.titulo}: {r.error}"); TrackError(); yield break; }
                    }
                    if (File.Exists(file)) File.Delete(file);
                    File.Move(tmp, file);
                }
                using (var r = UnityWebRequestMultimedia.GetAudioClip(new Uri(file).AbsoluteUri, AudioType.MPEG))
                {
                    ((DownloadHandlerAudioClip)r.downloadHandler).compressed = true;
                    yield return r.SendWebRequest();
                    clip = r.result == UnityWebRequest.Result.Success ? DownloadHandlerAudioClip.GetContent(r) : null;
                }
                if (clip == null || clip.length < 5) { Debug.LogWarning("[música] não abriu " + f.titulo); try { File.Delete(file); } catch { } TrackError(); yield break; }
#endif
                clip.name = f.titulo;
                loaded[f.id] = clip;
            }
            if (wanted != f.id || failed) yield break; // trocou de novo enquanto baixava
            wanted = null;
            var deck = decks[0] == cur ? decks[1] : decks[0];
            if (cur != null) cur.target = 0;
            deck.src.clip = clip; deck.id = f.id; deck.gain = 0; deck.target = 1;
            deck.src.Play();
            if (paused) deck.src.Pause();
            cur = deck;
            errors = 0;
            if (!active) { active = true; onActive(); }
            onTrack(f);
        }

        void TrackError()
        {
            wanted = null;
            if (++errors >= 3) { Fail(); return; }
            var next = Pick();
            if (next != null) StartCoroutine(Play(next));
        }

        void Fail()
        {
            if (failed) return;
            Debug.LogWarning("[música] Audius indisponível, usando a trilha gerada");
            failed = true; active = false;
            foreach (var d in decks) { d.src.Stop(); d.target = d.gain = 0; d.id = null; }
            cur = null;
            onFail();
        }

        public void Pause(bool p)
        {
            paused = p;
            foreach (var d in decks) { if (d.src.clip == null) continue; if (p) d.src.Pause(); else if (d == cur) d.src.UnPause(); }
        }

        // tempo (s) da faixa tocando agora, ou -1 (música gerada)
        public float SongTime => active && cur != null && cur.src.isPlaying ? cur.src.time : -1;
        public float SongBpm => active && cur != null && byId.TryGetValue(cur.id, out var f) ? f.bpm : 0;

        void Update()
        {
            float dt = Time.unscaledDeltaTime;
            foreach (var d in decks)
            {
                d.gain = Mathf.MoveTowards(d.gain, d.target, dt / FADE);
                d.src.volume = d.gain * volume;
                if (d != cur && d.gain <= 0 && d.src.isPlaying) { d.src.Stop(); d.src.clip = null; d.id = null; }
            }
        }
    }
}
