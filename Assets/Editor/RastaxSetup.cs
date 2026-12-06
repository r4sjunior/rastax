using System.Collections.Generic;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace Rastax.EditorTools
{
    // Menu RASTAX → Configurar projeto: cria a cena Main com o jogo, coloca no Build Settings
    // e inclui os shaders do glTFast no build (os rastas são carregados em tempo de execução).
    public static class RastaxSetup
    {
        const string ScenePath = "Assets/Scenes/Main.unity";

        [MenuItem("RASTAX/Configurar projeto")]
        public static void Run()
        {
            System.IO.Directory.CreateDirectory("Assets/Scenes");
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            new GameObject("RASTAX").AddComponent<Game>();
            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };

            // shaders sempre incluídos (glTFast + os do jogo)
            var gs = AssetDatabase.LoadAssetAtPath<GraphicsSettings>("ProjectSettings/GraphicsSettings.asset");
            var so = new SerializedObject(gs);
            var arr = so.FindProperty("m_AlwaysIncludedShaders");
            var have = new HashSet<Shader>();
            // o shader de texto é embutido: não vai na lista (causava falha ao gravar unity_builtin_extra)
            for (int i = arr.arraySize - 1; i >= 0; i--) { var s = arr.GetArrayElementAtIndex(i).objectReferenceValue as Shader; if (s && s.name == "GUI/Text Shader") arr.DeleteArrayElementAtIndex(i); }
            for (int i = 0; i < arr.arraySize; i++) { var s = arr.GetArrayElementAtIndex(i).objectReferenceValue as Shader; if (s) have.Add(s); }
            foreach (var name in new[] { "glTF/PbrMetallicRoughness", "glTF/PbrSpecularGlossiness", "glTF/Unlit", "Rastax/Lit", "Rastax/LitFade", "Rastax/Unlit", "Rastax/Sky" })
            {
                var sh = Shader.Find(name);
                if (sh == null) { Debug.LogWarning("RASTAX setup: shader não encontrado: " + name); continue; }
                if (have.Contains(sh)) continue;
                arr.InsertArrayElementAtIndex(arr.arraySize);
                arr.GetArrayElementAtIndex(arr.arraySize - 1).objectReferenceValue = sh;
                have.Add(sh);
            }
            so.ApplyModifiedProperties();

            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
            PlayerSettings.defaultScreenWidth = 1920; PlayerSettings.defaultScreenHeight = 1080;
            PlayerSettings.companyName = "CryptoRastas"; PlayerSettings.productName = "RASTAX";
            AssetDatabase.SaveAssets();
            Debug.Log("RASTAX setup: cena " + ScenePath + " pronta.");
        }

        // build para Windows: RASTAX → Gerar jogo (Windows)
        [MenuItem("RASTAX/Gerar jogo (Windows)")]
        public static void BuildWindows()
        {
            Run();
            var opts = new BuildPlayerOptions { scenes = new[] { ScenePath }, locationPathName = "Build/Windows/RASTAX.exe", target = BuildTarget.StandaloneWindows64 };
            var rep = BuildPipeline.BuildPlayer(opts);
            Debug.Log("RASTAX build: " + rep.summary.result + " · " + rep.summary.totalSize / (1024 * 1024) + " MB");
        }
    }
}
