using UnityEngine;

namespace Rastax.Networking
{
    /// <summary>
    /// Interface mínima da cena de teste de rede: criar sala (host) ou entrar com o código.
    /// </summary>
    public class RedeTesteUI : MonoBehaviour
    {
        [SerializeField] int maxConnections = 3;
        string code = "", status = "Escolha: criar sala ou entrar com um código";

        void Start()
        {
            if (RelayManager.Instance != null) RelayManager.Instance.OnStatus += s => status = s;
        }

        void OnGUI()
        {
            var rm = RelayManager.Instance;
            float s = Screen.height / 720f;
            GUI.matrix = Matrix4x4.Scale(new Vector3(s, s, 1));
            GUILayout.BeginArea(new Rect(16, 16, 360, 260), GUI.skin.box);
            GUILayout.Label("<b>RASTAX · teste de rede (Relay)</b>", new GUIStyle(GUI.skin.label) { richText = true, fontSize = 16 });
            GUILayout.Label(status);
            var nm = Unity.Netcode.NetworkManager.Singleton;
            bool online = nm != null && (nm.IsServer || nm.IsClient);
            GUI.enabled = rm != null && !rm.Busy;
            if (!online)
            {
                if (GUILayout.Button("Criar sala (host)", GUILayout.Height(34))) _ = rm.CreateRelayAsync(maxConnections);
                GUILayout.Space(6);
                GUILayout.BeginHorizontal();
                code = GUILayout.TextField(code, 6, GUILayout.Height(30), GUILayout.Width(150)).ToUpperInvariant();
                if (GUILayout.Button("Entrar", GUILayout.Height(30))) _ = rm.JoinRelayAsync(code);
                GUILayout.EndHorizontal();
            }
            else
            {
                if (!string.IsNullOrEmpty(rm.JoinCode))
                {
                    GUILayout.Label($"Código da sala: <b>{rm.JoinCode}</b>", new GUIStyle(GUI.skin.label) { richText = true, fontSize = 20 });
                    if (GUILayout.Button("Copiar código")) GUIUtility.systemCopyBuffer = rm.JoinCode;
                }
                GUILayout.Label($"Jogadores conectados: {(nm.IsServer ? nm.ConnectedClientsIds.Count : 0)}{(nm.IsServer ? "" : " (só o host vê)")}");
                if (GUILayout.Button("Sair", GUILayout.Height(30))) rm.Leave();
            }
            GUI.enabled = true;
            GUILayout.Label("WASD / setas movem o seu boneco.");
            GUILayout.EndArea();
        }
    }
}
