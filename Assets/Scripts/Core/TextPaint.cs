using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    // Texto desenhado em textura (como o canvas 2D da versão web): murais, logo RASTAX e a letra grande.
    // O texto vira uma máscara (0–1 por pixel) e o resto — contorno, preenchimento, sombra — é feito na CPU.
    // Coordenadas das máscaras como no canvas: linha 0 = topo.
    public static class TextPaint
    {
        static Font bungee, rubik;
        public static Font Bungee => bungee ? bungee : (bungee = Resources.Load<Font>("Fonts/Bungee"));
        public static Font Rubik => rubik ? rubik : (rubik = Resources.Load<Font>("Fonts/Rubik"));

        public struct Box { public float width, top, bottom; } // largura e topo/base dos glifos (em relação à linha de base, y para cima)

        public static Box Measure(Font f, string s, int px, float spacing = 0)
        {
            f.RequestCharactersInTexture(s, px);
            float x = 0, top = float.MinValue, bot = float.MaxValue;
            for (int i = 0; i < s.Length; i++)
            {
                if (!f.GetCharacterInfo(s[i], out var ci, px)) continue;
                if (s[i] != ' ') { top = Mathf.Max(top, ci.maxY); bot = Mathf.Min(bot, ci.minY); }
                x += ci.advance + (i < s.Length - 1 ? spacing : 0);
            }
            if (top < bot) { top = px * 0.7f; bot = 0; }
            return new Box { width = x, top = top, bottom = bot };
        }

        // máscara W×H com o texto centralizado (visualmente) em (cx, cy)
        public static float[] Mask(Font f, string s, int px, int W, int H, float cx, float cy, float spacing = 0)
        {
            var b = Measure(f, s, px, spacing);
            f.RequestCharactersInTexture(s, px);
            var rt = RenderTexture.GetTemporary(W, H, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
            var prev = RenderTexture.active;
            RenderTexture.active = rt;
            GL.Clear(true, true, new Color(0, 0, 0, 0));
            GL.PushMatrix();
            GL.LoadPixelMatrix(0, W, 0, H);
            f.material.SetPass(0);
            GL.Begin(GL.QUADS);
            GL.Color(Color.white);
            float x = cx - b.width / 2;
            float baseY = (H - cy) - (b.top + b.bottom) / 2; // y para cima
            for (int i = 0; i < s.Length; i++)
            {
                if (!f.GetCharacterInfo(s[i], out var ci, px)) continue;
                GL.TexCoord(ci.uvBottomLeft); GL.Vertex3(x + ci.minX, baseY + ci.minY, 0);
                GL.TexCoord(ci.uvTopLeft); GL.Vertex3(x + ci.minX, baseY + ci.maxY, 0);
                GL.TexCoord(ci.uvTopRight); GL.Vertex3(x + ci.maxX, baseY + ci.maxY, 0);
                GL.TexCoord(ci.uvBottomRight); GL.Vertex3(x + ci.maxX, baseY + ci.minY, 0);
                x += ci.advance + spacing;
            }
            GL.End();
            GL.PopMatrix();
            var tex = new Texture2D(W, H, TextureFormat.RGBA32, false, true);
            tex.ReadPixels(new Rect(0, 0, W, H), 0, 0, false);
            tex.Apply(false);
            RenderTexture.active = prev;
            RenderTexture.ReleaseTemporary(rt);
            var p = tex.GetPixels32();
            Object.Destroy(tex);
            // o shader de texto mistura branco sobre preto: o vermelho é a cobertura do glifo
            var m = new float[W * H];
            for (int y = 0; y < H; y++)
            {
                int src = (H - 1 - y) * W, dst = y * W;
                for (int i = 0; i < W; i++) m[dst + i] = p[src + i].r / 255f;
            }
            return m;
        }

        // várias linhas numa passada só: cada item alinhado à esquerda em x, centrado (visualmente) em y
        public static float[] MaskMany(Font f, IList<(string s, int px, float x, float y)> items, int W, int H)
        {
            foreach (var it in items) f.RequestCharactersInTexture(it.s, it.px);
            var rt = RenderTexture.GetTemporary(W, H, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Linear);
            var prev = RenderTexture.active;
            RenderTexture.active = rt;
            GL.Clear(true, true, new Color(0, 0, 0, 0));
            GL.PushMatrix();
            GL.LoadPixelMatrix(0, W, 0, H);
            f.material.SetPass(0);
            GL.Begin(GL.QUADS);
            GL.Color(Color.white);
            foreach (var it in items)
            {
                var b = Measure(f, it.s, it.px);
                float x = it.x, baseY = (H - it.y) - (b.top + b.bottom) / 2;
                for (int i = 0; i < it.s.Length; i++)
                {
                    if (!f.GetCharacterInfo(it.s[i], out var ci, it.px)) continue;
                    GL.TexCoord(ci.uvBottomLeft); GL.Vertex3(x + ci.minX, baseY + ci.minY, 0);
                    GL.TexCoord(ci.uvTopLeft); GL.Vertex3(x + ci.minX, baseY + ci.maxY, 0);
                    GL.TexCoord(ci.uvTopRight); GL.Vertex3(x + ci.maxX, baseY + ci.maxY, 0);
                    GL.TexCoord(ci.uvBottomRight); GL.Vertex3(x + ci.maxX, baseY + ci.minY, 0);
                    x += ci.advance;
                }
            }
            GL.End();
            GL.PopMatrix();
            var tex = new Texture2D(W, H, TextureFormat.RGBA32, false, true);
            tex.ReadPixels(new Rect(0, 0, W, H), 0, 0, false);
            tex.Apply(false);
            RenderTexture.active = prev;
            RenderTexture.ReleaseTemporary(rt);
            var p = tex.GetPixels32();
            Object.Destroy(tex);
            var m = new float[W * H];
            for (int y = 0; y < H; y++)
            {
                int src = (H - 1 - y) * W, dst = y * W;
                for (int i = 0; i < W; i++) m[dst + i] = p[src + i].r / 255f;
            }
            return m;
        }

        // engrossa a máscara (contorno de raio r, em pixels)
        public static float[] Dilate(float[] m, int W, int H, float r)
        {
            if (r <= 0.01f) return (float[])m.Clone();
            int R = Mathf.CeilToInt(r);
            var offs = new List<(int dx, int dy, float w)>();
            for (int dy = -R; dy <= R; dy++)
                for (int dx = -R; dx <= R; dx++)
                {
                    float d = Mathf.Sqrt(dx * dx + dy * dy);
                    if (d <= r + 0.5f) offs.Add((dx, dy, Mathf.Clamp01(r + 0.5f - d)));
                }
            var o = new float[W * H];
            // só onde pode haver tinta: retângulo da máscara + raio
            int bx0 = W, by0 = H, bx1 = -1, by1 = -1;
            for (int y = 0; y < H; y++)
                for (int x = 0; x < W; x++)
                    if (m[y * W + x] > 0.001f) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
            if (bx1 < 0) return o;
            bx0 = Mathf.Max(0, bx0 - R); by0 = Mathf.Max(0, by0 - R); bx1 = Mathf.Min(W - 1, bx1 + R); by1 = Mathf.Min(H - 1, by1 + R);
            for (int y = by0; y <= by1; y++)
                for (int x = bx0; x <= bx1; x++)
                {
                    float best = 0;
                    foreach (var (dx, dy, w) in offs)
                    {
                        int xx = x + dx, yy = y + dy;
                        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
                        float v = m[yy * W + xx] * w;
                        if (v > best) { best = v; if (best >= 1) break; }
                    }
                    o[y * W + x] = best;
                }
            return o;
        }
        public static float[] Erode(float[] m, int W, int H, float r)
        {
            var inv = new float[m.Length];
            for (int i = 0; i < m.Length; i++) inv[i] = 1 - m[i];
            var d = Dilate(inv, W, H, r);
            for (int i = 0; i < d.Length; i++) d[i] = 1 - d[i];
            return d;
        }
        // desfoque (3 passadas de caixa ≈ gaussiano)
        public static float[] Blur(float[] m, int W, int H, int r)
        {
            var a = (float[])m.Clone(); var b = new float[m.Length];
            for (int pass = 0; pass < 3; pass++)
            {
                for (int y = 0; y < H; y++)
                {
                    float acc = 0; int n = 0;
                    for (int x = -r; x < W + r; x++)
                    {
                        int add = x + r, rem = x - r - 1;
                        if (add >= 0 && add < W) { acc += a[y * W + add]; n++; }
                        if (rem >= 0 && rem < W) { acc -= a[y * W + rem]; n--; }
                        if (x >= 0 && x < W) b[y * W + x] = n > 0 ? acc / (2 * r + 1) : 0;
                    }
                }
                for (int x = 0; x < W; x++)
                {
                    float acc = 0;
                    for (int y = -r; y < H + r; y++)
                    {
                        int add = y + r, rem = y - r - 1;
                        if (add >= 0 && add < H) acc += b[add * W + x];
                        if (rem >= 0 && rem < H) acc -= b[rem * W + x];
                        if (y >= 0 && y < H) a[y * W + x] = acc / (2 * r + 1);
                    }
                }
            }
            return a;
        }

        // pinta uma cor com a máscara (alfa) por cima da imagem (canvas: linha 0 = topo)
        public static void Over(Color[] img, int W, int H, float[] m, Color c, int ox = 0, int oy = 0)
        {
            for (int y = 0; y < H; y++)
            {
                int sy = y - oy; if (sy < 0 || sy >= H) continue;
                for (int x = 0; x < W; x++)
                {
                    int sx = x - ox; if (sx < 0 || sx >= W) continue;
                    float a = m[sy * W + sx] * c.a;
                    if (a <= 0) continue;
                    ref Color d = ref img[y * W + x];
                    float oa = a + d.a * (1 - a);
                    if (oa <= 0) continue;
                    d.r = (c.r * a + d.r * d.a * (1 - a)) / oa;
                    d.g = (c.g * a + d.g * d.a * (1 - a)) / oa;
                    d.b = (c.b * a + d.b * d.a * (1 - a)) / oa;
                    d.a = oa;
                }
            }
        }

        // imagem do canvas (linha 0 = topo) para textura do Unity (linha 0 = base)
        public static Texture2D ToTexture(Color[] img, int W, int H, bool mips = false, TextureWrapMode wrap = TextureWrapMode.Clamp)
        {
            var t = new Texture2D(W, H, TextureFormat.RGBA32, mips, false) { wrapMode = wrap, filterMode = FilterMode.Bilinear, anisoLevel = 4 };
            var flip = new Color[W * H];
            for (int y = 0; y < H; y++) System.Array.Copy(img, y * W, flip, (H - 1 - y) * W, W);
            t.SetPixels(flip);
            t.Apply(mips, false);
            return t;
        }
    }
}
