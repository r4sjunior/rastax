using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    // Faces "criptografadas" dos blocos do BLOCKCHAIN: cabeçalho do bloco (número, hash anterior, hash,
    // nonce, raiz de Merkle), um dump hexadecimal, um "QR" de dados e o lema da coleção no rodapé.
    // 4 variantes 512×512, geradas uma vez por sessão.
    public static class CryptoTex
    {
        static Texture2D[] cache;
        public static Texture2D[] All => cache ??= Build();

        static readonly Color Bg = Themes.S("#07140f"), Grid = Themes.S("#0f2a20"), Frame = Themes.S("#8a6a12");
        static readonly Color Green = Themes.S("#3cff8a"), Dim = Themes.S("#1f9a55"), Gold = Themes.S("#ffc61a"), Red = Themes.S("#ff3b30");
        const string HEX = "0123456789abcdef";

        static string Hex(Mulberry32 r, int n) { var c = new char[n]; for (int i = 0; i < n; i++) c[i] = HEX[(int)(r.Next() * 16) % 16]; return new string(c); }

        static Texture2D[] Build()
        {
            const int W = 512, H = 512;
            var list = new Texture2D[4];
            var mono = TextPaint.Rubik; var disp = TextPaint.Bungee;
            for (int v = 0; v < list.Length; v++)
            {
                var r = new Mulberry32(4096 + v * 977);
                var img = new Color[W * H];
                for (int y = 0; y < H; y++)
                    for (int x = 0; x < W; x++)
                    {
                        bool line = x % 32 == 0 || y % 32 == 0;
                        bool frame = x < 8 || y < 8 || x >= W - 8 || y >= H - 8;
                        img[y * W + x] = frame ? Frame : line ? Grid : Bg;
                    }
                // "QR" de dados no canto inferior direito
                int qx = 392, qy = 262, cs = 12;
                for (int cy = 0; cy < 8; cy++)
                    for (int cx = 0; cx < 8; cx++)
                    {
                        bool corner = (cx < 2 && cy < 2) || (cx > 5 && cy < 2) || (cx < 2 && cy > 5);
                        if (!corner && r.Next() < 0.5f) continue;
                        var col = corner ? Gold : Green;
                        for (int yy = 1; yy < cs; yy++) for (int xx = 1; xx < cs; xx++) img[(qy + cy * cs + yy) * W + qx + cx * cs + xx] = col;
                    }

                int block = 10422 - v * 1337;
                var head = new List<(string, int, float, float)> { ($"BLOCK #{block:00000}", 38, 26, 48) };
                var lines = new List<(string, int, float, float)>
                {
                    ("PREV    0x" + Hex(r, 20), 21, 26, 100),
                    ("HASH    0x0000" + Hex(r, 16), 21, 26, 130),
                    ("NONCE   " + (int)(r.Next() * 90000000 + 10000000), 21, 26, 160),
                    ("MERKLE  0x" + Hex(r, 20), 21, 26, 190),
                    ("SHA-256 · TX 10.422 RASTAS", 21, 26, 220),
                };
                var dump = new List<(string, int, float, float)>();
                for (int k = 0; k < 6; k++)
                {
                    var sb = new System.Text.StringBuilder();
                    sb.Append(((k + v * 6) * 16).ToString("x4")).Append("  ");
                    for (int b = 0; b < 8; b++) sb.Append(Hex(r, 2)).Append(' ');
                    dump.Add((sb.ToString(), 19, 26, 262 + k * 26));
                }
                var foot = new List<(string, int, float, float)> { ("ONE LOVE", 26, 26, 452) };
                var foot2 = new List<(string, int, float, float)> { ("CRYPTORASTAS", 26, 186, 452) };

                TextPaint.Over(img, W, H, TextPaint.MaskMany(disp, head, W, H), Gold);
                TextPaint.Over(img, W, H, TextPaint.MaskMany(mono, lines, W, H), Green);
                TextPaint.Over(img, W, H, TextPaint.MaskMany(mono, dump, W, H), Dim);
                TextPaint.Over(img, W, H, TextPaint.MaskMany(disp, foot, W, H), Red);
                TextPaint.Over(img, W, H, TextPaint.MaskMany(disp, foot2, W, H), Gold);
                for (int i = 0; i < img.Length; i++) img[i].a = 1;
                list[v] = TextPaint.ToTexture(img, W, H, true, TextureWrapMode.Repeat);
                list[v].name = "cripto " + v;
            }
            return list;
        }
    }
}
