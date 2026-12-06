using System;
using UnityEngine;

namespace Rastax
{
    // Recria os efeitos de js/audio.js (Web Audio) gravando em AudioClip: osciladores com rampa exponencial,
    // ruído filtrado (biquad), sirene e o eco dub (delay 0,5 s com filtro no retorno) da versão web.
    public class SfxSynth
    {
        public const int SR = 44100;
        readonly float[] dry, send;
        readonly int n;
        static readonly System.Random rng = new System.Random(11);

        public SfxSynth(float dur) { n = Mathf.CeilToInt(dur * SR); dry = new float[n]; send = new float[n]; }

        public static float Mtof(float m) => 440f * Mathf.Pow(2, (m - 69) / 12f);

        // envelope da web: 0,0001 → pico (exponencial em a) → 0,0001 (exponencial em dec)
        static float Env(float t, float a, float peak, float dec)
        {
            if (t < 0) return 0;
            if (t < a) return 0.0001f * Mathf.Pow(peak / 0.0001f, t / a);
            float u = (t - a) / dec;
            if (u >= 1) return 0;
            return peak * Mathf.Pow(0.0001f / peak, u);
        }
        static float Ramp(float t, float f0, float f1, float dur) => t >= dur ? f1 : f0 * Mathf.Pow(f1 / f0, t / dur);
        static float Wave(string type, float ph)
        {
            float x = ph - Mathf.Floor(ph);
            switch (type)
            {
                case "square": return x < 0.5f ? 1 : -1;
                case "sawtooth": return x * 2 - 1;
                case "triangle": return x < 0.5f ? x * 4 - 1 : 3 - x * 4;
                default: return Mathf.Sin(ph * Mathf.PI * 2);
            }
        }
        void Put(int i, float v, float sendAmt) { dry[i] += v; if (sendAmt > 0) send[i] += v * sendAmt; }

        public SfxSynth Tone(string type, float f0, float f1, float dur, float vol, float sendAmt = 0, float delay = 0)
        {
            int i0 = (int)(delay * SR), i1 = Mathf.Min(n, i0 + (int)((dur + 0.06f) * SR));
            double ph = 0;
            for (int i = i0; i < i1; i++)
            {
                float t = (i - i0) / (float)SR;
                ph += Ramp(t, f0, f1, dur) / SR;
                Put(i, Wave(type, (float)ph) * Env(t, 0.005f, vol, dur), sendAmt);
            }
            return this;
        }

        // ruído filtrado (frequência pode varrer de f0 a f1); a = ataque
        public SfxSynth Burst(float f0, string ftype, float dur, float vol, float q = 1, float f1 = -1, float a = 0.004f, float delay = 0)
        {
            if (f1 < 0) f1 = f0;
            var bq = new Biquad();
            int i0 = (int)(delay * SR), i1 = Mathf.Min(n, i0 + (int)((a + dur + 0.05f) * SR));
            for (int i = i0; i < i1; i++)
            {
                float t = (i - i0) / (float)SR;
                if ((i - i0) % 32 == 0) bq.Set(ftype, Ramp(t, f0, f1, dur), q);
                float x = (float)(rng.NextDouble() * 2 - 1);
                Put(i, bq.Run(x) * Env(t, a, vol, dur), 0);
            }
            return this;
        }

        public SfxSynth Siren(float dur = 1.2f, float vol = 0.16f, float delay = 0)
        {
            var lp = new Biquad(); lp.Set("lowpass", 2400, 1);
            int i0 = (int)(delay * SR), i1 = Mathf.Min(n, i0 + (int)((dur + 0.1f) * SR));
            double ph = 0, lph = 0;
            for (int i = i0; i < i1; i++)
            {
                float t = (i - i0) / (float)SR;
                lph += (5 + 4 * Mathf.Min(1, t / dur)) / SR;
                float f = Ramp(t, 500, 900, dur) + Mathf.Sin((float)lph * Mathf.PI * 2) * 140;
                ph += f / SR;
                Put(i, lp.Run(Wave("square", (float)ph)) * Env(t, 0.03f, vol, dur), 0.8f);
            }
            return this;
        }

        // seno com vibrato rápido (bounce da web)
        public SfxSynth Wobble(float f0, float f1, float dur, float vol, float lfo, float depth, float sendAmt)
        {
            int i1 = Mathf.Min(n, (int)((dur + 0.15f) * SR));
            double ph = 0;
            for (int i = 0; i < i1; i++)
            {
                float t = i / (float)SR;
                ph += (Ramp(t, f0, f1, dur) + Mathf.Sin(t * lfo * Mathf.PI * 2) * depth) / SR;
                Put(i, Mathf.Sin((float)ph * Mathf.PI * 2) * Env(t, 0.005f, vol, 0.45f), sendAmt);
            }
            return this;
        }

        // mistura final: barramento de efeitos (0,75) + eco dub (delay 0,5 s, retorno 0,45, LP 1700 / HP 280, molhado 0,55)
        public AudioClip Clip(string name)
        {
            var o = new float[n];
            int D = (int)(0.5f * SR);
            var buf = new float[n];
            var lp = new Biquad(); lp.Set("lowpass", 1700, 0.707f);
            var hp = new Biquad(); hp.Set("highpass", 280, 0.707f);
            var fbk = new float[n];
            for (int i = 0; i < n; i++)
            {
                buf[i] = send[i] + 0.45f * (i >= 1 ? fbk[i - 1] : 0);
                float delayed = i >= D ? buf[i - D] : 0;
                float f = hp.Run(lp.Run(delayed));
                fbk[i] = f;
                o[i] = dry[i] * 0.75f + f * 0.55f;
            }
            // corrige o atraso de 1 amostra do retorno (fb vai junto com o envio para a mesma linha)
            float peak = 0;
            for (int i = 0; i < n; i++) peak = Mathf.Max(peak, Mathf.Abs(o[i]));
            float k = peak > 0.95f ? 0.95f / peak : 1; // como o compressor da web: não estoura
            for (int i = 0; i < n; i++) o[i] *= k;
            var c = AudioClip.Create(name, n, 1, SR, false);
            c.SetData(o, 0);
            return c;
        }

        // filtro biquad (fórmulas RBJ, como o BiquadFilterNode)
        class Biquad
        {
            float b0, b1, b2, a1, a2, x1, x2, y1, y2;
            public void Set(string type, float f, float q)
            {
                f = Mathf.Clamp(f, 10, SR * 0.45f);
                float w = 2 * Mathf.PI * f / SR, cs = Mathf.Cos(w), al = Mathf.Sin(w) / (2 * Mathf.Max(q, 0.0001f));
                float a0;
                switch (type)
                {
                    case "highpass": b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; break;
                    case "bandpass": b0 = al; b1 = 0; b2 = -al; break;
                    default: b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; break;
                }
                a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al;
                b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
            }
            public float Run(float x)
            {
                float y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
                x2 = x1; x1 = x; y2 = y1; y1 = y;
                return y;
            }
        }
    }
}
