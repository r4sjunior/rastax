// Material padrão do RASTAX: PBR com cor de vértice, textura, janelas acesas (emissão) e face dupla opcional.
Shader "Rastax/Lit"
{
    Properties
    {
        _Color ("Cor", Color) = (1,1,1,1)
        _MainTex ("Textura", 2D) = "white" {}
        _EmissionMap ("Emissão (mapa)", 2D) = "white" {}
        [HDR] _EmissionColor ("Emissão", Color) = (0,0,0,1)
        _Glossiness ("Suavidade", Range(0,1)) = 0.1
        _Metallic ("Metálico", Range(0,1)) = 0
        _VertexColor ("Usar cor de vértice", Float) = 1
        [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Cull", Float) = 2
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        LOD 200
        Cull [_Cull]
        CGPROGRAM
        #pragma surface surf Standard fullforwardshadows addshadow
        #pragma target 3.0
        sampler2D _MainTex, _EmissionMap;
        fixed4 _Color; half4 _EmissionColor;
        half _Glossiness, _Metallic, _VertexColor;
        struct Input { float2 uv_MainTex; float4 color : COLOR; };
        void surf (Input IN, inout SurfaceOutputStandard o)
        {
            fixed4 vc = lerp(fixed4(1,1,1,1), IN.color, _VertexColor);
            fixed4 c = tex2D(_MainTex, IN.uv_MainTex) * _Color * vc;
            o.Albedo = c.rgb;
            o.Metallic = _Metallic;
            o.Smoothness = _Glossiness;
            o.Emission = tex2D(_EmissionMap, IN.uv_MainTex).rgb * _EmissionColor.rgb;
            o.Alpha = c.a;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
