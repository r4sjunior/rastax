using System;
using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    public class SeedItem { public Vector3 pos; public bool taken; public int c; public float pop; public Transform tr, halo; }
    public class Checkpoint { public int idx; public Vector3 pos; public float yaw; public Transform flag; public Quaternion flagRot; public Material flagMat, ringMat; public bool active; public float raise = 1.2f; }
    public class Hint { public Vector3 pos; public float r; public string text; public bool done; }
    public class LetterItem { public int idx; public char ch; public Vector3 pos; public Transform g, halo; public bool taken, got; }
    public class FinishInfo { public Vector3 pos; public float r; public Transform arch; }
    public class Hazard
    {
        public bool laser; public Vector3 pos; public float r, y0, y1, h; public GameObject go; public Func<float, Vector3> fn;
        public Vector3 c; public float dx, dz, half, per, ph, duty; public bool on = true;
    }
    public class Wind { public Vector3 c, v; public float dx, dz, half, latHalf, y0, y1; }
    public class Ring { public Vector3 pos, dir; public float r, cd; public Transform tr; }
    // bloco que aparece e some no ritmo (desafio "piscante" / blocos sendo minerados no BLOCKCHAIN)
    public class Blinker { public GameObject go; public Box box; public Vector3 min, max; public float per, ph, duty; }

    // Fase inteira gerada por seed + roteiro (lista de obstáculos). Port de js/level.js.
    public class Level
    {
        public const float BASE = -30f; // nível da rua

        // ---------- resultado ----------
        public readonly List<Box> boxes = new List<Box>();
        public readonly List<SeedItem> seeds = new List<SeedItem>();
        public readonly List<Checkpoint> checkpoints = new List<Checkpoint>();
        public readonly List<Hint> hints = new List<Hint>();
        public readonly List<LetterItem> letters = new List<LetterItem>();
        public readonly List<Vector3> pathPts = new List<Vector3>();
        public readonly List<string> pathTag = new List<string>(); // trecho de cada ponto do percurso (diagnóstico)
        public FinishInfo finish;
        public Vector3 startPos; public float startYaw;
        public Vector3 center; public float length; public float par;
        public GameObject root;
        public bool lettersOff;
        public Action onFlash;
        public Transform cam;
        public float Flash => flash;

        // ---------- estado interno ----------
        readonly LevelDef def; readonly Theme th; readonly Mulberry32 rnd; readonly float D, TOPMAX; readonly string[] PAL;
        readonly bool isFloat, isGold, isRise, hasLightning, isChain;
        readonly Dictionary<string, MeshData> geos = new Dictionary<string, MeshData>();
        readonly Dictionary<string, Material> M = new Dictionary<string, Material>();
        readonly List<Mover> movers = new List<Mover>();
        readonly List<Hazard> hazards = new List<Hazard>();
        readonly List<Crumble> crumbles = new List<Crumble>();
        readonly List<Wind> winds = new List<Wind>();
        readonly List<Ring> rings = new List<Ring>();
        readonly List<Blinker> blinkers = new List<Blinker>();
        readonly List<GameObject> ghosts = new List<GameObject>();
        readonly List<(Transform t, Box box, Vector3 axis, Vector3 min, Vector3 max, float per, float ph)> boards = new List<(Transform, Box, Vector3, Vector3, Vector3, float, float)>();
        readonly List<Transform> fans = new List<Transform>();
        readonly List<(Transform mesh, Transform ring, Box box, float t)> pads = new List<(Transform, Transform, Box, float)>();
        readonly List<(Vector3 p, Color c, float s)> bulbs = new List<(Vector3, Color, float)>();
        readonly List<(float cx, float cz, float w, float d, float top)> buildings = new List<(float, float, float, float, float)>();
        readonly HashSet<string> shown = new HashSet<string>();
        readonly HashSet<int> taken;
        readonly Queue<int> letterQueue = new Queue<int>();
        int muralCount; Texture2D[] ownMurals;
        Material ghostMat, blinkMat; Transform finishArch;
        float flash, flashWait = 2.5f;

        static readonly int[][] DIRS = { new[] { 0, 1 }, new[] { 1, 0 }, new[] { 0, 1 }, new[] { -1, 0 } };
        int di; float ox, oz, s, top = 12;
        RInfo last;

        class RInfo { public float s0, s1, lat, W, L, top, prevTop; public Box b; public int bi; }
        class RoofLog { public float ox, oz, s0, s1, lat, L, top; public int di; }
        class LetterReq { public bool hard; public float ox, oz, s0, s1, lat, W, top; public int di, bi, order; }
        class BOpt { public bool? flt; public int? facade; public string neon; }
        class RO { public float? gap, dy, L, W, lat; public bool props = true, seedsOn = true, gapSeed = true; public BOpt b; }
        readonly List<RoofLog> roofLog = new List<RoofLog>();
        readonly List<LetterReq> letterReq = new List<LetterReq>();

        static readonly string[] TINTS = { "#f3d9a8", "#ec9474", "#86cdbd", "#f2c64c", "#cfa6de", "#a3bbdc", "#eee7dc", "#f0a9a0" };
        static readonly Color[] BULB = { new Color(1f, 0.25f, 0.2f), new Color(1f, 0.78f, 0.25f), new Color(0.2f, 1f, 0.45f) };
        static readonly Color[] SEEDCOL = { new Color(0.25f, 1f, 0.45f), new Color(1f, 0.8f, 0.15f), new Color(1f, 0.28f, 0.2f) };

        float R(float a, float b) => a + (b - a) * rnd.Next();
        T Pick<T>(T[] arr) => arr[(int)(rnd.Next() * arr.Length) % arr.Length];
        int[] Dir => DIRS[di % 4];
        Vector3 P(float along, float lat) { var d = Dir; return new Vector3(ox + d[0] * along + d[1] * lat, 0, oz + d[1] * along - d[0] * lat); }
        (float, float) Dims(float L, float W) => Dir[0] != 0 ? (L, W) : (W, L);
        float YawDir() { var d = Dir; return Mathf.Atan2(d[0], d[1]); }
        MeshData Add(string key) { if (!geos.TryGetValue(key, out var g)) { g = new MeshData(); geos[key] = g; } return g; }
        Box Col(float x0, float y0, float z0, float x1, float y1, float z1, BoxType type = BoxType.Solid)
        {
            var b = new Box(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1), type);
            boxes.Add(b); return b;
        }
        void PlainBox(string key, float w, float h, float d, float x, float y, float z) => Add(key).Box(new Vector3(x, y, z), new Vector3(w, h, d), Color.white);
        void Cyl(string key, float rTop, float rBot, float h, int seg, float x, float y, float z) => Add(key).Cylinder(new Vector3(x, y, z), rTop, rBot, h, seg, Color.white);

        GameObject MakeGO(string name, Mesh mesh, Material mat, Transform parent = null, bool shadows = true)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent ? parent : root.transform, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = shadows ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = shadows;
            return go;
        }
        static Mesh BoxMesh(float w, float h, float d) { var m = new MeshData(); m.Box(Vector3.zero, new Vector3(w, h, d), Color.white); return m.ToMesh("box"); }
        static Color HDR(float r, float g, float b, float a = 1) => new Color(r, g, b, a);

        // =====================================================================
        public Level(LevelDef def, HashSet<int> takenLetters)
        {
            this.def = def;
            th = Themes.Get(def.ceu);
            taken = takenLetters ?? new HashSet<int>();
            D = Mathf.Clamp01(def.diff);
            isRise = def.subida; isFloat = def.flutuante; isGold = def.dourado; hasLightning = def.relampago; isChain = def.blockchain;
            TOPMAX = isRise ? 120 : 42;
            PAL = def.paleta ?? TINTS;
            rnd = new Mulberry32(def.seed);
            root = new GameObject("Fase " + def.n);
            for (int i = 0; i < 12; i++) letterQueue.Enqueue(i);

            BuildMaterials();
            BuildCourse();
            FinishBuild();
        }

        void BuildMaterials()
        {
            for (int i = 0; i < PAL.Length; i++)
            {
                Material m;
                if (def.blockchain)
                {
                    // blocos da corrente: faces com a "criptografia" do bloco (hashes, nonce, dump hex)
                    var ct = CryptoTex.All[i % CryptoTex.All.Length];
                    m = Mats.MakeLit(Color.Lerp(Color.white, Themes.S(PAL[i]), 0.35f), 0.6f, 0.4f, ct, false);
                    m.SetTexture("_EmissionMap", ct); m.SetColor("_EmissionColor", Color.white * 0.85f);
                }
                else
                {
                    m = Mats.MakeLit(Themes.S(PAL[i]), def.metal ? 0.75f : 0.12f, def.metal ? 0.7f : 0, Mats.Facade, false);
                    m.SetTexture("_EmissionMap", Mats.FacadeEm);
                    m.SetColor("_EmissionColor", th.window * th.windowInt * 0.55f);
                }
                M["facade" + i] = m;
            }
            M["roof"] = Mats.MakeLit(Themes.S(def.telhado ?? "#c2b6a6"), 0.05f, 0, Mats.Roof, false);
            M["wet"] = Mats.MakeFade(new Color(0.29f, 0.35f, 0.4f, 0.85f), Color.black, 0.92f, 0.5f);
            M["glass"] = Mats.MakeFade(new Color(0.62f, 0.85f, 1f, 0.45f), new Color(0.1f, 0.35f, 0.5f), 0.95f, 0.3f);
            M["cloth2"] = Mats.MakeLit(Themes.S("#e94f6a"), 0.1f, 0, null, false, true);
            M["cloth3"] = Mats.MakeLit(Themes.S("#3fb6e0"), 0.1f, 0, null, false, true);
            M["cloth4"] = Mats.MakeLit(Themes.S("#f2c64c"), 0.1f, 0, null, false, true);
            M["awning"] = Mats.MakeLit(Color.white, 0.2f, 0, Mats.Banner, false, true);
            M["tile"] = Mats.MakeLit(Themes.S("#a8553a"), 0.15f);
            M["rock"] = Mats.MakeLit(Themes.S("#7a6a5a"), 0f);
            M["gold"] = Mats.MakeLit(Themes.S("#ffd36a"), 0.7f, 0.8f, null, false); M["gold"].SetColor("_EmissionColor", new Color(0.6f, 0.4f, 0.05f));
            M["neonR"] = Mats.MakeUnlit(HDR(1f, 0.22f, 0.18f) * 1.6f);
            M["neonY"] = Mats.MakeUnlit(HDR(1f, 0.72f, 0.15f) * 1.6f);
            M["neonG"] = Mats.MakeUnlit(HDR(0.15f, 1f, 0.4f) * 1.6f);
            M["metal"] = Mats.MakeLit(Themes.S("#9aa1a8"), 0.55f, 0.65f);
            M["dark"] = Mats.MakeLit(Themes.S("#2c2b31"), 0.3f, 0.3f);
            M["tank"] = Mats.MakeLit(Themes.S("#94502f"), 0.2f, 0.2f);
            M["wood"] = Mats.MakeLit(Themes.S("#9a6330"), 0.15f);
            M["cloth"] = Mats.MakeLit(Color.white, 0.1f, 0, Mats.Banner, false, true);
            // murais com as palavras da música da fase (js/levels/musicas.js), como na web
            var song = Musicas.Da(def);
            var words = def.murais != null && def.murais.Length > 0 ? def.murais : song?.murais;
            if (words != null && words.Length > 0) ownMurals = Rastax.Murals.Make(words, def.seed);
            var murals = ownMurals ?? Mats.Murals; muralCount = murals.Length;
            for (int i = 0; i < murals.Length; i++)
            {
                var m = Mats.MakeLit(Color.white, 0.1f, 0, murals[i], false, true);
                m.SetTexture("_EmissionMap", murals[i]); m.SetColor("_EmissionColor", Color.white * 0.15f);
                M["mural" + i] = m;
            }
            blinkMat = M["blink"] = Mats.MakeUnlit(HDR(1f, 0.1f, 0.05f) * 2f);
            M["laser"] = Mats.MakeUnlit(HDR(1f, 0.08f, 0.12f, 0.9f) * 2f, Mats.Blend.Add);
            ghostMat = M["ghost"] = Mats.MakeFade(new Color(0.75f, 0.94f, 1f, 0.1f), new Color(0.3f, 0.8f, 1.2f));
            M["chain"] = Mats.MakeLit(Themes.S("#ffcf4a"), 0.75f, 0.9f, null, false); M["chain"].SetColor("_EmissionColor", new Color(0.9f, 0.6f, 0.08f));
            M["stripe"] = Mats.MakeLit(Color.white, 0.45f, 0.2f, Mats.Stripe, false);
            M["stripe"].SetTexture("_EmissionMap", Mats.Stripe); M["stripe"].SetColor("_EmissionColor", Color.white * 0.18f);
        }

        // ---------- prédio (colisor + fachada + telhado + faixa neon na borda) ----------
        Box Building(float cx, float cz, float w, float d, float topY, BOpt o = null)
        {
            o ??= new BOpt();
            bool flt = o.flt ?? isFloat;
            float bottom = flt ? topY - (isChain ? Mathf.Clamp(Mathf.Min(w, d) * 0.85f, 2.2f, 8) : 3) : BASE;
            float H = topY - bottom;
            int fi = (o.facade ?? (int)(rnd.Next() * PAL.Length)) % PAL.Length;
            Add("facade" + fi).Box(new Vector3(cx, bottom + H / 2, cz), new Vector3(w, H, d), Color.white, isChain ? 6 : 12, true);
            if (flt && !isChain) Add("rock").Cylinder(new Vector3(cx, bottom - 3, cz), Mathf.Max(w, d) * 0.62f, 0, 6, 6, Color.white, true, Quaternion.Euler(0, 23, 0));
            Add("roof").PlaneUp(new Vector3(cx, topY, cz), w, d, Color.white, w / 4, d / 4);
            string nk = o.neon ?? Pick(new[] { "neonR", "neonY", "neonG" });
            float y = topY - 0.22f, t = 0.1f, thk = 0.09f;
            PlainBox(nk, w + 0.05f, thk, t, cx, y, cz + d / 2 + 0.03f);
            PlainBox(nk, w + 0.05f, thk, t, cx, y, cz - d / 2 - 0.03f);
            PlainBox(nk, t, thk, d + 0.05f, cx + w / 2 + 0.03f, y, cz);
            PlainBox(nk, t, thk, d + 0.05f, cx - w / 2 - 0.03f, y, cz);
            PlainBox("dark", w, 0.06f, 0.18f, cx, topY + 0.03f, cz + d / 2 - 0.09f);
            PlainBox("dark", w, 0.06f, 0.18f, cx, topY + 0.03f, cz - d / 2 + 0.09f);
            PlainBox("dark", 0.18f, 0.06f, d, cx + w / 2 - 0.09f, topY + 0.03f, cz);
            PlainBox("dark", 0.18f, 0.06f, d, cx - w / 2 + 0.09f, topY + 0.03f, cz);
            if (isChain)
            {
                // bloco da corrente: arestas de neon em volta do cubo inteiro
                float yb = bottom + 0.05f, hh = H - 0.3f;
                foreach (var (ex, ez) in new[] { (-1, -1), (1, -1), (-1, 1), (1, 1) })
                    PlainBox(nk, t, hh, t, cx + ex * (w / 2 + 0.03f), bottom + hh / 2 + 0.05f, cz + ez * (d / 2 + 0.03f));
                PlainBox(nk, w + 0.05f, thk, t, cx, yb, cz + d / 2 + 0.03f);
                PlainBox(nk, w + 0.05f, thk, t, cx, yb, cz - d / 2 - 0.03f);
                PlainBox(nk, t, thk, d + 0.05f, cx + w / 2 + 0.03f, yb, cz);
                PlainBox(nk, t, thk, d + 0.05f, cx - w / 2 - 0.03f, yb, cz);
            }
            var b = Col(cx - w / 2, bottom, cz - d / 2, cx + w / 2, topY, cz + d / 2);
            buildings.Add((cx, cz, w, d, topY));
            return b;
        }

        void Seed(float x, float y, float z) => seeds.Add(new SeedItem { pos = new Vector3(x, y, z), c = isGold ? 1 : seeds.Count % 3 });

        void Mural(RInfo info, float along, float lat, float normalSign, string key = null)
        {
            var d = Dir;
            float h = Mathf.Min(4.2f, info.top - BASE - 2);
            float w = Mathf.Min(info.W - 1.2f, h * 2);
            if (w < 2) return;
            var p = P(along + normalSign * 0.04f, lat);
            key ??= "mural" + (int)(rnd.Next() * muralCount);
            Add(key).PlaneV(new Vector3(p.x, info.top - 0.6f - w / 4, p.z), w, w / 2, Mathf.Atan2(d[0] * normalSign, d[1] * normalSign), Color.white);
        }

        void Pole(float x, float z, float y0, float h, float r = 0.1f) => Col(x - r, y0, z - r, x + r, y0 + h, z + r);

        void Decorate(RInfo info)
        {
            var placed = new List<(float a, float l, float sa, float sl)>();
            Vector3? Spot(float sa, float sl)
            {
                for (int k = 0; k < 14; k++)
                {
                    float a = R(info.s0 + 1.2f + sa / 2, info.s1 - 1.2f - sa / 2);
                    float l = R(info.lat - info.W / 2 + 0.7f + sl / 2, info.lat + info.W / 2 - 0.7f - sl / 2);
                    if (Mathf.Abs(l) < 1.7f + sl / 2) continue;
                    bool clash = false;
                    foreach (var p in placed) if (Mathf.Abs(p.a - a) < (p.sa + sa) / 2 + 0.5f && Mathf.Abs(p.l - l) < (p.sl + sl) / 2 + 0.5f) { clash = true; break; }
                    if (clash) continue;
                    placed.Add((a, l, sa, sl));
                    return P(a, l);
                }
                return null;
            }
            float y0 = info.top;
            int nAC = (int)R(0, 3.2f);
            for (int i = 0; i < nAC; i++)
            {
                var sp = Spot(1.5f, 1.1f); if (sp == null) continue; var p = sp.Value;
                var (w, d) = Dims(1.5f, 1.1f);
                PlainBox("metal", w, 0.95f, d, p.x, y0 + 0.475f, p.z);
                Cyl("dark", 0.36f, 0.36f, 0.05f, 16, p.x, y0 + 0.97f, p.z);
                Col(p.x - w / 2, y0, p.z - d / 2, p.x + w / 2, y0 + 0.95f, p.z + d / 2);
            }
            if (rnd.Next() < 0.4f)
            {
                var sp = Spot(2.3f, 2.3f);
                if (sp != null)
                {
                    var p = sp.Value;
                    PlainBox("dark", 2.3f, 0.5f, 2.3f, p.x, y0 + 0.25f, p.z);
                    Cyl("tank", 1.0f, 1.0f, 1.8f, 20, p.x, y0 + 1.4f, p.z);
                    Cyl("tank", 0, 1.05f, 0.5f, 20, p.x, y0 + 2.55f, p.z);
                    Col(p.x - 1.15f, y0, p.z - 1.15f, p.x + 1.15f, y0 + 0.5f, p.z + 1.15f);
                    Col(p.x - 1.0f, y0, p.z - 1.0f, p.x + 1.0f, y0 + 2.3f, p.z + 1.0f);
                    Col(p.x - 0.6f, y0 + 2.3f, p.z - 0.6f, p.x + 0.6f, y0 + 2.8f, p.z + 0.6f);
                }
            }
            if (rnd.Next() < 0.35f)
            {
                var sp = Spot(0.4f, 0.4f);
                if (sp != null)
                {
                    var p = sp.Value;
                    float h = R(3, 5.5f);
                    Cyl("dark", 0.05f, 0.07f, h, 6, p.x, y0 + h / 2, p.z);
                    Pole(p.x, p.z, y0, h);
                    PlainBox("dark", 1.2f, 0.04f, 0.04f, p.x, y0 + h * 0.8f, p.z);
                    bulbs.Add((new Vector3(p.x, y0 + h + 0.06f, p.z), BULB[0], 1.4f));
                }
            }
            if (rnd.Next() < 0.5f && info.L > 8)
            {
                float a = R(info.s0 + 2, info.s1 - 2);
                float l0 = info.lat - info.W / 2 + 0.35f, l1 = info.lat + info.W / 2 - 0.35f;
                var p0 = P(a, l0); var p1 = P(a, l1);
                foreach (var p in new[] { p0, p1 }) { Cyl("dark", 0.06f, 0.08f, 3.7f, 6, p.x, y0 + 1.85f, p.z); Pole(p.x, p.z, y0, 3.7f); }
                int n = Mathf.Max(8, Mathf.RoundToInt(info.W * 1.6f));
                for (int i = 0; i <= n; i++)
                {
                    float u = (float)i / n;
                    float sag = 0.55f * (1 - (2 * u - 1) * (2 * u - 1));
                    bulbs.Add((new Vector3(p0.x + (p1.x - p0.x) * u, y0 + 3.55f - sag, p0.z + (p1.z - p0.z) * u), BULB[i % 3], 1));
                }
            }
            if (rnd.Next() < 0.35f)
            {
                float side = rnd.Next() < 0.5f ? -1 : 1;
                float lat = info.lat + side * (info.W / 2 + 0.03f);
                var p = P(R(info.s0 + 1.5f, info.s1 - 1.5f), lat);
                var d = Dir;
                Add("cloth").PlaneV(new Vector3(p.x, y0 - 0.3f - 2.1f, p.z), 1.1f, 4.2f, Mathf.Atan2(d[1] * side, -d[0] * side), Color.white);
            }
        }

        // ---------- trechos ----------
        RInfo Roof(RO o = null)
        {
            o ??= new RO();
            float gap = o.gap ?? R(2.2f + 0.5f * D, 3.5f + 0.8f * D);
            float dy = o.dy ?? (isRise ? R(-0.4f, 1.6f) : R(-2.2f, 0.9f));
            float L = o.L ?? R(8 - 1.5f * D, 13 - 3 * D), W = o.W ?? R(7 - 2 * D, 10.5f - 3 * D);
            float lat = o.lat ?? R(-1.1f, 1.1f);
            float prevTop = top;
            top = Mathf.Max(4, Mathf.Min(TOPMAX, top + dy));
            if (gap > 1.4f && o.gapSeed)
            {
                var m = P(s + gap / 2, 0);
                Seed(m.x, Mathf.Max(prevTop, top) + 1.5f, m.z);
            }
            float s0 = s + gap, s1 = s0 + L;
            if (isChain && gap > 0.6f) ChainLinks(P(s - 0.2f, 0), prevTop - 1.1f, P(s0 + 0.2f, 0), top - 1.1f);
            var c = P(s0 + L / 2, lat);
            var (w, d) = Dims(L, W);
            var b = Building(c.x, c.z, w, d, top, o.b);
            var info = new RInfo { s0 = s0, s1 = s1, lat = lat, W = W, L = L, top = top, prevTop = prevTop, b = b, bi = buildings.Count - 1 };
            roofLog.Add(new RoofLog { ox = ox, oz = oz, di = di, s0 = s0, s1 = s1, lat = lat, L = L, top = top });
            if (o.seedsOn)
            {
                int n = L > 10.5f ? 3 : 2;
                for (int i = 0; i < n; i++)
                {
                    float a = s0 + L * (i + 1) / (n + 1);
                    var p = P(a, Mathf.Sin(a * 0.7f) * 0.7f);
                    Seed(p.x, top + 1.1f, p.z);
                }
            }
            if (o.props) Decorate(info);
            if (top - prevTop > 0.8f || rnd.Next() < 0.25f) Mural(info, s0, lat, -1);
            pathPts.Add(P(s0 + L / 2, 0));
            s = s1;
            last = info;
            return info;
        }

        void HintAt(string id, string text, float along)
        {
            if (shown.Contains(id)) return;
            shown.Add(id);
            var p = P(along, 0);
            hints.Add(new Hint { pos = new Vector3(p.x, top, p.z), r = 7, text = text });
        }

        void ClimbChunk()
        {
            HintAt("climb", "Corra contra a parede para <b>ESCALAR</b>", s - 3);
            float gap = rnd.Next() < 0.65f ? 0 : R(0.9f, 1.3f);
            var info = Roof(new RO { gap = gap, dy = Mathf.Min(2.6f, R(1.7f, 2.5f) + 0.15f * D), L = R(9 - 2 * D, 12 - 2 * D), W = R(7 - 1.5f * D, 10 - 2 * D) });
            Mural(info, info.s0, info.lat, -1, "mural1");
        }

        void Tower()
        {
            HintAt("tower", "Torre! Escale de novo logo após subir", s - 3);
            Roof(new RO { gap = 0, dy = R(2.0f, 2.5f), L = R(4.5f, 5.5f), W = R(6, 8), props = false });
            Roof(new RO { gap = 0, dy = R(2.0f, 2.5f), L = R(9, 11), W = R(7, 9) });
        }

        void Stairs()
        {
            HintAt("stairs", "Suba os blocos pulando", s - 2);
            int n = 4 + Mathf.RoundToInt(2 * D);
            float sz = 2.4f - 0.5f * D;
            for (int i = 0; i < n; i++)
            {
                float gap = R(1.5f, 2.1f) + 0.5f * D;
                top = Mathf.Min(TOPMAX, top + R(0.6f, 1.0f));
                float s0 = s + gap;
                var c = P(s0 + sz / 2, Mathf.Sin(i * 1.3f) * 0.5f);
                Building(c.x, c.z, sz, sz, top);
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + sz;
            }
            Roof(new RO { gap = R(2.0f, 2.6f), dy = R(-0.3f, 0.3f) });
        }

        void Zig()
        {
            HintAt("zig", "Zigue-zague — mire na diagonal", s - 2);
            int n = 4 + Mathf.RoundToInt(2 * D);
            float sz = 2.1f - 0.4f * D;
            for (int i = 0; i < n; i++)
            {
                float gap = R(1.4f, 1.9f) + 0.4f * D;
                top = Mathf.Max(4, top + R(-0.5f, 0.5f));
                float s0 = s + gap;
                float lat = (i % 2 == 1 ? 1 : -1) * (1.3f + 0.5f * D);
                var c = P(s0 + sz / 2, lat);
                Building(c.x, c.z, sz, sz, top);
                Seed(c.x, top + 1.25f, c.z);
                pathPts.Add(c);
                s = s0 + sz;
            }
            Roof(new RO { gap = R(2.2f, 2.7f), dy = R(-0.4f, 0.4f) });
        }

        void Leap()
        {
            HintAt("leap", "<b>SHIFT</b> + pulo e agarre a borda", s - 4);
            Roof(new RO { gap = R(4.6f, 5.0f) + 0.3f * D, dy = R(0.8f, 1.1f), L = R(10, 12) });
        }

        void Pillars(bool blink = false)
        {
            if (blink) HintAt("escuro", "No escuro, siga as <b>luzes piscando</b>", s - 2);
            else HintAt("pillars", "Pulos curtos e precisos — <b>ESPAÇO</b> para pular", s - 2);
            int n = 3 + (int)(rnd.Next() * 3) + Mathf.RoundToInt(2 * D);
            for (int i = 0; i < n; i++)
            {
                float gap = R(1.9f + 0.4f * D, 2.5f + 0.6f * D);
                top = Mathf.Max(4, top + R(-0.6f - 0.4f * D, 0.6f + 0.4f * D));
                float sz = 1.9f - 0.5f * D, s0 = s + gap;
                float lat = (i % 2 == 1 ? 1 : -1) * (R(0.2f, 0.65f) + 0.5f * D);
                var c = P(s0 + sz / 2, lat);
                Building(c.x, c.z, sz, sz, top, blink ? new BOpt { neon = "blink" } : null);
                if (blink) Add("blink").Sphere(new Vector3(c.x, top + 0.15f, c.z), 0.12f, 8, 6, Color.white);
                Seed(c.x, top + 1.25f, c.z);
                pathPts.Add(c);
                s = s0 + sz;
            }
            Roof(new RO { gap = R(2.2f, 2.7f), dy = R(-0.4f, 0.4f) });
        }

        void Beam()
        {
            HintAt("beam", "Equilíbrio na viga", s - 2);
            float gap = R(9, 12) + 3 * D;
            var mid = P(s + gap / 2, 0);
            var (w, d) = Dims(gap + 0.6f, 0.55f - 0.18f * D);
            PlainBox("wood", w, 0.3f, d, mid.x, top - 0.15f, mid.z);
            Col(mid.x - w / 2, top - 0.3f, mid.z - d / 2, mid.x + w / 2, top, mid.z + d / 2);
            for (int i = 1; i <= 3; i++) { var p = P(s + gap * i / 4, 0); Seed(p.x, top + 1.0f, p.z); }
            Roof(new RO { gap = gap, dy = 0, gapSeed = false });
        }

        // plataforma que se move por uma função do tempo (fn devolve o centro do topo)
        Mover MakeMover(float w, float h, float d, Func<float, Vector3> fn, Material mat = null, string edge = "neonY")
        {
            mat ??= Mats.MakeLit(Themes.S("#4a4f58"), 0.5f, 0.6f);
            var go = MakeGO("plataforma", BoxMesh(w, h, d), mat);
            if (edge != null) { var e = MakeGO("borda", BoxMesh(w + 0.06f, 0.08f, d + 0.06f), M[edge], go.transform, false); e.transform.localPosition = new Vector3(0, h / 2 - 0.08f, 0); }
            var box = Col(0, 0, 0, 0, 0, 0);
            var mv = new Mover { go = go, box = box, w = w, h = h, d = d, fn = fn };
            box.mover = mv;
            movers.Add(mv);
            PlaceMover(mv, 0, true);
            return mv;
        }
        void PlaceMover(Mover mv, float t, bool init)
        {
            var p = mv.fn(t);
            mv.delta = init ? Vector3.zero : p - mv.pos;
            mv.pos = p;
            mv.go.transform.position = new Vector3(p.x, p.y - mv.h / 2, p.z);
            mv.box.min = new Vector3(p.x - mv.w / 2, p.y - mv.h, p.z - mv.d / 2);
            mv.box.max = new Vector3(p.x + mv.w / 2, p.y, p.z + mv.d / 2);
            if (mv.swing) mv.go.transform.rotation = Quaternion.AngleAxis(-mv.swingA * Mathf.Sin(t / mv.swingPer * Mathf.PI * 2 + mv.swingPh) * Mathf.Rad2Deg, mv.swingAxis);
        }

        void MoverChunk(bool chain = false)
        {
            HintAt("mover", "Plataforma móvel — <b>calcule o tempo</b>", s - 2);
            float gap = R(10, 12.5f) + 2 * D;
            float size = 3 - 0.8f * D;
            var d = Dir;
            var bse = P(0, 0);
            float a0 = s + 1.5f + size / 2, a1 = s + gap - 1.5f - size / 2;
            var (w, dd) = Dims(size, size);
            float y = top, period = R(4.2f, 5.2f) * (1 - 0.25f * D), phase = rnd.Next() * 6.28f;
            MakeMover(w, 0.4f, dd, t =>
            {
                float u = 0.5f - 0.5f * Mathf.Cos(t / period * Mathf.PI * 2 + phase);
                float a = a0 + (a1 - a0) * u;
                return new Vector3(bse.x + d[0] * a, y, bse.z + d[1] * a);
            });
            var m = P(s + gap / 2, 0);
            Seed(m.x, top + 1.4f, m.z);
            if (chain) Roof(new RO { gap = gap, dy = 0, L = 2.6f, W = 2.6f, lat = 0, props = false, seedsOn = false, gapSeed = false });
            else Roof(new RO { gap = gap, dy = R(0, 0.6f), gapSeed = false });
        }

        void Bounce()
        {
            HintAt("bounce", "Pise no <b>pad verde</b> para voar", s - 6);
            PadAt(P(s - 2.0f, 0), top);
            Roof(new RO { gap = R(2.2f, 2.7f), dy = R(4.3f, 5.1f), L = R(10, 13) });
        }

        void PadAt(Vector3 p, float y)
        {
            var md = new MeshData(); md.Cylinder(Vector3.zero, 1.0f, 1.1f, 0.22f, 28, Color.white);
            var mat = Mats.MakeLit(Themes.S("#1fbf5f"), 0.6f); mat.SetColor("_EmissionColor", new Color(0.1f, 1.0f, 0.4f));
            var go = MakeGO("pad", md.ToMesh(), mat);
            go.transform.position = new Vector3(p.x, y + 0.11f, p.z);
            var rmd = new MeshData(); rmd.Torus(Vector3.zero, 1.05f, 0.05f, 8, 40, Mathf.PI * 2, Color.white);
            var ring = MakeGO("pad-anel", rmd.ToMesh(), M["neonG"], null, false);
            ring.transform.position = new Vector3(p.x, y + 0.23f, p.z); ring.transform.rotation = Quaternion.Euler(90, 0, 0);
            var b = Col(p.x - 0.95f, y, p.z - 0.95f, p.x + 0.95f, y + 0.22f, p.z + 0.95f, BoxType.Bounce);
            pads.Add((go.transform, ring.transform, b, 0));
            for (int i = 0; i < 3; i++) Seed(p.x, y + 2.2f + i * 1.4f, p.z);
        }

        // ---------- novos desafios de pulo ----------
        // cascata: blocos descendo em degraus largos
        void Cascata()
        {
            HintAt("cascata", "Cascata: desça pulando de bloco em bloco", s - 3);
            int n = 4 + Mathf.RoundToInt(1.5f * D);
            float drop = Mathf.Min(R(1.6f, 2.3f), Mathf.Max(0.3f, (top - 5) / (n + 1)));
            float sz = 3.0f - 0.5f * D;
            for (int i = 0; i < n; i++)
            {
                float gap = R(2.3f, 3.0f) + 0.6f * D;
                top = Mathf.Max(4, top - drop * R(0.8f, 1.2f));
                float s0 = s + gap;
                var c = P(s0 + sz / 2, Mathf.Sin(i * 1.9f) * (0.4f + 0.6f * D));
                Building(c.x, c.z, sz, sz, top);
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + sz;
            }
            Roof(new RO { gap = R(2.4f, 3.0f), dy = -R(0.8f, 1.6f) });
        }

        // postes finos: pulos curtos e precisos, sobe e desce
        void Postes()
        {
            HintAt("postes", "Postes finos: <b>pulos curtos</b> e precisos", s - 2);
            int n = 5 + Mathf.RoundToInt(2 * D);
            float sz = 1.3f - 0.25f * D;
            for (int i = 0; i < n; i++)
            {
                float gap = R(1.5f, 2.0f) + 0.45f * D;
                top = Mathf.Clamp(top + (i % 2 == 0 ? R(0.3f, 0.8f) : -R(0.3f, 0.8f)), 4, TOPMAX);
                float s0 = s + gap;
                var c = P(s0 + sz / 2, Mathf.Sin(i * 1.3f) * (0.5f + 0.6f * D));
                Building(c.x, c.z, sz, sz, top, new BOpt { neon = "neonY" });
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + sz;
            }
            Roof(new RO { gap = R(2.0f, 2.5f), dy = R(-0.3f, 0.3f) });
        }

        // trampolins em cadeia: ilhas cada vez mais altas, cada uma com um pad
        void Trampolins()
        {
            HintAt("trampolins", "Trampolins em cadeia: <b>quique</b> de um no outro", s - 6);
            PadAt(P(s - 2.0f, 0), top);
            for (int i = 0; i < 2; i++)
            {
                // ilha comprida: o quique com SHIFT leva o rasta ~8,6 m à frente do pad
                float gap = R(2.2f, 2.6f), L = 7.5f, W = 4.6f;
                top = Mathf.Min(TOPMAX, top + R(3.6f, 4.3f));
                var c = P(s + gap + L / 2, 0);
                var (bw, bd) = Dims(L, W);
                Building(c.x, c.z, bw, bd, top);
                pathPts.Add(c);
                s = s + gap + L;
                PadAt(P(s - 2.0f, 0), top);
            }
            Roof(new RO { gap = R(2.2f, 2.6f), dy = R(3.6f, 4.3f), L = R(10, 12) });
        }

        // blocos que aparecem e somem em onda (no BLOCKCHAIN: blocos sendo minerados)
        void Piscante()
        {
            HintAt("piscante", isChain ? "Blocos sendo <b>minerados</b>: aparecem e somem — pule no ritmo" : "Blocos <b>piscantes</b>: pule antes de sumirem", s - 3);
            int n = 4 + Mathf.RoundToInt(2 * D);
            float sz = 2.9f - 0.5f * D, per = 3.2f - 0.5f * D, duty = 0.64f;
            Color[] cols = { new Color(0.15f, 1f, 0.45f), new Color(1f, 0.75f, 0.15f), new Color(1f, 0.25f, 0.2f) };
            string[] edge = { "neonG", "neonY", "neonR" };
            for (int i = 0; i < n; i++)
            {
                float gap = R(1.8f, 2.3f) + 0.4f * D;
                top = Mathf.Clamp(top + R(-0.3f, 0.6f), 4, TOPMAX);
                float s0 = s + gap;
                var c = P(s0 + sz / 2, Mathf.Sin(i * 1.7f) * 0.7f);
                Material mat;
                if (isChain) { var ct = CryptoTex.All[i % CryptoTex.All.Length]; mat = Mats.MakeLit(Color.Lerp(Color.white, cols[i % 3], 0.3f), 0.6f, 0.4f, ct, false); mat.SetTexture("_EmissionMap", ct); mat.SetColor("_EmissionColor", cols[i % 3] * 0.9f); }
                else { mat = Mats.MakeLit(Color.Lerp(Themes.S("#20263a"), cols[i % 3], 0.25f), 0.7f, 0.5f); mat.SetColor("_EmissionColor", cols[i % 3] * 0.35f); }
                var go = MakeGO("bloco minerado", BoxMesh(sz, 1.2f, sz), mat);
                go.transform.position = new Vector3(c.x, top - 0.6f, c.z);
                var e = MakeGO("borda", BoxMesh(sz + 0.08f, 0.1f, sz + 0.08f), M[edge[i % 3]], go.transform, false);
                e.transform.localPosition = new Vector3(0, 0.55f, 0);
                var e2 = MakeGO("borda", BoxMesh(sz + 0.08f, 0.1f, sz + 0.08f), M[edge[i % 3]], go.transform, false);
                e2.transform.localPosition = new Vector3(0, -0.55f, 0);
                var bx = Col(c.x - sz / 2, top - 1.2f, c.z - sz / 2, c.x + sz / 2, top, c.z + sz / 2);
                blinkers.Add(new Blinker { go = go, box = bx, min = bx.min, max = bx.max, per = per, ph = i * per * 0.2f, duty = duty });
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + sz;
            }
            Roof(new RO { gap = R(2.0f, 2.5f), dy = R(-0.3f, 0.5f) });
        }

        // corrente dourada ligando um bloco ao outro (só visual, por baixo do caminho)
        void ChainLinks(Vector3 a, float ya, Vector3 b, float yb)
        {
            var p0 = new Vector3(a.x, ya, a.z); var p1 = new Vector3(b.x, yb, b.z);
            var dir = p1 - p0; float len = dir.magnitude; if (len < 0.3f) return; dir /= len;
            var side = Vector3.Cross(dir, Vector3.up); if (side.sqrMagnitude < 1e-4f) side = Vector3.right; side.Normalize();
            var upn = Vector3.Cross(side, dir);
            var qa = Quaternion.LookRotation(side, upn);
            var qb = Quaternion.AngleAxis(90, dir) * qa;
            int n = Mathf.Max(2, Mathf.RoundToInt(len / 0.5f));
            var g = Add("chain");
            for (int i = 0; i <= n; i++) g.Torus(p0 + dir * (len * i / n), 0.3f, 0.07f, 6, 14, Mathf.PI * 2, Color.white, i % 2 == 0 ? qa : qb);
        }

        void Drop() => Roof(new RO { gap = 3, dy = R(-7, -5), L = 14, W = 12 });

        void GapLong()
        {
            HintAt("sprint", "Segure <b>SHIFT</b> para o pulo longo", s - 4);
            Roof(new RO { gap = R(4.6f, 5.1f) + 0.5f * D, dy = R(-1.4f, -0.6f) - 0.5f * D, L = 12 - 2 * D });
        }

        void Turn()
        {
            float size = R(11, 13);
            var info = Roof(new RO { gap = R(2.2f, 3.0f), dy = R(-0.8f, 0.8f), L = size, W = size, lat = 0, props = false });
            var c = P(info.s0 + size / 2, 0);
            ox = c.x; oz = c.z; di++; s = size / 2;
            Cyl("dark", 0.09f, 0.12f, 4.5f, 8, c.x + 2.6f, top + 2.25f, c.z + 2.6f);
            Pole(c.x + 2.6f, c.z + 2.6f, top, 4.5f, 0.13f);
            bulbs.Add((new Vector3(c.x + 2.6f, top + 4.6f, c.z + 2.6f), BULB[1], 2.2f));
        }

        void CheckpointChunk()
        {
            var info = last;
            float along = info.s0 + 2.6f;
            HintAt("cp", "Sound system da Tribo = <b>checkpoint</b> · <b>R</b> volta pra ele", along - 5);
            var p = P(along, 0);
            var fp = P(along, info.lat + info.W / 2 - 1.0f);
            Cyl("metal", 0.06f, 0.08f, 4.2f, 8, fp.x, info.top + 2.1f, fp.z);
            Col(fp.x - 0.1f, info.top, fp.z - 0.1f, fp.x + 0.1f, info.top + 4.2f, fp.z + 0.1f);
            SoundSystem(info, along);
            // bandeira: presa no mastro pela borda esquerda
            var fmd = new MeshData(); fmd.PlaneV(new Vector3(0.9f, 0, 0), 1.8f, 1.1f, 0, Color.white);
            var flagMat = Mats.MakeLit(new Color(0.47f, 0.47f, 0.47f), 0.1f, 0, Mats.Flag, false, true);
            var flag = MakeGO("bandeira", fmd.ToMesh(), flagMat);
            flag.transform.position = new Vector3(fp.x, info.top + 1.2f, fp.z);
            var rot = Quaternion.Euler(0, (YawDir() + Mathf.PI / 2) * Mathf.Rad2Deg, 0);
            flag.transform.rotation = rot;
            var rmd = new MeshData(); rmd.RingUp(Vector3.zero, 1.5f, 1.75f, 40, Color.white);
            var ringMat = Mats.MakeUnlit(new Color(0.6f, 0.6f, 0.6f, 0.6f), Mats.Blend.Alpha, null, true, true);
            var ring = MakeGO("anel-cp", rmd.ToMesh(), ringMat, null, false);
            ring.transform.position = new Vector3(p.x, info.top + 0.02f, p.z);
            checkpoints.Add(new Checkpoint { idx = checkpoints.Count, pos = new Vector3(p.x, info.top, p.z), yaw = YawDir(), flag = flag.transform, flagRot = rot, flagMat = flagMat, ringMat = ringMat });
        }

        void SoundSystem(RInfo info, float along)
        {
            var p = P(along + 1.3f, info.lat + info.W / 2 - 1.0f);
            var (w, d) = Dims(0.9f, 0.9f);
            PlainBox("dark", w, 1.2f, d, p.x, info.top + 0.6f, p.z);
            PlainBox("dark", w * 0.85f, 0.8f, d * 0.85f, p.x, info.top + 1.6f, p.z);
            // cones dos alto-falantes (amarelo, verde, vermelho)
            Add("neonY").Cylinder(new Vector3(p.x, info.top + 0.6f, p.z), 0.28f, 0.28f, w + 0.02f, 12, Color.white, true, Quaternion.Euler(0, 0, 90));
            Col(p.x - w / 2, info.top, p.z - d / 2, p.x + w / 2, info.top + 2.0f, p.z + d / 2);
            bulbs.Add((new Vector3(p.x, info.top + 2.1f, p.z), BULB[2], 1.2f));
        }

        void Mureta()
        {
            HintAt("mureta", "Muretas: corra que o rasta <b>passa por cima</b>", s - 2);
            var info = Roof(new RO { L = R(14, 16), W = R(7, 9), dy = R(-0.5f, 0.5f), props = false });
            int k = 2 + (D > 0.3f ? 1 : 0);
            for (int i = 0; i < k; i++)
            {
                var c = P(info.s0 + 4 + i * 4, info.lat);
                var (w, d) = Dims(0.35f, info.W);
                float h = 0.85f + 0.2f * (i % 2);
                PlainBox("tile", w, h, d, c.x, info.top + h / 2, c.z);
                Col(c.x - w / 2, info.top, c.z - d / 2, c.x + w / 2, info.top + h, c.z + d / 2);
            }
        }

        // vão baixo: só passa DESLIZANDO (1,15 m livres; em pé o corpo tem 1,8 m)
        const float GATE_GAP = 1.15f, GATE_TOP = 4.2f;
        void GateAt(RInfo info, float a)
        {
            var d = Dir;
            var c = P(a, info.lat);
            var (w, dd) = Dims(0.45f, info.W);
            float y0 = info.top + GATE_GAP, y1 = info.top + GATE_TOP;
            Add("stripe").Box(new Vector3(c.x, (y0 + y1) / 2, c.z), new Vector3(w, y1 - y0, dd), Color.white, 1.1f);
            Col(c.x - w / 2, y0, c.z - dd / 2, c.x + w / 2, y1, c.z + dd / 2);
            foreach (int sg in new[] { -1, 1 })
            {
                var q = P(a, info.lat + sg * (info.W / 2 - 0.18f));
                PlainBox("dark", 0.32f, GATE_TOP + 0.2f, 0.32f, q.x, info.top + (GATE_TOP + 0.2f) / 2, q.z);
                Col(q.x - 0.16f, info.top, q.z - 0.16f, q.x + 0.16f, info.top + GATE_TOP + 0.2f, q.z + 0.16f);
                bulbs.Add((new Vector3(q.x, info.top + GATE_TOP + 0.32f, q.z), BULB[1], 1.5f));
            }
            var (lw, ld) = Dims(0.08f, info.W - 0.5f);
            PlainBox("neonY", lw, 0.05f, ld, c.x, y0 - 0.03f, c.z);
            var m = P(a - 3, info.lat);
            PlainBox("neonY", lw * 1.5f, 0.03f, ld, m.x, info.top + 0.02f, m.z);
            Seed(c.x - d[0] * 0.2f, info.top + 0.55f, c.z - d[1] * 0.2f);
        }
        void LowGate()
        {
            HintAt("baixo", "Vão baixo: <b>DESLIZE</b> por baixo (C · B do controle)", s - 3);
            var info = Roof(new RO { L = R(14, 16), W = R(7, 9), dy = R(-0.4f, 0.4f), props = false, seedsOn = false });
            float a = info.s0 + info.L * 0.55f;
            GateAt(info, a);
            if (D >= 0.5f) GateAt(info, a + 3.2f);
        }
        void Rasteira()
        {
            HintAt("rasteira", "Rasteira: <b>desliza</b>, passa a mureta, <b>desliza</b> de novo", s - 3);
            var info = Roof(new RO { gap = R(2.4f, 3.0f), L = R(17, 19), W = R(7, 8.5f), dy = R(-0.6f, 0.2f), props = false, seedsOn = false });
            GateAt(info, info.s0 + 6.0f);
            var c = P(info.s0 + info.L / 2 + 0.8f, info.lat);
            var (w, d) = Dims(0.35f, info.W);
            PlainBox("tile", w, 0.9f, d, c.x, info.top + 0.45f, c.z);
            Col(c.x - w / 2, info.top, c.z - d / 2, c.x + w / 2, info.top + 0.9f, c.z + d / 2);
            Seed(c.x, info.top + 1.9f, c.z);
            GateAt(info, info.s1 - 4.2f);
        }

        void TankAt(float x, float z, float y0, float h)
        {
            PlainBox("dark", 1.9f, 0.3f, 1.9f, x, y0 + 0.15f, z);
            Cyl("tank", 0.85f, 0.85f, h - 0.3f, 18, x, y0 + 0.3f + (h - 0.3f) / 2, z);
            Cyl("dark", 0.9f, 0.9f, 0.06f, 18, x, y0 + h + 0.03f, z);
            Col(x - 0.95f, y0, z - 0.95f, x + 0.95f, y0 + h, z + 0.95f);
        }
        void TankSteps()
        {
            HintAt("tanks", "Use as <b>caixas d’água</b> como degraus", s - 2);
            var info = Roof(new RO { L = 13, W = R(8, 10), dy = R(-0.4f, 0.4f), props = false, seedsOn = false });
            for (int i = 0; i < 3; i++)
            {
                var c = P(info.s0 + 3.2f + i * 2.9f, info.lat + (i % 2 == 1 ? 0.7f : -0.7f));
                TankAt(c.x, c.z, info.top, 1.05f * (i + 1));
                Seed(c.x, info.top + 1.05f * (i + 1) + 1.1f, c.z);
            }
            Roof(new RO { gap = 0, dy = 3.9f, L = R(9, 11) });
        }

        void Pendulum()
        {
            HintAt("varal", "Varal balançando: pule <b>no tempo certo</b>", s - 2);
            int n = D > 0.45f ? 2 : 1;
            float span = 6.2f, gap = n * span + 2.2f;
            float y = top, rope = 5.5f;
            var d = Dir;
            var o0 = P(0, 0);
            Vector3 Rel(float lat, float along = 0) { var q = P(along, lat); return new Vector3(q.x - o0.x, 0, q.z - o0.z); }
            for (int i = 0; i < n; i++)
            {
                float a = s + 1.1f + span * (i + 0.5f);
                var pv = P(a, 0); float py = y + rope;
                foreach (int sg in new[] { -1, 1 })
                {
                    var q = P(a, sg * 2.4f);
                    Cyl("wood", 0.08f, 0.11f, py - BASE, 6, q.x, (py + BASE) / 2, q.z);
                    Pole(q.x, q.z, BASE, py - BASE, 0.12f);
                }
                var (bw, bd) = Dims(0.08f, 4.8f);
                PlainBox("wood", bw, 0.08f, bd, pv.x, py, pv.z);
                float A = 0.42f + 0.12f * D, per = R(3.1f, 3.6f) * (1 - 0.15f * D), ph = i * 1.9f + rnd.Next() * 2;
                var (w, dd) = Dims(2.1f, 2.1f);
                var pvc = pv;
                var mv = MakeMover(w, 0.22f, dd, t =>
                {
                    float thh = A * Mathf.Sin(t / per * Mathf.PI * 2 + ph);
                    return new Vector3(pvc.x + d[0] * Mathf.Sin(thh) * rope, py - Mathf.Cos(thh) * rope, pvc.z + d[1] * Mathf.Sin(thh) * rope);
                }, M["wood"], null);
                var ropeMesh = new MeshData(); ropeMesh.Cylinder(Vector3.zero, 0.02f, 0.02f, rope, 4, Color.white);
                var rm = ropeMesh.ToMesh();
                foreach (float sg in new[] { -0.9f, 0.9f })
                {
                    var r = MakeGO("corda", rm, M["dark"], mv.go.transform, false);
                    r.transform.localPosition = Rel(sg) + Vector3.up * rope / 2;
                }
                string[] cloths = { "cloth2", "cloth3", "cloth4" };
                var clothMd = new MeshData(); clothMd.PlaneV(Vector3.zero, 0.55f, 0.8f, 0, Color.white);
                var cm = clothMd.ToMesh();
                for (int k = 0; k < 3; k++)
                {
                    var cl = MakeGO("roupa", cm, M[cloths[k]], mv.go.transform, false);
                    cl.transform.localPosition = Rel(-0.7f + k * 0.7f) + Vector3.down * 0.5f;
                    cl.transform.localRotation = Quaternion.Euler(0, Mathf.Atan2(d[0], d[1]) * Mathf.Rad2Deg, 0);
                }
                mv.swing = true; mv.swingAxis = new Vector3(d[1], 0, -d[0]); mv.swingA = A; mv.swingPer = per; mv.swingPh = ph;
                Seed(pv.x, y + 1.4f, pv.z);
            }
            Roof(new RO { gap = gap, dy = R(-0.3f, 0.5f), gapSeed = false });
        }

        void Awning()
        {
            HintAt("toldo", "Pule no <b>toldo</b>: ele te arremessa", s - 3);
            float gap = R(7.5f, 8.5f);
            float y = top - R(3.2f, 3.6f);
            var c = P(s + gap / 2, 0);
            var (w, d) = Dims(3.0f, 3.4f);
            Building(c.x, c.z, w * 0.9f, d * 0.9f, y - 0.3f, new BOpt { neon = "neonG" });
            var go = MakeGO("toldo", BoxMesh(w, 0.25f, d), M["awning"]);
            go.transform.position = new Vector3(c.x, y - 0.125f, c.z);
            var b = Col(c.x - w / 2, y - 0.25f, c.z - d / 2, c.x + w / 2, y, c.z + d / 2, BoxType.Bounce);
            b.power = 14.8f;
            pads.Add((go.transform, null, b, 0));
            Seed(c.x, y + 1.2f, c.z);
            Roof(new RO { gap = gap, dy = R(-0.6f, 0.2f), gapSeed = false });
        }

        // drone de Babilônia com cone de luz
        GameObject DroneMesh(float r, float h)
        {
            var g = new GameObject("drone"); g.transform.SetParent(root.transform, false);
            MakeGO("corpo", BoxMesh(0.9f, 0.25f, 0.9f), M["dark"], g.transform);
            var eye = new MeshData(); eye.Sphere(new Vector3(0, -0.15f, 0), 0.12f, 10, 8, Color.white);
            MakeGO("olho", eye.ToMesh(), Mats.MakeUnlit(HDR(1f, 0.15f, 0.2f) * 2), g.transform, false);
            var rot = new MeshData();
            foreach (var xz in new[] { new Vector2(-0.55f, -0.55f), new Vector2(0.55f, -0.55f), new Vector2(-0.55f, 0.55f), new Vector2(0.55f, 0.55f) })
                rot.Cylinder(new Vector3(xz.x, 0.12f, xz.y), 0.28f, 0.28f, 0.03f, 12, Color.white);
            MakeGO("helices", rot.ToMesh(), M["metal"], g.transform);
            var cone = new MeshData(); cone.Cylinder(new Vector3(0, -h / 2, 0), 0, r, h, 24, Color.white, false, null, true);
            MakeGO("cone", cone.ToMesh(), Mats.MakeUnlit(new Color(1f, 0.9f, 0.45f, 0.16f), Mats.Blend.Add, null, true, true), g.transform, false);
            var spot = new MeshData(); spot.RingUp(new Vector3(0, -h + 0.04f, 0), 0, r, 28, Color.white);
            MakeGO("luz", spot.ToMesh(), Mats.MakeUnlit(new Color(1f, 0.9f, 0.4f, 0.35f), Mats.Blend.Add, null, true, true), g.transform, false);
            return g;
        }
        void AddDrone(RInfo info, Vector3 p0, Vector3 p1, float per, float ph, float r, float h)
        {
            var go = DroneMesh(r, h);
            float topY = info.top;
            var hz = new Hazard { r = r, y0 = topY - 0.6f, y1 = topY + h, go = go, h = h,
                fn = t => { float u = 0.5f + 0.5f * Mathf.Sin(t / per * Mathf.PI * 2 + ph); return new Vector3(p0.x + (p1.x - p0.x) * u, topY + h, p0.z + (p1.z - p0.z) * u); } };
            hz.pos = hz.fn(0); go.transform.position = hz.pos;
            hazards.Add(hz);
        }
        void Drone()
        {
            HintAt("drone", "Drone de Babilônia: <b>fuja da luz</b>", s - 3);
            var info = Roof(new RO { L = R(16, 19), W = R(9, 11), dy = R(-0.4f, 0.4f), props = false });
            float span = info.W / 2 - 0.6f, a = info.s0 + info.L * 0.45f;
            AddDrone(info, P(a, info.lat - span), P(a, info.lat + span), R(3.6f, 4.4f) * (1 - 0.25f * D), rnd.Next() * 6.28f, 1.8f + 0.4f * D, 5.5f);
            if (D > 0.4f) AddDrone(info, P(info.s0 + 3, info.lat + span * 0.5f), P(info.s1 - 3, info.lat + span * 0.5f), R(4.5f, 5.5f), rnd.Next() * 6.28f, 1.6f, 5.0f);
        }

        void AddAntenna(RInfo info)
        {
            var p = P(info.s0 + info.L / 2, info.lat + info.W / 2 - 0.6f);
            float h = R(4, 6.5f);
            Cyl("metal", 0.05f, 0.1f, h, 6, p.x, info.top + h / 2, p.z);
            for (int k = 1; k <= 3; k++) { var (w, d) = Dims(0.05f, 1.3f - k * 0.25f); PlainBox("metal", w, 0.05f, d, p.x, info.top + h * k / 4, p.z); }
            Add("blink").Sphere(new Vector3(p.x, info.top + h + 0.1f, p.z), 0.12f, 8, 6, Color.white);
            Pole(p.x, p.z, info.top, h);
        }
        void Antenna()
        {
            HintAt("antena", "Escale as <b>torres de antena</b>", s - 3);
            Roof(new RO { gap = 0, dy = R(2.0f, 2.5f), L = R(4.2f, 5), W = R(5, 6.5f), props = false, seedsOn = false });
            AddAntenna(last);
            Roof(new RO { gap = 0, dy = R(2.0f, 2.5f), L = R(4.2f, 5), W = R(5, 6.5f), props = false });
            AddAntenna(last);
            Roof(new RO { gap = R(1.6f, 2.2f), dy = R(-1.6f, -0.6f), L = R(10, 12) });
        }

        void Spinner()
        {
            HintAt("giro", "Plataformas girando: <b>pegue carona</b>", s - 2);
            float gap = R(12, 13.5f) + 1.5f * D;
            var c = P(s + gap / 2, 0);
            float y = top + R(-0.3f, 0.3f);
            float rad = gap / 2 - 2.3f, per = R(7, 8.5f) * (1 - 0.2f * D), sg = rnd.Next() < 0.5f ? 1 : -1;
            Cyl("metal", 0.25f, 0.35f, y - 1.5f - BASE, 8, c.x, (y - 1.5f + BASE) / 2, c.z);
            Col(c.x - 0.3f, BASE, c.z - 0.3f, c.x + 0.3f, y - 1.5f, c.z + 0.3f);
            for (int i = 0; i < 3; i++)
            {
                float ph = i * Mathf.PI * 2 / 3;
                MakeMover(2.3f, 0.35f, 2.3f, t => { float a = sg * (t / per) * Mathf.PI * 2 + ph; return new Vector3(c.x + Mathf.Cos(a) * rad, y, c.z + Mathf.Sin(a) * rad); }, null, "neonG");
            }
            Seed(c.x, y + 1.2f, c.z);
            Roof(new RO { gap = gap, dy = y - top + R(-0.2f, 0.3f), gapSeed = false });
        }

        void SlipRoof()
        {
            HintAt("liso", "Telha molhada <b>escorrega</b> — freie antes da borda", s - 2);
            var info = Roof(new RO { L = R(13, 16), dy = R(-0.6f, 0.3f), props = false });
            info.b.slip = true;
            var c = P(info.s0 + info.L / 2, info.lat);
            var (w, d) = Dims(info.L - 0.3f, info.W - 0.3f);
            Add("wet").PlaneUp(new Vector3(c.x, info.top + 0.015f, c.z), w, d, Color.white);
        }

        void Gutter()
        {
            HintAt("calha", "Desça pela <b>calha</b> e pule no fim", s - 2);
            var dd = Dir;
            float y = top;
            for (int i = 0; i < 3; i++)
            {
                float L = 5.5f, g0 = i == 0 ? R(1.6f, 2.0f) : 0.1f;
                y -= 1.1f;
                float s0 = s + g0; var c = P(s0 + L / 2, 0);
                var (w, d) = Dims(L, 1.3f); var (lw, ld) = Dims(L, 0.12f);
                PlainBox("metal", w, 0.25f, d, c.x, y - 0.125f, c.z);
                foreach (float sg in new[] { -0.7f, 0.7f }) { var q = P(s0 + L / 2, sg); PlainBox("metal", lw, 0.3f, ld, q.x, y + 0.15f, q.z); }
                Cyl("dark", 0.07f, 0.07f, 6, 6, c.x, y - 3.2f, c.z);
                var b = Col(c.x - w / 2, y - 0.25f, c.z - d / 2, c.x + w / 2, y, c.z + d / 2);
                b.slip = true; b.hasPush = true; b.push = new Vector3(dd[0] * 5, 0, dd[1] * 5);
                Seed(c.x, y + 1.0f, c.z);
                pathPts.Add(c);
                s = s0 + L;
            }
            top = y;
            Roof(new RO { gap = R(3.4f, 3.9f), dy = R(-1.2f, -0.4f) });
        }

        void CrumbleChunk()
        {
            HintAt("telha", "Telhas soltas: <b>não pare</b>, elas caem", s - 2);
            int n = 4 + Mathf.RoundToInt(2 * D);
            var tileMesh = BoxMesh(2, 0.3f, 2);
            for (int i = 0; i < n; i++)
            {
                float gap = R(1.3f, 1.8f) + 0.4f * D;
                top = Mathf.Max(4, top + R(-0.3f, 0.35f));
                float s0 = s + gap; var c = P(s0 + 1, Mathf.Sin(i * 1.1f) * 0.6f);
                var go = MakeGO("telha", tileMesh, M["tile"]);
                go.transform.position = new Vector3(c.x, top - 0.15f, c.z);
                Cyl("wood", 0.06f, 0.06f, 5, 5, c.x, top - 2.8f, c.z);
                var b = Col(c.x - 1, top - 0.3f, c.z - 1, c.x + 1, top, c.z + 1);
                var cr = new Crumble { box = b, go = go, min = b.min, max = b.max, home = go.transform.position };
                b.crumble = cr;
                crumbles.Add(cr);
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + 2;
            }
            Roof(new RO { gap = R(1.6f, 2.2f), dy = R(-0.3f, 0.3f) });
        }

        void Lightning()
        {
            HintAt("raio", "O <b>relâmpago</b> revela o caminho escondido", s - 3);
            for (int i = 0; i < 4; i++)
            {
                float gap = R(1.8f, 2.3f);
                top = Mathf.Max(4, top + R(-0.3f, 0.4f));
                float s0 = s + gap; var c = P(s0 + 1.1f, Mathf.Sin(i * 1.7f) * 0.9f);
                var (w, d) = Dims(2.2f, 2.2f);
                var go = MakeGO("fantasma", BoxMesh(w, 0.3f, d), ghostMat, null, false);
                go.transform.position = new Vector3(c.x, top - 0.15f, c.z);
                ghosts.Add(go);
                Col(c.x - w / 2, top - 0.3f, c.z - d / 2, c.x + w / 2, top, c.z + d / 2);
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + 2.2f;
            }
            Roof(new RO { gap = R(1.8f, 2.3f), dy = R(-0.3f, 0.3f) });
        }

        void Laser()
        {
            HintAt("laser", "Grade de <b>laser</b>: passe quando apagar", s - 3);
            var info = Roof(new RO { L = R(15, 18), W = R(7, 9), props = false });
            int k = 2 + (D > 0.6f ? 1 : 0);
            var dd = Dir;
            for (int i = 0; i < k; i++)
            {
                float a = info.s0 + 4 + i * ((info.L - 8) / Mathf.Max(1, k - 1));
                foreach (int sg in new[] { -1, 1 })
                {
                    var q = P(a, info.lat + sg * (info.W / 2 - 0.2f));
                    PlainBox("dark", 0.25f, 2.6f, 0.25f, q.x, info.top + 1.3f, q.z);
                    Pole(q.x, q.z, info.top, 2.6f, 0.14f);
                }
                var c = P(a, info.lat);
                var (w, d) = Dims(0.05f, info.W - 0.4f);
                var md = new MeshData();
                foreach (float hy in new[] { 0.3f, 0.85f, 1.4f, 1.95f, 2.45f }) md.Box(new Vector3(0, hy, 0), new Vector3(w, 0.05f, d), Color.white);
                var beams = MakeGO("laser", md.ToMesh(), M["laser"], null, false);
                beams.transform.position = new Vector3(c.x, info.top, c.z);
                hazards.Add(new Hazard { laser = true, c = new Vector3(c.x, info.top, c.z), dx = dd[0], dz = dd[1], half = (info.W - 0.4f) / 2, y0 = info.top - 0.2f, y1 = info.top + 2.6f,
                    go = beams, per = R(2.6f, 3.2f) * (1 - 0.15f * D), ph = i * 0.9f, duty = 0.5f + 0.1f * D });
            }
        }

        void Elevator()
        {
            HintAt("elevador", "Elevador de vidro: <b>suba nele</b>", s - 2);
            float gap = R(5.5f, 6.3f), lift = R(6, 8);
            var c = P(s + gap / 2, 0); float y0 = top, per = R(5, 6) * (1 - 0.2f * D);
            foreach (var uv in new[] { new Vector2(-1.5f, -1.5f), new Vector2(1.5f, -1.5f), new Vector2(-1.5f, 1.5f), new Vector2(1.5f, 1.5f) })
            {
                Cyl("metal", 0.05f, 0.05f, y0 + lift + 1.5f - BASE, 6, c.x + uv.x, (y0 + lift + 1.5f + BASE) / 2, c.z + uv.y);
                Pole(c.x + uv.x, c.z + uv.y, BASE, y0 + lift + 1.5f - BASE, 0.07f);
            }
            MakeMover(2.4f, 0.3f, 2.4f, t => { float u = 0.5f - 0.5f * Mathf.Cos(t / per * Mathf.PI * 2); return new Vector3(c.x, y0 + u * lift, c.z); }, M["glass"], "neonG");
            Roof(new RO { gap = gap, dy = lift, gapSeed = false });
        }

        void Fan()
        {
            HintAt("vento", "Ventilador gigante: <b>segure firme</b> contra o vento", s - 3);
            var info = Roof(new RO { L = R(16, 19), W = R(4.2f, 5.0f), dy = R(-0.3f, 0.3f), props = false });
            float sg = rnd.Next() < 0.5f ? 1 : -1;
            var dd = Dir;
            float a = info.s0 + info.L / 2;
            var fp = P(a, info.lat - sg * (info.W / 2 + 1.6f));
            var (fw, fd) = Dims(3.2f, 2.2f);
            Building(fp.x, fp.z, fw, fd, info.top + 0.6f, new BOpt { neon = "neonR" });
            var fanG = new GameObject("ventilador"); fanG.transform.SetParent(root.transform, false);
            var hub = new MeshData(); hub.Cylinder(Vector3.zero, 0.3f, 0.3f, 0.3f, 12, Color.white, true, Quaternion.Euler(90, 0, 0));
            MakeGO("eixo", hub.ToMesh(), M["dark"], fanG.transform);
            var blades = new GameObject("pas"); blades.transform.SetParent(fanG.transform, false);
            var bl = new MeshData();
            for (int k = 0; k < 4; k++) bl.Box(Quaternion.Euler(0, 0, k * 90) * new Vector3(0, 0.8f, 0), new Vector3(0.35f, 1.5f, 0.06f), Color.white, 0, false, Quaternion.Euler(0, 0, k * 90));
            MakeGO("pa", bl.ToMesh(), M["metal"], blades.transform);
            var ring = new MeshData(); ring.Torus(Vector3.zero, 1.75f, 0.12f, 8, 32, Mathf.PI * 2, Color.white);
            MakeGO("aro", ring.ToMesh(), M["dark"], fanG.transform);
            fanG.transform.position = new Vector3(fp.x, info.top + 2.4f, fp.z);
            fanG.transform.LookAt(new Vector3(fp.x + dd[1] * sg, info.top + 2.4f, fp.z - dd[0] * sg));
            fans.Add(blades.transform);
            var c = P(a, info.lat);
            winds.Add(new Wind { c = new Vector3(c.x, info.top, c.z), dx = dd[0], dz = dd[1], half = info.L * 0.42f, latHalf = info.W / 2 + 1, y0 = info.top - 0.5f, y1 = info.top + 4.5f,
                v = new Vector3(dd[1] * sg, 0, -dd[0] * sg) * (4.2f + 1.2f * D) });
        }

        void Billboard()
        {
            HintAt("outdoor", "Outdoors giram: pule quando estiverem <b>deitados</b>", s - 3);
            var dd = Dir;
            for (int i = 0; i < 3; i++)
            {
                float gap = R(2.0f, 2.6f) + 0.4f * D;
                top = Mathf.Max(4, top + R(-0.3f, 0.4f));
                float s0 = s + gap; var c = P(s0 + 1.6f, 0);
                var (w, d) = Dims(3.2f, 2.6f);
                var go = MakeGO("outdoor", BoxMesh(w, 0.15f, d), M["mural" + (i % muralCount)]);
                go.transform.position = new Vector3(c.x, top - 0.075f, c.z);
                Cyl("dark", 0.1f, 0.1f, top - 0.4f - BASE, 6, c.x, (top - 0.4f + BASE) / 2, c.z);
                var b = Col(c.x - w / 2, top - 0.15f, c.z - d / 2, c.x + w / 2, top, c.z + d / 2);
                boards.Add((go.transform, b, new Vector3(dd[0], 0, dd[1]), b.min, b.max, R(4.2f, 5) * (1 - 0.15f * D), i * 1.4f));
                Seed(c.x, top + 1.2f, c.z);
                pathPts.Add(c);
                s = s0 + 3.2f;
            }
            Roof(new RO { gap = R(2.0f, 2.6f), dy = R(-0.3f, 0.3f) });
        }

        void LongClimb()
        {
            HintAt("subida", "Escalada longa até o topo — <b>não pare</b>", s - 3);
            for (int i = 0; i < 3; i++) Roof(new RO { gap = 0, dy = R(2.1f, 2.5f), L = R(4.5f, 5.5f), W = R(6, 8), props = false, seedsOn = i == 2 });
            Roof(new RO { gap = R(1.5f, 2), dy = R(-0.4f, 0.4f), L = R(10, 12) });
        }

        Mesh ringMesh;
        void RingBoost()
        {
            HintAt("anel", "Atravesse os <b>anéis dourados</b> para voar", s - 3);
            float gap = R(12, 15);
            var dd = Dir;
            var c = P(s + 1.8f, 0); float y = top + 1.5f;
            if (!ringMesh) { var md = new MeshData(); md.Torus(Vector3.zero, 1.3f, 0.13f, 10, 36, Mathf.PI * 2, Color.white); ringMesh = md.ToMesh(); }
            var go = MakeGO("anel", ringMesh, M["gold"]);
            go.transform.position = new Vector3(c.x, y, c.z);
            go.transform.rotation = Quaternion.Euler(0, Mathf.Atan2(dd[0], dd[1]) * Mathf.Rad2Deg, 0);
            rings.Add(new Ring { pos = new Vector3(c.x, y, c.z), dir = new Vector3(dd[0], 0, dd[1]), r = 1.35f, tr = go.transform });
            for (int k = 1; k <= 4; k++) { var p = P(s + gap * k / 5, 0); Seed(p.x, top + 2.5f + Mathf.Sin(k / 5f * Mathf.PI) * 3, p.z); }
            Roof(new RO { gap = gap, dy = R(0.5f, 2.0f), gapSeed = false });
        }

        // ---------- letras do nome da Tribo ----------
        void LetterSpot(bool hard) => letterReq.Add(new LetterReq { hard = hard, ox = ox, oz = oz, di = di, s0 = last.s0, s1 = last.s1, lat = last.lat, W = last.W, top = last.top, bi = last.bi, order = roofLog.Count - 1 });

        static readonly Dictionary<char, string[]> FONT = new Dictionary<char, string[]>
        {
            ['C'] = new[] { ".###.", "#...#", "#....", "#....", "#....", "#...#", ".###." },
            ['R'] = new[] { "####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#" },
            ['Y'] = new[] { "#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.." },
            ['P'] = new[] { "####.", "#...#", "#...#", "####.", "#....", "#....", "#...." },
            ['T'] = new[] { "#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.." },
            ['O'] = new[] { ".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###." },
            ['A'] = new[] { ".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#" },
            ['S'] = new[] { ".####", "#....", "#....", ".###.", "....#", "....#", "####." },
        };
        static readonly Color[] ROWCOL = { new Color(0.2f, 1f, 0.35f), new Color(0.2f, 1f, 0.35f), new Color(1f, 0.8f, 0.12f), new Color(1f, 0.8f, 0.12f), new Color(1f, 0.8f, 0.12f), new Color(1f, 0.18f, 0.12f), new Color(1f, 0.18f, 0.12f) };
        public static Mesh LetterMesh(char ch)
        {
            var rows = FONT.TryGetValue(ch, out var f) ? f : FONT['O'];
            const float v = 0.17f;
            var md = new MeshData();
            for (int r = 0; r < rows.Length; r++)
                for (int k = 0; k < rows[r].Length; k++)
                    if (rows[r][k] == '#') md.Box(new Vector3((k - 2) * v, (3 - r) * v, 0), new Vector3(v * 0.96f, v * 0.96f, v * 1.4f), ROWCOL[r]);
            return md.ToMesh("letra-" + ch);
        }

        void LetterAt(float x, float y, float z)
        {
            if (letterQueue.Count == 0) return;
            int idx = letterQueue.Dequeue();
            char ch = Story.Word[idx];
            bool tk = taken.Contains(idx);
            var g = new GameObject("letra " + ch); g.transform.SetParent(root.transform, false);
            g.transform.position = new Vector3(x, y, z);
            var mat = Mats.MakeUnlit(new Color(1, 1, 1, tk ? 0.28f : 1), tk ? Mats.Blend.Alpha : Mats.Blend.Opaque);
            MakeGO("voxels", LetterMesh(ch), mat, g.transform, false);
            var halo = MakeGO("halo", QuadMesh, Mats.MakeUnlit(new Color(1f, 0.85f, 0.3f, tk ? 0.15f : 0.55f), Mats.Blend.Add, Mats.Glow, true, true), g.transform, false);
            halo.transform.localScale = Vector3.one * 2.6f;
            letters.Add(new LetterItem { idx = idx, ch = ch, pos = new Vector3(x, y, z), g = g.transform, halo = halo.transform, taken = tk });
        }
        static Mesh quad;
        public static Mesh QuadMesh { get { if (!quad) { var md = new MeshData(); md.PlaneV(Vector3.zero, 1, 1, 0, Color.white, false); quad = md.ToMesh("quad"); } return quad; } }

        bool Overlaps(Vector3 c, float w, float d, int skip)
        {
            for (int i = 0; i < buildings.Count; i++)
            {
                if (i == skip) continue; var b = buildings[i];
                if (Mathf.Abs(c.x - b.cx) < (w + b.w) / 2 + 1.2f && Mathf.Abs(c.z - b.cz) < (d + b.d) / 2 + 1.2f) return true;
            }
            return false;
        }
        void PlaceLetter(LetterReq q)
        {
            float kox = ox, koz = oz; int kdi = di;
            ox = q.ox; oz = q.oz; di = q.di;
            float a = (q.s0 + q.s1) / 2;
            bool done = false;
            foreach (int sg in new[] { 1, -1 })
            {
                if (!q.hard)
                {
                    var c = P(a, q.lat + sg * (q.W / 2 + 2.0f + 2.0f));
                    var (w, d) = Dims(4, 4);
                    if (Overlaps(c, w, d, q.bi)) continue;
                    Building(c.x, c.z, w, d, q.top + 1.1f, new BOpt { neon = "neonY" });
                    LetterAt(c.x, q.top + 1.1f + 1.3f, c.z);
                }
                else
                {
                    var c1 = P(a, q.lat + sg * (q.W / 2 + 1.5f)); var c2 = P(a, q.lat + sg * (q.W / 2 + 3 + 4.4f + 0.9f));
                    var (w1, d1) = Dims(3.2f, 3); var (w2, d2) = Dims(1.8f, 1.8f);
                    if (Overlaps(c1, w1, d1, q.bi) || Overlaps(c2, w2, d2, q.bi)) continue;
                    Building(c1.x, c1.z, w1, d1, q.top + 2.4f, new BOpt { neon = "neonR" });
                    Building(c2.x, c2.z, w2, d2, q.top + 2.4f, new BOpt { neon = "neonY" });
                    LetterAt(c2.x, q.top + 2.4f + 1.3f, c2.z);
                }
                done = true; break;
            }
            if (!done)
            {
                var c = P(q.s0 + 1.2f, q.lat + q.W / 2 - 1.0f);
                float h = q.hard ? 2.6f : 1.3f;
                Building(c.x, c.z, 1.5f, 1.5f, q.top + h, new BOpt { neon = "neonY" });
                LetterAt(c.x, q.top + h + 1.3f, c.z);
            }
            ox = kox; oz = koz; di = kdi;
        }

        void FinishChunk()
        {
            var info = Roof(new RO { gap = 3, dy = R(-0.6f, 0.6f), L = 20, W = 18, lat = 0, props = false, seedsOn = false });
            float along = info.s0 + 11;
            var c = P(along, 0);
            float yaw = YawDir();
            var arch = new GameObject("portal"); arch.transform.SetParent(root.transform, false);
            foreach (var (rad, key) in new[] { (3.9f, "neonG"), (3.4f, "neonY"), (2.9f, "neonR") })
            {
                var md = new MeshData(); md.Torus(Vector3.zero, rad, 0.2f, 12, 64, Mathf.PI, Color.white);
                MakeGO("arco", md.ToMesh(), M[key], arch.transform, false);
            }
            foreach (float sx in new[] { -4.3f, 4.3f })
            {
                var col = MakeGO("coluna", BoxMesh(0.7f, 1.2f, 0.7f), M["dark"], arch.transform);
                col.transform.localPosition = new Vector3(sx, 0.6f, 0);
            }
            arch.transform.position = new Vector3(c.x, info.top, c.z);
            arch.transform.rotation = Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0);
            foreach (float sx in new[] { -4.3f, 4.3f }) { var q = P(along, sx); Col(q.x - 0.35f, info.top, q.z - 0.35f, q.x + 0.35f, info.top + 1.2f, q.z + 0.35f); }
            var tp = P(info.s1 + 5, 0);
            var (w, d) = Dims(8, 10);
            Building(tp.x, tp.z, w, d, info.top + 22, new BOpt { facade = 6, neon = "neonG" });
            var dd = Dir;
            var mp = P(info.s1 + 1 - 0.04f, 0);
            Add("mural0").PlaneV(new Vector3(mp.x, info.top + 6, mp.z), 9, 4.5f, Mathf.Atan2(-dd[0], -dd[1]), Color.white);
            for (int i = 0; i < 5; i++) { var p = P(info.s0 + 2 + i * 1.8f, Mathf.Sin(i) * 1.2f); Seed(p.x, info.top + 1.1f, p.z); }
            finish = new FinishInfo { pos = new Vector3(c.x, info.top, c.z), r = 2.6f, arch = arch.transform };
            finishArch = arch.transform;
        }

        // =====================================================================
        void BuildCourse()
        {
            var start = Roof(new RO { gap = 0, dy = 0, L = 16, W = 12, lat = 0, props = false, seedsOn = false });
            while (pathTag.Count < pathPts.Count) pathTag.Add("largada");
            var sp = P(3, 0);
            startPos = new Vector3(sp.x, start.top, sp.z); startYaw = YawDir();
            { var p = P(8, 0); Seed(p.x, start.top + 1.1f, p.z); var q = P(12, 0); Seed(q.x, start.top + 1.1f, q.z); }
            Mural(start, 0, 0, -1, "mural0");

            var chunks = new Dictionary<string, Action>
            {
                ["roof"] = () => Roof(), ["climb"] = ClimbChunk, ["pillars"] = () => Pillars(), ["beam"] = Beam, ["mover"] = () => MoverChunk(),
                ["bounce"] = Bounce, ["drop"] = Drop, ["gapLong"] = GapLong, ["turn"] = Turn, ["CP"] = CheckpointChunk, ["finish"] = FinishChunk,
                ["tower"] = Tower, ["stairs"] = Stairs, ["zig"] = Zig, ["leap"] = Leap, ["mover2"] = () => { MoverChunk(true); MoverChunk(); },
                ["mureta"] = Mureta, ["tanks"] = TankSteps, ["varal"] = Pendulum, ["toldo"] = Awning, ["drone"] = Drone, ["antena"] = Antenna,
                ["giro"] = Spinner, ["escuro"] = () => Pillars(true), ["liso"] = SlipRoof, ["calha"] = Gutter, ["telhas"] = CrumbleChunk,
                ["raio"] = Lightning, ["laser"] = Laser, ["elevador"] = Elevator, ["vento"] = Fan, ["outdoor"] = Billboard, ["subida"] = LongClimb,
                ["anel"] = RingBoost, ["baixo"] = LowGate, ["cascata"] = Cascata, ["postes"] = Postes, ["trampolins"] = Trampolins, ["piscante"] = Piscante, ["rasteira"] = Rasteira, ["letra"] = () => LetterSpot(false), ["letra!"] = () => LetterSpot(true),
            };
            foreach (var c in def.obstaculos)
            {
                if (!chunks.TryGetValue(c, out var fn)) { Debug.LogWarning("trecho desconhecido: " + c); continue; }
                fn();
                while (pathTag.Count < pathPts.Count) pathTag.Add(c);
            }

            // letras: pontos marcados no roteiro + o resto flutuando sobre telhados espalhados, em ordem
            var slots = new List<(int order, float f, Action run)>();
            foreach (var q in letterReq) { var qq = q; slots.Add((q.order, 0.5f, () => PlaceLetter(qq))); }
            int nFree = letterQueue.Count - letterReq.Count;
            var cand = new List<RoofLog>();
            for (int i = 1; i < roofLog.Count - 1; i++) if (roofLog[i].L >= 5) cand.Add(roofLog[i]);
            if (nFree > 0 && cand.Count > 0)
            {
                for (int i = 0; i < nFree; i++)
                {
                    float j = (i + 0.5f) / nFree * cand.Count;
                    var r = cand[Mathf.Min(cand.Count - 1, (int)j)];
                    float f = 0.25f + 0.5f * (j - Mathf.Floor(j));
                    int order = roofLog.IndexOf(r);
                    int ii = i;
                    slots.Add((order, f, () =>
                    {
                        float kox = ox, koz = oz; int kdi = di;
                        ox = r.ox; oz = r.oz; di = r.di;
                        var p = P(r.s0 + r.L * f, r.lat + Mathf.Sin(ii * 2.1f) * 1.2f);
                        float bse = r.top;
                        foreach (var bx in boxes)
                            if (bx.min.x - 0.6f < p.x && p.x < bx.max.x + 0.6f && bx.min.z - 0.6f < p.z && p.z < bx.max.z + 0.6f && bx.max.y > bse && bx.max.y < r.top + 3.5f && bx.min.y > r.top - 1) bse = bx.max.y;
                        LetterAt(p.x, bse + (ii % 3 == 2 ? 2.6f : 1.5f), p.z);
                        ox = kox; oz = koz; di = kdi;
                    }));
                }
            }
            slots.Sort((a, b) => a.order != b.order ? a.order.CompareTo(b.order) : a.f.CompareTo(b.f));
            foreach (var sl in slots) sl.run();

            for (int i = 1; i < pathPts.Count; i++) length += Vector2.Distance(new Vector2(pathPts[i].x, pathPts[i].z), new Vector2(pathPts[i - 1].x, pathPts[i - 1].z));
        }

        void FinishBuild()
        {
            // junta a geometria por material
            foreach (var kv in geos)
            {
                if (kv.Value.Count == 0) continue;
                bool glow = kv.Key.StartsWith("neon") || kv.Key == "blink";
                bool shadows = !glow && kv.Key != "cloth" && !kv.Key.StartsWith("mural") && kv.Key != "wet";
                var go = MakeGO(kv.Key, kv.Value.ToMesh(kv.Key), M[kv.Key], null, shadows);
                if (glow) go.GetComponent<MeshRenderer>().receiveShadows = false;
            }

            // lâmpadas (uma malha só, cor por vértice)
            if (bulbs.Count > 0)
            {
                var md = new MeshData();
                foreach (var b in bulbs) md.Sphere(b.p, 0.085f * b.s, 6, 4, b.c);
                MakeGO("lampadas", md.ToMesh(), Mats.MakeUnlit(Color.white * 1.5f), null, false);
            }

            // sementes: orbe girando + halo
            var seedMd = new MeshData(); seedMd.Sphere(Vector3.zero, 0.24f, 8, 6, Color.white);
            var seedMesh = seedMd.ToMesh("semente");
            var seedMats = new Material[3]; var haloMats = new Material[3];
            for (int i = 0; i < 3; i++)
            {
                seedMats[i] = Mats.MakeUnlit(SEEDCOL[i] * 1.4f);
                var hc = SEEDCOL[i]; hc.a = 0.45f;
                haloMats[i] = Mats.MakeUnlit(hc, Mats.Blend.Add, Mats.Glow, true, true);
            }
            foreach (var sd in seeds)
            {
                var go = MakeGO("semente", seedMesh, seedMats[sd.c], null, false);
                go.transform.position = sd.pos; sd.tr = go.transform;
                var h = MakeGO("halo", QuadMesh, haloMats[sd.c], go.transform, false);
                h.transform.localScale = Vector3.one * 1.4f; sd.halo = h.transform;
            }

            // cidade de fundo
            float minX = float.MaxValue, maxX = float.MinValue, minZ = float.MaxValue, maxZ = float.MinValue;
            foreach (var b in buildings)
            {
                minX = Mathf.Min(minX, b.cx - b.w / 2); maxX = Mathf.Max(maxX, b.cx + b.w / 2);
                minZ = Mathf.Min(minZ, b.cz - b.d / 2); maxZ = Mathf.Max(maxZ, b.cz + b.d / 2);
            }
            center = new Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
            float DistCourse(float x, float z)
            {
                float m = float.MaxValue;
                foreach (var b in buildings)
                {
                    float dx = Mathf.Max(Mathf.Abs(x - b.cx) - b.w / 2, 0), dz = Mathf.Max(Mathf.Abs(z - b.cz) - b.d / 2, 0);
                    m = Mathf.Min(m, Mathf.Sqrt(dx * dx + dz * dz));
                }
                return m;
            }
            if (!isFloat)
            {
                var cand = new List<(float x, float z, float w, float d, float top)>();
                const float pad = 170;
                for (int i = 0; i < 2600 && cand.Count < 950; i++)
                {
                    float x = R(minX - pad, maxX + pad), z = R(minZ - pad, maxZ + pad);
                    float w = R(7, 17), d = R(7, 17);
                    if (DistCourse(x, z) < 10 + Mathf.Max(w, d) * 0.7f) continue;
                    bool clash = false;
                    foreach (var c in cand) if (Mathf.Abs(c.x - x) < (c.w + w) / 2 + 3 && Mathf.Abs(c.z - z) < (c.d + d) / 2 + 3) { clash = true; break; }
                    if (clash) continue;
                    bool tall = rnd.Next() < 0.12f;
                    cand.Add((x, z, w, d, tall ? R(35, 70) : R(-12, 30)));
                }
                var md = new MeshData();
                foreach (var c in cand)
                {
                    float h = c.top - BASE;
                    Color tint = Themes.S(Pick(TINTS)) * 0.8f; tint.a = 1;
                    md.Box(new Vector3(c.x, BASE + h / 2, c.z), new Vector3(c.w, h, c.d), tint.linear, 12);
                }
                var mat = Mats.MakeLit(Color.white, 0.1f, 0, Mats.Facade, true);
                mat.SetTexture("_EmissionMap", Mats.FacadeEm); mat.SetColor("_EmissionColor", th.window * th.windowInt * 0.6f);
                var go = MakeGO("cidade", md.ToMesh("cidade"), mat, null, false);
                go.GetComponent<MeshRenderer>().receiveShadows = true;

                // chão (ruas com luz)
                var gmd = new MeshData(); gmd.PlaneUp(new Vector3(center.x, BASE, center.z), 5000, 5000, Color.white, 5000 / 40f, 5000 / 40f);
                var gmat = Mats.MakeLit(Color.white, 0, 0, Mats.Street, false);
                gmat.SetTexture("_EmissionMap", Mats.StreetEm); gmat.SetColor("_EmissionColor", Color.white * 1.3f);
                MakeGO("chao", gmd.ToMesh("chao"), gmat, null, false).GetComponent<MeshRenderer>().receiveShadows = true;
            }

            if (isChain) DataCubes(DistCourse);

            // montanhas no horizonte
            {
                const int segs = 220; const float rad = 900;
                var md = new MeshData();
                Color cT = th.mountTop.linear, cB = th.mountBot.linear;
                for (int i = 0; i < segs; i++)
                {
                    float H(float a) { float n = Mathf.Sin(a * 3.0f) * 0.5f + Mathf.Sin(a * 7.3f + 1.3f) * 0.3f + Mathf.Sin(a * 17.1f + 4.0f) * 0.15f + Mathf.Sin(a * 41.0f) * 0.05f; return 70 + (n + 1) * 70; }
                    float a0 = i * Mathf.PI * 2 / segs, a1 = (i + 1) * Mathf.PI * 2 / segs;
                    var b0 = new Vector3(center.x + Mathf.Cos(a0) * rad, BASE - 10, center.z + Mathf.Sin(a0) * rad);
                    var b1 = new Vector3(center.x + Mathf.Cos(a1) * rad, BASE - 10, center.z + Mathf.Sin(a1) * rad);
                    var t0 = new Vector3(b0.x, H(a0), b0.z); var t1 = new Vector3(b1.x, H(a1), b1.z);
                    int st = md.v.Count;
                    md.Quad(b0, b1, t1, t0, (center - b0).normalized, Vector2.zero, Vector2.zero, Vector2.zero, Vector2.zero, Color.white);
                    md.c[st] = cB; md.c[st + 1] = cB; md.c[st + 2] = cT; md.c[st + 3] = cT;
                }
                MakeGO("montanhas", md.ToMesh("montanhas"), Mats.MakeUnlit(Color.white, Mats.Blend.Opaque, null, false, true), null, false);
            }
        }

        // BLOCKCHAIN: cubos de dados flutuando em volta do percurso, arestas de neon rasta e correntes entre vizinhos
        void DataCubes(Func<float, float, float> distCourse)
        {
            var bodies = new MeshData[CryptoTex.All.Length];
            for (int i = 0; i < bodies.Length; i++) bodies[i] = new MeshData();
            var edges = new MeshData(); var links = new MeshData();
            Color[] ec = { new Color(0.15f, 1f, 0.45f), new Color(1f, 0.75f, 0.15f), new Color(1f, 0.25f, 0.2f) };
            var cubes = new List<(Vector3 c, float sz)>();
            const float pad = 160;
            float minX = center.x - 260, maxX = center.x + 260, minZ = center.z - 260, maxZ = center.z + 260;
            foreach (var b in buildings) { minX = Mathf.Min(minX, b.cx - pad); maxX = Mathf.Max(maxX, b.cx + pad); minZ = Mathf.Min(minZ, b.cz - pad); maxZ = Mathf.Max(maxZ, b.cz + pad); }
            for (int i = 0; i < 1400 && cubes.Count < 260; i++)
            {
                float x = R(minX, maxX), z = R(minZ, maxZ), sz = R(2.5f, 11);
                if (distCourse(x, z) < 14 + sz) continue;
                float y = R(-25, 75);
                cubes.Add((new Vector3(x, y, z), sz));
            }
            foreach (var (c, sz) in cubes)
            {
                bodies[(int)(rnd.Next() * bodies.Length) % bodies.Length].Box(c, Vector3.one * sz, Color.white);
                var col = ec[(int)(rnd.Next() * 3) % 3] * 1.6f; col.a = 1;
                float h = sz / 2 + 0.04f, t = Mathf.Max(0.08f, sz * 0.025f);
                for (int k = 0; k < 4; k++)
                {
                    float sx = (k & 1) == 0 ? -1 : 1, sz2 = (k & 2) == 0 ? -1 : 1;
                    edges.Box(c + new Vector3(sx * h, 0, sz2 * h), new Vector3(t, sz + t, t), col);           // verticais
                    edges.Box(c + new Vector3(0, sx * h, sz2 * h), new Vector3(sz + t, t, t), col);           // ao longo de x
                    edges.Box(c + new Vector3(sx * h, sz2 * h, 0), new Vector3(t, t, sz + t), col);           // ao longo de z
                }
            }
            // corrente: cada cubo liga no vizinho mais próximo (barra dourada)
            for (int i = 0; i < cubes.Count; i++)
            {
                int best = -1; float bd = 60 * 60;
                for (int j = 0; j < cubes.Count; j++) { if (j == i) continue; float d = (cubes[j].c - cubes[i].c).sqrMagnitude; if (d < bd) { bd = d; best = j; } }
                if (best < i) continue; // cada par uma vez
                var a = cubes[i].c; var b = cubes[best].c; var dir = b - a; float len = dir.magnitude;
                links.Box((a + b) / 2, new Vector3(0.18f, 0.18f, len), Color.white, 0, false, Quaternion.LookRotation(dir / len));
            }
            for (int i = 0; i < bodies.Length; i++)
            {
                // cada cubo suspenso mostra um bloco criptografado em todas as faces
                var ct = CryptoTex.All[i];
                var bodyMat = Mats.MakeLit(Color.white, 0.6f, 0.4f, ct, false);
                bodyMat.SetTexture("_EmissionMap", ct); bodyMat.SetColor("_EmissionColor", Color.white * 1.1f);
                MakeGO("cubos criptografados", bodies[i].ToMesh("cubos"), bodyMat, null, false);
            }
            MakeGO("arestas", edges.ToMesh("arestas"), Mats.MakeUnlit(Color.white, Mats.Blend.Opaque, null, false, true), null, false);
            MakeGO("correntes", links.ToMesh("correntes"), M["chain"], null, false);
        }

        // =====================================================================
        public void Update(float dt, float t)
        {
            foreach (var mv in movers) PlaceMover(mv, t, false);
            Quaternion face = cam ? cam.rotation : Quaternion.identity;
            for (int i = 0; i < seeds.Count; i++)
            {
                var sd = seeds[i];
                float sc = 1;
                if (sd.taken) { if (sd.pop > 0) sd.pop = Mathf.Max(0, sd.pop - dt * 4); sc = sd.pop * 1.8f; }
                if (sc <= 0.001f) { if (sd.tr.gameObject.activeSelf) sd.tr.gameObject.SetActive(false); continue; }
                sd.tr.localScale = Vector3.one * sc;
                sd.tr.position = sd.pos + Vector3.up * Mathf.Sin(t * 2.4f + i * 1.7f) * 0.12f;
                sd.halo.rotation = face;
            }
            foreach (var cp in checkpoints)
            {
                float targetY = cp.active ? 3.4f : 1.2f;
                cp.raise += (targetY - cp.raise) * Mathf.Min(1, dt * 3);
                cp.flag.position = new Vector3(cp.flag.position.x, cp.pos.y + cp.raise, cp.flag.position.z);
                float amp = cp.active ? 14 : 6;
                cp.flag.rotation = cp.flagRot * Quaternion.Euler(0, Mathf.Sin(t * 3 + cp.idx) * amp, 0);
            }
            for (int i = 0; i < pads.Count; i++)
            {
                var pd = pads[i];
                pd.t = Mathf.Max(0, pd.t - dt * 3);
                if (pd.ring) pd.ring.localScale = Vector3.one * (1 + pd.t * 0.6f);
                pd.mesh.localScale = new Vector3(1, 1 - pd.t * 0.5f, 1);
                pads[i] = pd;
            }
            if (finishArch) for (int i = 0; i < 3; i++) finishArch.GetChild(i).localRotation = Quaternion.Euler(0, 0, Mathf.Sin(t * 1.5f + i) * 1.7f);

            foreach (var hz in hazards)
            {
                if (!hz.laser) { hz.pos = hz.fn(t); hz.go.transform.position = hz.pos; }
                else
                {
                    float u = Mathf.Repeat(t + hz.ph, hz.per) / hz.per;
                    hz.on = u < hz.duty;
                    bool vis = hz.on || (u > 0.88f && Mathf.Sin(t * 60) > 0); // pisca antes de ligar: aviso
                    if (hz.go.activeSelf != vis) hz.go.SetActive(vis);
                }
            }
            blinkMat.SetColor("_Color", Mathf.Sin(t * 4) > 0.2f ? HDR(1f, 0.1f, 0.05f) * 2f : HDR(0.25f, 0.05f, 0.03f));
            foreach (var f in fans) f.Rotate(0, 0, dt * 9 * Mathf.Rad2Deg, Space.Self);
            foreach (var bd in boards)
            {
                float u = Mathf.Repeat(t + bd.ph, bd.per) / bd.per;
                float ang = 0;
                if (u > 0.62f) { float k = (u - 0.62f) / 0.38f; ang = Mathf.PI * k * k * (3 - 2 * k); }
                else if (u > 0.5f) ang = Mathf.Sin(t * 50) * 0.03f; // tremida de aviso
                bd.t.rotation = Quaternion.AngleAxis(ang * Mathf.Rad2Deg, bd.axis);
                if (Mathf.Abs(Mathf.Sin(ang)) > 0.35f) bd.box.Disable();
                else { bd.box.min = bd.min; bd.box.max = bd.max; }
            }
            foreach (var cr in crumbles)
            {
                if (cr.t < 0) continue;
                cr.t += dt;
                if (cr.t < 0.55f) cr.go.transform.position = cr.home + new Vector3(UnityEngine.Random.Range(-0.04f, 0.04f), 0, UnityEngine.Random.Range(-0.04f, 0.04f));
                else
                {
                    if (cr.box.min.x != Box.Far.x) cr.box.Disable();
                    cr.v += 22 * dt; cr.go.transform.position += Vector3.down * cr.v * dt; cr.go.transform.Rotate(dt * 1.5f * Mathf.Rad2Deg, 0, 0);
                    if (cr.t >= 3 && cr.go.activeSelf) cr.go.SetActive(false);
                }
            }
            foreach (var bl in blinkers)
            {
                float u = Mathf.Repeat(t + bl.ph, bl.per) / bl.per;
                bool on = u < bl.duty;
                bool vis = on && !(u > bl.duty - 0.2f && Mathf.Sin(t * 38) < 0); // pisca antes de sumir: aviso
                if (bl.go.activeSelf != vis) bl.go.SetActive(vis);
                if (on) { bl.box.min = bl.min; bl.box.max = bl.max; } else bl.box.Disable();
            }
            foreach (var r in rings) { r.tr.Rotate(0, 0, dt * 1.2f * Mathf.Rad2Deg, Space.Self); r.cd = Mathf.Max(0, r.cd - dt); }
            if (hasLightning)
            {
                flashWait -= dt;
                if (flashWait <= 0) { flashWait = 3.2f + UnityEngine.Random.value * 2.8f; flash = 1; onFlash?.Invoke(); }
                flash = Mathf.Max(0, flash - dt * 1.4f);
            }
            var gc = ghostMat.GetColor("_Color"); gc.a = hasLightning ? 0.1f + 0.9f * Mathf.Min(1, flash * 1.6f) : 0.1f; ghostMat.SetColor("_Color", gc);
            foreach (var L in letters)
            {
                L.g.rotation = Quaternion.Euler(0, (t * 1.6f + L.idx) * Mathf.Rad2Deg, 0);
                L.g.position = L.pos + Vector3.up * Mathf.Sin(t * 2 + L.idx) * 0.15f;
                L.halo.rotation = face;
                bool vis = !lettersOff && !L.got;
                if (L.g.gameObject.activeSelf != vis) L.g.gameObject.SetActive(vis);
            }
        }

        // perigo nos pés do jogador: drone (cone de luz) ou laser ligado
        public Hazard HazardAt(Vector3 p)
        {
            foreach (var hz in hazards)
            {
                if (p.y < hz.y0 || p.y > hz.y1) continue;
                if (!hz.laser)
                {
                    float k = 1 - (p.y + 0.9f - hz.y0) / (hz.y1 - hz.y0);
                    float r = hz.r * Mathf.Max(0.25f, k) * 0.9f;
                    if ((p.x - hz.pos.x) * (p.x - hz.pos.x) + (p.z - hz.pos.z) * (p.z - hz.pos.z) < r * r) return hz;
                }
                else if (hz.on)
                {
                    float rx = p.x - hz.c.x, rz = p.z - hz.c.z;
                    float along = rx * hz.dx + rz * hz.dz, lat = rx * hz.dz - rz * hz.dx;
                    if (Mathf.Abs(along) < 0.4f && Mathf.Abs(lat) < hz.half) return hz;
                }
            }
            return null;
        }

        public Vector3 WindAt(Vector3 p, float t)
        {
            var v = Vector3.zero;
            foreach (var w in winds)
            {
                if (p.y < w.y0 || p.y > w.y1) continue;
                float rx = p.x - w.c.x, rz = p.z - w.c.z;
                float along = rx * w.dx + rz * w.dz, lat = rx * w.dz - rz * w.dx;
                if (Mathf.Abs(along) < w.half && Mathf.Abs(lat) < w.latHalf + 3) v += w.v * (0.75f + 0.25f * Mathf.Sin(t * 2.3f));
            }
            return v;
        }

        public bool StepOn(Box b) { if (b != null && b.crumble != null && b.crumble.t < 0) { b.crumble.t = 0; return true; } return false; }

        public void ResetDynamic()
        {
            foreach (var cr in crumbles)
            {
                cr.t = -1; cr.v = 0; cr.box.min = cr.min; cr.box.max = cr.max;
                cr.go.transform.position = cr.home; cr.go.transform.rotation = Quaternion.identity; cr.go.SetActive(true);
            }
        }

        public Ring RingAt(Vector3 p)
        {
            foreach (var r in rings)
            {
                if (r.cd > 0) continue;
                float dx = p.x - r.pos.x, dy = p.y + 0.9f - r.pos.y, dz = p.z - r.pos.z;
                float along = dx * r.dir.x + dz * r.dir.z;
                if (Mathf.Abs(along) < 0.7f && dx * dx + dy * dy + dz * dz - along * along < (r.r + 0.2f) * (r.r + 0.2f)) { r.cd = 1; return r; }
            }
            return null;
        }

        public void ResetLetters() { foreach (var L in letters) L.got = false; }
        public void TakeSeed(int i) { seeds[i].taken = true; seeds[i].pop = 1; seeds[i].halo.gameObject.SetActive(false); }
        public void ResetSeeds() { foreach (var sd in seeds) { sd.taken = false; sd.pop = 0; sd.tr.gameObject.SetActive(true); sd.halo.gameObject.SetActive(true); } }
        public void ActivateCP(Checkpoint cp)
        {
            cp.active = true;
            cp.flagMat.SetColor("_Color", Color.white);
            cp.ringMat.SetColor("_Color", new Color(0.25f, 1f, 0.45f, 0.9f) * 1.5f);
        }
        public void ResetCPs()
        {
            foreach (var cp in checkpoints) { cp.active = false; cp.flagMat.SetColor("_Color", new Color(0.47f, 0.47f, 0.47f)); cp.ringMat.SetColor("_Color", new Color(0.6f, 0.6f, 0.6f, 0.6f)); }
        }
        public void BouncePad(Box b) { for (int i = 0; i < pads.Count; i++) if (pads[i].box == b) { var p = pads[i]; p.t = 1; pads[i] = p; } }
        public void ResetHints() { foreach (var h in hints) h.done = false; }

        public void Dispose()
        {
            foreach (var mf in root.GetComponentsInChildren<MeshFilter>(true)) if (mf.sharedMesh && mf.sharedMesh != quad) UnityEngine.Object.Destroy(mf.sharedMesh);
            foreach (var mr in root.GetComponentsInChildren<MeshRenderer>(true)) foreach (var m in mr.sharedMaterials) if (m) UnityEngine.Object.Destroy(m);
            foreach (var m in M.Values) if (m) UnityEngine.Object.Destroy(m);
            UnityEngine.Object.Destroy(root);
            if (ownMurals != null) foreach (var t in ownMurals) UnityEngine.Object.Destroy(t);
        }
    }
}
