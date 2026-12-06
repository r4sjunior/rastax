using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    // Céu, luz e névoa de cada clima (mesmos valores da versão web, js/levels/themes.js).
    public class Theme
    {
        public string name;
        public Color zen, mid, hor, low, glow; public float disc;
        public Vector3 sunDir; public Color sun; public float sunInt;
        public Color hemiSky, hemiGround; public float hemiInt;
        public Color rim;
        public Color fog; public float fogNear, fogFar, exposure;
        public Color window; public float windowInt;
        public Color mountTop, mountBot;

        public Theme Mix(Theme b, float k)
        {
            var o = (Theme)MemberwiseClone();
            o.zen = Color.Lerp(zen, b.zen, k); o.mid = Color.Lerp(mid, b.mid, k); o.hor = Color.Lerp(hor, b.hor, k);
            o.low = Color.Lerp(low, b.low, k); o.glow = Color.Lerp(glow, b.glow, k); o.disc = Mathf.Lerp(disc, b.disc, k);
            o.sunDir = Vector3.Lerp(sunDir, b.sunDir, k); o.sun = Color.Lerp(sun, b.sun, k); o.sunInt = Mathf.Lerp(sunInt, b.sunInt, k);
            o.hemiSky = Color.Lerp(hemiSky, b.hemiSky, k); o.hemiGround = Color.Lerp(hemiGround, b.hemiGround, k); o.hemiInt = Mathf.Lerp(hemiInt, b.hemiInt, k);
            o.rim = Color.Lerp(rim, b.rim, k);
            o.fog = Color.Lerp(fog, b.fog, k); o.fogNear = Mathf.Lerp(fogNear, b.fogNear, k); o.fogFar = Mathf.Lerp(fogFar, b.fogFar, k);
            o.exposure = Mathf.Lerp(exposure, b.exposure, k);
            return o;
        }
    }

    public static class Themes
    {
        static Color V(float r, float g, float b) => new Color(r, g, b);
        static Color H(int hex) => new Color(((hex >> 16) & 255) / 255f, ((hex >> 8) & 255) / 255f, (hex & 255) / 255f);
        public static Color S(string s) { ColorUtility.TryParseHtmlString(s, out var c); return c; }

        static Theme T(string name, Color zen, Color mid, Color hor, Color low, Color glow, float disc,
            float sx, float sy, float sz, int sun, float sunInt, int hemiSky, int hemiGround, float hemiInt, int rim,
            int fog, float fogNear, float fogFar, float exposure, int window, float windowInt, string mTop, string mBot)
            => new Theme
            {
                name = name, zen = zen, mid = mid, hor = hor, low = low, glow = glow, disc = disc,
                sunDir = new Vector3(sx, sy, sz).normalized, sun = H(sun), sunInt = sunInt,
                hemiSky = H(hemiSky), hemiGround = H(hemiGround), hemiInt = hemiInt, rim = H(rim),
                fog = H(fog), fogNear = fogNear, fogFar = fogFar, exposure = exposure,
                window = H(window), windowInt = windowInt, mountTop = S(mTop), mountBot = S(mBot),
            };

        public static readonly Dictionary<string, Theme> All = new Dictionary<string, Theme>
        {
            ["pordosol"] = T("Pôr do sol", V(0.13f, 0.15f, 0.38f), V(0.80f, 0.40f, 0.42f), V(1.0f, 0.68f, 0.40f), V(0.36f, 0.20f, 0.28f), V(1.0f, 0.50f, 0.22f), 1,
                0.8f, 0.2f, 0.55f, 0xffc596, 3.3f, 0x9fb0ff, 0x6b4a3a, 0.85f, 0x8fb0ff, 0xdd9077, 80, 380, 1.0f, 0xffb070, 1.5f, "#5d3a58", "#2b1c30"),
            ["crepusculo"] = T("Crepúsculo", V(0.16f, 0.20f, 0.52f), V(0.62f, 0.40f, 0.72f), V(1.0f, 0.62f, 0.70f), V(0.30f, 0.22f, 0.40f), V(1.0f, 0.55f, 0.65f), 0.7f,
                -0.7f, 0.1f, 0.65f, 0xffb6c8, 2.4f, 0x9fa8ff, 0x6a4060, 1.0f, 0x80c8ff, 0xc888a8, 70, 360, 1.05f, 0xffc890, 1.9f, "#5a3c70", "#251a38"),
            ["noite"] = T("Noite", V(0.02f, 0.03f, 0.10f), V(0.06f, 0.08f, 0.22f), V(0.20f, 0.16f, 0.34f), V(0.06f, 0.05f, 0.10f), V(0.55f, 0.65f, 1.0f), 0.35f,
                -0.5f, 0.45f, 0.6f, 0x9fb4ff, 1.5f, 0x4a5aa8, 0x2a1e30, 0.9f, 0xff70c8, 0x1c1a3a, 60, 330, 1.15f, 0xffc480, 2.6f, "#1d1a3a", "#0b0a16"),
            ["lua"] = T("Lua cheia", V(0.01f, 0.03f, 0.12f), V(0.04f, 0.10f, 0.28f), V(0.12f, 0.22f, 0.42f), V(0.03f, 0.05f, 0.12f), V(0.85f, 0.92f, 1.0f), 0.9f,
                0.4f, 0.38f, -0.82f, 0xb8ccff, 1.7f, 0x3a5ab0, 0x18203a, 0.85f, 0x70a8ff, 0x0e1a36, 50, 300, 1.2f, 0x9fd0ff, 1.4f, "#14203e", "#060a16"),
            ["aurora"] = T("Amanhecer", V(0.30f, 0.45f, 0.80f), V(0.75f, 0.62f, 0.80f), V(1.0f, 0.80f, 0.62f), V(0.45f, 0.38f, 0.48f), V(1.0f, 0.75f, 0.55f), 1,
                -0.7f, 0.18f, -0.6f, 0xffd9b8, 3.0f, 0xb8c8ff, 0x7a6060, 1.0f, 0xffb0d0, 0xe6c2c0, 90, 420, 0.95f, 0xffd6a0, 0.7f, "#8a7aa0", "#4a3e58"),
            ["tempestade"] = T("Tempestade", V(0.10f, 0.11f, 0.15f), V(0.25f, 0.25f, 0.32f), V(0.42f, 0.40f, 0.45f), V(0.15f, 0.14f, 0.18f), V(0.6f, 0.65f, 0.8f), 0.15f,
                0.3f, 0.55f, -0.7f, 0xc8d4ff, 1.8f, 0x8a96b8, 0x3a3438, 1.0f, 0x9ad0ff, 0x4a4a5a, 45, 260, 1.05f, 0xffe0a0, 1.9f, "#33323f", "#17161d"),
            ["chuva"] = T("Chuva", V(0.08f, 0.12f, 0.13f), V(0.18f, 0.26f, 0.27f), V(0.30f, 0.40f, 0.40f), V(0.10f, 0.14f, 0.15f), V(0.5f, 0.75f, 0.75f), 0.08f,
                0.2f, 0.6f, -0.7f, 0xb0e0dc, 1.5f, 0x7aa0a4, 0x243034, 1.05f, 0x40ffd0, 0x3a4c50, 35, 220, 1.1f, 0x50ffd8, 2.2f, "#22302f", "#0c1414"),
            ["neon"] = T("Neon", V(0.08f, 0.02f, 0.18f), V(0.40f, 0.06f, 0.45f), V(0.95f, 0.25f, 0.60f), V(0.20f, 0.04f, 0.22f), V(1.0f, 0.30f, 0.75f), 0.8f,
                0.1f, 0.12f, 1.0f, 0xff8ad8, 2.4f, 0x7a5aff, 0x3a1040, 0.95f, 0x40e0ff, 0x5a1a5a, 60, 340, 1.05f, 0xff7ae0, 2.2f, "#4a1050", "#1a0520"),
            ["torres"] = T("Torres do Sistema", V(0.10f, 0.16f, 0.26f), V(0.30f, 0.42f, 0.55f), V(0.62f, 0.74f, 0.82f), V(0.18f, 0.22f, 0.28f), V(0.75f, 0.90f, 1.0f), 0.5f,
                -0.4f, 0.45f, 0.8f, 0xd8ecff, 2.6f, 0xa8c8ff, 0x2a3440, 1.0f, 0x40f0ff, 0x6a8296, 60, 330, 1.0f, 0x80e8ff, 1.6f, "#3a4a5c", "#141a22"),
            ["madrugada"] = T("Madrugada", V(0.02f, 0.03f, 0.10f), V(0.08f, 0.08f, 0.24f), V(0.32f, 0.20f, 0.36f), V(0.06f, 0.05f, 0.12f), V(0.9f, 0.55f, 0.5f), 0.3f,
                -0.7f, 0.05f, -0.6f, 0xa8b4ff, 1.3f, 0x4a50a0, 0x2a1e30, 0.9f, 0xffa0c0, 0x221c3a, 60, 340, 1.15f, 0xffc480, 2.4f, "#221c40", "#0a0816"),
            ["siao"] = T("Amanhecer em Sião", V(0.26f, 0.45f, 0.85f), V(0.72f, 0.65f, 0.82f), V(1.0f, 0.82f, 0.55f), V(0.50f, 0.40f, 0.45f), V(1.0f, 0.80f, 0.45f), 1,
                -0.7f, 0.22f, -0.6f, 0xffe2b0, 3.2f, 0xb8d0ff, 0x806858, 1.05f, 0xffd090, 0xf0d0b0, 90, 440, 0.95f, 0xffe0a0, 0.6f, "#9a88a8", "#544660"),
            ["sonho"] = T("Sonho Cripto", V(0.35f, 0.38f, 0.75f), V(0.78f, 0.62f, 0.90f), V(1.0f, 0.80f, 0.85f), V(0.50f, 0.42f, 0.60f), V(1.0f, 0.75f, 0.90f), 0.8f,
                0.6f, 0.25f, 0.7f, 0xffd8f0, 2.6f, 0xc8b8ff, 0x7a6080, 1.1f, 0xffb8f0, 0xd8b8e0, 80, 400, 1.0f, 0xffd0f0, 1.0f, "#9a80b8", "#4a3a60"),
            ["jah"] = T("Roots Dourado", V(0.20f, 0.30f, 0.45f), V(0.85f, 0.62f, 0.35f), V(1.0f, 0.82f, 0.45f), V(0.40f, 0.32f, 0.20f), V(1.0f, 0.75f, 0.30f), 1,
                -0.6f, 0.22f, 0.7f, 0xffd890, 3.1f, 0xb0c890, 0x6a5030, 0.95f, 0x90ffb0, 0xd8b070, 80, 390, 1.0f, 0xffc860, 1.4f, "#4a5a30", "#22281a"),
            ["estranho"] = T("Dub Estranho", V(0.05f, 0.02f, 0.10f), V(0.20f, 0.08f, 0.30f), V(0.45f, 0.85f, 0.35f), V(0.08f, 0.12f, 0.06f), V(0.6f, 1.0f, 0.4f), 0.5f,
                0.2f, 0.15f, 0.95f, 0xa0ff90, 1.8f, 0x7a50c0, 0x1a3018, 0.95f, 0x80ff60, 0x2a3a28, 45, 260, 1.1f, 0x90ff70, 2.2f, "#2a1a40", "#0a0612"),
            ["raiz"] = T("Raiz", V(0.12f, 0.16f, 0.22f), V(0.45f, 0.40f, 0.30f), V(0.85f, 0.62f, 0.38f), V(0.25f, 0.20f, 0.14f), V(1.0f, 0.60f, 0.30f), 0.8f,
                0.75f, 0.15f, 0.6f, 0xffb070, 2.6f, 0x98b080, 0x4a3820, 0.95f, 0x80d090, 0x8a6a48, 60, 330, 1.05f, 0xffb060, 1.8f, "#2e3a22", "#14180e"),
            ["rock"] = T("Rocha do Trovão", V(0.12f, 0.10f, 0.10f), V(0.32f, 0.26f, 0.24f), V(0.62f, 0.42f, 0.30f), V(0.16f, 0.12f, 0.10f), V(1.0f, 0.55f, 0.30f), 0.25f,
                0.5f, 0.4f, -0.75f, 0xffc8a0, 1.9f, 0x9a8a88, 0x3a2c28, 1.0f, 0xffa060, 0x4a3c38, 45, 260, 1.05f, 0xffb070, 2.0f, "#3a2e2a", "#16110f"),
            ["fundo"] = T("Fundo do Mar", V(0.00f, 0.10f, 0.18f), V(0.02f, 0.30f, 0.40f), V(0.10f, 0.60f, 0.62f), V(0.01f, 0.12f, 0.16f), V(0.4f, 0.95f, 0.9f), 0.35f,
                0.1f, 0.85f, 0.3f, 0x80f0e8, 1.9f, 0x40c0c8, 0x0a2a30, 1.15f, 0x60ffe0, 0x0e4a54, 25, 200, 1.1f, 0x60fff0, 2.0f, "#0a3038", "#021014"),
            ["reis"] = T("Reis Digitais", V(0.10f, 0.04f, 0.22f), V(0.40f, 0.18f, 0.55f), V(1.0f, 0.72f, 0.35f), V(0.20f, 0.10f, 0.25f), V(1.0f, 0.80f, 0.35f), 0.9f,
                -0.5f, 0.2f, 0.85f, 0xffd080, 2.8f, 0xa080e0, 0x402850, 1.0f, 0xffd060, 0x5a3070, 60, 340, 1.0f, 0xffd060, 1.8f, "#3a1a50", "#140822"),
            ["fogo"] = T("Cidade em Brasa", V(0.15f, 0.02f, 0.02f), V(0.60f, 0.12f, 0.05f), V(1.0f, 0.45f, 0.12f), V(0.25f, 0.05f, 0.03f), V(1.0f, 0.50f, 0.10f), 1,
                0.3f, 0.12f, 0.95f, 0xff9050, 2.8f, 0xff8060, 0x401008, 0.95f, 0xffc040, 0x6a1a10, 50, 300, 1.0f, 0xffa040, 2.4f, "#4a0e08", "#180403"),
            ["chuvarosa"] = T("Chuva Mansa", V(0.14f, 0.14f, 0.24f), V(0.42f, 0.36f, 0.50f), V(0.85f, 0.62f, 0.70f), V(0.20f, 0.18f, 0.26f), V(1.0f, 0.70f, 0.80f), 0.3f,
                -0.4f, 0.4f, 0.8f, 0xffc8d8, 1.8f, 0xa8a0d0, 0x3a3040, 1.05f, 0xff90c0, 0x6a5a70, 40, 240, 1.1f, 0xffb0d0, 2.0f, "#3a3048", "#16121c"),
            ["respeito"] = T("Furacão Roxo", V(0.06f, 0.04f, 0.12f), V(0.22f, 0.14f, 0.32f), V(0.45f, 0.30f, 0.52f), V(0.10f, 0.07f, 0.14f), V(0.8f, 0.55f, 1.0f), 0.15f,
                0.3f, 0.55f, -0.7f, 0xc8b0ff, 1.8f, 0x8a78c0, 0x2a2238, 1.0f, 0xd090ff, 0x3a2c4a, 40, 250, 1.05f, 0xd8a0ff, 2.0f, "#2a2038", "#100c16"),
            ["chill"] = T("Madrugada Tranquila", V(0.03f, 0.08f, 0.14f), V(0.08f, 0.22f, 0.32f), V(0.30f, 0.45f, 0.50f), V(0.05f, 0.10f, 0.14f), V(0.6f, 0.9f, 0.9f), 0.6f,
                -0.5f, 0.45f, 0.6f, 0xa0e0e0, 1.6f, 0x4a8aa0, 0x1a2a30, 0.95f, 0xffc890, 0x16323c, 55, 320, 1.15f, 0xffd090, 2.4f, "#14303a", "#061014"),
            ["femina"] = T("Femina Ganja", V(0.30f, 0.40f, 0.65f), V(0.90f, 0.55f, 0.70f), V(1.0f, 0.78f, 0.70f), V(0.45f, 0.35f, 0.42f), V(1.0f, 0.65f, 0.75f), 1,
                -0.7f, 0.2f, -0.6f, 0xffc8d8, 3.0f, 0xc0e0b0, 0x6a5060, 1.05f, 0x90ff90, 0xe0b0c0, 80, 410, 0.95f, 0xffd0e0, 0.8f, "#6a8a60", "#3a4a34"),
            ["slim"] = T("Céu Limpo", V(0.15f, 0.35f, 0.70f), V(0.45f, 0.65f, 0.88f), V(0.85f, 0.92f, 0.98f), V(0.40f, 0.48f, 0.55f), V(0.9f, 0.95f, 1.0f), 1,
                0.4f, 0.6f, 0.6f, 0xffffff, 3.0f, 0xc0e0ff, 0x5a6470, 1.1f, 0x80f0ff, 0xb8d0e0, 90, 450, 0.95f, 0xc0f0ff, 0.6f, "#7a90a8", "#3a4858"),
            ["sorry"] = T("Lua Violeta", V(0.04f, 0.02f, 0.12f), V(0.14f, 0.08f, 0.30f), V(0.40f, 0.28f, 0.55f), V(0.06f, 0.04f, 0.12f), V(0.9f, 0.85f, 1.0f), 0.9f,
                -0.4f, 0.4f, -0.8f, 0xd0c0ff, 1.7f, 0x6a58b0, 0x1c1430, 0.9f, 0xff90d0, 0x241a40, 50, 300, 1.2f, 0xffc0f0, 1.6f, "#24183e", "#0a0616"),
            ["blockchain"] = T("Blockchain", V(0.01f, 0.02f, 0.05f), V(0.03f, 0.09f, 0.13f), V(0.10f, 0.50f, 0.34f), V(0.02f, 0.05f, 0.06f), V(1.0f, 0.80f, 0.25f), 0.6f,
                -0.3f, 0.45f, 0.85f, 0xd8ffe4, 2.8f, 0x6ad8c0, 0x203040, 1.25f, 0xffc840, 0x0a2a24, 60, 360, 1.2f, 0x40ff90, 2.2f, "#0e2a24", "#030a08"),
            ["dourado"] = T("Alto Dourado", V(0.55f, 0.42f, 0.22f), V(1.0f, 0.78f, 0.40f), V(1.0f, 0.92f, 0.62f), V(0.95f, 0.86f, 0.70f), V(1.0f, 0.85f, 0.45f), 1,
                0.5f, 0.35f, 0.8f, 0xffe0a0, 3.4f, 0xffe8b0, 0xc09060, 1.2f, 0xfff0c0, 0xffe2b0, 80, 460, 0.9f, 0xffe8a0, 0.8f, "#e8c890", "#c8a070"),
        };

        public static Theme Get(string key) => key != null && All.TryGetValue(key, out var t) ? t : All["pordosol"];
    }
}
