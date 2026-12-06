using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;

namespace Rastax
{
    // Rasta 3D carregado do .glb (StreamingAssets/Personagens) com glTFast. As animações vêm como clipes legacy
    // com os mesmos nomes da versão web (idle, run, sprint, jumpRise…) e são misturadas por peso.
    public class CharacterRig : MonoBehaviour
    {
        GLTFast.GltfImport gltf;
        Animation anim;
        Transform hips;
        Vector3 hipsRest;
        bool lockY;
        public float MantleDur { get; private set; } = 1.2f;
        readonly Dictionary<string, AnimationState> slot = new Dictionary<string, AnimationState>();
        readonly Dictionary<AnimationState, float> acc = new Dictionary<AnimationState, float>();
        float runPrev;
        readonly List<AnimationState> all = new List<AnimationState>();

        static readonly Dictionary<string, string[]> MAP = new Dictionary<string, string[]>
        {
            ["idle"] = new[] { "idle" }, ["run"] = new[] { "run" }, ["sprint"] = new[] { "sprint", "run" },
            ["rise"] = new[] { "jumpRise" }, ["hover"] = new[] { "jumpHover" }, ["fall"] = new[] { "jumpFall" },
            ["frise"] = new[] { "jumpFwdRise", "jumpRise" }, ["fhover"] = new[] { "jumpFwdHover", "jumpHover" }, ["ffall"] = new[] { "jumpFwdFall", "jumpFall" },
            ["land"] = new[] { "land" }, ["mantle"] = new[] { "mantle", "edgeRecover" }, ["climb"] = new[] { "climb", "mantle", "idle" },
            ["vibe"] = new[] { "vibe", "idle" }, ["victory"] = new[] { "victory", "cheer", "idle" }, ["slide"] = new[] { "slide", "land" },
        };
        static readonly HashSet<string> ONCE = new HashSet<string> { "rise", "frise", "land" };

        public static async Task<byte[]> ReadStreaming(string file)
        {
            string path = Path.Combine(Application.streamingAssetsPath, file);
            if (path.Contains("://") || path.Contains(":///"))
            {
                using var req = UnityWebRequest.Get(path);
                var op = req.SendWebRequest();
                while (!op.isDone) await Task.Yield();
                if (req.result != UnityWebRequest.Result.Success) { Debug.LogError("RASTAX: não achei " + path + " — " + req.error); return null; }
                return req.downloadHandler.data;
            }
            if (!File.Exists(path)) { Debug.LogError("RASTAX: não achei " + path); return null; }
            return await Task.Run(() => File.ReadAllBytes(path));
        }

        public static async Task<CharacterRig> Load(CharacterDef def)
        {
            var bytes = await ReadStreaming(def.file);
            if (bytes == null) return null;
            var go = new GameObject("Rasta " + def.nome);
            go.SetActive(false);
            var rig = go.AddComponent<CharacterRig>();
            rig.gltf = new GLTFast.GltfImport();
            var settings = new GLTFast.ImportSettings { AnimationMethod = GLTFast.AnimationMethod.Legacy };
            bool ok = await rig.gltf.Load(bytes, new System.Uri(Path.Combine(Application.streamingAssetsPath, def.file)), settings);
            if (!ok) { Debug.LogError("RASTAX: falha ao ler " + def.file); Destroy(go); return null; }
            var model = new GameObject("modelo");
            model.transform.SetParent(go.transform, false);
            ok = await rig.gltf.InstantiateMainSceneAsync(model.transform);
            if (!ok) { Debug.LogError("RASTAX: falha ao montar " + def.file); Destroy(go); return null; }
            rig.Setup(model.transform);
            go.SetActive(true);
            return rig;
        }

        void Setup(Transform model)
        {
            foreach (var smr in GetComponentsInChildren<SkinnedMeshRenderer>(true)) { smr.updateWhenOffscreen = true; smr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On; }

            // altura do modelo (pose de repouso) → escala para o rasta ter 1,8 m
            float minY = float.MaxValue, maxY = float.MinValue;
            var tmp = new Mesh();
            foreach (var smr in GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                smr.BakeMesh(tmp, true);
                var m = Matrix4x4.TRS(smr.transform.position, smr.transform.rotation, Vector3.one);
                foreach (var v in tmp.vertices) { float y = m.MultiplyPoint3x4(v).y; minY = Mathf.Min(minY, y); maxY = Mathf.Max(maxY, y); }
            }
            foreach (var mf in GetComponentsInChildren<MeshFilter>(true))
                foreach (var v in mf.sharedMesh.vertices) { float y = mf.transform.TransformPoint(v).y; minY = Mathf.Min(minY, y); maxY = Mathf.Max(maxY, y); }
            Destroy(tmp);
            float hgt = maxY > minY ? maxY - minY : 0.977f;
            model.localScale = Vector3.one * (Player.HEIGHT / hgt);
            // os pés no chão (y = 0)
            model.localPosition = new Vector3(0, -minY * (Player.HEIGHT / hgt), 0);

            foreach (var t in GetComponentsInChildren<Transform>(true)) if (t.name.EndsWith("Hips")) { hips = t; break; }
            anim = GetComponentInChildren<Animation>(true);
            if (!anim) { Debug.LogWarning("RASTAX: modelo sem animações"); return; }

            var byName = new Dictionary<string, AnimationState>();
            foreach (AnimationState st in anim) byName[st.name.ToLowerInvariant()] = st;
            foreach (var kv in MAP)
            {
                foreach (var n in kv.Value) if (byName.TryGetValue(n.ToLowerInvariant(), out var st)) { slot[kv.Key] = st; break; }
            }
            // o glTFast põe o 1º clipe como padrão e o Animation toca sozinho ao ativar (no rasta01 é o 'tripo_run',
            // que ficava misturado por cima de tudo: o rasta "andava" parado). Só os slots controlam os pesos.
            anim.playAutomatically = false;
            anim.clip = null;
            anim.Stop();
            foreach (AnimationState st in anim) { st.enabled = false; st.weight = 0; st.wrapMode = WrapMode.Loop; st.layer = 0; all.Add(st); }
            foreach (var kv in slot) if (ONCE.Contains(kv.Key)) kv.Value.wrapMode = WrapMode.ClampForever;
            if (slot.TryGetValue("mantle", out var ms)) MantleDur = ms.length;

            // quadril de repouso: o deslocamento horizontal das animações é tirado (a física move o corpo)
            if (slot.TryGetValue("idle", out var idle) && hips)
            {
                idle.enabled = true; idle.weight = 1; idle.time = 0; anim.Sample(); hipsRest = hips.localPosition; idle.enabled = false;
            }
            else if (hips) hipsRest = hips.localPosition;
        }

        // diagnóstico (teste): clipes tocando e o peso de cada um
        public string ActiveStates()
        {
            var sb = new System.Text.StringBuilder();
            foreach (var st in all) if (st.enabled && st.weight > 0.01f) sb.Append(st.name).Append('=').Append(st.weight.ToString("0.00")).Append(' ');
            return sb.Length > 0 ? sb.ToString().Trim() : "(nenhum)";
        }

        public void Restart(string target) { if (slot.TryGetValue(target, out var st)) st.time = 0; }

        // aplica os pesos dos slots; devolve true quando um pé toca o chão (som de passo)
        public bool Apply(float dt, Dictionary<string, float> w, float sum, float runScale, float climbTime, float mantleTime, bool groundedMoving, bool air)
        {
            if (!anim) return false;
            acc.Clear();
            foreach (var kv in slot)
            {
                float ww = sum > 0 && w.TryGetValue(kv.Key, out var x) ? x / sum : 0;
                acc.TryGetValue(kv.Value, out var cur);
                acc[kv.Value] = cur + ww;
            }
            // estados fora dos slots ficam sempre desligados
            foreach (var st in all) if (!acc.ContainsKey(st) && (st.enabled || st.weight != 0)) { st.enabled = false; st.weight = 0; }
            foreach (var kv in acc)
            {
                var st = kv.Key;
                bool on = kv.Value > 0.001f;
                if (st.enabled != on) st.enabled = on;
                st.weight = kv.Value;
            }
            // corrida e sprint andam em fase para os pés não brigarem na mistura
            bool stepped = false;
            if (slot.TryGetValue("run", out var run))
            {
                run.speed = runScale;
                if (!run.enabled) run.time += dt * runScale; // continua o ciclo mesmo sem peso
                float ph = Mathf.Repeat(run.time, run.length) / run.length;
                if (slot.TryGetValue("sprint", out var sp) && sp != run) { sp.speed = 0; sp.time = ph * sp.length; }
                float runW = (w.TryGetValue("run", out var a) ? a : 0) + (w.TryGetValue("sprint", out var b) ? b : 0);
                if (groundedMoving && runW / Mathf.Max(sum, 1e-4f) > 0.5f && ((runPrev < 0.5f && ph >= 0.5f) || ph < runPrev)) stepped = true;
                runPrev = ph;
            }
            if (climbTime >= 0 && slot.TryGetValue("climb", out var cl)) { cl.speed = 0; cl.time = Mathf.Repeat(climbTime, cl.length); }
            if (mantleTime >= 0 && slot.TryGetValue("mantle", out var mt)) { mt.speed = 0; mt.time = Mathf.Min(mantleTime, mt.length - 1e-3f); }
            else if (slot.TryGetValue("mantle", out var mt2)) mt2.speed = 1;
            lockY = air;
            return stepped;
        }

        void LateUpdate()
        {
            if (!hips) return;
            var p = hips.localPosition;
            hips.localPosition = new Vector3(hipsRest.x, lockY ? hipsRest.y : p.y, hipsRest.z);
        }

        void OnDestroy() { gltf?.Dispose(); }
    }
}
