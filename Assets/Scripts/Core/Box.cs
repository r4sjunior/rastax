using UnityEngine;

namespace Rastax
{
    public enum BoxType { Solid, Bounce }

    // Colisor AABB (a física do rasta é própria, igual à versão web — não usa o PhysX do Unity).
    public class Box
    {
        public Vector3 min, max;
        public BoxType type = BoxType.Solid;
        public bool slip;          // telhado molhado / calha: quase sem atrito
        public bool hasPush;       // calha: empurra para a frente
        public Vector3 push;
        public float power;        // trampolim com força própria (toldo)
        public Mover mover;        // plataforma móvel que carrega o rasta
        public Crumble crumble;    // telha que desaba

        public Box(Vector3 min, Vector3 max, BoxType type = BoxType.Solid)
        {
            this.min = min; this.max = max; this.type = type;
        }

        public static readonly Vector3 Far = new Vector3(-1e5f, -1e5f, -1e5f);
        public void Disable() { min = Far; max = Far; }

        // raio contra a caixa (para a câmera não atravessar prédios)
        public bool Raycast(Vector3 o, Vector3 d, float maxDist, out float dist)
        {
            dist = 0;
            float tmin = 0f, tmax = maxDist;
            for (int i = 0; i < 3; i++)
            {
                float oi = o[i], di = d[i], mn = min[i], mx = max[i];
                if (Mathf.Abs(di) < 1e-6f) { if (oi < mn || oi > mx) return false; continue; }
                float inv = 1f / di;
                float t1 = (mn - oi) * inv, t2 = (mx - oi) * inv;
                if (t1 > t2) { float tt = t1; t1 = t2; t2 = tt; }
                if (t1 > tmin) tmin = t1;
                if (t2 < tmax) tmax = t2;
                if (tmin > tmax) return false;
            }
            dist = tmin;
            return true;
        }
    }

    public class Mover
    {
        public GameObject go;
        public Box box;
        public float w, h, d;
        public System.Func<float, Vector3> fn;  // centro do topo em função do tempo
        public Vector3 delta, pos;
        public bool swing; public Vector3 swingAxis; public float swingA, swingPer, swingPh;
    }

    public class Crumble
    {
        public Box box; public GameObject go;
        public float t = -1, v;
        public Vector3 min, max, home;
    }
}
