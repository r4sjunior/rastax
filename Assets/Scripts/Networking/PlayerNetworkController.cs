using Unity.Netcode;
using Unity.Netcode.Components;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Rastax.Networking
{
    /// <summary>
    /// Jogador de rede mínimo, para validar a sincronização: só o dono (IsOwner) lê o teclado e move o objeto.
    /// A posição chega aos outros pelo NetworkTransform em modo Owner (autoridade do dono).
    /// </summary>
    [RequireComponent(typeof(NetworkObject))]
    [RequireComponent(typeof(NetworkTransform))]
    public class PlayerNetworkController : NetworkBehaviour
    {
        [SerializeField] float speed = 6f;
        [SerializeField] float turnSpeed = 720f;

        // cor do jogador: escolhida pelo servidor e vista por todos
        readonly NetworkVariable<Color> cor = new NetworkVariable<Color>(Color.white);

        static readonly Color[] Paleta = { new Color(0.12f, 0.6f, 0.31f), new Color(1f, 0.78f, 0.1f), new Color(0.88f, 0.15f, 0.17f), new Color(0.3f, 0.75f, 0.95f) };

        public override void OnNetworkSpawn()
        {
            if (IsServer) cor.Value = Paleta[(int)(OwnerClientId % (ulong)Paleta.Length)];
            cor.OnValueChanged += (_, c) => Pinta(c);
            Pinta(cor.Value);

            if (IsOwner)
            {
                // nasce espalhado para os jogadores não ficarem um dentro do outro
                transform.position = new Vector3((int)(OwnerClientId % 4) * 2f - 3f, 1f, 0f);
                gameObject.name = "Jogador (você)";
            }
            else gameObject.name = $"Jogador {OwnerClientId}";
        }

        public override void OnNetworkDespawn() => cor.OnValueChanged = null;

        void Update()
        {
            if (!IsSpawned || !IsOwner) return; // só o dono controla
            var kb = Keyboard.current;
            if (kb == null) return;

            var dir = Vector2.zero;
            if (kb.wKey.isPressed || kb.upArrowKey.isPressed) dir.y += 1;
            if (kb.sKey.isPressed || kb.downArrowKey.isPressed) dir.y -= 1;
            if (kb.dKey.isPressed || kb.rightArrowKey.isPressed) dir.x += 1;
            if (kb.aKey.isPressed || kb.leftArrowKey.isPressed) dir.x -= 1;
            if (dir.sqrMagnitude < 0.01f) return;
            dir.Normalize();

            var move = new Vector3(dir.x, 0, dir.y);
            transform.position += move * speed * Time.deltaTime;
            transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(move), turnSpeed * Time.deltaTime);
        }

        void Pinta(Color c)
        {
            foreach (var r in GetComponentsInChildren<Renderer>()) r.material.color = c;
        }
    }
}
