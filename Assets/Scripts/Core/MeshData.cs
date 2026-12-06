using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Rastax
{
    // Acumula geometria (caixas, cilindros, planos…) para virar UMA malha por material — como o
    // mergeGeometries da versão web: a fase inteira sai em poucas draw calls.
    public class MeshData
    {
        public readonly List<Vector3> v = new List<Vector3>();
        public readonly List<Vector3> n = new List<Vector3>();
        public readonly List<Vector2> uv = new List<Vector2>();
        public readonly List<Color> c = new List<Color>();
        public readonly List<int> t = new List<int>();
        public int Count => v.Count;

        int Vert(Vector3 p, Vector3 nn, Vector2 u, Color col) { v.Add(p); n.Add(nn); uv.Add(u); c.Add(col); return v.Count - 1; }

        // triângulo com a face da frente virada para "want" (o Unity usa ordem horária)
        void Tri(int a, int b, int d, Vector3 want)
        {
            Vector3 cr = Vector3.Cross(v[b] - v[a], v[d] - v[a]);
            if (Vector3.Dot(cr, want) >= 0) { t.Add(a); t.Add(b); t.Add(d); }
            else { t.Add(a); t.Add(d); t.Add(b); }
        }

        public void Quad(Vector3 a, Vector3 b, Vector3 cc, Vector3 d, Vector3 normal, Vector2 ua, Vector2 ub, Vector2 uc, Vector2 ud, Color col)
        {
            int i0 = Vert(a, normal, ua, col), i1 = Vert(b, normal, ub, col), i2 = Vert(cc, normal, uc, col), i3 = Vert(d, normal, ud, col);
            Tri(i0, i1, i2, normal); Tri(i0, i2, i3, normal);
        }

        // caixa centrada em "center" (rotação opcional). cell > 0: UV em metros/cell (janelas do mesmo tamanho
        // em qualquer prédio); cell = 0: cada face 0..1. noTopBottom: fachada sem tampa (o telhado é outro material)
        public void Box(Vector3 center, Vector3 size, Color col, float cell = 0, bool noTopBottom = false, Quaternion? rot = null)
        {
            Quaternion r = rot ?? Quaternion.identity;
            Vector3 h = size * 0.5f;
            Vector3 P(float x, float y, float z) => center + r * new Vector3(x, y, z);
            float U(float len) => cell > 0 ? len / cell : 1f;
            // ±X: (d, h)
            for (int s = -1; s <= 1; s += 2)
            {
                Vector3 nn = r * new Vector3(s, 0, 0);
                Quad(P(s * h.x, -h.y, -h.z), P(s * h.x, -h.y, h.z), P(s * h.x, h.y, h.z), P(s * h.x, h.y, -h.z), nn,
                    new Vector2(0, 0), new Vector2(U(size.z), 0), new Vector2(U(size.z), U(size.y)), new Vector2(0, U(size.y)), col);
            }
            // ±Z: (w, h)
            for (int s = -1; s <= 1; s += 2)
            {
                Vector3 nn = r * new Vector3(0, 0, s);
                Quad(P(-h.x, -h.y, s * h.z), P(h.x, -h.y, s * h.z), P(h.x, h.y, s * h.z), P(-h.x, h.y, s * h.z), nn,
                    new Vector2(0, 0), new Vector2(U(size.x), 0), new Vector2(U(size.x), U(size.y)), new Vector2(0, U(size.y)), col);
            }
            if (noTopBottom) return;
            for (int s = -1; s <= 1; s += 2)
            {
                Vector3 nn = r * new Vector3(0, s, 0);
                Quad(P(-h.x, s * h.y, -h.z), P(h.x, s * h.y, -h.z), P(h.x, s * h.y, h.z), P(-h.x, s * h.y, h.z), nn,
                    new Vector2(0, 0), new Vector2(U(size.x), 0), new Vector2(U(size.x), U(size.z)), new Vector2(0, U(size.z)), col);
            }
        }

        // plano horizontal virado para cima
        public void PlaneUp(Vector3 center, float w, float d, Color col, float uvW = 1, float uvD = 1)
        {
            float x = w / 2, z = d / 2;
            Quad(center + new Vector3(-x, 0, -z), center + new Vector3(x, 0, -z), center + new Vector3(x, 0, z), center + new Vector3(-x, 0, z), Vector3.up,
                new Vector2(0, 0), new Vector2(uvW, 0), new Vector2(uvW, uvD), new Vector2(0, uvD), col);
        }

        // plano vertical: a face olha na direção yaw (0 = +Z), dupla face
        public void PlaneV(Vector3 center, float w, float h, float yaw, Color col, bool twoSided = true)
        {
            Quaternion r = Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0);
            Vector3 right = r * Vector3.right * (w / 2), up = Vector3.up * (h / 2), fwd = r * Vector3.forward;
            Quad(center - right - up, center + right - up, center + right + up, center - right + up, fwd,
                new Vector2(1, 0), new Vector2(0, 0), new Vector2(0, 1), new Vector2(1, 1), col);
            if (twoSided)
                Quad(center - right - up, center + right - up, center + right + up, center - right + up, -fwd,
                    new Vector2(1, 0), new Vector2(0, 0), new Vector2(0, 1), new Vector2(1, 1), col);
        }

        // cilindro/cone (rTop = 0 vira cone) em pé, centrado em "center"
        public void Cylinder(Vector3 center, float rTop, float rBot, float height, int seg, Color col, bool caps = true, Quaternion? rot = null, bool open = false)
        {
            Quaternion r = rot ?? Quaternion.identity;
            float hh = height / 2;
            float slope = (rBot - rTop) / Mathf.Max(height, 1e-4f);
            for (int i = 0; i < seg; i++)
            {
                float a0 = i * Mathf.PI * 2 / seg, a1 = (i + 1) * Mathf.PI * 2 / seg;
                Vector3 d0 = new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)), d1 = new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1));
                Vector3 n0 = r * new Vector3(d0.x, slope, d0.z).normalized, n1 = r * new Vector3(d1.x, slope, d1.z).normalized;
                Vector3 b0 = center + r * (d0 * rBot - Vector3.up * hh), b1 = center + r * (d1 * rBot - Vector3.up * hh);
                Vector3 t0 = center + r * (d0 * rTop + Vector3.up * hh), t1 = center + r * (d1 * rTop + Vector3.up * hh);
                float u0 = (float)i / seg, u1 = (float)(i + 1) / seg;
                int i0 = Vert(b0, n0, new Vector2(u0, 0), col), i1 = Vert(b1, n1, new Vector2(u1, 0), col);
                int i2 = Vert(t1, n1, new Vector2(u1, 1), col), i3 = Vert(t0, n0, new Vector2(u0, 1), col);
                Vector3 want = (n0 + n1) * 0.5f;
                if (rTop > 1e-4f) { Tri(i0, i1, i2, want); Tri(i0, i2, i3, want); }
                else Tri(i0, i1, i2, want);
                if (caps && !open)
                {
                    Vector3 up = r * Vector3.up;
                    if (rTop > 1e-4f) { int c0 = Vert(center + up * hh, up, new Vector2(0.5f, 0.5f), col); int c1 = Vert(t0, up, Vector2.zero, col); int c2 = Vert(t1, up, Vector2.zero, col); Tri(c0, c1, c2, up); }
                    if (rBot > 1e-4f) { int c0 = Vert(center - up * hh, -up, new Vector2(0.5f, 0.5f), col); int c1 = Vert(b0, -up, Vector2.zero, col); int c2 = Vert(b1, -up, Vector2.zero, col); Tri(c0, c1, c2, -up); }
                }
            }
        }

        public void Sphere(Vector3 center, float rad, int seg, int rings, Color col)
        {
            int start = v.Count;
            for (int y = 0; y <= rings; y++)
            {
                float th = y * Mathf.PI / rings;
                for (int x = 0; x <= seg; x++)
                {
                    float ph = x * Mathf.PI * 2 / seg;
                    Vector3 nn = new Vector3(Mathf.Sin(th) * Mathf.Cos(ph), Mathf.Cos(th), Mathf.Sin(th) * Mathf.Sin(ph));
                    Vert(center + nn * rad, nn, new Vector2((float)x / seg, (float)y / rings), col);
                }
            }
            for (int y = 0; y < rings; y++)
                for (int x = 0; x < seg; x++)
                {
                    int a = start + y * (seg + 1) + x, b = a + seg + 1;
                    Vector3 want = n[a] + n[b + 1];
                    Tri(a, b, b + 1, want); Tri(a, b + 1, a + 1, want);
                }
        }

        // toro no plano XY (como o TorusGeometry do three), arco opcional; rot/pos aplicados depois
        public void Torus(Vector3 center, float R, float r, int radial, int tubular, float arc, Color col, Quaternion? rot = null)
        {
            Quaternion q = rot ?? Quaternion.identity;
            int start = v.Count;
            for (int j = 0; j <= radial; j++)
                for (int i = 0; i <= tubular; i++)
                {
                    float u = (float)i / tubular * arc, vv = (float)j / radial * Mathf.PI * 2;
                    Vector3 ctr = new Vector3(R * Mathf.Cos(u), R * Mathf.Sin(u), 0);
                    Vector3 p = new Vector3((R + r * Mathf.Cos(vv)) * Mathf.Cos(u), (R + r * Mathf.Cos(vv)) * Mathf.Sin(u), r * Mathf.Sin(vv));
                    Vector3 nn = (p - ctr).normalized;
                    Vert(center + q * p, q * nn, new Vector2((float)i / tubular, (float)j / radial), col);
                }
            for (int j = 1; j <= radial; j++)
                for (int i = 1; i <= tubular; i++)
                {
                    int a = start + (tubular + 1) * j + i - 1, b = start + (tubular + 1) * (j - 1) + i - 1;
                    int cc = start + (tubular + 1) * (j - 1) + i, d = start + (tubular + 1) * j + i;
                    Vector3 want = n[a] + n[cc];
                    Tri(a, b, d, want); Tri(b, cc, d, want);
                }
        }

        // anel achatado no chão (checkpoint)
        public void RingUp(Vector3 center, float r0, float r1, int seg, Color col)
        {
            for (int i = 0; i < seg; i++)
            {
                float a0 = i * Mathf.PI * 2 / seg, a1 = (i + 1) * Mathf.PI * 2 / seg;
                Vector3 d0 = new Vector3(Mathf.Cos(a0), 0, Mathf.Sin(a0)), d1 = new Vector3(Mathf.Cos(a1), 0, Mathf.Sin(a1));
                Quad(center + d0 * r0, center + d1 * r0, center + d1 * r1, center + d0 * r1, Vector3.up, Vector2.zero, Vector2.right, Vector2.one, Vector2.up, col);
            }
        }

        public Mesh ToMesh(string name = "mesh")
        {
            var m = new Mesh { name = name };
            if (v.Count > 65000) m.indexFormat = IndexFormat.UInt32;
            m.SetVertices(v); m.SetNormals(n); m.SetUVs(0, uv); m.SetColors(c); m.SetTriangles(t, 0);
            m.RecalculateBounds();
            return m;
        }
    }
}
