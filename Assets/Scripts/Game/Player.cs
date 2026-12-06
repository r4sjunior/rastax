using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    public struct PlayerInput
    {
        public float x, y;           // movimento (y = para a frente)
        public bool jump, jumpPressed, sprint, slidePressed;
    }

    public struct PEvent { public string type; public float v, air, nx, nz, h; public Box box; }

    // Física do rasta (AABB própria, igual à versão web) + animação.
    public class Player
    {
        public const float HEIGHT = 1.8f, RAD = 0.34f, G = 26, JUMP = 8.7f, RUN = 6.6f, SPRINT = 9.8f, BOUNCE = 16.2f, STEP = 0.45f, WALLKICK = 7.2f;
        public const float SLIDE_H = 0.95f, SLIDE_T = 0.75f, SLIDE_MIN = 2.6f;

        public readonly GameObject root;
        readonly Transform visual;
        public CharacterRig rig;

        public Vector3 pos, vel, ext;
        public float gScale = 1, sMul = 1, yaw;
        public bool climbing;
        public Box ground, lastGround;
        public float airTime, lastGroundY, hs, turn;
        float coyote, buffer, lastVy, bank, time, landT;
        bool jumped;
        public readonly List<PEvent> ev = new List<PEvent>();
        public (Box b, float nx, float nz, float t)? wall;
        Box lastWallB;
        public float h = HEIGHT;
        public bool sliding; float slideT; bool slideStuck;
        float slideBuf, slideCd;
        List<Box> boxes;
        public string emote;

        class Climb { public string kind; public Vector3 S, T; public float H, F, ix, iz, t, dur, natH, ts; public Box box; }
        Climb climb;
        const float CLIMB_DUR = 3.2f, CLIMB_NH = 1.6f, CLIMB_NF = 1.25f;

        public Player()
        {
            root = new GameObject("Rasta");
            visual = new GameObject("visual").transform;
            visual.SetParent(root.transform, false);
        }

        public void SetRig(CharacterRig r)
        {
            // o rasta anterior fica guardado (desligado) para trocar de volta sem recarregar
            if (rig != null && rig != r) { rig.transform.SetParent(null, false); rig.gameObject.SetActive(false); }
            rig = r;
            if (r != null)
            {
                r.gameObject.SetActive(true);
                r.transform.SetParent(visual, false);
                r.transform.localPosition = Vector3.zero;
                r.transform.localRotation = Quaternion.identity;
            }
        }

        public void Reset(Vector3 p, float y)
        {
            pos = p; vel = Vector3.zero; yaw = y;
            climbing = false; climb = null; ground = null; lastGround = null;
            lastGroundY = p.y; airTime = 0;
            wall = null; lastWallB = null;
            sliding = false; slideStuck = false; h = HEIGHT; slideBuf = 0; slideCd = 0;
            coyote = 0; buffer = 0; jumped = false; landT = 0; // pulo apertado antes de cair não dispara ao renascer
            root.transform.position = p;
        }

        // ---------- colisão AABB ----------
        bool Overlaps(Box b, float x, float y, float z, float hh)
            => x + RAD > b.min.x && x - RAD < b.max.x && z + RAD > b.min.z && z - RAD < b.max.z && y + hh > b.min.y + 1e-4f && y < b.max.y - 1e-4f;
        bool Free(float x, float y, float z, float hh = -1)
        {
            if (hh < 0) hh = h;
            foreach (var b in boxes) if (Overlaps(b, x, y, z, hh)) return false;
            return true;
        }
        struct Hit { public Box b; public float nx, nz; }
        void MoveAxis(int ax, float amt, List<Hit> hits, bool grounded)
        {
            if (ax == 0) pos.x += amt; else if (ax == 1) pos.y += amt; else pos.z += amt;
            foreach (var b in boxes)
            {
                if (!Overlaps(b, pos.x, pos.y, pos.z, h)) continue;
                if (ax == 1)
                {
                    if (amt < 0) { pos.y = b.max.y; vel.y = 0; ground = b; }
                    else { pos.y = b.min.y - h - 1e-3f; if (vel.y > 0) vel.y = 0; }
                    continue;
                }
                float step = b.max.y - pos.y;
                if (grounded && step > 0 && step <= STEP && Free(pos.x, b.max.y + 1e-3f, pos.z)) { pos.y = b.max.y; continue; }
                if (ax == 0)
                {
                    if (amt > 0) { pos.x = b.min.x - RAD - 1e-3f; hits.Add(new Hit { b = b, nx = -1 }); }
                    else { pos.x = b.max.x + RAD + 1e-3f; hits.Add(new Hit { b = b, nx = 1 }); }
                    vel.x = 0;
                }
                else
                {
                    if (amt > 0) { pos.z = b.min.z - RAD - 1e-3f; hits.Add(new Hit { b = b, nz = -1 }); }
                    else { pos.z = b.max.z + RAD + 1e-3f; hits.Add(new Hit { b = b, nz = 1 }); }
                    vel.z = 0;
                }
            }
        }
        Box Probe(float dist)
        {
            Box best = null;
            foreach (var b in boxes)
                if (pos.x + RAD > b.min.x && pos.x - RAD < b.max.x && pos.z + RAD > b.min.z && pos.z - RAD < b.max.z)
                {
                    float d = pos.y - b.max.y;
                    if (d >= -0.02f && d <= dist && (best == null || b.max.y > best.max.y)) best = b;
                }
            return best;
        }

        static float Clamp(float v, float a, float b) => Mathf.Max(a, Mathf.Min(b, v));
        public static float Smooth(float e0, float e1, float x) { float t = Clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
        public static float AngDiff(float a, float b) { float d = (b - a + Mathf.PI) % (Mathf.PI * 2); if (d < 0) d += Mathf.PI * 2; return d - Mathf.PI; }

        // ---------- atualização ----------
        public void Update(float dt, PlayerInput inp, float camYaw, List<Box> bx)
        {
            time += dt;
            boxes = bx;
            if (climbing) { UpdateClimb(dt); hs = 0; root.transform.position = pos; return; }

            if (lastGround != null && lastGround.mover != null) pos += lastGround.mover.delta;

            // direção da câmera: frente (sin, cos); direita no Unity (cos, -sin)
            float fx = Mathf.Sin(camYaw), fz = Mathf.Cos(camYaw);
            float rx = Mathf.Cos(camYaw), rz = -Mathf.Sin(camYaw);
            float mx = fx * inp.y + rx * inp.x, mz = fz * inp.y + rz * inp.x;
            float mag = Mathf.Sqrt(mx * mx + mz * mz);
            if (mag > 1) { mx /= mag; mz /= mag; mag = 1; }
            float top = (inp.sprint ? SPRINT : RUN) * sMul;
            bool wasGround = lastGround != null;

            // deslizar: só no chão e embalado
            if (slideCd > 0) slideCd -= dt;
            slideBuf = inp.slidePressed ? 0.15f : slideBuf - dt;
            float hs0 = HS();
            if (slideBuf > 0 && wasGround && !sliding && slideCd <= 0 && hs0 > 3.5f)
            {
                float sp = Mathf.Min(Mathf.Max(hs0, RUN * sMul) * 1.15f, SPRINT * sMul * 1.08f);
                vel.x *= sp / hs0; vel.z *= sp / hs0;
                sliding = true; slideT = 0; slideStuck = false; h = SLIDE_H; slideBuf = 0;
                ev.Add(new PEvent { type = "slide" });
            }

            if (sliding)
            {
                slideT += dt;
                float fr = wasGround && lastGround.slip ? 1.2f : 4.2f;
                float sp = Mathf.Max(HS() - fr * dt, 0);
                float dir = Mathf.Atan2(vel.x, vel.z);
                if (mag > 0.2f) dir += Clamp(AngDiff(dir, Mathf.Atan2(mx, mz)), -1.6f * dt, 1.6f * dt);
                if (slideStuck) sp = Mathf.Max(sp, SLIDE_MIN);
                vel.x = Mathf.Sin(dir) * sp; vel.z = Mathf.Cos(dir) * sp;
                if (inp.jumpPressed && !StandUp()) inp.jumpPressed = false;
            }
            else
            {
                float acc = wasGround ? (lastGround.slip ? 6 : 48) : 15;
                float dvx = mx * top - vel.x, dvz = mz * top - vel.z;
                float dl = Mathf.Sqrt(dvx * dvx + dvz * dvz), md = acc * dt;
                if (dl > md) { dvx *= md / dl; dvz *= md / dl; }
                vel.x += dvx; vel.z += dvz;
            }

            // pulo com coyote time e buffer
            coyote = wasGround ? 0.12f : coyote - dt;
            buffer = inp.jumpPressed ? 0.14f : buffer - dt;
            if (buffer > 0 && coyote > 0)
            {
                vel.y = JUMP; coyote = 0; buffer = 0; jumped = true;
                lastGround = null;
                ev.Add(new PEvent { type = "jump" });
            }
            // salto na parede
            if (wall.HasValue) { var w0 = wall.Value; w0.t -= dt; wall = w0; }
            if (buffer > 0 && !wasGround && wall.HasValue && wall.Value.t > 0 && wall.Value.b != lastWallB)
            {
                var w = wall.Value;
                vel.x = w.nx * WALLKICK; vel.z = w.nz * WALLKICK;
                vel.y = JUMP * 0.92f;
                yaw = Mathf.Atan2(w.nx, w.nz);
                lastWallB = w.b; wall = null; buffer = 0; jumped = true;
                ev.Add(new PEvent { type = "walljump", nx = w.nx, nz = w.nz });
            }
            float g = (vel.y < 0 ? G * 1.22f : G) * gScale;
            if (jumped && !inp.jump && vel.y > 0) g *= 2.1f; // pulo curto se soltar cedo
            vel.y = Mathf.Max(vel.y - g * dt, -40);

            var hits = new List<Hit>();
            float ex = ext.x, ez = ext.z;
            bool push = lastGround != null && lastGround.hasPush;
            if (push) { ex += lastGround.push.x; ez += lastGround.push.z; }
            Vector3 pushV = push ? lastGround.push : Vector3.zero;
            ground = null;
            int steps = Mathf.Max(1, Mathf.CeilToInt(dt / (1f / 120)));
            float hh = dt / steps;
            for (int i = 0; i < steps; i++)
            {
                MoveAxis(0, (vel.x + ex) * hh, hits, wasGround);
                MoveAxis(2, (vel.z + ez) * hh, hits, wasGround);
                MoveAxis(1, vel.y * hh, hits, wasGround);
            }
            if (push && ground == null && vel.y > 0) { vel.x += pushV.x * 0.8f; vel.z += pushV.z * 0.8f; }
            if (ground == null && vel.y <= 0)
            {
                var b = Probe(wasGround ? 0.12f : 0.03f);
                if (b != null) { pos.y = b.max.y; ground = b; vel.y = 0; }
            }

            if (ground != null)
            {
                if (!wasGround)
                {
                    ev.Add(new PEvent { type = "land", v = lastVy, air = airTime });
                    if (airTime > 0.45f) landT = 0.32f;
                }
                airTime = 0; jumped = false;
                wall = null; lastWallB = null;
                lastGroundY = pos.y;
                if (ground.type == BoxType.Bounce)
                {
                    vel.y = ground.power > 0 ? ground.power : BOUNCE;
                    ev.Add(new PEvent { type = "bounce", box = ground });
                    ground = null; jumped = false;
                }
            }
            else { airTime += dt; lastVy = vel.y; }

            if (sliding && (slideT >= SLIDE_T || HS() < SLIDE_MIN || ground == null) && !StandUp()) slideStuck = true;

            // parkour: degrau alto, subida de borda e escalada
            if (mag > 0.3f && !sliding)
            {
                foreach (var ht in hits)
                {
                    if (ht.b.type != BoxType.Solid) continue;
                    float facing = -(ht.nx * mx + ht.nz * mz) / mag;
                    if (facing < 0.55f) continue;
                    float hd = ht.b.max.y - pos.y;
                    bool grounded = ground != null || wasGround;
                    if (grounded)
                    {
                        if (hd > STEP && hd <= 1.15f)
                        {
                            vel.y = Mathf.Sqrt(2 * G * (hd + 0.35f));
                            vel.x = mx * top * 0.8f; vel.z = mz * top * 0.8f;
                            ground = null; jumped = false;
                            ev.Add(new PEvent { type = "vault" });
                            break;
                        }
                        if (hd > 1.15f && hd <= 2.75f && StartClimb(ht, "climb")) break;
                    }
                    else if (hd > 0 && hd <= 0.6f)
                    {
                        if (Free(pos.x - ht.nx * 0.12f, ht.b.max.y + 0.01f, pos.z - ht.nz * 0.12f))
                        {
                            pos.y = ht.b.max.y; pos.x -= ht.nx * 0.12f; pos.z -= ht.nz * 0.12f;
                            vel.y = 0; ground = ht.b;
                            vel.x = mx * top * 0.7f; vel.z = mz * top * 0.7f;
                            ev.Add(new PEvent { type = "land", v = -4, air = 0.3f });
                            break;
                        }
                    }
                    else if (hd > 0.6f && hd <= 2.45f && vel.y < 7)
                    {
                        if (StartClimb(ht, "mantle")) break;
                    }
                }
            }

            // parede encostada no ar (alta demais para escalar) vira apoio do salto na parede
            if (!climbing && ground == null)
                foreach (var ht in hits)
                {
                    if (ht.b.type != BoxType.Solid || ht.b.max.y - pos.y < 1.2f) continue;
                    wall = (ht.b, ht.nx, ht.nz, 0.22f);
                    break;
                }

            lastGround = ground;
            hs = HS();

            // orientação
            bool has = false; float tx = 0, tz = 0;
            if (hs > 0.6f) { tx = vel.x; tz = vel.z; has = true; } else if (mag > 0.2f) { tx = mx; tz = mz; has = true; }
            if (has)
            {
                float ty = Mathf.Atan2(tx, tz);
                float d = AngDiff(yaw, ty);
                float k = 1 - Mathf.Exp(-dt * 14);
                yaw += d * k;
                turn = d * k / Mathf.Max(dt, 1e-4f);
            }
            else turn = 0;

            root.transform.position = pos;
        }

        float HS() => Mathf.Sqrt(vel.x * vel.x + vel.z * vel.z);

        bool StandUp()
        {
            if (!sliding) return true;
            if (!Free(pos.x, pos.y, pos.z, HEIGHT)) return false;
            sliding = false; slideStuck = false; h = HEIGHT; slideCd = 0.35f;
            ev.Add(new PEvent { type = "slideEnd" });
            return true;
        }

        bool StartClimb(Hit ht, string kind)
        {
            var b = ht.b; float topY = b.max.y;
            float nx = ht.nx, nz = ht.nz, ix = -nx, iz = -nz;
            Vector3 S = pos, T = Vector3.zero;
            float natF = kind == "climb" ? CLIMB_NF : RAD + 0.55f;
            if (nx != 0)
            {
                float face = nx > 0 ? b.max.x : b.min.x;
                S.x = face + nx * (RAD + 0.02f);
                S.z = Clamp(S.z, b.min.z + 0.2f, b.max.z - 0.2f);
                float depth = b.max.x - b.min.x;
                T = new Vector3(face + ix * Clamp(natF - RAD, RAD + 0.1f, depth - RAD - 0.1f), topY, S.z);
            }
            else
            {
                float face = nz > 0 ? b.max.z : b.min.z;
                S.z = face + nz * (RAD + 0.02f);
                S.x = Clamp(S.x, b.min.x + 0.2f, b.max.x - 0.2f);
                float depth = b.max.z - b.min.z;
                T = new Vector3(S.x, topY, face + iz * Clamp(natF - RAD, RAD + 0.1f, depth - RAD - 0.1f));
            }
            if (!Free(T.x, T.y + 0.01f, T.z)) return false;
            float Hc = topY - S.y;
            float F = Mathf.Sqrt((T.x - S.x) * (T.x - S.x) + (T.z - S.z) * (T.z - S.z));
            float dur = kind == "climb" ? CLIMB_DUR : (rig != null ? rig.MantleDur : 1.2f);
            float ts = kind == "climb"
                ? 2.15f * Clamp(Mathf.Sqrt(CLIMB_NH / Mathf.Max(Hc, 0.3f)), 0.9f, 1.35f)
                : 1.55f * Clamp(Mathf.Sqrt(1.2f / Mathf.Max(Hc, 0.3f)), 0.85f, 1.4f);
            climb = new Climb { kind = kind, S = S, T = T, H = Hc, F = F, ix = ix, iz = iz, t = 0, dur = dur, box = b, natH = CLIMB_NH, ts = ts };
            climbing = true;
            vel = Vector3.zero;
            yaw = Mathf.Atan2(ix, iz);
            ev.Add(new PEvent { type = "climb", h = Hc });
            return true;
        }

        void UpdateClimb(float dt)
        {
            var c = climb;
            c.t += dt * c.ts;
            if (c.kind == "mantle")
            {
                float u = Mathf.Min(c.t / c.dur, 1);
                float up = 1 - Mathf.Pow(1 - Smooth(0, 0.55f, u), 2);
                float fw = Smooth(0.3f, 1, u);
                pos = new Vector3(c.S.x + c.ix * c.F * fw, c.S.y + c.H * up, c.S.z + c.iz * c.F * fw);
                if (u >= 1) EndClimb(c);
                return;
            }
            // curva sintética: sobe ~1,6 m e avança ~1,25 m (e o que faltar de altura entra no começo)
            float tt = Mathf.Min(c.t, CLIMB_DUR);
            float uu = tt / CLIMB_DUR;
            float dy = CLIMB_NH * (1 - Mathf.Pow(1 - Smooth(0, 0.75f, uu), 2));
            float dz = CLIMB_NF * Smooth(0.55f, 1, uu);
            float kF = c.F / CLIMB_NF;
            float upw = c.H >= c.natH ? dy + (c.H - c.natH) * Smooth(0, 0.4f, uu) : dy * (c.H / CLIMB_NH);
            pos = new Vector3(c.S.x + c.ix * dz * kF, c.S.y + upw, c.S.z + c.iz * dz * kF);
            if (c.t >= CLIMB_DUR) EndClimb(c);
        }

        void EndClimb(Climb c)
        {
            pos = c.T;
            climbing = false;
            ground = lastGround = c.box;
            lastGroundY = c.T.y;
            vel = new Vector3(c.ix * 2.5f, 0, c.iz * 2.5f);
            climb = null;
            airTime = 0;
            ev.Add(new PEvent { type = "climbEnd" });
        }

        // ---------- animação: escolhe o clipe-alvo e mistura com pesos suaves ----------
        readonly Dictionary<string, float> w = new Dictionary<string, float>();
        readonly Dictionary<string, float> tw = new Dictionary<string, float>();
        string prevTarget = "idle";
        static readonly string[] SLOTS = { "idle", "run", "sprint", "rise", "hover", "fall", "frise", "fhover", "ffall", "land", "mantle", "climb", "vibe", "victory", "slide" };

        public void Animate(float dt)
        {
            if (w.Count == 0) { foreach (var k in SLOTS) w[k] = 0; w["idle"] = 1; }
            foreach (var k in SLOTS) tw[k] = 0;
            string target;
            if (climbing)
            {
                target = climb.kind;
                if (target == "climb" && climb.t / CLIMB_DUR > 0.62f) target = "mantle";
                tw[target] = 1;
            }
            else if (sliding) { target = "slide"; tw["slide"] = 1; }
            else if (ground == null && airTime > 0.08f)
            {
                string fwd = hs > 2.5f ? "f" : "";
                target = vel.y > 2.5f ? fwd + "rise" : vel.y < -3 ? fwd + "fall" : fwd + "hover";
                tw[target] = 1;
            }
            else if (landT > 0 && hs < 2) { target = "land"; tw["land"] = 1; }
            else
            {
                float k1 = Smooth(0.3f, 1.8f, hs);
                float k2 = Smooth(RUN + 0.2f, SPRINT - 0.4f, hs);
                float still = 1 - k1;
                if (emote != null && still > 0.5f) { target = emote; tw[emote] = still; }
                else { target = "idle"; tw["idle"] = still; }
                tw["run"] = k1 * (1 - k2); tw["sprint"] = k1 * k2;
            }
            bool restart = target != prevTarget && (target == "rise" || target == "frise" || target == "land");
            prevTarget = target;
            if (landT > 0) landT -= dt;

            float rate = climbing || target == "slide" ? 18 : target == "land" ? 14 : 10;
            float sum = 0;
            foreach (var k in SLOTS) { w[k] += (tw[k] - w[k]) * Mathf.Min(1, dt * rate); sum += w[k]; }

            if (rig != null)
            {
                if (restart) rig.Restart(target);
                float runScale = Clamp(hs / RUN, 0.75f, 1.35f);
                float climbTime = -1, mantleTime = -1;
                if (climbing)
                {
                    if (climb.kind == "climb")
                    {
                        climbTime = climb.t / climb.ts * 1.2f;
                        mantleTime = Smooth(0.62f, 1, climb.t / CLIMB_DUR) * (rig.MantleDur - 1e-3f);
                    }
                    else mantleTime = Mathf.Min(climb.t, climb.dur - 1e-3f);
                }
                bool stepped = rig.Apply(dt, w, sum, runScale, climbTime, mantleTime, ground != null && hs > 1.5f, airTime > 0.08f && !climbing);
                if (stepped) ev.Add(new PEvent { type = "step" });
            }

            // inclinação nas curvas
            float tb = Clamp(-turn * 0.035f, -0.22f, 0.22f) * Smooth(1, RUN, hs) * (ground != null ? 1 : 0.4f);
            bank += (tb - bank) * Mathf.Min(1, dt * 8);
            visual.localRotation = Quaternion.Euler(0, yaw * Mathf.Rad2Deg, -bank * Mathf.Rad2Deg);
        }
    }
}
