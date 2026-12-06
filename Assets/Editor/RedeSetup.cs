using Rastax.Networking;
using Unity.Netcode;
using Unity.Netcode.Components;
using Unity.Netcode.Transports.UTP;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace Rastax.EditorTools
{
    // Menu RASTAX ▸ Rede ▸ Criar cena de teste: monta a cena com NetworkManager + UnityTransport + RelayManager
    // e o prefab do jogador de rede (NetworkObject + NetworkTransform em modo Owner + PlayerNetworkController).
    public static class RedeSetup
    {
        const string PrefabPath = "Assets/Prefabs/Rede/JogadorRede.prefab";
        const string ScenePath = "Assets/Scenes/RedeTeste.unity";

        [MenuItem("RASTAX/Rede/Criar cena de teste")]
        public static void CriarCena()
        {
            var prefab = CriarPrefab();

            var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
            var chao = GameObject.CreatePrimitive(PrimitiveType.Plane);
            chao.name = "Chão"; chao.transform.localScale = new Vector3(4, 1, 4);
            var cam = Camera.main;
            if (cam) { cam.transform.position = new Vector3(0, 14, -14); cam.transform.rotation = Quaternion.Euler(45, 0, 0); }

            var rede = new GameObject("NetworkManager");
            var transport = rede.AddComponent<UnityTransport>();
            var nm = rede.AddComponent<NetworkManager>();
            nm.NetworkConfig ??= new NetworkConfig();
            nm.NetworkConfig.NetworkTransport = transport;
            nm.NetworkConfig.PlayerPrefab = prefab;
            rede.AddComponent<RelayManager>();
            rede.AddComponent<RedeTesteUI>();

            System.IO.Directory.CreateDirectory("Assets/Scenes");
            EditorSceneManager.SaveScene(scene, ScenePath);
            Debug.Log($"[Rede] Cena criada em {ScenePath} (prefab {PrefabPath}). Abra a cena e aperte Play.");
        }

        static GameObject CriarPrefab()
        {
            System.IO.Directory.CreateDirectory("Assets/Prefabs/Rede");
            var go = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            go.name = "JogadorRede";
            Object.DestroyImmediate(go.GetComponent<Collider>());
            var nariz = GameObject.CreatePrimitive(PrimitiveType.Cube); // mostra para onde o boneco olha
            nariz.name = "Frente"; Object.DestroyImmediate(nariz.GetComponent<Collider>());
            nariz.transform.SetParent(go.transform, false);
            nariz.transform.localPosition = new Vector3(0, 0.5f, 0.5f); nariz.transform.localScale = Vector3.one * 0.3f;
            go.AddComponent<NetworkObject>();
            var nt = go.AddComponent<NetworkTransform>();
            nt.AuthorityMode = NetworkTransform.AuthorityModes.Owner; // o dono manda a posição
            go.AddComponent<PlayerNetworkController>();
            var prefab = PrefabUtility.SaveAsPrefabAsset(go, PrefabPath);
            Object.DestroyImmediate(go);
            return prefab;
        }
    }
}
