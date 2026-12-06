namespace Rastax
{
    // mulberry32 — mesmo gerador da versão web: a mesma seed gera a mesma fase.
    public class Mulberry32
    {
        uint a;
        public Mulberry32(int seed) { a = unchecked((uint)seed); }

        public float Next()
        {
            unchecked
            {
                a += 0x6D2B79F5u;
                uint t = (a ^ (a >> 15)) * (1u | a);
                t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
                return (float)((t ^ (t >> 14)) / 4294967296.0);
            }
        }

        public float Range(float min, float max) => min + (max - min) * Next();
        public T Pick<T>(T[] arr) => arr[(int)(Next() * arr.Length) % arr.Length];
    }
}
