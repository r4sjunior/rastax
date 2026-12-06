// Céu em gradiente (zênite → meio → horizonte → baixo) com brilho e disco do sol, nuvens em faixas.
Shader "Rastax/Sky"
{
    Properties
    {
        _Zen ("Zênite", Color) = (0.13,0.15,0.38,1)
        _Mid ("Meio", Color) = (0.8,0.4,0.42,1)
        _Hor ("Horizonte", Color) = (1,0.68,0.4,1)
        _Low ("Baixo", Color) = (0.36,0.2,0.28,1)
        _Glow ("Brilho", Color) = (1,0.5,0.22,1)
        _CloudA ("Nuvem A", Color) = (0.48,0.28,0.4,1)
        _CloudB ("Nuvem B", Color) = (1,0.6,0.38,1)
        _SunDir ("Sol", Vector) = (0.8,0.2,0.55,0)
        _Disc ("Disco", Float) = 1
        _Flash ("Relâmpago", Float) = 0
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            half4 _Zen, _Mid, _Hor, _Low, _Glow, _CloudA, _CloudB; float4 _SunDir; half _Disc, _Flash;
            struct v2f { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; };
            v2f vert (float4 v : POSITION) { v2f o; o.pos = UnityObjectToClipPos(v); o.dir = v.xyz; return o; }
            float hash(float2 p) { return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
            float noise(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f);
                return lerp(lerp(hash(i), hash(i + float2(1,0)), f.x), lerp(hash(i + float2(0,1)), hash(i + float2(1,1)), f.x), f.y); }
            half4 frag (v2f i) : SV_Target
            {
                float3 d = normalize(i.dir);
                float y = d.y;
                half3 c;
                if (y > 0.25) c = lerp(_Mid.rgb, _Zen.rgb, saturate((y - 0.25) / 0.75));
                else if (y > 0.0) c = lerp(_Hor.rgb, _Mid.rgb, saturate(y / 0.25));
                else c = lerp(_Hor.rgb, _Low.rgb, saturate(-y / 0.15));
                float3 s = normalize(_SunDir.xyz);
                float mu = saturate(dot(d, s));
                c += _Glow.rgb * (pow(mu, 8) * 0.55 + pow(mu, 64) * 0.6) * _Disc;
                c += _Glow.rgb * smoothstep(0.9993, 0.9997, mu) * 2.5 * _Disc;
                // faixas de nuvem perto do horizonte
                if (y > 0.0)
                {
                    float2 uv = d.xz / (y + 0.12) * 1.6;
                    float n = noise(uv) * 0.6 + noise(uv * 2.3 + 7.1) * 0.3 + noise(uv * 5.1 + 3.3) * 0.1;
                    float band = smoothstep(0.02, 0.12, y) * (1 - smoothstep(0.25, 0.55, y));
                    float k = smoothstep(0.5, 0.75, n) * band;
                    half3 cc = lerp(_CloudA.rgb, _CloudB.rgb, saturate(pow(mu, 3) + 0.15));
                    c = lerp(c, cc, k * 0.8);
                }
                c += _Flash * half3(0.8, 0.85, 1.0);
                return half4(c, 1);
            }
            ENDCG
        }
    }
}
