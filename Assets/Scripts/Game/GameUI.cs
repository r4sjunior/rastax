using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Rastax
{
    // Interface igual à da versão web (index.html + css/style.css): tela inicial, HUD, avisos, narrativa,
    // pausa, chegada, configurações, créditos e sair. Desenhada com IMGUI em "px de CSS" de uma tela 1080p
    // (tudo escala com a altura da janela). Fontes Bungee (títulos) e Rubik (textos), como na web.
    public partial class Game
    {
        // ---------- cores (variáveis do CSS) ----------
        static readonly Color GREEN = Hex("#1d9a4f"), GOLD = Hex("#ffc61a"), RED = Hex("#e0262b"), INK = Hex("#1a1020"), PAPER = Hex("#fff6e6");
        static readonly Color GOLD_DARK = Hex("#a8730a"), CREAM = Hex("#ffe2a8");
        static Color Hex(string s) { ColorUtility.TryParseHtmlString(s, out var c); return c; }
        static Color A(Color c, float a) { c.a = a; return c; }
        static Color Rgba(int r, int g, int b, float a) => new Color(r / 255f, g / 255f, b / 255f, a);

        // ---------- configurações (js/settings.js) ----------
        class Cfg { public int geral = 100, musica = 100, efeitos = 100, sens = 100; public bool invY, tremor = true, fps; public string qual = "auto"; }
        Cfg cfg = new Cfg();
        static readonly string[] QUAL = { "auto", "baixo", "leve", "medio", "alto", "ultra" };
        static readonly string[] QUAL_LABEL = { "AUTO", "BAIXO", "LEVE", "MÉDIO", "ALTO", "ULTRA" };

        void LoadCfg()
        {
            string k = P + "rastax.cfg.";
            cfg.geral = PlayerPrefs.GetInt(k + "geral", 100); cfg.musica = PlayerPrefs.GetInt(k + "musica", 100); cfg.efeitos = PlayerPrefs.GetInt(k + "efeitos", 100);
            cfg.sens = PlayerPrefs.GetInt(k + "sens", 100); cfg.invY = PlayerPrefs.GetInt(k + "invY", 0) == 1;
            cfg.tremor = PlayerPrefs.GetInt(k + "tremor", 1) == 1; cfg.fps = PlayerPrefs.GetInt(k + "fps", 0) == 1;
            cfg.qual = PlayerPrefs.GetString(k + "qual", "auto"); if (Array.IndexOf(QUAL, cfg.qual) < 0) cfg.qual = "auto";
            ApplyCfg();
        }
        void SaveCfg()
        {
            string k = P + "rastax.cfg.";
            PlayerPrefs.SetInt(k + "geral", cfg.geral); PlayerPrefs.SetInt(k + "musica", cfg.musica); PlayerPrefs.SetInt(k + "efeitos", cfg.efeitos);
            PlayerPrefs.SetInt(k + "sens", cfg.sens); PlayerPrefs.SetInt(k + "invY", cfg.invY ? 1 : 0);
            PlayerPrefs.SetInt(k + "tremor", cfg.tremor ? 1 : 0); PlayerPrefs.SetInt(k + "fps", cfg.fps ? 1 : 0);
            PlayerPrefs.SetString(k + "qual", cfg.qual);
            PlayerPrefs.Save();
            ApplyCfg();
        }
        void ApplyCfg()
        {
            snd.vol = cfg.geral / 100f; snd.musicVol = 0.6f * cfg.musica / 100f; snd.sfxVol = cfg.efeitos / 100f;
            input.sens = cfg.sens / 100f; input.invY = cfg.invY;
            string q = cfg.qual == "auto" ? "alto" : cfg.qual;
            sun.shadows = q == "baixo" ? LightShadows.None : q == "leve" ? LightShadows.Hard : LightShadows.Soft;
            QualitySettings.shadowResolution = q == "ultra" ? ShadowResolution.VeryHigh : q == "alto" ? ShadowResolution.High : ShadowResolution.Medium;
            QualitySettings.shadowDistance = q == "ultra" ? 130 : q == "baixo" ? 60 : 90;
            QualitySettings.antiAliasing = q == "alto" || q == "ultra" ? 4 : 0;
        }
        string QualInfo()
        {
            switch (cfg.qual)
            {
                case "baixo": return "Sem sombras · o mais leve";
                case "leve": return "Sombras simples";
                case "medio": return "Sombras suaves";
                case "alto": return "Sombras suaves e nítidas · antisserrilhado 4×";
                case "ultra": return "Sombras máximas e mais distantes · antisserrilhado 4×";
                default: return "Automático: qualidade alta";
            }
        }
        bool Calm => !cfg.tremor; // "Tremor e luz na batida" desligado: sem tremor e sem pulso de luz

        // ---------- estado da interface ----------
        enum Sub { None, Settings, Credits, Quit }
        Sub sub = Sub.None;
        string toastText; float toastT; bool toastCp;
        List<string> storyLines; int storyIdx; float storyT; string storyLabel; Action storyDone;
        float dicaAt = -1;
        HashSet<int> finishRun = new HashSet<int>();
        class NavItem { public Action act; public Action<int> adjust; }
        List<NavItem> navItems = new List<NavItem>(), navBuild = new List<NavItem>();
        int focus; bool kbdFocus; float creditsScroll;
        float fpsAcc, fpsShown; int fpsFrames;

        void Toast(string text, float dur = 2.6f, bool cp = false) { toastText = text; toastT = dur; toastCp = cp; }

        void ShowStory(IList<string> lines, string label, Action done)
        {
            storyLines = new List<string>(lines); storyIdx = 0; storyT = 0; storyLabel = label; storyDone = done;
        }
        void AdvanceStory()
        {
            storyIdx++; storyT = 0;
            if (storyIdx >= storyLines.Count) { var d = storyDone; storyLines = null; storyDone = null; d?.Invoke(); }
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        const bool Web = true;
#else
        const bool Web = false;
#endif
        void OpenSub(Sub s) { sub = s; focus = s == Sub.Quit ? 1 : 0; creditsScroll = 0; snd.Play("click"); }
        void CloseSub() { sub = Sub.None; focus = 0; snd.Play("back"); }

        // teclado / controle nos menus (como menuNav da web)
        void UpdateUI(float dt)
        {
            if (toastT > 0) toastT -= dt;
            if (dicaAt > 0 && state == State.Play && runTime >= dicaAt) { dicaAt = -1; if (!string.IsNullOrEmpty(Lv.dica)) Toast($"<b>{Lv.dica}</b>", 3); }
            fpsAcc += Time.unscaledDeltaTime; fpsFrames++;
            if (fpsAcc > 0.5f) { fpsShown = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

            if (storyLines != null)
            {
                storyT += dt;
                if (storyT > 0.3f && GameInput.AnyKey()) AdvanceStory();
                return;
            }
            if (state == State.Play || state == State.Loading) return;
            if (Time.frameCount == pauseFrame) return;
            var n = input.Menu();
            if (n.dx != 0 || n.dy != 0 || n.ok) kbdFocus = true;
            if (n.back)
            {
                if (sub != Sub.None) CloseSub();
                else if (state == State.Pause) SetPause(false);
                else if (state == State.Title && !Web) OpenSub(Sub.Quit); // no título o ESC abre o "Sair do jogo?"
                return;
            }
            bool panel = sub != Sub.None || state == State.Pause || state == State.Finish;
            if (panel)
            {
                if (navItems.Count == 0) return;
                focus = Mathf.Clamp(focus, 0, navItems.Count - 1);
                var cur = navItems[focus];
                if (n.dx != 0 && cur.adjust != null) { cur.adjust(n.dx); return; }
                int d = n.dy != 0 ? n.dy : n.dx;
                if (d != 0) { focus = (focus + d + navItems.Count) % navItems.Count; snd.Play("click", 0.4f); }
                else if (n.ok) cur.act?.Invoke();
                return;
            }
            if (state == State.Title)
            {
                // ←/→ trocam o rasta e ↑/↓ a fase (igual à web)
                if (n.dx != 0 && !charLoading) { SelectChar(charIdx + n.dx); snd.Play("click"); }
                if (n.dy != 0) ChangeFase(n.dy);
                if (n.ok && !charLoading) StartGame();
            }
        }

        // ======================================================================
        // desenho
        // altura virtual da interface: 1080 no PC; no celular 720 (tudo fica ~1,5× maior, legível na tela pequena)
        float VH => GameInput.TouchMode ? 720f : 1080f;
        float u => Screen.height / VH;
        float VW => Screen.width / u;
        Rect R(float x, float y, float w, float h) => new Rect(x * u, y * u, w * u, h * u);
        readonly Dictionary<string, GUIStyle> stl = new Dictionary<string, GUIStyle>();
        Font symFont;

        GUIStyle S(bool display, float size, Color color, TextAnchor anchor = TextAnchor.MiddleCenter, bool bold = false, bool wrap = false, bool italic = false)
        {
            string key = $"{display}|{size}|{color}|{anchor}|{bold}|{wrap}|{italic}|{Screen.height}";
            if (stl.TryGetValue(key, out var s)) return s;
            s = new GUIStyle
            {
                font = display ? TextPaint.Bungee : TextPaint.Rubik,
                fontSize = Mathf.Max(6, Mathf.RoundToInt(size * u)),
                alignment = anchor, richText = true, wordWrap = wrap, clipping = TextClipping.Overflow,
                fontStyle = bold ? (italic ? FontStyle.BoldAndItalic : FontStyle.Bold) : italic ? FontStyle.Italic : FontStyle.Normal,
            };
            s.normal.textColor = color;
            stl[key] = s;
            return s;
        }
        // símbolos (★ ♪ ▲ ▶ ✔) — a Bungee não tem: Segoe UI Symbol do Windows
        GUIStyle Sym(float size, Color color, TextAnchor anchor = TextAnchor.MiddleCenter)
        {
            // fonte embutida (o navegador não tem as fontes do Windows); a do sistema fica de reserva
            if (!symFont) symFont = Resources.Load<Font>("Fonts/DejaVuSans");
            if (!symFont) symFont = Font.CreateDynamicFontFromOSFont(new[] { "Segoe UI Symbol", "Segoe UI", "Arial Unicode MS", "Arial" }, 32);
            string key = $"sym|{size}|{color}|{anchor}|{Screen.height}";
            if (stl.TryGetValue(key, out var s)) return s;
            s = new GUIStyle { font = symFont, fontSize = Mathf.Max(6, Mathf.RoundToInt(size * u)), alignment = anchor, clipping = TextClipping.Overflow };
            s.normal.textColor = color;
            stl[key] = s;
            return s;
        }

        // retângulo arredondado (bordas por lado: esq, cima, dir, baixo · raios: ↖ ↗ ↘ ↙)
        void Box(float x, float y, float w, float h, Color c, float radius = 0) => Box(R(x, y, w, h), c, radius);
        void Box(Rect r, Color c, float radius = 0)
        {
            if (c.a <= 0) return;
            GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, c, 0, radius * u);
        }
        void Ring(Rect r, Color c, float width, float radius)
        {
            if (c.a <= 0) return;
            GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, c, width * u, radius * u);
        }
        void Border(Rect r, Color c, Vector4 widths, float radius)
        {
            GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, c, widths * u, Vector4.one * radius * u);
        }
        void Img(Rect r, Texture t, float radius = 0, Color? tint = null)
        {
            if (!t) return;
            GUI.DrawTexture(r, t, ScaleMode.ScaleAndCrop, true, 0, tint ?? Color.white, 0, radius * u);
        }

        // texto (com sombra opcional). Coordenadas em px de CSS
        void Text(float x, float y, float w, float h, string s, GUIStyle st, Color? shadow = null, float sx = 0, float sy = 2)
        {
            if (string.IsNullOrEmpty(s)) return;
            var r = R(x, y, w, h);
            if (shadow.HasValue)
            {
                var c = st.normal.textColor; st.normal.textColor = shadow.Value;
                GUI.Label(new Rect(r.x + sx * u, r.y + sy * u, r.width, r.height), StripColors(s), st);
                st.normal.textColor = c;
            }
            GUI.Label(r, s, st);
        }
        static string StripColors(string s) => System.Text.RegularExpressions.Regex.Replace(s, "</?color[^>]*>", "");
        float TextW(string s, GUIStyle st) => st.CalcSize(new GUIContent(s)).x / u;
        float TextH(string s, GUIStyle st, float w) => st.CalcHeight(new GUIContent(s), w * u) / u;

        // letter-spacing (em): letra por letra
        float SpacedW(string s, GUIStyle st, float em)
        {
            float w = 0, sp = em * st.fontSize / u;
            foreach (char ch in s) w += st.CalcSize(new GUIContent(ch.ToString())).x / u + sp;
            return s.Length > 0 ? w - sp : 0;
        }
        void Spaced(float x, float y, float h, string s, GUIStyle st, float em, Color? shadow = null)
        {
            float sp = em * st.fontSize / u;
            var a = st.alignment; st.alignment = TextAnchor.MiddleLeft;
            foreach (char ch in s)
            {
                float cw = st.CalcSize(new GUIContent(ch.ToString())).x / u;
                if (ch != ' ') Text(x, y, cw + 2, h, ch.ToString(), st, shadow);
                x += cw + sp;
            }
            st.alignment = a;
        }
        // várias linhas com letter-spacing, centralizadas — devolve a altura
        float SpacedWrap(float x, float y, float w, string s, GUIStyle st, float em, float lineH, bool draw)
        {
            var lines = new List<string>(); string cur = "";
            foreach (var word in s.Split(' '))
            {
                string t = cur.Length == 0 ? word : cur + " " + word;
                if (cur.Length > 0 && SpacedW(t, st, em) > w) { lines.Add(cur); cur = word; } else cur = t;
            }
            if (cur.Length > 0) lines.Add(cur);
            if (draw) for (int i = 0; i < lines.Count; i++) { float lw = SpacedW(lines[i], st, em); Spaced(x + (w - lw) / 2, y + i * lineH, lineH, lines[i], st, em); }
            return lines.Count * lineH;
        }

        // ---------- botões (.btn, .btn.big, .btn.sm, .btn.ghost) ----------
        enum BK { Normal, Big, Small, Ghost, GhostSmall }
        float BtnFont(BK k) => k == BK.Big ? 28 : k == BK.Small || k == BK.GhostSmall ? 14 : 20;
        Vector2 BtnSize(string text, BK k)
        {
            float fs = BtnFont(k);
            var st = S(true, fs, INK);
            float padX = k == BK.Big ? 54 : k == BK.Small || k == BK.GhostSmall ? 18 : 34;
            float padY = k == BK.Big ? 16 : k == BK.Small || k == BK.GhostSmall ? 9 : 14;
            return new Vector2(SpacedW(text, st, 0.08f) + padX * 2, fs * 1.2f + padY * 2);
        }
        bool Btn(float x, float y, float w, float h, string text, BK k, bool enabled = true, Action act = null, Action<int> adjust = null)
        {
            int idx = -1;
            if (act != null && enabled) { idx = navBuild.Count; navBuild.Add(new NavItem { act = act, adjust = adjust }); }
            bool focused = idx >= 0 && idx == focus && kbdFocus && (sub != Sub.None || state == State.Pause || state == State.Finish);
            var full = R(x, y, w, h);
            bool hover = enabled && full.Contains(Event.current.mousePosition);
            if (hover && !kbdFocus && idx >= 0 && Event.current.type == EventType.Repaint) focus = idx;
            if (Event.current.type == EventType.MouseMove) kbdFocus = false;
            float lift = hover ? -2 : 0;
            bool ghost = k == BK.Ghost || k == BK.GhostSmall;
            float rad = k == BK.Small || k == BK.GhostSmall ? 11 : 14;
            var c = GUI.color; if (!enabled) GUI.color = A(Color.white, 0.45f);
            if (!ghost)
            {
                Box(x, y + 6 + lift, w, h, GOLD_DARK, rad);            // sombra 0 6px 0
                Box(x, y + lift, w, h, GOLD, rad);
            }
            else Ring(R(x, y + lift, w, h), PAPER, 3, rad);
            var st = S(true, BtnFont(k), ghost ? PAPER : INK);
            float tw = SpacedW(text, st, 0.08f);
            Spaced(x + (w - tw) / 2, y + lift, h, text, st, 0.08f);
            if (focused) Ring(R(x - 6, y - 6 + lift, w + 12, h + 12), PAPER, 3, rad + 4);
            GUI.color = c;
            if (enabled && GUI.Button(full, GUIContent.none, GUIStyle.none)) { kbdFocus = false; if (idx >= 0) focus = idx; return true; }
            return false;
        }

        // ---------- texturas da interface ----------
        Texture2D titleGrad, vignetteTex, storyTex, loadTex, orbTex;
        Texture2D[] portraits;
        Texture2D logoRasta, logoX; float logoBuiltFor, logoGlyphH; Vector2 logoRastaOff, logoXOff; float logoRastaW, logoXW;
        readonly Dictionary<string, Texture2D> bigLetters = new Dictionary<string, Texture2D>();

        void BuildUiTextures()
        {
            // #title: gradiente da esquerda (escuro) para a direita (transparente)
            titleGrad = new Texture2D(256, 1, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            for (int i = 0; i < 256; i++)
            {
                float t = i / 255f, a = t < 0.45f ? Mathf.Lerp(0.82f, 0.35f, t / 0.45f) : t < 0.7f ? Mathf.Lerp(0.35f, 0, (t - 0.45f) / 0.25f) : 0;
                titleGrad.SetPixel(i, 0, Rgba(20, 8, 18, a));
            }
            titleGrad.Apply();
            // #vignette: radial transparente até 55%, rgba(20,6,20,.55) nas pontas
            vignetteTex = Radial(128, 0.5f, 0.5f, (d) => Rgba(20, 6, 20, Mathf.Clamp01((d - 0.55f) / 0.45f) * 0.55f));
            // .story: radial rgba(40,14,30,.86) → rgba(10,4,10,.96) em 75%
            storyTex = Radial(128, 0.5f, 0.55f, (d) => Color.Lerp(Rgba(40, 14, 30, 0.86f), Rgba(10, 4, 10, 0.96f), Mathf.Clamp01(d / 0.75f)));
            // #loading: radial #4a1f30 → #150a14 em 70%
            loadTex = Radial(128, 0.5f, 0.4f, (d) => Color.Lerp(Hex("#4a1f30"), Hex("#150a14"), Mathf.Clamp01(d / 0.7f)));
            // .orb: verde/dourado/vermelho em cone
            const int O = 64; orbTex = new Texture2D(O, O, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            for (int y = 0; y < O; y++)
                for (int x = 0; x < O; x++)
                {
                    float dx = x + 0.5f - O / 2f, dy = (O - 1 - y) + 0.5f - O / 2f;
                    float ang = Mathf.Atan2(dx, -dy) * Mathf.Rad2Deg; if (ang < 0) ang += 360; // a partir do topo, sentido horário
                    var c = ang < 120 ? GREEN : ang < 240 ? GOLD : RED;
                    c.a = Mathf.Clamp01(O / 2f - Mathf.Sqrt(dx * dx + dy * dy));
                    orbTex.SetPixel(x, y, c);
                }
            orbTex.Apply();
            portraits = new Texture2D[Characters.All.Length];
            for (int i = 0; i < portraits.Length; i++) portraits[i] = Resources.Load<Texture2D>("Retratos/" + Characters.All[i].id);
        }
        // gradiente radial "ellipse farthest-corner" (d = 0 no centro, 1 no canto mais longe)
        static Texture2D Radial(int n, float cx, float cy, Func<float, Color> f)
        {
            var t = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            float fx = Mathf.Max(cx, 1 - cx), fy = Mathf.Max(cy, 1 - cy);
            for (int y = 0; y < n; y++)
                for (int x = 0; x < n; x++)
                {
                    float u = (x + 0.5f) / n - cx, v = (1 - (y + 0.5f) / n) - cy;
                    float d = Mathf.Sqrt(u * u / (fx * fx) + v * v / (fy * fy)) / Mathf.Sqrt(2);
                    t.SetPixel(x, y, f(d));
                }
            t.Apply();
            return t;
        }

        // logo RASTAX: "RASTA" com faixas verde/dourado/vermelho e contorno; "X" creme e inclinado
        void BuildLogo()
        {
            if (logoRasta && Mathf.Approximately(logoBuiltFor, Screen.height)) return;
            if (logoRasta) { Destroy(logoRasta); Destroy(logoX); }
            logoBuiltFor = Screen.height;
            int px = Mathf.RoundToInt(124 * u);
            logoRasta = LogoPart("RASTA", px, true, out logoRastaOff, out logoRastaW);
            logoX = LogoPart("X", px, false, out logoXOff, out logoXW);
        }
        Texture2D LogoPart(string s, int px, bool bands, out Vector2 textOff, out float textW)
        {
            var font = TextPaint.Bungee;
            float sp = 0.02f * px;
            var b = TextPaint.Measure(font, s, px, sp);
            int pad = Mathf.CeilToInt(30 * u);
            int W = Mathf.CeilToInt(b.width) + pad * 2, H = Mathf.CeilToInt(b.top - b.bottom) + pad * 2 + Mathf.CeilToInt(30 * u);
            float cx = W / 2f, cy = pad + (b.top - b.bottom) / 2f;
            var mask = TextPaint.Mask(font, s, px, W, H, cx, cy, sp);
            float sw = 1.5f * u; // -webkit-text-stroke: 3px (metade para fora)
            var outer = TextPaint.Dilate(mask, W, H, sw);
            var inner = TextPaint.Erode(mask, W, H, sw);
            var img = new Color[W * H];
            // drop-shadow(0 6px 0 #2a0f1c) e drop-shadow(0 14px 20px rgba(0,0,0,.45))
            int o6 = Mathf.RoundToInt(6 * u), o14 = Mathf.RoundToInt(14 * u);
            var union = new float[W * H];
            for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { float a = outer[y * W + x]; if (y >= o6) a = Mathf.Max(a, outer[(y - o6) * W + x]); union[y * W + x] = a; }
            var soft = TextPaint.Blur(union, W, H, Mathf.Max(1, Mathf.RoundToInt(5 * u)));
            TextPaint.Over(img, W, H, soft, new Color(0, 0, 0, 0.45f), 0, o14);
            TextPaint.Over(img, W, H, outer, Hex("#2a0f1c"), 0, o6);
            TextPaint.Over(img, W, H, outer, Hex("#1a0c14"));
            if (bands)
            {
                float top = cy - (b.top - b.bottom) / 2f, h = b.top - b.bottom;
                var fill = new float[W * H];
                foreach (var (c, from, to) in new[] { (GREEN, 0f, 0.33f), (GOLD, 0.33f, 0.66f), (RED, 0.66f, 2f) })
                {
                    for (int y = 0; y < H; y++)
                    {
                        float t = (y + 0.5f - top) / h;
                        bool inBand = (from == 0 ? t < to : t >= from && t < to);
                        for (int x = 0; x < W; x++) fill[y * W + x] = inBand ? inner[y * W + x] : 0;
                    }
                    TextPaint.Over(img, W, H, fill, c);
                }
            }
            else TextPaint.Over(img, W, H, inner, PAPER);
            textOff = new Vector2(pad, pad);
            textW = b.width;
            if (bands) logoGlyphH = b.top - b.bottom;
            var tex = TextPaint.ToTexture(img, W, H);
            return tex;
        }

        // #bigLetter: letra dourada com contorno, brilho e sombra
        Texture2D BigLetterTex(string ch)
        {
            int px = Mathf.RoundToInt(300 * u);
            string key = ch + "|" + px;
            if (bigLetters.TryGetValue(key, out var t) && t) return t;
            var font = TextPaint.Bungee;
            var b = TextPaint.Measure(font, ch, px);
            int pad = Mathf.CeilToInt(70 * u);
            int W = Mathf.CeilToInt(b.width) + pad * 2, H = Mathf.CeilToInt(b.top - b.bottom) + pad * 2;
            var mask = TextPaint.Mask(font, ch, px, W, H, W / 2f, H / 2f);
            float sw = 2.5f * u;
            var outer = TextPaint.Dilate(mask, W, H, sw);
            var inner = TextPaint.Erode(mask, W, H, sw);
            var img = new Color[W * H];
            var glow = TextPaint.Blur(outer, W, H, Mathf.Max(2, Mathf.RoundToInt(14 * u)));
            for (int i = 0; i < glow.Length; i++) glow[i] = Mathf.Clamp01(glow[i] * 1.6f);
            TextPaint.Over(img, W, H, glow, new Color(1, 198 / 255f, 26 / 255f, 0.8f));
            TextPaint.Over(img, W, H, outer, Hex("#2a0f1c"), 0, Mathf.RoundToInt(14 * u));
            TextPaint.Over(img, W, H, outer, Hex("#1a0c14"));
            TextPaint.Over(img, W, H, inner, GOLD);
            t = TextPaint.ToTexture(img, W, H);
            bigLetters[key] = t;
            return t;
        }

        // ======================================================================
        void OnGUI()
        {
            navBuild.Clear();
            if (titleGrad == null) BuildUiTextures();
            float W = Screen.width, H = Screen.height;

            // vinheta (sempre)
            GUI.DrawTexture(new Rect(0, 0, W, H), vignetteTex, ScaleMode.StretchToFill, true);

            if (state == State.Loading) { DrawLoading(); return; }

            if (storyLines == null)
            {
                switch (state)
                {
                    case State.Title: case State.Intro: DrawTitle(); break;
                    case State.Play: DrawHUD(); DrawTouch(); break;
                    case State.Pause: DrawHUD(); if (sub == Sub.None) DrawPause(); break;
                    case State.Finish: DrawFinish(); break;
                }
                if (sub == Sub.Settings) DrawSettings();
                else if (sub == Sub.Credits) DrawCredits();
                else if (sub == Sub.Quit) DrawQuit();
            }
            if (state == State.Play || state == State.Pause) DrawToast();
            DrawBigLetter();
            if (fade > 0.001f) Box(new Rect(0, 0, W, H), A(Hex("#12060f"), fade));
            if (storyLines != null) DrawStory();
            DrawNowPlaying();
            // celular em pé: o jogo é deitado (igual à web)
            if (GameInput.TouchMode && Screen.height > Screen.width)
            {
                Box(new Rect(0, 0, W, H), Hex("#12060f"));
                Text(0, VH / 2 - 120, VW, 80, "↻", Sym(64, GOLD));
                Text(20, VH / 2 - 30, VW - 40, 60, "GIRE O CELULAR", S(true, 34, PAPER));
                Text(20, VH / 2 + 30, VW - 40, 60, "O RASTAX se joga com a tela deitada", S(false, 20, A(PAPER, 0.8f), TextAnchor.MiddleCenter, false, true));
            }
            if (cfg.fps)
            {
                string f = $"{Mathf.RoundToInt(fpsShown)} FPS · {(fpsShown > 0 ? 1000f / fpsShown : 0):0.0} ms · {QUAL_LABEL[Array.IndexOf(QUAL, cfg.qual)]}";
                var st = S(false, 11, Hex("#99ff99"), TextAnchor.MiddleCenter, true);
                float w = TextW(f, st) + 20;
                Box((VW - w) / 2, 6, w, 20, A(Color.black, 0.6f), 10);
                Text((VW - w) / 2, 6, w, 20, f, st);
            }
            if (Event.current.type == EventType.Repaint) { navItems = new List<NavItem>(navBuild); if (focus >= navItems.Count) focus = Mathf.Max(0, navItems.Count - 1); }
        }

        void DrawLoading()
        {
            GUI.DrawTexture(new Rect(0, 0, Screen.width, Screen.height), loadTex, ScaleMode.StretchToFill);
            BuildLogo();
            float lh = 124 * 0.9f;
            DrawLogo(0, VH / 2f - 90, VW, lh);
            float bw = Mathf.Min(320, VW * 0.7f), bx = (VW - bw) / 2, by = VH / 2f + 40;
            Box(bx, by, bw, 8, A(Color.white, 0.12f), 6);
            float k = charLoading ? 0.6f + 0.3f * Mathf.PingPong(Time.unscaledTime, 1) : 0.95f;
            Box(bx, by, bw * k, 8, GOLD, 6);
            Text(0, by + 22, VW, 20, "Chamando o rasta…", S(false, 14, A(PAPER, 0.8f)));
        }

        void DrawLogo(float x, float y, float w, float lineH)
        {
            if (!logoRasta) return;
            float k = 1 / u; // texturas em px de tela → px de CSS
            float rw = logoRastaW * k, xw = logoXW * k, gap = 0.02f * 124, gh = logoGlyphH * k;
            float x0 = x + (w - (rw + gap + xw)) / 2;
            float ty = y + (lineH - gh) / 2;
            GUI.DrawTexture(R(x0 - logoRastaOff.x * k, ty - logoRastaOff.y * k, logoRasta.width * k, logoRasta.height * k), logoRasta);
            // X: inline-block com rotate(-8deg) translateY(4px)
            float xx = x0 + rw + gap;
            var m = GUI.matrix;
            GUIUtility.RotateAroundPivot(-8, new Vector2((xx + xw / 2) * u, (ty + 4 + gh / 2) * u));
            GUI.DrawTexture(R(xx - logoXOff.x * k, ty + 4 - logoXOff.y * k, logoX.width * k, logoX.height * k), logoX);
            GUI.matrix = m;
        }

        // ---------- tela inicial ----------
        float titleH = 900;
        void DrawTitle()
        {
            GUI.DrawTexture(new Rect(0, 0, Screen.width, Screen.height), titleGrad, ScaleMode.StretchToFill, true);
            BuildLogo();
            float w = Mathf.Min(520, VW - 32), x = Mathf.Max(16, 0.07f * VW);
            if (VW < 640) x = (VW - w) / 2;
            float y = Mathf.Max(16, (VH - titleH) / 2);
            // menu mais alto que a tela (celular deitado): desenha a coluna reduzida a partir do topo
            var mTitle = GUI.matrix;
            float tk = Mathf.Min(1, (VH - 24) / titleH);
            if (tk < 1) { y = 12; GUIUtility.ScaleAroundPivot(Vector2.one * tk, new Vector2(x * u, 12 * u)); }
            float y0 = y;
            var lv = Lv;
            bool locked = Locked(faseIdx);

            // .stripe
            float sx = x + (w - 160) / 2;
            GUI.DrawTexture(R(sx, y, 160 / 3f + 0.5f, 8), Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, GREEN, Vector4.zero, new Vector4(4, 0, 0, 4) * u);
            Box(sx + 160 / 3f, y, 160 / 3f + 0.5f, 8, GOLD);
            GUI.DrawTexture(R(sx + 320 / 3f, y, 160 / 3f, 8), Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, RED, Vector4.zero, new Vector4(0, 4, 4, 0) * u);
            y += 8 + 18;
            // .logo
            DrawLogo(x, y, w, 124 * 0.9f);
            y += 124 * 0.9f;
            // .tag
            y += 10;
            string tag = (lv.blockchain ? "MAPA SECRETO" : lv.bonus ? "FASE BÔNUS" : lv.n <= 6 ? "A HISTÓRIA" : "DESAFIO") + " · " + (string.IsNullOrEmpty(lv.dica) ? Themes.Get(lv.ceu).name : lv.dica).ToUpperInvariant();
            y += SpacedWrap(x, y, w, tag, S(true, 16, GOLD), 0.18f, 20, true);
            y += 26;
            // .word.menu
            y -= 18;
            DrawWord(x, y, w, 18, letterSet, null, false, 10, $"{letterSet.Count}/12");
            y += 22 + 18;
            // .fasepick
            float pw = Mathf.Min(400, w), px0 = x + (w - pw) / 2;
            float infoW = pw - 40 * 2 - 24, ih = 84;
            if (ArrowBtn(px0, y + (ih - 40) / 2, 40, "▲")) ChangeFase(-1);
            float ix = px0 + 52;
            Box(ix, y, infoW, ih, Rgba(20, 8, 18, 0.7f), 14);
            Border(R(ix, y, infoW, ih), locked ? Hex("#777777") : GOLD, new Vector4(0, 3, 0, 0), 14);
            {
                float cy = y + 3 + 7;
                string label = lv.Label, stars = new string('★', lv.Stars) + new string('☆', 5 - lv.Stars);
                var stL = S(true, 13, GOLD);
                float lw = SpacedW(label, stL, 0.1f), sw2 = TextW(stars, Sym(13, GOLD)) + 6 + 0.65f * 5;
                bool done = level.letters.Count > 0 && level.letters.All(L => phaseSet.Contains(L.idx));
                float dw = done ? TextW(" ✔", Sym(13, Hex("#4fe08a"))) : 0;
                float lx = ix + (infoW - (lw + sw2 + dw)) / 2;
                Spaced(lx, cy, 16, label, stL, 0.1f);
                Text(lx + lw + 6, cy, sw2, 16, stars, Sym(13, GOLD, TextAnchor.MiddleLeft));
                if (done) Text(lx + lw + sw2, cy, dw + 4, 16, " ✔", Sym(13, Hex("#4fe08a"), TextAnchor.MiddleLeft));
                cy += 16;
                var nameSt = S(true, 18, A(PAPER, locked ? 0.7f : 1));
                Text(ix + 12, cy, infoW - 24, 22, lv.nome, nameSt);
                cy += 22;
                var song = Musicas.Da(lv);
                if (song != null)
                {
                    var ss = S(false, 11, A(GOLD, 0.9f), TextAnchor.MiddleLeft, true);
                    string t = $"{song.artista} — {song.titulo}";
                    float tw = TextW("♪ ", Sym(11, GOLD)) + TextW(t, ss);
                    float tx = ix + Mathf.Max(12, (infoW - tw) / 2);
                    Text(tx, cy, 14, 14, "♪", Sym(11, A(GOLD, 0.9f), TextAnchor.MiddleLeft));
                    Text(tx + TextW("♪ ", Sym(11, GOLD)), cy, infoW - 24, 14, Ellipsis(t, ss, infoW - 40), ss);
                }
                cy += 14;
                int got = level.letters.Count(L => phaseSet.Contains(L.idx));
                string lt = level.letters.Count > 0 ? $" · letras {got}/{level.letters.Count}" : "";
                string fb = locked ? LockText(lv) : (best != null ? $"Recorde {Fmt(best.Value.time)} · rank {best.Value.rank}" : Themes.Get(lv.ceu).name) + lt;
                Text(ix + 12, cy, infoW - 24, 15, fb, S(false, 12, A(PAPER, 0.75f)));
            }
            if (ArrowBtn(px0 + pw - 40, y + (ih - 40) / 2, 40, "▼")) ChangeFase(1);
            y += ih + 12;
            // .charpick
            float cw = Mathf.Min(400, w), cx0 = x + (w - cw) / 2, chH = 92;
            if (ArrowBtn(cx0, y + (chH - 48) / 2, 48, "◀") && !charLoading) { SelectChar(charIdx - 1); snd.Play("click"); }
            float chx = cx0 + 60, chw = cw - 48 * 2 - 24;
            Box(chx, y, chw, chH, Rgba(20, 8, 18, 0.7f), 14);
            Border(R(chx, y, chw, chH), GREEN, new Vector4(5, 0, 0, 0), 14);
            Border(R(chx, y, chw, chH), RED, new Vector4(0, 0, 5, 0), 14);
            {
                var pr = R(chx + 5 + 6, y + 6, 64, 80);
                GUI.DrawTexture(pr, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, Rgba(255, 198, 26, 0.18f), 0, 10 * u);
                Img(pr, portraits[charIdx], 10);
                Ring(pr, Rgba(255, 198, 26, 0.6f), 2, 10);
                float tx = chx + 5 + 6 + 64 + 12, tw = chw - (tx - chx) - 14 - 5;
                var lab = S(false, 11, A(PAPER, 0.75f));
                string l1 = "ESCOLHA SEU RASTA", l2 = $"{charIdx + 1}/{Characters.All.Length}";
                float w1 = SpacedW(l1, lab, 0.14f), w2 = SpacedW(l2, S(false, 11, GOLD), 0.14f);
                float lx = tx + (tw - (w1 + 4 + w2)) / 2;
                float ty = y + (chH - (14 + 31)) / 2;
                Spaced(lx, ty, 14, l1, lab, 0.14f);
                Spaced(lx + w1 + 4 + 0.14f * 11, ty, 14, l2, S(false, 11, GOLD), 0.14f);
                var ns = S(true, 26, A(PAPER, charLoading ? 0.55f + 0.3f * Mathf.PingPong(Time.unscaledTime * 1.25f, 1) : 1));
                string nm = Characters.All[charIdx].nome;
                float nw = SpacedW(nm, ns, 0.05f);
                Spaced(tx + (tw - nw) / 2, ty + 14, 31, nm, ns, 0.05f);
            }
            if (ArrowBtn(cx0 + cw - 48, y + (chH - 48) / 2, 48, "▶") && !charLoading) { SelectChar(charIdx + 1); snd.Play("click"); }
            y += chH + 12;
            // .chthumbs
            int n = Characters.All.Length;
            float tW = n * 50 + (n - 1) * 6, tx0 = x + (w - tW) / 2;
            for (int i = 0; i < n; i++)
            {
                bool on = i == charIdx;
                float bx = tx0 + i * 56, by = y + 6;
                var r = R(bx, by, 50, 62);
                bool hov = r.Contains(Event.current.mousePosition);
                if (on) r = R(bx - 2.5f, by - 3 - 3.1f, 55, 68.2f);
                else if (hov) r = R(bx, by - 2, 50, 62);
                var c = GUI.color; GUI.color = A(Color.white, on || hov ? 1 : 0.7f);
                if (on) GUI.DrawTexture(new Rect(r.x - 10 * u, r.y - 10 * u, r.width + 20 * u, r.height + 20 * u), Mats.Glow, ScaleMode.StretchToFill, true, 0, Rgba(255, 198, 26, 0.45f), 0, 0);
                GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, on ? Rgba(255, 198, 26, 0.22f) : A(Color.white, 0.08f), 0, 10 * u);
                Img(r, portraits[i], 10);
                GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, on ? GOLD : A(Color.white, 0.18f), (on ? 3 : 2) * u, 10 * u);
                GUI.color = c;
                if (GUI.Button(R(bx, by, 50, 62), GUIContent.none, GUIStyle.none) && !charLoading && !on) { SelectChar(i); snd.Play("click"); }
            }
            y += 74 + 20;
            // #btnPlay
            var bs = BtnSize("JOGAR", BK.Big);
            y += 6;
            if (Btn(x + (w - bs.x) / 2, y, bs.x, bs.y, "JOGAR", BK.Big, !locked) && !charLoading) StartGame();
            y += bs.y + 6;
            // .best (vazio) — margin-top 14, min-height 18
            y += 14 + 18;
            // .acct
            y += 14;
            var items = new (string t, Action a)[] {
                ("ONLINE", () => Toast("O modo <b>ONLINE</b> ainda não chegou na versão Unity", 2.6f)),
                ("TOP 10", () => Toast("O <b>TOP 10</b> ainda não chegou na versão Unity", 2.6f)),
                ("CONFIGURAÇÕES", () => OpenSub(Sub.Settings)),
                ("CRÉDITOS", () => OpenSub(Sub.Credits)),
            };
            var rows = new List<List<(string t, Action a, Vector2 s)>> { new List<(string, Action, Vector2)>() };
            float rowW = 0;
            foreach (var it in items)
            {
                var s2 = BtnSize(it.t, BK.GhostSmall);
                float add = s2.x + 12 + (rows[rows.Count - 1].Count > 0 ? 8 : 0);
                if (rowW + add > w && rows[rows.Count - 1].Count > 0) { rows.Add(new List<(string, Action, Vector2)>()); rowW = 0; add = s2.x + 12; }
                rows[rows.Count - 1].Add((it.t, it.a, s2)); rowW += add;
            }
            foreach (var row in rows)
            {
                float rw = row.Sum(r => r.s.x + 12) + (row.Count - 1) * 8, rx = x + (w - rw) / 2;
                foreach (var it in row) { if (Btn(rx + 6, y + 6, it.s.x, it.s.y, it.t, BK.GhostSmall)) it.a(); rx += it.s.x + 12 + 8; }
                y += row[0].s.y + 12;
            }
            // .controls.desk (no celular não aparece: lá os controles estão na tela, igual à web)
            if (!GameInput.TouchMode) {
            y += 26;
            string[][] ctl = {
                new[] { "W A S D", " mover · ", "↑↓", " fase" }, new[] { "MOUSE", " câmera" },
                new[] { "ESPAÇO", " pular · na parede: salto" }, new[] { "SHIFT", " correr · ", "C", " deslizar" },
                new[] { "R", " sound system" }, new[] { "M", " som · ", "ESC", " pausa" },
            };
            float colW = (w - 18) / 2;
            for (int i = 0; i < ctl.Length; i++)
            {
                float cx = x + (i % 2) * (colW + 18), cy = y + (i / 2) * 30;
                for (int k = 0; k < ctl[i].Length; k++)
                {
                    if (k % 2 == 0) cx += Kbd(cx, cy, ctl[i][k]) + 6;
                    else { var st = S(false, 14, A(PAPER, 0.92f), TextAnchor.MiddleLeft); float tw2 = TextW(ctl[i][k], st); Text(cx, cy, tw2 + 4, 22, ctl[i][k], st); cx += tw2; }
                }
            }
            y += 3 * 30 - 8;
            // .pad
            y += 14;
            Text(x, y, w, 15, "Controle (PS/Xbox) também funciona", S(false, 12, A(PAPER, 0.6f)));
            y += 15;
            }
            titleH = y - y0;
            GUI.matrix = mTitle;
            DrawToastTitle();
        }
        static string Ellipsis(string s, GUIStyle st, float maxW)
        {
            if (st.CalcSize(new GUIContent(s)).x / (Screen.height / (GameInput.TouchMode ? 720f : 1080f)) <= maxW) return s;
            while (s.Length > 4 && st.CalcSize(new GUIContent(s + "…")).x / (Screen.height / (GameInput.TouchMode ? 720f : 1080f)) > maxW) s = s.Substring(0, s.Length - 1);
            return s.TrimEnd() + "…";
        }
        // kbd: Bungee 11, fundo claro, borda, raio 6
        float Kbd(float x, float y, string t)
        {
            bool sym = t == "↑↓";
            var st = sym ? Sym(12, PAPER) : S(true, 11, PAPER);
            float tw = sym ? TextW(t, st) : SpacedW(t, st, 0);
            float w = tw + 14, h = 20;
            Box(x, y + 1, w, h, A(Color.white, 0.12f), 6);
            Ring(R(x, y + 1, w, h), A(Color.white, 0.25f), 1, 6);
            Text(x, y + 1, w, h, t, st);
            return w;
        }
        // botão redondo das setas (.arrow)
        bool ArrowBtn(float x, float y, float size, string glyph)
        {
            var r = R(x, y, size, size);
            bool hov = r.Contains(Event.current.mousePosition);
            GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, hov ? GOLD : A(Color.white, 0.12f), 0, size / 2 * u);
            if (!hov) GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, A(Color.white, 0.25f), 2 * u, size / 2 * u);
            Text(x, y, size, size, glyph, Sym(size >= 48 ? 18 : 14, hov ? INK : PAPER));
            return GUI.Button(r, GUIContent.none, GUIStyle.none);
        }

        // palavra CRYPTORASTAS: acesa (salva), piscando (pega nesta corrida) ou apagada
        void DrawWord(float x, float y, float w, float fs, HashSet<int> set, HashSet<int> run, bool hud, float gap, string count)
        {
            var st0 = S(true, fs, PAPER);
            float cw = 1.15f * fs, rowW = 12 * cw + 11 * 3;
            float countW = count != null ? SpacedW(count, S(true, 12, GOLD), 0.08f) : 0;
            float total = rowW + (count != null ? gap + countW : 0);
            float lx = x + (w - total) / 2;
            for (int i = 0; i < 12; i++)
            {
                Color c; bool lit;
                if (hud) { lit = run != null && run.Contains(i); c = lit ? LetterColor(i) : set.Contains(i) ? A(PAPER, 0.55f) : A(PAPER, 0.22f); }
                else
                {
                    lit = set.Contains(i);
                    bool pend = !lit && pending.Contains(i);
                    c = lit ? LetterColor(i) : pend ? Color.Lerp(PAPER, GOLD, Mathf.PingPong(Time.unscaledTime / 0.6f, 1)) : A(PAPER, 0.22f);
                }
                float cx = lx + i * (cw + 3);
                if (lit) GUI.DrawTexture(R(cx - fs * 0.35f, y - fs * 0.25f, cw + fs * 0.7f, fs * 1.7f), Mats.Glow, ScaleMode.StretchToFill, true, 0, A(LetterColor(i), 0.35f), 0, 0);
                Text(cx, y, cw, fs * 1.2f, Story.Word[i].ToString(), S(true, fs, c));
            }
            if (count != null) Spaced(lx + rowW + gap, y + (fs * 1.2f - 15) / 2 + 1, 15, count, S(true, 12, A(GOLD, 0.85f)), 0.08f);
        }
        static Color LetterColor(int i) => i % 3 == 0 ? Hex("#4fe08a") : i % 3 == 2 ? Hex("#ff6a5a") : GOLD;

        // ---------- HUD ----------
        void DrawHUD()
        {
            var sh = Rgba(0, 0, 0, 0.45f);
            // .tl: tempo e checkpoint
            Text(18, 14, 300, 40, Fmt(runTime), S(true, 34, PAPER, TextAnchor.MiddleLeft), sh, 0, 3);
            var cpSt = S(false, 13, A(PAPER, 0.9f), TextAnchor.MiddleLeft);
            float x = 18, y = 56;
            Spaced(x, y, 16, "CHECKPOINT ", cpSt, 0.14f, Rgba(0, 0, 0, 0.6f));
            x += SpacedW("CHECKPOINT ", cpSt, 0.14f) + 0.14f * 13;
            var b = S(false, 13, Hex("#5ff09a"), TextAnchor.MiddleLeft, true);
            string cpN = Mathf.Max(0, cpIndex + 1).ToString();
            Spaced(x, y, 16, cpN, b, 0.14f, Rgba(0, 0, 0, 0.6f)); x += SpacedW(cpN, b, 0.14f) + 0.14f * 13;
            Spaced(x, y, 16, "/" + level.checkpoints.Count, cpSt, 0.14f, Rgba(0, 0, 0, 0.6f));

            // .tr: sementes, som, pausa
            float right = VW - 16, top = 14;
            float bx = right - 42;
            if (CircleBtn(bx, top, 42, "II", true)) SetPause(true);
            bx -= 52;
            if (CircleBtn(bx, top, 42, snd.muted ? "✕" : "♪", false)) ToggleMute();
            var cnt = S(true, 22, PAPER, TextAnchor.MiddleLeft); var tot = S(true, 14, A(PAPER, 0.7f), TextAnchor.MiddleLeft);
            string sN = seedsGot.ToString(), sT = "/" + level.seeds.Count;
            float pillW = 10 + 20 + 8 + TextW(sN, cnt) + TextW(sT, tot) + 16, pillH = 42;
            float px = bx - 10 - pillW;
            Box(px, top, pillW, pillH, Rgba(20, 8, 18, 0.55f), 30);
            GUI.DrawTexture(R(px + 10 - 10, top + 11 - 10, 40, 40), Mats.Glow, ScaleMode.StretchToFill, true, 0, Rgba(255, 200, 80, 0.8f), 0, 0);
            GUI.DrawTexture(R(px + 10, top + 11, 20, 20), orbTex);
            Text(px + 38, top, 80, pillH, sN, cnt);
            Text(px + 38 + TextW(sN, cnt), top + 2, 80, pillH, sT, tot);

            // .word.hud
            {
                float fs = 15, cw = 1.15f * fs, rowW = 12 * cw + 11 * 3, w = rowW + 24;
                Box((VW - w) / 2, 16, w, fs * 1.2f + 10, Rgba(20, 8, 18, 0.45f), 20);
                DrawWord((VW - w) / 2, 21, w, fs, phaseSet, pending, true, 0, null);
            }
        }
        // controles de toque (iguais aos da web): joystick, PULO, CORRER, DESLIZA
        void DrawTouch()
        {
            if (!GameInput.TouchMode || autopilot) return;
            var st = input.Stick;
            Vector2 c = input.stickActive ? input.stickOrigin : st.c;
            Box(c.x - st.r, c.y - st.r, st.r * 2, st.r * 2, Rgba(255, 255, 255, 0.08f), st.r);
            Ring(R(c.x - st.r, c.y - st.r, st.r * 2, st.r * 2), Rgba(255, 255, 255, 0.2f), 3, st.r);
            float kr = 50; var k = c + input.knob;
            Box(k.x - kr, k.y - kr, kr * 2, kr * 2, Rgba(255, 246, 230, 0.75f), kr);
            void Round(GameInput.Circ b, Color bg, string label, float size, Color fg)
            {
                Box(b.c.x - b.r, b.c.y - b.r + 8, b.r * 2, b.r * 2, Rgba(0, 0, 0, 0.25f), b.r);
                Box(b.c.x - b.r, b.c.y - b.r, b.r * 2, b.r * 2, bg, b.r);
                Text(b.c.x - b.r, b.c.y - b.r, b.r * 2, b.r * 2, label, S(true, size, fg));
            }
            var ink = Hex("#1a0a14");
            Round(input.JumpB, input.jumpHeldT ? Hex("#e0a810") : GOLD, "PULO", 28, ink);
            Round(input.RunB, input.sprintToggle ? GREEN : Rgba(255, 255, 255, 0.75f), "CORRER", 19, input.sprintToggle ? Color.white : ink);
            Round(input.SlideB, input.slideFlash ? GREEN : Rgba(255, 255, 255, 0.75f), "DESLIZA", 17, input.slideFlash ? Color.white : ink);
            if (Event.current.type == EventType.Repaint) input.slideFlash = false;
        }

        bool CircleBtn(float x, float y, float size, string glyph, bool display)
        {
            var r = R(x, y, size, size);
            Box(r, Rgba(20, 8, 18, 0.55f), size / 2);
            Text(x, y, size, size, glyph, display ? S(true, 16, PAPER) : Sym(16, PAPER));
            return Cursor.lockState != CursorLockMode.Locked && GUI.Button(r, GUIContent.none, GUIStyle.none);
        }

        // #toast
        string ToastHtml(string s) => s.Replace("<b>", "<b><color=#ffc61a>").Replace("</b>", "</color></b>");
        void DrawToast()
        {
            if (toastT <= 0 || string.IsNullOrEmpty(toastText)) return;
            float a = Mathf.Clamp01(toastT / 0.3f);
            var st = toastCp ? S(true, 24, PAPER, TextAnchor.MiddleCenter, false, true) : S(false, 24, PAPER, TextAnchor.MiddleCenter, false, true);
            string html = ToastHtml(toastText);
            float maxW = VW * 0.9f - 48;
            float tw = Mathf.Min(maxW, TextW(StripColors(html), st) + 2);
            float th = TextH(html, st, tw);
            float w = tw + 48, h = th + 24, x = (VW - w) / 2, y = VH * 0.18f + (1 - a) * -10;
            var c = GUI.color; GUI.color = A(Color.white, a);
            Box(x, y, w, h, Rgba(20, 8, 18, 0.7f), 14);
            Border(R(x, y, w, h), toastCp ? GREEN : GOLD, new Vector4(5, 0, 0, 0), 14);
            Text(x + 24, y + 12, tw, th, html, st);
            GUI.color = c;
        }
        // aviso na tela inicial (ONLINE / TOP 10 / bônus trancado)
        void DrawToastTitle() => DrawToast();

        // #bigLetter: entra grande girando, fica, e sobe sumindo
        void DrawBigLetter()
        {
            if (bigLetterT <= 0 || bigLetter == null) return;
            float e = 1.15f - bigLetterT, p = Mathf.Clamp01(e / 1.15f);
            float op, sc, rot = 0, ty = 0;
            if (p < 0.18f) { float k = p / 0.18f; k = 1 - (1 - k) * (1 - k); op = k; sc = Mathf.Lerp(2.2f, 1, k); rot = Mathf.Lerp(-8, 0, k); }
            else if (p < 0.75f) { op = 1; sc = 1; }
            else { float k = (p - 0.75f) / 0.25f; op = 1 - k; sc = Mathf.Lerp(1, 0.7f, k); ty = -0.3f * VH * k; }
            var tex = BigLetterTex(bigLetter);
            float w = tex.width * sc, h = tex.height * sc;
            var center = new Vector2(Screen.width / 2f, Screen.height / 2f + ty * u);
            var m = GUI.matrix; var c = GUI.color;
            GUIUtility.RotateAroundPivot(rot, center);
            GUI.color = A(Color.white, op);
            GUI.DrawTexture(new Rect(center.x - w / 2, center.y - h / 2, w, h), tex);
            GUI.matrix = m; GUI.color = c;
        }

        // #nowPlaying: pílula no canto de baixo à direita
        void DrawNowPlaying()
        {
            if (nowPlayingT <= 0 || nowPlaying == null || storyLines != null) return;
            float a = Mathf.Clamp01(nowPlayingT * 2) * Mathf.Clamp01((6 - nowPlayingT) * 2) * 0.92f;
            var tSt = S(false, 12, GOLD, TextAnchor.MiddleLeft, true); var aSt = S(false, 12, A(PAPER, 0.65f), TextAnchor.MiddleLeft, true);
            string t = nowPlaying.titulo, ar = (nowPlaying.artista != "" ? nowPlaying.artista + " · " : "") + "Audius";
            float noteW = TextW("♪ ", Sym(12, GOLD));
            float w = Mathf.Min(520, 14 + noteW + TextW(t, tSt) + 6 + TextW(ar, aSt) + 14), h = 26;
            float x = VW - 16 - w, y = VH - 12 - h + (1 - a / 0.92f) * 8;
            var c = GUI.color; GUI.color = A(Color.white, a);
            Box(x, y, w, h, Rgba(20, 8, 18, 0.6f), 20);
            Text(x + 14, y, noteW, h, "♪", Sym(12, GOLD, TextAnchor.MiddleLeft));
            string tt = Ellipsis(t, tSt, w - 28 - noteW - TextW(ar, aSt) - 6);
            Text(x + 14 + noteW, y, w, h, tt, tSt);
            Text(x + 14 + noteW + TextW(tt, tSt) + 6, y, w, h, ar, aSt);
            GUI.color = c;
        }

        // ---------- .story: narrativa (intro e abertura das fases) ----------
        void DrawStory()
        {
            GUI.DrawTexture(new Rect(0, 0, Screen.width, Screen.height), storyTex, ScaleMode.StretchToFill, true);
            string line = storyLines[Mathf.Min(storyIdx, storyLines.Count - 1)].ToUpperInvariant();
            float k = Mathf.Clamp01(storyT / 1.1f); k = 1 - (1 - k) * (1 - k);
            float maxW = Mathf.Min(760, VW - 48);
            var st = S(true, 52, A(PAPER, k), TextAnchor.UpperCenter, false, true);
            float th = TextH(line, st, maxW);
            float labelH = storyLabel != null ? 14 + 14 : 0;
            float total = labelH + th + 28 + 18 + 15;
            float y = (VH - total) / 2 + (1 - k) * 10;
            if (storyLabel != null)
            {
                var ls = S(true, 14, A(GOLD, k));
                float lw = SpacedW(storyLabel.ToUpperInvariant(), ls, 0.2f);
                Spaced((VW - lw) / 2, y, 16, storyLabel.ToUpperInvariant(), ls, 0.2f);
                y += labelH;
            }
            // text-shadow: 0 4px 0 #2a0f1c
            Text((VW - maxW) / 2, y, maxW, th + 10, line, st, A(Hex("#2a0f1c"), k), 0, 4);
            y += th + 28 + 18;
            var sk = S(false, 12, A(PAPER, 0.5f));
            string skip = Story.Pular.ToUpperInvariant();
            float sw = SpacedW(skip, sk, 0.18f);
            Spaced((VW - sw) / 2, y, 15, skip, sk, 0.18f);
        }

        // ---------- painéis (.panel) ----------
        void Overlay(Color c) => Box(new Rect(0, 0, Screen.width, Screen.height), c);
        void PanelBg(float x, float y, float w, float h, float alpha = 0.88f)
        {
            // box-shadow: 0 30px 80px rgba(0,0,0,.5) (aproximado)
            GUI.DrawTexture(R(x - 40, y - 10, w + 80, h + 100), Mats.Glow, ScaleMode.StretchToFill, true, 0, Rgba(0, 0, 0, 0.35f), 0, 0);
            Box(x, y, w, h, Rgba(24, 10, 22, alpha), 22);
            Ring(R(x, y, w, h), A(Color.white, 0.1f), 1, 22);
        }
        void Stripe(float cx, float y)
        {
            float sx = cx - 80;
            GUI.DrawTexture(R(sx, y, 160 / 3f + 0.5f, 8), Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, GREEN, Vector4.zero, new Vector4(4, 0, 0, 4) * u);
            Box(sx + 160 / 3f, y, 160 / 3f + 0.5f, 8, GOLD);
            GUI.DrawTexture(R(sx + 320 / 3f, y, 160 / 3f, 8), Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0, RED, Vector4.zero, new Vector4(0, 4, 4, 0) * u);
        }
        void H2(float x, float y, float w, string t)
        {
            var st = S(true, 42, PAPER);
            float tw = SpacedW(t, st, 0.05f);
            Spaced(x + (w - tw) / 2, y, 50, t, st, 0.05f);
        }
        void FFase(float x, float y, float w)
        {
            var st = S(false, 13, GOLD);
            string t = $"{Lv.Label} · {Lv.nome}";
            float tw = SpacedW(t, st, 0.08f);
            Spaced(x + (w - tw) / 2, y, 16, t, st, 0.08f);
        }

        void DrawPause()
        {
            Overlay(Rgba(14, 6, 12, 0.35f));
            // no navegador não existe "sair do jogo": o botão some
            string[] items = Web ? new[] { "CONTINUAR", "REINICIAR FASE", "CONFIGURAÇÕES", "MENU PRINCIPAL" } : new[] { "CONTINUAR", "REINICIAR FASE", "CONFIGURAÇÕES", "MENU PRINCIPAL", "SAIR" };
            BK[] kinds = { BK.Normal, BK.Ghost, BK.Ghost, BK.Ghost, BK.GhostSmall };
            float colW = Mathf.Max(300, items.Select((t, i) => BtnSize(t, kinds[i]).x).Max());
            float h = 30 + 50 + 14 + 16 + 6;
            foreach (var (t, i) in items.Select((t, i) => (t, i))) h += BtnSize(t, kinds[i]).y + 10 + 2;
            h += 30 - 2;
            float w = colW + 76, x = (VW - w) / 2, y = (VH - h) / 2;
            PanelBg(x, y, w, h, 0.92f);
            float cy = y + 30;
            H2(x, cy, w, "PAUSADO"); cy += 50 + 14 - 6;
            FFase(x, cy, w); cy += 16 + 6;
            Action[] acts = {
                () => SetPause(false),
                () => { ResetRun(); BeginPlay(); },
                () => OpenSub(Sub.Settings),
                () => BackToTitle(),
                () => OpenSub(Sub.Quit),
            };
            for (int i = 0; i < items.Length; i++)
            {
                var s = BtnSize(items[i], kinds[i]);
                cy += 5;
                if (Btn(x + 38, cy, colW, s.y, items[i], kinds[i], true, acts[i])) acts[i]();
                cy += s.y + 5 + 2;
            }
        }

        void DrawFinish()
        {
            Overlay(Rgba(0, 0, 0, 0));
            var lv = Lv;
            var letters = level.letters.OrderBy(L => L.idx).ToList();
            float lettersW = letters.Count > 0 ? letters.Count * 46 + (letters.Count - 1) * 10 : 0;
            float cw = Mathf.Max(380 - 76, Mathf.Max(lettersW, 3 * 120 + 24));
            var storySt = S(false, 15, CREAM, TextAnchor.UpperCenter, false, true, true);
            float storyH = string.IsNullOrEmpty(finishStory) ? 0 : TextH(finishStory, storySt, cw);
            bool hasNext = HasNext();
            var bAgain = BtnSize("JOGAR DE NOVO", BK.Big); var bNext = BtnSize("PRÓXIMA FASE ▶", BK.Normal); var bMenu = BtnSize("MENU PRINCIPAL", BK.GhostSmall);
            bool oneRow = hasNext && bAgain.x + bNext.x + 24 <= cw;
            float btnH = (hasNext && !oneRow ? bAgain.y + 12 + bNext.y + 12 : bAgain.y + 12) + bMenu.y + 12;
            float h = 30 + 26 + 50 + 14 - 6 + 16 + 6 + (storyH > 0 ? storyH + 8 : 0) + (letters.Count > 0 ? 54 + 10 : 0) + 6 + 110 + 14 + 62 + 8 + 14 + 18 + 6 + btnH + 30;
            float w = cw + 76, x = (VW - w) / 2, y = Mathf.Max(16, (VH - h) / 2);
            PanelBg(x, y, w, h);
            float cx = x + 38, cy = y + 30;
            Stripe(x + w / 2, cy); cy += 26;
            H2(x, cy, w, "CHEGOU!"); cy += 50 + 14 - 6;
            FFase(x, cy, w); cy += 16 + 6;
            if (storyH > 0) { Text(cx, cy, cw, storyH, finishStory, storySt); cy += storyH + 8; }
            if (letters.Count > 0)
            {
                float lx = cx + (cw - lettersW) / 2;
                foreach (var L in letters)
                {
                    bool gotRun = finishRun.Contains(L.idx), old = !gotRun && phaseSet.Contains(L.idx);
                    var r = R(lx, cy, 46, 54);
                    if (gotRun)
                    {
                        GUI.DrawTexture(new Rect(r.x - 12 * u, r.y - 12 * u, r.width + 24 * u, r.height + 24 * u), Mats.Glow, ScaleMode.StretchToFill, true, 0, Rgba(255, 198, 26, 0.35f), 0, 0);
                        Box(r, Rgba(255, 198, 26, 0.2f), 10); Ring(r, GOLD, 2, 10);
                        Text(lx, cy, 46, 54, Story.Word[L.idx].ToString(), S(true, 30, GOLD));
                    }
                    else if (old) Text(lx, cy, 46, 54, Story.Word[L.idx].ToString(), S(true, 30, A(PAPER, 0.45f)));
                    else
                    {
                        Box(r, A(Color.white, 0.06f), 10); Ring(r, A(Color.white, 0.2f), 2, 10);
                        Text(lx, cy, 46, 54, "?", S(true, 30, A(PAPER, 0.35f)));
                    }
                    lx += 56;
                }
                cy += 54 + 10;
            }
            cy += 6;
            Color rc = finishRank == "S" ? GOLD : finishRank == "A" ? Hex("#4fe08a") : finishRank == "B" ? Hex("#8ec5ff") : Hex("#e8a0a0");
            if (finishRank == "S") GUI.DrawTexture(R(x + w / 2 - 110, cy - 30, 220, 170), Mats.Glow, ScaleMode.StretchToFill, true, 0, Rgba(255, 198, 26, 0.45f), 0, 0);
            Text(x, cy, w, 110, finishRank, S(true, 110, rc));
            cy += 110 + 14;
            // .stats
            string[] lab = { "TEMPO", "SEMENTES", "QUEDAS" };
            string[] val = { Fmt(runTime), $"{seedsGot}/{level.seeds.Count}", falls.ToString() };
            float sw = (cw - 24) / 3;
            for (int i = 0; i < 3; i++)
            {
                float sx = cx + i * (sw + 12);
                Box(sx, cy, sw, 62, A(Color.white, 0.06f), 12);
                var ls = S(false, 11, A(PAPER, 0.7f));
                float lw = SpacedW(lab[i], ls, 0.12f);
                Spaced(sx + (sw - lw) / 2, cy + 10, 14, lab[i], ls, 0.12f);
                Text(sx, cy + 26, sw, 26, val[i], S(true, 20, PAPER));
            }
            cy += 62 + 8;
            cy += 14;
            Text(x, cy, w, 18, finishRecord ? "NOVO RECORDE!" : best != null ? "Recorde: " + Fmt(best.Value.time) : "", S(false, 15, CREAM));
            cy += 18 + 6;
            Action again = () => StartGame(), next = () => { LoadFase(faseIdx + 1); StartGame(); }, menu = () => BackToTitle();
            if (oneRow)
            {
                float rw = bAgain.x + bNext.x + 24, rx = cx + (cw - rw) / 2;
                if (Btn(rx + 6, cy + 6 + (bAgain.y - bAgain.y) , bAgain.x, bAgain.y, "JOGAR DE NOVO", BK.Big, true, again)) again();
                if (Btn(rx + 6 + bAgain.x + 12, cy + 6 + (bAgain.y - bNext.y) / 2, bNext.x, bNext.y, "PRÓXIMA FASE ▶", BK.Normal, true, next)) next();
                cy += bAgain.y + 12;
            }
            else
            {
                if (Btn(cx + (cw - bAgain.x) / 2, cy + 6, bAgain.x, bAgain.y, "JOGAR DE NOVO", BK.Big, true, again)) again();
                cy += bAgain.y + 12;
                if (hasNext) { if (Btn(cx + (cw - bNext.x) / 2, cy + 6, bNext.x, bNext.y, "PRÓXIMA FASE ▶", BK.Normal, true, next)) next(); cy += bNext.y + 12; }
            }
            if (Btn(cx + (cw - bMenu.x) / 2, cy + 6, bMenu.x, bMenu.y, "MENU PRINCIPAL", BK.GhostSmall, true, menu)) menu();
        }

        // ---------- CONFIGURAÇÕES ----------
        // painel mais alto que a tela (celular deitado): desenha reduzido, a partir do topo
        void DrawSettings()
        {
            Overlay(Rgba(14, 6, 12, 0.55f));
            var m0 = GUI.matrix;
            float k = Mathf.Min(1, (VH - 24) / settingsH);
            if (k < 1) GUIUtility.ScaleAroundPivot(Vector2.one * k, new Vector2(Screen.width / 2f, 12 * u));
            try { DrawSettingsPanel(k < 1); } finally { GUI.matrix = m0; }
        }
        void DrawSettingsPanel(bool scaled)
        {
            float cw = Mathf.Min(560, VW - 32) - 60;
            float h = settingsH; // medido no quadro anterior
            float w = cw + 60, x = (VW - w) / 2, y = scaled ? 12 : Mathf.Max(16, (VH - h) / 2);
            PanelBg(x, y, w, h);
            float cx = x + 30, cy = y + 24;
            Stripe(x + w / 2, cy); cy += 26;
            H2(x, cy, w, "CONFIGURAÇÕES"); cy += 50 + 14;

            SetSec(cx, ref cy, cw, "ÁUDIO");
            Range(cx, ref cy, cw, "Volume geral", () => cfg.geral, v => cfg.geral = v, 0, 100, 5);
            Range(cx, ref cy, cw, "Música", () => cfg.musica, v => cfg.musica = v, 0, 100, 5);
            Range(cx, ref cy, cw, "Efeitos", () => cfg.efeitos, v => cfg.efeitos = v, 0, 100, 5);
            SetSec(cx, ref cy, cw, "VÍDEO");
            // Qualidade: botões segmentados
            {
                Text(cx + 2, cy, cw * 0.4f, 44, "Qualidade", S(false, 15, PAPER, TextAnchor.MiddleLeft));
                var st = S(true, 12, PAPER);
                float segX = cx + cw - 2;
                var sizes = QUAL_LABEL.Select(l => SpacedW(l, st, 0.04f) + 18).ToArray();
                float total = sizes.Sum() + 4 * (sizes.Length - 1);
                segX -= total;
                for (int i = 0; i < QUAL.Length; i++)
                {
                    bool on = cfg.qual == QUAL[i];
                    int qi = i;
                    Action act = () => { cfg.qual = QUAL[qi]; SaveCfg(); snd.Play("click"); };
                    int idx = navBuild.Count; navBuild.Add(new NavItem { act = act, adjust = d => { int k = (Array.IndexOf(QUAL, cfg.qual) + d + QUAL.Length) % QUAL.Length; cfg.qual = QUAL[k]; SaveCfg(); snd.Play("click", 0.5f); } });
                    var r = R(segX, cy + 7, sizes[i], 30);
                    Box(r, on ? GOLD : A(Color.white, 0.08f), 9);
                    if (!on) Ring(r, A(Color.white, 0.15f), 2, 9);
                    float lw = SpacedW(QUAL_LABEL[i], st, 0.04f);
                    Spaced(segX + (sizes[i] - lw) / 2, cy + 7, 30, QUAL_LABEL[i], on ? S(true, 12, INK) : st, 0.04f);
                    if (kbdFocus && focus == idx) Ring(R(segX - 4, cy + 3, sizes[i] + 8, 38), PAPER, 3, 12);
                    if (GUI.Button(r, GUIContent.none, GUIStyle.none)) { focus = idx; act(); }
                    segX += sizes[i] + 4;
                }
                cy += 44;
                Text(cx, cy - 2, cw, 18, QualInfo(), S(false, 12, A(PAPER, 0.65f), TextAnchor.MiddleLeft));
                cy += 18;
            }
            Toggle(cx, ref cy, cw, "Tela cheia", () => Screen.fullScreen, v => Screen.fullScreenMode = v ? FullScreenMode.FullScreenWindow : FullScreenMode.Windowed);
            Toggle(cx, ref cy, cw, "Tremor e luz na batida", () => cfg.tremor, v => { cfg.tremor = v; SaveCfg(); });
            Toggle(cx, ref cy, cw, "Mostrar FPS", () => cfg.fps, v => { cfg.fps = v; SaveCfg(); });
            SetSec(cx, ref cy, cw, "CONTROLES");
            Range(cx, ref cy, cw, "Sensibilidade da câmera", () => cfg.sens, v => cfg.sens = v, 30, 250, 10);
            Toggle(cx, ref cy, cw, "Inverter câmera (vertical)", () => cfg.invY, v => { cfg.invY = v; SaveCfg(); });
            // .setfoot
            cy += 16;
            var b1 = BtnSize("PADRÃO", BK.GhostSmall); var b2 = BtnSize("VOLTAR", BK.Normal);
            float fw = b1.x + b2.x + 12 + 8, fx = cx + (cw - fw) / 2;
            Action reset = () => { cfg = new Cfg(); SaveCfg(); snd.Play("click"); };
            Action back = () => CloseSub();
            if (Btn(fx + 6, cy + 6 + (b2.y - b1.y) / 2, b1.x, b1.y, "PADRÃO", BK.GhostSmall, true, reset)) reset();
            if (Btn(fx + 6 + b1.x + 8 + 6, cy + 6, b2.x, b2.y, "VOLTAR", BK.Normal, true, back)) back();
            settingsH = cy + 6 + b2.y + 6 + 6 + 24 - y;
        }
        float settingsH = 900;
        void SetSec(float x, ref float y, float w, string t)
        {
            y += 16;
            Spaced(x, y, 16, t, S(true, 13, GOLD, TextAnchor.MiddleLeft), 0.16f);
            y += 16 + 4;
            Box(x, y, w, 1, A(Color.white, 0.12f));
            y += 1 + 6;
        }
        void Range(float x, ref float y, float w, string label, Func<int> get, Action<int> set, int min, int max, int step)
        {
            int idx = navBuild.Count;
            navBuild.Add(new NavItem { act = null, adjust = d => { set(Mathf.Clamp(get() + d * step, min, max)); SaveCfg(); snd.Play("click", 0.4f); } });
            bool focused = kbdFocus && focus == idx;
            float labelW = (w - 24 - 46) / 2.3f, rangeW = labelW * 1.3f;
            Text(x + 2, y, labelW, 44, label, S(false, 15, PAPER, TextAnchor.MiddleLeft));
            float rx = x + 2 + labelW + 12, ry = y + 22;
            float k = (get() - min) / (float)(max - min);
            Box(rx, ry - 3, rangeW, 6, A(Color.white, 0.25f), 3);
            Box(rx, ry - 3, rangeW * k, 6, GOLD, 3);
            Box(rx + rangeW * k - 9, ry - 9, 18, 18, GOLD, 9);
            if (focused) Ring(R(rx - 6, y + 4, rangeW + 12, 36), PAPER, 3, 10);
            // arrastar com o mouse
            var hit = R(rx - 6, y + 6, rangeW + 12, 32);
            var e = Event.current;
            if ((e.type == EventType.MouseDown || e.type == EventType.MouseDrag) && e.button == 0 && (hit.Contains(e.mousePosition) || (e.type == EventType.MouseDrag && draggingRange == idx)))
            {
                if (e.type == EventType.MouseDown) draggingRange = idx;
                if (draggingRange == idx)
                {
                    float t = Mathf.Clamp01((e.mousePosition.x / u - rx) / rangeW);
                    int v = min + Mathf.RoundToInt(t * (max - min) / step) * step;
                    if (v != get()) { set(v); SaveCfg(); }
                    focus = idx; kbdFocus = false;
                    e.Use();
                }
            }
            if (e.type == EventType.MouseUp) draggingRange = -1;
            Text(x + w - 46 - 2, y, 46, 44, get() + "%", S(true, 13, PAPER, TextAnchor.MiddleRight));
            y += 44;
        }
        int draggingRange = -1;
        void Toggle(float x, ref float y, float w, string label, Func<bool> get, Action<bool> set)
        {
            Action act = () => { set(!get()); snd.Play("click"); };
            int idx = navBuild.Count; navBuild.Add(new NavItem { act = act, adjust = null });
            Text(x + 2, y, w - 80, 44, label, S(false, 15, PAPER, TextAnchor.MiddleLeft));
            bool on = get();
            float tx = x + w - 2 - 58, ty = y + 6;
            var r = R(tx, ty, 58, 32);
            Box(r, on ? GREEN : A(Color.white, 0.18f), 16);
            GUI.DrawTexture(R(tx + 4 + (on ? 26 : 0) - 3, ty + 4 - 1, 30, 30), Mats.Glow, ScaleMode.StretchToFill, true, 0, Rgba(0, 0, 0, 0.35f), 0, 0);
            Box(tx + 4 + (on ? 26 : 0), ty + 4, 24, 24, PAPER, 12);
            if (kbdFocus && focus == idx) Ring(R(tx - 4, ty - 4, 66, 40), PAPER, 3, 20);
            if (GUI.Button(R(x, y, w, 44), GUIContent.none, GUIStyle.none)) { focus = idx; kbdFocus = false; act(); }
            y += 44;
        }

        // ---------- CRÉDITOS ----------
        void DrawCredits()
        {
            Overlay(Rgba(14, 6, 12, 0.55f));
            float cw = Mathf.Min(520, VW - 32) - 76;
            var songs = new List<Faixa> { Musicas.Menu };
            foreach (var l in Levels.All) { var f = Musicas.Da(l); if (f != null && !songs.Any(s => s.id == f.id)) songs.Add(f); }
            var sections = new List<(string h, List<string> li)>
            {
                ("RASTAX", new List<string> { "Parkour nos telhados com os rastas da Tribo <b>CryptoRastas</b>." }),
                ("PERSONAGENS", new List<string> { $"Os {Characters.All.Length} rastas da coleção CryptoRastas." }),
                ("TRILHA", new List<string> { "Playlist <b>CryptoRastas Family</b> (Digitaldubs), tocada pelo Audius:" }.Concat(songs.Select(s => $"<b>{s.artista}</b> — {s.titulo}")).ToList()),
                ("TECNOLOGIA", new List<string> { "<b>Unity</b> (gráficos 3D) · <b>Audius</b> (música) · <b>glTFast</b> (os rastas em 3D)", "Fontes <b>Bungee</b> e <b>Rubik</b> (Google Fonts)" }),
                ("JAH GUIA", new List<string> { "Obrigado por jogar. One love!" }),
            };
            var li = S(false, 14, A(PAPER, 0.9f), TextAnchor.UpperLeft, false, true);
            float contentH = 0;
            foreach (var (hh, items) in sections) { contentH += 14 + 16 + 4; foreach (var t in items) contentH += TextH(t, li, cw) + 4; }
            float maxH = VH - 32;
            float fixedH = 30 + 26 + 50 + 14 + 12 + BtnSize("VOLTAR", BK.Normal).y + 12 + 30;
            float viewH = Mathf.Min(contentH, maxH - fixedH);
            float h = fixedH + viewH;
            float w = cw + 76, x = (VW - w) / 2, y = (VH - h) / 2;
            PanelBg(x, y, w, h);
            float cx = x + 38, cy = y + 30;
            Stripe(x + w / 2, cy); cy += 26;
            H2(x, cy, w, "CRÉDITOS"); cy += 50 + 14;
            // rolagem com a roda do mouse (e ↑/↓ no teclado pelo ajuste do botão)
            var view = R(cx, cy, cw, viewH);
            if (Event.current.type == EventType.ScrollWheel && view.Contains(Event.current.mousePosition)) { creditsScroll += Event.current.delta.y * 20; Event.current.Use(); }
            creditsScroll = Mathf.Clamp(creditsScroll, 0, Mathf.Max(0, contentH - viewH));
            GUI.BeginGroup(view);
            float yy = -creditsScroll;
            foreach (var (hh, items) in sections)
            {
                yy += 14;
                Spaced(0, yy, 16, hh, S(true, 13, GOLD, TextAnchor.MiddleLeft), 0.16f);
                yy += 16 + 4;
                foreach (var t in items)
                {
                    string html = t.Replace("<b>", "<b><color=#fff6e6>").Replace("</b>", "</color></b>");
                    float th = TextH(html, li, cw);
                    Text(0, yy, cw, th, html, li);
                    yy += th + 4;
                }
            }
            GUI.EndGroup();
            cy += viewH + 12;
            var b = BtnSize("VOLTAR", BK.Normal);
            Action back = () => CloseSub();
            if (Btn(x + (w - b.x) / 2, cy + 6, b.x, b.y, "VOLTAR", BK.Normal, true, back)) back();
        }

        // ---------- SAIR? ----------
        void DrawQuit()
        {
            Overlay(Rgba(14, 6, 12, 0.55f));
            var p = S(false, 15, CREAM, TextAnchor.UpperCenter, false, true);
            string msg = "Seu progresso, recordes e letras ficam salvos neste computador.";
            var b1 = BtnSize("SAIR DO JOGO", BK.Normal); var b2 = BtnSize("CANCELAR", BK.Ghost);
            float cw = Mathf.Max(380 - 76, b1.x + b2.x + 24);
            float ph = TextH(msg, p, cw);
            float h = 30 + 50 + 14 + 14 + ph + 14 + b1.y + 12 + 30;
            float w = cw + 76, x = (VW - w) / 2, y = (VH - h) / 2;
            PanelBg(x, y, w, h);
            float cy = y + 30;
            H2(x, cy, w, "SAIR?"); cy += 50 + 14;
            cy += 14; Text(x + 38, cy, cw, ph, msg, p); cy += ph + 14;
            float rx = x + 38 + (cw - (b1.x + b2.x + 24)) / 2;
            Action quit = () => { PlayerPrefs.Save(); Application.Quit(); };
            Action cancel = () => CloseSub();
            if (Btn(rx + 6, cy + 6, b1.x, b1.y, "SAIR DO JOGO", BK.Normal, true, quit)) quit();
            if (Btn(rx + 6 + b1.x + 12, cy + 6, b2.x, b2.y, "CANCELAR", BK.Ghost, true, cancel)) cancel();
        }
    }
}
