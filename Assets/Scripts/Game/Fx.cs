using UnityEngine;

namespace Rastax
{
    // Partículas: explosões de brilho (sementes, letras, checkpoint) e poeira (pulo, aterrissagem), mais a chuva.
    public class Fx : MonoBehaviour
    {
        ParticleSystem glow, dust, rain;

        ParticleSystem Make(string name, Material mat, float gravity)
        {
            var go = new GameObject(name); go.transform.SetParent(transform, false);
            var ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.playOnAwake = false; main.loop = false; main.maxParticles = 2000;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.gravityModifier = gravity;
            var em = ps.emission; em.enabled = false;
            var sh = ps.shape; sh.enabled = false;
            var col = ps.colorOverLifetime; col.enabled = true;
            var g = new Gradient();
            g.SetKeys(new[] { new GradientColorKey(Color.white, 0), new GradientColorKey(Color.white, 1) }, new[] { new GradientAlphaKey(1, 0), new GradientAlphaKey(0, 1) });
            col.color = g;
            var sz = ps.sizeOverLifetime; sz.enabled = true; sz.size = new ParticleSystem.MinMaxCurve(1, AnimationCurve.Linear(0, 1, 1, 0.3f));
            var r = go.GetComponent<ParticleSystemRenderer>();
            r.sharedMaterial = mat;
            r.renderMode = ParticleSystemRenderMode.Billboard;
            ps.Play();
            return ps;
        }

        void Awake()
        {
            glow = Make("brilho", Mats.MakeUnlit(Color.white, Mats.Blend.Add, Mats.Glow, false, true), 0.35f);
            dust = Make("poeira", Mats.MakeUnlit(new Color(0.85f, 0.8f, 0.75f, 0.5f), Mats.Blend.Alpha, Mats.Glow, true, true), -0.05f);
        }

        public void Burst(Vector3 p, Color c, int n, float speed)
        {
            var ep = new ParticleSystem.EmitParams();
            for (int i = 0; i < n; i++)
            {
                ep.position = p;
                ep.velocity = Random.onUnitSphere * speed * Random.Range(0.4f, 1f) + Vector3.up * speed * 0.3f;
                ep.startColor = c; ep.startSize = Random.Range(0.15f, 0.35f); ep.startLifetime = Random.Range(0.5f, 1.1f);
                glow.Emit(ep, 1);
            }
        }

        public void Puff(Vector3 p, int n, float size, float speed)
        {
            var ep = new ParticleSystem.EmitParams();
            for (int i = 0; i < n; i++)
            {
                var d = Random.insideUnitCircle.normalized;
                ep.position = p + new Vector3(d.x, 0.1f, d.y) * 0.3f;
                ep.velocity = new Vector3(d.x, Random.Range(0.2f, 0.6f), d.y) * speed;
                ep.startColor = new Color(1, 1, 1, 0.6f); ep.startSize = size * Random.Range(0.6f, 1.2f); ep.startLifetime = Random.Range(0.35f, 0.7f);
                dust.Emit(ep, 1);
            }
        }

        // chuva que acompanha a câmera
        public void SetRain(bool on, Transform follow)
        {
            if (on && !rain)
            {
                var mat = Mats.MakeUnlit(new Color(0.7f, 0.8f, 0.9f, 0.35f), Mats.Blend.Alpha, Mats.Glow, true, true);
                var go = new GameObject("chuva");
                rain = go.AddComponent<ParticleSystem>();
                rain.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
                var main = rain.main; main.loop = true; main.startLifetime = 1.2f; main.startSpeed = 0; main.maxParticles = 3000;
                main.startSize = 0.06f; main.simulationSpace = ParticleSystemSimulationSpace.World;
                var em = rain.emission; em.rateOverTime = 1500;
                var sh = rain.shape; sh.shapeType = ParticleSystemShapeType.Box; sh.scale = new Vector3(40, 1, 40); sh.position = new Vector3(0, 14, 0);
                var vel = rain.velocityOverLifetime; vel.enabled = true; vel.space = ParticleSystemSimulationSpace.World;
                vel.x = new ParticleSystem.MinMaxCurve(-1.5f); vel.y = new ParticleSystem.MinMaxCurve(-22f); vel.z = new ParticleSystem.MinMaxCurve(0.5f);
                var r = go.GetComponent<ParticleSystemRenderer>(); r.sharedMaterial = mat; r.renderMode = ParticleSystemRenderMode.Stretch; r.velocityScale = 0.06f; r.lengthScale = 1;
                rain.Play();
            }
            if (rain) { rain.gameObject.SetActive(on); if (on && follow) rain.transform.position = follow.position; }
        }
        public void Follow(Transform t) { if (rain && rain.gameObject.activeSelf) rain.transform.position = t.position; }
    }
}
