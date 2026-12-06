// Translúcido iluminado: telhado molhado, vidro do elevador, plataformas que o relâmpago revela.
Shader "Rastax/LitFade"
{
    Properties
    {
        _Color ("Cor", Color) = (1,1,1,0.5)
        [HDR] _EmissionColor ("Emissão", Color) = (0,0,0,1)
        _Glossiness ("Suavidade", Range(0,1)) = 0.8
        _Metallic ("Metálico", Range(0,1)) = 0.3
    }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" }
        LOD 200
        ZWrite Off
        CGPROGRAM
        #pragma surface surf Standard alpha:fade
        #pragma target 3.0
        fixed4 _Color; half4 _EmissionColor; half _Glossiness, _Metallic;
        struct Input { float3 worldPos; };
        void surf (Input IN, inout SurfaceOutputStandard o)
        {
            o.Albedo = _Color.rgb;
            o.Metallic = _Metallic;
            o.Smoothness = _Glossiness;
            o.Emission = _EmissionColor.rgb * _Color.a;
            o.Alpha = _Color.a;
        }
        ENDCG
    }
}
