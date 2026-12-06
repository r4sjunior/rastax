using UnityEngine;

namespace Rastax
{
    // Murais iguais aos da versão web (js/textures.js → makeMurals): 5 grafites 512×256 —
    // listras diagonais, raios de sol e folhas — com uma palavra da música da fase pintada por cima
    // (contorno escuro, letra creme, escorridos e desgaste). O texto encolhe para caber.
    public static class Murals
    {
        static readonly Color Green = Themes.S("#1d9a4f"), Gold = Themes.S("#ffc61a"), Red = Themes.S("#e0262b");
        static float[] grime;

        // sujeira: 5.000 pontinhos (seed 4242), gerada uma vez só
        static float[] Grime()
        {
            if (grime != null) return grime;
            grime = new float[512 * 256];
            var r = new Mulberry32(4242);
            for (int i = 0; i < 5000; i++)
            {
                float a = r.Next() * 0.12f;
                int x = (int)(r.Next() * 512), y = (int)(r.Next() * 256);
                for (int dy = 0; dy < 2; dy++) for (int dx = 0; dx < 2; dx++)
                    {
                        int xx = x + dx, yy = y + dy;
                        if (xx < 512 && yy < 256) grime[yy * 512 + xx] = a + grime[yy * 512 + xx] * (1 - a);
                    }
            }
            return grime;
        }

        public static Texture2D[] Make(string[] words, int seed = 1337)
        {
            const int W = 512, H = 256;
            var r = new Mulberry32(seed);
            var font = TextPaint.Bungee;
            var list = new Texture2D[5];
            for (int m = 0; m < 5; m++)
            {
                var img = new Color[W * H];
                if (m % 3 == 0)
                {
                    // listras diagonais
                    var cols = new[] { Green, Gold, Red };
                    for (int y = 0; y < H; y++)
                        for (int x = 0; x < W; x++)
                        {
                            float k = x + 200f * y / 256f; // posição ao longo das faixas
                            int i = Mathf.FloorToInt((k + 300) / 60f) - 5; // k/60 da web
                            img[y * W + x] = cols[((i % 3) + 3) % 3];
                        }
                }
                else if (m % 3 == 1)
                {
                    // raios de sol saindo de (256, 230) e o sol no meio
                    var bg = Themes.S("#2a1a2e"); var sunC = Themes.S("#ffdf6b");
                    var cols = new[] { Red, Gold, Green };
                    for (int y = 0; y < H; y++)
                        for (int x = 0; x < W; x++)
                        {
                            float dx = x + 0.5f - 256, dy = y + 0.5f - 230;
                            float a = Mathf.Atan2(dy, dx); if (a < 0) a += Mathf.PI * 2;
                            float seg = a / (Mathf.PI * 2) * 24;
                            int k = Mathf.FloorToInt(seg);
                            Color c = seg - k < 0.5f ? cols[k % 3] : bg;
                            float d = Mathf.Sqrt(dx * dx + dy * dy);
                            if (d < 70.5f) c = Color.Lerp(c, sunC, Mathf.Clamp01(70.5f - d));
                            img[y * W + x] = c;
                        }
                }
                else
                {
                    // folhas: 40 elipses giradas sobre verde escuro
                    var bg = Themes.S("#123d2a");
                    for (int i = 0; i < img.Length; i++) img[i] = bg;
                    var leafCols = new[] { Green, Themes.S("#3fc072"), Themes.S("#0f6b38"), Gold };
                    for (int k = 0; k < 40; k++)
                    {
                        float cx = r.Next() * 512, cy = r.Next() * 256, rot = r.Next() * Mathf.PI;
                        var col = leafCols[(int)(r.Next() * leafCols.Length) % leafCols.Length];
                        float rx = 40 + r.Next() * 40, ry = 9 + r.Next() * 8;
                        float cs = Mathf.Cos(rot), sn = Mathf.Sin(rot);
                        int x0 = Mathf.Max(0, (int)(cx - rx - 2)), x1 = Mathf.Min(W - 1, (int)(cx + rx + 2));
                        int y0 = Mathf.Max(0, (int)(cy - rx - 2)), y1 = Mathf.Min(H - 1, (int)(cy + rx + 2));
                        for (int y = y0; y <= y1; y++)
                            for (int x = x0; x <= x1; x++)
                            {
                                float px = x + 0.5f - cx, py = y + 0.5f - cy;
                                float u = (px * cs + py * sn) / rx, v = (-px * sn + py * cs) / ry;
                                float e = u * u + v * v;
                                if (e < 1.04f) img[y * W + x] = Color.Lerp(img[y * W + x], col, Mathf.Clamp01((1.04f - e) * 12));
                            }
                    }
                }

                // a palavra: contorno escuro (traço centrado na borda) + letra creme
                string w = (words != null && words.Length > 0 ? words[m % words.Length] : null) ?? "RASTAX";
                if (w.Length == 0) w = "RASTAX";
                int pxs = w.Length > 7 ? 64 : 92;
                while (pxs > 28 && TextPaint.Measure(font, w, pxs).width > 470) pxs -= 4;
                var mask = TextPaint.Mask(font, w, pxs, W, H, 256, 120);
                float lw = Mathf.Max(8, pxs * 0.17f);
                var stroke = TextPaint.Dilate(mask, W, H, lw / 2);
                TextPaint.Over(img, W, H, stroke, Themes.S("#141014"));
                TextPaint.Over(img, W, H, mask, Themes.S("#fff8ea"));
                // escorridos de tinta
                var drip = new Color(1f, 248 / 255f, 234 / 255f, 0.9f);
                for (int k = 0; k < 9; k++)
                {
                    int x = (int)(90 + r.Next() * 330); int h = (int)(10 + r.Next() * 40);
                    for (int y = 150; y < Mathf.Min(H, 150 + h); y++)
                        for (int dx = 0; dx < 4; dx++) { ref Color d = ref img[y * W + x + dx]; d = Color.Lerp(d, drip, drip.a); }
                }
                // desgaste
                var g = Grime();
                for (int i = 0; i < img.Length; i++) { img[i] = Color.Lerp(img[i], Color.black, g[i]); img[i].a = 1; }
                list[m] = TextPaint.ToTexture(img, W, H, true, TextureWrapMode.Repeat);
                list[m].name = "mural " + w;
            }
            return list;
        }
    }
}
