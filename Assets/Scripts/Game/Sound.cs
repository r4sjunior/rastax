using System;
using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    // Todo o som é gerado no código (como js/audio.js): efeitos sintetizados e duas trilhas em loop —
    // reggae one-drop no menu e drum & bass a 174 BPM na corrida (o baixo abre com a velocidade).
    public class Sound : MonoBehaviour
    {
        const int SR = 22050;
        readonly Dictionary<string, AudioClip> clips = new Dictionary<string, AudioClip>();
        AudioSource[] pool; int next;
        AudioSource musicA, musicB; AudioClip menuClip, runClip, runBassClip; AudioSource bassSrc;
        public bool muted; public float vol = 1, musicVol = 0.6f, sfxVol = 1;
        float intensity, procGain = 1;
        public Musica ext;   // trilha do Audius (igual à versão web); a gerada fica de reserva
        static readonly System.Random rng = new System.Random(7);

        void Awake()
        {
            pool = new AudioSource[12];
            for (int i = 0; i < pool.Length; i++) { pool[i] = gameObject.AddComponent<AudioSource>(); pool[i].playOnAwake = false; }
            musicA = gameObject.AddComponent<AudioSource>(); musicA.loop = true; musicA.playOnAwake = false;
            bassSrc = gameObject.AddComponent<AudioSource>(); bassSrc.loop = true; bassSrc.playOnAwake = false;
            Build();
            ext = gameObject.AddComponent<Musica>();
        }

        // ---------- síntese ----------
        static float Noise() => (float)(rng.NextDouble() * 2 - 1);
        static AudioClip Make(string name, float dur, Func<float, float> f)
        {
            int n = Mathf.CeilToInt(dur * SR);
            var data = new float[n];
            for (int i = 0; i < n; i++) data[i] = Mathf.Clamp(f(i / (float)SR), -1, 1);
            var c = AudioClip.Create(name, n, 1, SR, false);
            c.SetData(data, 0);
            return c;
        }
        static float Env(float t, float a, float d) => t < a ? t / a : Mathf.Exp(-(t - a) / d);
        static float Sq(float ph) => Mathf.Repeat(ph, 1) < 0.5f ? 1 : -1;
        static float Saw(float ph) => Mathf.Repeat(ph, 1) * 2 - 1;
        static float Tri(float ph) { float x = Mathf.Repeat(ph, 1); return x < 0.5f ? x * 4 - 1 : 3 - x * 4; }
        static float Sweep(float t, float f0, float f1, float dur) => f0 * dur * (Mathf.Pow(f1 / f0, t / dur) - 1) / Mathf.Log(f1 / f0);

        void Build()
        {
            // efeitos iguais aos da versão web (js/audio.js → jump, land, collect, fall, letter…)
            clips["jump"] = new SfxSynth(0.3f).Tone("triangle", 260, 620, 0.13f, 0.22f).Burst(1800, "bandpass", 0.12f, 0.12f).Clip("jump");
            clips["vault"] = new SfxSynth(0.3f).Burst(900, "bandpass", 0.18f, 0.15f).Clip("vault");
            clips["slide"] = new SfxSynth(0.6f).Burst(2200, "bandpass", 0.45f, 0.2f, 1.2f, 500, 0.01f).Clip("slide");
            clips["land"] = new SfxSynth(0.35f).Burst(380, "lowpass", 0.2f, 0.55f).Tone("sine", 110, 45, 0.16f, 0.5f).Clip("land");
            clips["step"] = new SfxSynth(0.1f).Burst(850, "lowpass", 0.05f, 0.09f).Clip("step");
            clips["climb"] = new SfxSynth(0.6f).Burst(300, "bandpass", 0.45f, 0.16f, 2, 1400, 0.05f).Clip("climb");
            clips["bounce"] = new SfxSynth(1.8f).Wobble(140, 720, 0.35f, 0.35f, 18, 40, 0.4f).Clip("bounce");
            clips["trampoline"] = new SfxSynth(1.8f).Tone("triangle", 90, 420, 0.32f, 0.3f, 0.3f).Burst(500, "lowpass", 0.12f, 0.2f).Clip("trampoline");
            // semente: duas notas (oitava) que sobem na escala pentatônica a cada semente seguida
            for (int k = 0; k < PENTA.Length; k++)
            {
                float f = SfxSynth.Mtof(81 + PENTA[k]), f2 = SfxSynth.Mtof(93 + PENTA[k]);
                clips["collect" + k] = new SfxSynth(1.6f).Tone("sine", f, f, 0.35f, 0.2f, 0.3f).Tone("sine", f2, f2, 0.35f, 0.2f, 0.3f, 0.06f).Clip("collect" + k);
            }
            clips["collect"] = clips["collect0"];
            clips["checkpoint"] = new SfxSynth(2.4f).Siren(1.0f, 0.13f).Tone("sine", 660, 990, 0.3f, 0.15f, 0.4f).Clip("checkpoint");
            // queda / morte: o assobio descendo de 700 para 70 Hz, com eco
            clips["fall"] = new SfxSynth(2.4f).Tone("sine", 700, 70, 0.9f, 0.22f, 0.3f).Clip("fall");
            {
                var fx = new SfxSynth(3.2f).Siren(1.8f, 0.16f);
                int[] nn = { 0, 3, 7, 12, 15, 19 };
                for (int i = 0; i < nn.Length; i++) { float f = SfxSynth.Mtof(69 + nn[i]); fx.Tone("triangle", f, f * 1.001f, 0.4f, 0.17f, 0.4f, i * 0.11f); }
                clips["finish"] = fx.Clip("finish");
            }
            clips["click"] = new SfxSynth(0.12f).Tone("square", 900, 600, 0.05f, 0.06f).Clip("click");
            clips["back"] = new SfxSynth(0.12f).Tone("square", 600, 380, 0.06f, 0.05f).Clip("back");
            {
                var fx = new SfxSynth(2.4f);
                int[] nn = { 0, 4, 7, 12, 16 };
                for (int i = 0; i < nn.Length; i++) { float f = SfxSynth.Mtof(76 + nn[i]); fx.Tone("sine", f, f * 1.002f, 0.55f, 0.16f, 0.5f, i * 0.07f); }
                float b = SfxSynth.Mtof(52); fx.Tone("triangle", b, b, 0.6f, 0.12f);
                clips["letter"] = fx.Clip("letter");
            }
            {
                var fx = new SfxSynth(3.4f);
                float[,] seq = { { 0, 0 }, { 4, 0.14f }, { 7, 0.28f }, { 12, 0.42f }, { 7, 0.62f }, { 12, 0.76f }, { 16, 0.9f }, { 19, 1.1f } };
                for (int i = 0; i < seq.GetLength(0); i++)
                {
                    float a = SfxSynth.Mtof(67 + seq[i, 0]), b = SfxSynth.Mtof(79 + seq[i, 0]);
                    fx.Tone("sawtooth", a, a, 0.35f, 0.07f, 0.3f, seq[i, 1]).Tone("sine", b, b, 0.4f, 0.1f, 0.4f, seq[i, 1]);
                }
                fx.Siren(1.4f, 0.1f);
                clips["word"] = fx.Clip("word");
            }
            {
                var fx = new SfxSynth(3.4f);
                int[] nn = { 0, 7, 12, 16, 19, 24 };
                for (int i = 0; i < nn.Length; i++) { float f = SfxSynth.Mtof(60 + nn[i]); fx.Tone("triangle", f, f * 1.003f, 1.2f, 0.12f, 0.6f, i * 0.09f); }
                clips["unlock"] = fx.Clip("unlock");
            }
            {
                var fx = new SfxSynth(0.9f);
                for (int i = 0; i < 3; i++) { fx.Tone("square", 880, 880, 0.12f, 0.1f, 0, i * 0.24f); fx.Tone("square", 660, 660, 0.12f, 0.1f, 0, i * 0.24f + 0.12f); }
                clips["drone"] = fx.Clip("drone");
            }
            clips["laser"] = new SfxSynth(1.6f).Tone("sawtooth", 2400, 180, 0.3f, 0.14f, 0.3f).Burst(3000, "highpass", 0.15f, 0.12f).Clip("laser");
            clips["tile"] = new SfxSynth(0.45f).Burst(1400, "bandpass", 0.18f, 0.25f, 2).Tone("sine", 150, 50, 0.3f, 0.2f).Clip("tile");
            clips["thunder"] = Make("thunder", 2.5f, t => { float lp = Noise() * 0.5f + Mathf.Sin(t * 40) * 0.3f; return lp * 0.5f * Env(t, 0.05f, 0.8f); });

            menuClip = Reggae();
            BuildDnb(out runClip, out runBassClip);
        }

        // ---------- trilhas ----------
        static float Kick(float t) => t < 0 ? 0 : Mathf.Sin(2 * Mathf.PI * Sweep(t, 150, 45, 0.25f)) * Env(t, 0.001f, 0.09f);
        static float Snare(float t) => t < 0 ? 0 : (Noise() * 0.7f + Mathf.Sin(2 * Mathf.PI * 190 * t) * 0.3f) * Env(t, 0.001f, 0.07f);
        static float Hat(float t) => t < 0 ? 0 : Noise() * Env(t, 0.0005f, 0.012f);
        static float MidiF(int m) => 440f * Mathf.Pow(2, (m - 69) / 12f);

        AudioClip Reggae()
        {
            const float bpm = 76; float beat = 60 / bpm; int bars = 4; float dur = bars * 4 * beat;
            int[] roots = { 45, 45, 50, 52 }; // Am Am Dm Em
            return Make("menu", dur, t =>
            {
                float bt = t / beat; int bar = (int)(bt / 4) % bars; float inBar = bt % 4;
                float s = 0;
                // one drop: bumbo + aro no tempo 3
                s += Kick((inBar - 2) * beat) * 0.6f;
                s += Snare((inBar - 2) * beat) * 0.25f;
                // chimbal em colcheias suingadas
                float e8 = inBar * 2; float sw = e8 % 1; s += Hat(sw * beat * 0.5f) * 0.08f;
                // skank: acorde curto no contratempo
                float off = (inBar % 1) - 0.5f;
                if (off >= 0 && off < 0.25f)
                {
                    int r = roots[bar] + 12;
                    float ct = off * beat;
                    float ch = Sq(MidiF(r) * t) + Sq(MidiF(r + 3) * t) + Sq(MidiF(r + 7) * t);
                    s += ch * 0.035f * Env(ct, 0.003f, 0.05f);
                }
                // baixo grave e redondo
                float[] pat = { 0, 0, 7, 5, 3, 0, -2, 0 };
                int step = (int)(inBar * 2);
                float bn = MidiF(roots[bar] - 12 + (int)pat[step]);
                float bl = (inBar * 2) % 1 * beat * 0.5f;
                s += Mathf.Sin(2 * Mathf.PI * bn * t) * 0.32f * Env(bl, 0.01f, 0.25f);
                return s * 0.9f;
            });
        }

        void BuildDnb(out AudioClip drums, out AudioClip bass)
        {
            const float bpm = 174; float beat = 60 / bpm; int bars = 4; float dur = bars * 4 * beat;
            int[] roots = { 38, 38, 41, 36 };
            drums = Make("dnb", dur, t =>
            {
                float bt = t / beat; float inBar = bt % 4;
                float s = 0;
                // two-step: bumbo no 1 e no "e" do 3, caixa no 2 e no 4
                s += Kick(inBar * beat) * 0.7f + Kick((inBar - 2.5f) * beat) * 0.6f;
                s += Snare((inBar - 1) * beat) * 0.4f + Snare((inBar - 3) * beat) * 0.4f;
                s += Hat((inBar * 2 % 1) * beat * 0.5f) * 0.1f;
                int bar = (int)(bt / 4) % bars;
                float pad = Saw(MidiF(roots[bar] + 24) * t) + Saw(MidiF(roots[bar] + 27) * t * 1.003f) + Saw(MidiF(roots[bar] + 31) * t * 0.997f);
                s += pad * 0.012f;
                return s;
            });
            bass = Make("dnb-baixo", dur, t =>
            {
                float bt = t / beat; int bar = (int)(bt / 4) % bars; float inBar = bt % 4;
                float f = MidiF(roots[bar]);
                float reese = Saw(f * t) + Saw(f * 1.01f * t);
                float lfo = 0.6f + 0.4f * Mathf.Sin(t * 2 * Mathf.PI * 0.5f);
                return reese * 0.18f * lfo * (inBar < 3.5f ? 1 : 0.4f);
            });
        }

        // ---------- interface ----------
        static readonly int[] PENTA = { 0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24 };
        int combo; float comboT = -10;
        // semente: cada uma seguida (menos de 1,6 s) sobe uma nota, como na web
        public void Collect()
        {
            if (Time.time - comboT > 1.6f) combo = 0;
            comboT = Time.time;
            Play("collect" + Mathf.Min(combo, PENTA.Length - 1));
            combo++;
        }

        public void Play(string name, float volume = 1, float pitch = 1)
        {
            if (muted || !clips.TryGetValue(name, out var c)) return;
            var src = pool[next]; next = (next + 1) % pool.Length;
            src.pitch = pitch; src.volume = volume * vol * sfxVol;
            src.PlayOneShot(c);
        }

        // which: trilha gerada (menu / run) · song: id da faixa da fase no Audius
        public void SetMusic(string which, string song = null)
        {
            ext.SetMode(which == "menu" ? "menu" : "fase", song);
            var c = which == "run" ? runClip : menuClip;
            if (musicA.clip != c) { musicA.clip = c; musicA.Play(); }
            if (which == "run") { if (bassSrc.clip != runBassClip) { bassSrc.clip = runBassClip; bassSrc.timeSamples = musicA.timeSamples; bassSrc.Play(); } }
            else { bassSrc.Stop(); bassSrc.clip = null; }
        }
        public void Intensity(float k) { intensity = k; }
        public void Pause(bool p)
        {
            ext.Pause(p);
            if (p) { musicA.Pause(); bassSrc.Pause(); } else { musicA.UnPause(); bassSrc.UnPause(); }
        }

        void Update()
        {
            float m = muted ? 0 : vol * musicVol;
            ext.volume = m * 1.25f;
            // com a faixa do Audius tocando, a música gerada some em ~1,5 s
            procGain = Mathf.MoveTowards(procGain, ext.active ? 0 : 1, Time.unscaledDeltaTime / 1.5f);
            musicA.volume = m * 0.8f * procGain;
            bassSrc.volume = m * Mathf.Lerp(0.25f, 1f, intensity) * procGain;
            if (bassSrc.isPlaying && Mathf.Abs(bassSrc.timeSamples - musicA.timeSamples) > SR / 10) bassSrc.timeSamples = musicA.timeSamples;
        }
    }
}
