using System;
using System.Threading.Tasks;
using Unity.Netcode;
using Unity.Netcode.Transports.UTP;
using Unity.Networking.Transport.Relay;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Relay;
using Unity.Services.Relay.Models;
using UnityEngine;

namespace Rastax.Networking
{
    /// <summary>
    /// Conexão online pelo Unity Relay (plano gratuito do Unity Gaming Services).
    /// Fluxo: inicializa os serviços → login anônimo → o host cria uma alocação e recebe um código de 6 caracteres →
    /// os clientes entram com esse código. O Relay faz a ponte: ninguém precisa abrir porta no roteador.
    /// </summary>
    public class RelayManager : MonoBehaviour
    {
        public static RelayManager Instance { get; private set; }

        [Tooltip("Tipo de conexão do Relay: \"dtls\" (UDP criptografado, recomendado), \"udp\" ou \"wss\" (WebGL).")]
        [SerializeField] string connectionType = "dtls";

        /// <summary>Código da sala criada por este host (vazio se não for host).</summary>
        public string JoinCode { get; private set; } = "";
        /// <summary>Último erro legível (para mostrar na interface).</summary>
        public string LastError { get; private set; } = "";
        public bool Busy { get; private set; }

        public event Action<string> OnStatus;   // mensagens de andamento ("Conectando…", "Sala criada: ABC123")

        void Awake()
        {
            if (Instance != null && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        // ---------- serviços ----------

        /// <summary>Inicializa o Unity Services e faz login anônimo (uma vez só por sessão).</summary>
        public async Task<bool> EnsureSignedInAsync()
        {
            try
            {
                if (UnityServices.State == ServicesInitializationState.Uninitialized)
                {
                    Status("Iniciando Unity Services…");
                    await UnityServices.InitializeAsync();
                }
                // espera uma inicialização que já esteja em andamento
                while (UnityServices.State == ServicesInitializationState.Initializing) await Task.Yield();

                if (!AuthenticationService.Instance.IsSignedIn)
                {
                    Status("Entrando (login anônimo)…");
                    await AuthenticationService.Instance.SignInAnonymouslyAsync();
                    Debug.Log($"[Rede] Logado. PlayerId: {AuthenticationService.Instance.PlayerId}");
                }
                return true;
            }
            catch (AuthenticationException e) { return Fail("Falha no login anônimo", e); }
            catch (RequestFailedException e) { return Fail("Unity Services recusou o pedido (o projeto está vinculado no Dashboard?)", e); }
            catch (Exception e) { return Fail("Erro ao iniciar os serviços", e); }
        }

        // ---------- host ----------

        /// <summary>
        /// Cria uma sala no Relay para até <paramref name="maxConnections"/> outros jogadores (o host não conta),
        /// configura o UnityTransport e inicia o host. Devolve o código da sala, ou null se falhar.
        /// </summary>
        public async Task<string> CreateRelayAsync(int maxConnections)
        {
            if (Busy) return null;
            Busy = true;
            try
            {
                if (!await EnsureSignedInAsync()) return null;
                var nm = RequireNetworkManager();
                if (nm == null) return null;

                Status("Criando sala no Relay…");
                Allocation allocation = await RelayService.Instance.CreateAllocationAsync(maxConnections);
                JoinCode = await RelayService.Instance.GetJoinCodeAsync(allocation.AllocationId);

                Transport(nm).SetRelayServerData(new RelayServerData(allocation, connectionType));
                if (!nm.StartHost()) { Fail("O NetworkManager não conseguiu iniciar o host", null); return null; }

                Status($"Sala criada: {JoinCode}");
                Debug.Log($"[Rede] Host iniciado. Código da sala: {JoinCode} (região {allocation.Region})");
                return JoinCode;
            }
            catch (RelayServiceException e) { Fail("O Relay recusou a criação da sala", e); return null; }
            catch (RequestFailedException e) { Fail("Pedido ao Relay falhou", e); return null; }
            catch (Exception e) { Fail("Erro ao criar a sala", e); return null; }
            finally { Busy = false; }
        }

        // ---------- cliente ----------

        /// <summary>Entra na sala do código informado, configura o UnityTransport e inicia o cliente.</summary>
        public async Task<bool> JoinRelayAsync(string joinCode)
        {
            if (Busy) return false;
            joinCode = (joinCode ?? "").Trim().ToUpperInvariant();
            if (joinCode.Length == 0) return Fail("Digite o código da sala", null);
            Busy = true;
            try
            {
                if (!await EnsureSignedInAsync()) return false;
                var nm = RequireNetworkManager();
                if (nm == null) return false;

                Status($"Entrando na sala {joinCode}…");
                JoinAllocation allocation = await RelayService.Instance.JoinAllocationAsync(joinCode);

                Transport(nm).SetRelayServerData(new RelayServerData(allocation, connectionType));
                if (!nm.StartClient()) return Fail("O NetworkManager não conseguiu iniciar o cliente", null);

                Status($"Conectado à sala {joinCode}");
                Debug.Log($"[Rede] Cliente iniciado na sala {joinCode}");
                return true;
            }
            catch (RelayServiceException e) { return Fail("Código inválido ou sala cheia/expirada", e); }
            catch (RequestFailedException e) { return Fail("Pedido ao Relay falhou", e); }
            catch (Exception e) { return Fail("Erro ao entrar na sala", e); }
            finally { Busy = false; }
        }

        /// <summary>Sai da sala (host ou cliente).</summary>
        public void Leave()
        {
            var nm = NetworkManager.Singleton;
            if (nm != null && (nm.IsServer || nm.IsClient)) nm.Shutdown();
            JoinCode = "";
            Status("Desconectado");
        }

        // ---------- utilitários ----------

        NetworkManager RequireNetworkManager()
        {
            var nm = NetworkManager.Singleton;
            if (nm == null) { Fail("Não há NetworkManager na cena", null); return null; }
            if (nm.IsServer || nm.IsClient) { Fail("Já existe uma sessão ativa — saia antes", null); return null; }
            return nm;
        }

        static UnityTransport Transport(NetworkManager nm)
        {
            var t = nm.GetComponent<UnityTransport>();
            if (t == null) throw new InvalidOperationException("O NetworkManager precisa de um componente UnityTransport");
            nm.NetworkConfig.NetworkTransport = t;
            return t;
        }

        void Status(string msg) { LastError = ""; OnStatus?.Invoke(msg); }

        bool Fail(string msg, Exception e)
        {
            LastError = e != null ? $"{msg}: {e.Message}" : msg;
            if (e != null) Debug.LogError($"[Rede] {msg}\n{e}"); else Debug.LogWarning($"[Rede] {msg}");
            OnStatus?.Invoke(LastError);
            return false;
        }
    }
}
