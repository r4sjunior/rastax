using UnityEngine;
using UnityEngine.Rendering;

namespace Rastax
{
    // Texturas 100% procedurais (como js/textures.js) e criação de materiais.
    public static class Mats
    {
        static Shader lit, litFade, unlit, sky;
        public static Shader Lit => lit ? lit : (lit = Resources.Load<Shader>("Shaders/RastaxLit"));
        public static Shader LitFade => litFade ? litFade : (litFade = Resources.Load<Shader>("Shaders/RastaxLitFade"));
        public static Shader Unlit => unlit ? unlit : (unlit = Resources.Load<Shader>("Shaders/RastaxUnlit"));
        public static Shader Sky => sky ? sky : (sky = Resources.Load<Shader>("Shaders/RastaxSky"));

        public static readonly Color RastaGreen = Themes.S("#1d9a4f"), RastaGold = Themes.S("#ffc61a"), RastaRed = Themes.S("#e0262b");

        // ---------- materiais ----------
        public static Material MakeLit(Color color, float smooth = 0.1f, float metal = 0, Texture tex = null, bool vertexColor = true, bool twoSided = false)
        {
            var m = new Material(Lit);
            m.SetColor("_Color", color);
            if (tex) m.SetTexture("_MainTex", tex);
            m.SetFloat("_Glossiness", smooth); m.SetFloat("_Metallic", metal);
            m.SetFloat("_VertexColor", vertexColor ? 1 : 0);
            m.SetFloat("_Cull", twoSided ? (float)CullMode.Off : (float)CullMode.Back);
            m.SetColor("_EmissionColor", Color.black);
            return m;
        }
        public static Material MakeFade(Color color, Color emission, float smooth = 0.8f, float metal = 0.3f)
        {
            var m = new Material(LitFade);
            m.SetColor("_Color", color); m.SetColor("_EmissionColor", emission);
            m.SetFloat("_Glossiness", smooth); m.SetFloat("_Metallic", metal);
            return m;
        }
        public enum Blend { Opaque, Alpha, Add }
        public static Material MakeUnlit(Color color, Blend blend = Blend.Opaque, Texture tex = null, bool fog = true, bool twoSided = false)
        {
            var m = new Material(Unlit);
            m.SetColor("_Color", color);
            if (tex) m.SetTexture("_MainTex", tex);
            m.SetFloat("_Fog", fog ? 1 : 0);
            m.SetFloat("_Cull", twoSided ? (float)CullMode.Off : (float)CullMode.Back);
            switch (blend)
            {
                case Blend.Opaque: m.SetFloat("_SrcBlend", (float)BlendMode.One); m.SetFloat("_DstBlend", (float)BlendMode.Zero); m.SetFloat("_ZWrite", 1); break;
                case Blend.Alpha: m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha); m.SetFloat("_DstBlend", (float)BlendMode.OneMinusSrcAlpha); m.SetFloat("_ZWrite", 0); m.renderQueue = 3000; break;
                case Blend.Add: m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha); m.SetFloat("_DstBlend", (float)BlendMode.One); m.SetFloat("_ZWrite", 0); m.renderQueue = 3100; break;
            }
            return m;
        }

        // ---------- texturas ----------
        static Texture2D facade, facadeEm, roof, street, streetEm, flag, banner, glow, stripe;
        static Texture2D[] murals;

        static Texture2D NewTex(int w, int h, bool srgb = true)
        {
            var t = new Texture2D(w, h, TextureFormat.RGBA32, true, !srgb) { wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 4 };
            return t;
        }

        // fachada: 4×4 janelas por tile, algumas acesas (o mapa de emissão acende só essas)
        public static Texture2D Facade { get { if (!facade) BuildFacade(); return facade; } }
        public static Texture2D FacadeEm { get { if (!facadeEm) BuildFacade(); return facadeEm; } }
        static void BuildFacade()
        {
            const int N = 256, S = 64;
            var r = new Mulberry32(1337);
            facade = NewTex(N, N); facadeEm = NewTex(N, N);
            var px = new Color32[N * N]; var pe = new Color32[N * N];
            for (int i = 0; i < px.Length; i++)
            {
                byte g = (byte)(226 + r.Next() * 18);
                px[i] = new Color32(g, (byte)(g - 6), (byte)(g - 14), 255); pe[i] = new Color32(0, 0, 0, 255);
            }
            Color32[] lights = { new Color32(255, 208, 138, 255), new Color32(255, 189, 107, 255), new Color32(255, 228, 179, 255), new Color32(255, 158, 88, 255) };
            for (int cy = 0; cy < 4; cy++)
                for (int cx = 0; cx < 4; cx++)
                {
                    int x0 = cx * S, y0 = cy * S;
                    // faixa de laje entre andares
                    for (int y = y0; y < y0 + 4; y++) for (int x = x0; x < x0 + S; x++) px[y * N + x] = new Color32(160, 140, 125, 255);
                    bool lit = r.Next() < 0.4f;
                    var lc = lights[(int)(r.Next() * lights.Length) % lights.Length];
                    int wx = x0 + 15, wy = y0 + 14, ww = 34, wh = 38;
                    for (int y = wy - 3; y < wy + wh + 3; y++) for (int x = wx - 3; x < wx + ww + 3; x++) px[y * N + x] = new Color32(250, 246, 238, 255);
                    for (int y = wy; y < wy + wh; y++)
                        for (int x = wx; x < wx + ww; x++)
                        {
                            bool bar = x == wx + ww / 2 || y == wy + wh / 2;
                            if (lit)
                            {
                                float k = 0.85f + 0.15f * (y - wy) / wh;
                                var c = bar ? new Color32(120, 80, 50, 255) : new Color32((byte)(lc.r * k), (byte)(lc.g * k), (byte)(lc.b * k), 255);
                                px[y * N + x] = c; if (!bar) pe[y * N + x] = c;
                            }
                            else px[y * N + x] = bar ? new Color32(200, 196, 190, 255) : new Color32(58, 66, 84, 255);
                        }
                }
            facade.SetPixels32(px); facade.Apply(true);
            facadeEm.SetPixels32(pe); facadeEm.Apply(true);
        }

        public static Texture2D Roof
        {
            get
            {
                if (roof) return roof;
                const int N = 128; var r = new Mulberry32(99);
                roof = NewTex(N, N); var px = new Color32[N * N];
                for (int y = 0; y < N; y++)
                    for (int x = 0; x < N; x++)
                    {
                        bool seam = x % 32 == 0 || y % 32 == 0;
                        byte g = (byte)(seam ? 150 : 205 + r.Next() * 35);
                        px[y * N + x] = new Color32(g, g, g, 255);
                    }
                roof.SetPixels32(px); roof.Apply(true);
                return roof;
            }
        }

        public static Texture2D Street { get { if (!street) BuildStreet(); return street; } }
        public static Texture2D StreetEm { get { if (!streetEm) BuildStreet(); return streetEm; } }
        static void BuildStreet()
        {
            const int N = 128;
            street = NewTex(N, N); streetEm = NewTex(N, N);
            var px = new Color32[N * N]; var pe = new Color32[N * N];
            for (int y = 0; y < N; y++)
                for (int x = 0; x < N; x++)
                {
                    bool road = x < 20 || y < 20;
                    bool lamp = (x < 20 && y % 32 < 3 && (x == 2 || x == 17)) || (y < 20 && x % 32 < 3 && (y == 2 || y == 17));
                    byte g = (byte)(road ? 34 : 58);
                    px[y * N + x] = new Color32(g, g, (byte)(g + 6), 255);
                    pe[y * N + x] = lamp ? new Color32(255, 190, 110, 255) : new Color32(0, 0, 0, 255);
                }
            street.SetPixels32(px); street.Apply(true);
            streetEm.SetPixels32(pe); streetEm.Apply(true);
        }

        // bandeira e pano: verde, amarelo e vermelho
        public static Texture2D Flag
        {
            get
            {
                if (flag) return flag;
                flag = NewTex(64, 64); var px = new Color32[64 * 64];
                for (int y = 0; y < 64; y++) for (int x = 0; x < 64; x++)
                    {
                        Color c = y > 42 ? RastaGreen : y > 21 ? RastaGold : RastaRed;
                        float dx = x - 32, dy = y - 32;
                        if (dx * dx + dy * dy < 90) c = new Color(0.1f, 0.08f, 0.05f);
                        px[y * 64 + x] = c;
                    }
                flag.SetPixels32(px); flag.Apply(true);
                return flag;
            }
        }
        public static Texture2D Banner
        {
            get
            {
                if (banner) return banner;
                banner = NewTex(32, 64); var px = new Color32[32 * 64];
                for (int y = 0; y < 64; y++) for (int x = 0; x < 32; x++)
                    {
                        int band = (y / 8) % 3;
                        px[y * 32 + x] = band == 0 ? RastaGreen : band == 1 ? RastaGold : RastaRed;
                    }
                banner.SetPixels32(px); banner.Apply(true);
                return banner;
            }
        }

        // faixa listrada de perigo (vão baixo)
        public static Texture2D Stripe
        {
            get
            {
                if (stripe) return stripe;
                stripe = NewTex(64, 64); var px = new Color32[64 * 64];
                for (int y = 0; y < 64; y++) for (int x = 0; x < 64; x++)
                        px[y * 64 + x] = ((x + y) / 16) % 2 == 0 ? new Color32(255, 198, 26, 255) : new Color32(26, 16, 32, 255);
                stripe.SetPixels32(px); stripe.Apply(true);
                return stripe;
            }
        }

        // brilho redondo suave (halo das sementes, partículas)
        public static Texture2D Glow
        {
            get
            {
                if (glow) return glow;
                const int N = 64;
                glow = new Texture2D(N, N, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
                var px = new Color[N * N];
                for (int y = 0; y < N; y++) for (int x = 0; x < N; x++)
                    {
                        float dx = (x + 0.5f) / N * 2 - 1, dy = (y + 0.5f) / N * 2 - 1;
                        float a = Mathf.Clamp01(1 - Mathf.Sqrt(dx * dx + dy * dy)); a = a * a;
                        px[y * N + x] = new Color(1, 1, 1, a);
                    }
                glow.SetPixels(px); glow.Apply();
                return glow;
            }
        }

        // murais padrão (fases sem música): os mesmos da versão web
        public static Texture2D[] Murals => murals ??= Rastax.Murals.Make(new[] { "RASTAX", "SOBE!", "PAZ & AMOR", "VOA ALTO", "UNIÃO" }, 1337);
    }
}
