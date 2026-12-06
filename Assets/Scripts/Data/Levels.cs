using System;
using System.Collections.Generic;
using UnityEngine;

namespace Rastax
{
    // Configuração de uma fase (mesmo formato de js/levels/*.js). O motor (LevelBuilder) só lê isto.
    public class LevelDef
    {
        public int n; public string id, nome; public int estrelas = 1;
        public string abertura = "", fim = "", ceu = "pordosol", ceuFinal, clima = "", trilha = "";
        public string[] paleta; public string telhado; public string[] obstaculos;
        public int seed; public float diff; public float tempoAlvo;
        public float gravidade = 1, velocidade = 1, vento, tremor, pulso, neblina = 1, apagao;
        public string dica = "";
        public bool flutuante, subida, metal, dourado, relampago, bonus, blockchain;
        public string[] murais; // palavras dos murais (senão, as da música da fase)

        public int RankId => blockchain ? 224 : bonus ? 221 : 200 + n;
        public bool Principal => !bonus && !blockchain; // conta para liberar o BLOCKCHAIN
        public string Label => blockchain ? "BLOCKCHAIN" : bonus ? "BÔNUS" : $"FASE {n:00}";
        public int Stars => Math.Max(1, Math.Min(5, estrelas));
        public LevelDef With(Action<LevelDef> f) { f(this); return this; }
    }

    public static class Story
    {
        public const string Word = "CRYPTORASTAS";
        public static readonly string[] Intro = { "Babilônia tomou as ruas.", "E apagou o nosso nome.", "Os telhados ainda são nossos. Corre, rasta." };
        public static readonly string[] PalavraCompleta = { "CRYPTORASTAS. O nome voltou.", "O caminho para o Alto Dourado está aberto." };
        public const string Pego = "Babilônia te viu! Volta pro sound system.";
        public const string BonusTrancada = "Complete CRYPTORASTAS";
        public const string Pular = "toque ou aperte qualquer tecla";
        public const string BlockchainTrancada = "Complete todas as fases com CRYPTORASTAS inteiro";
        public static readonly string[] BlockchainLiberada = { "Todas as fases. Todas as letras.", "O bloco gênese abriu: BLOCKCHAIN liberado." };
    }

    public class CharacterDef
    {
        public string id, file, nome;
        public CharacterDef(string id, string file, string nome) { this.id = id; this.file = file; this.nome = nome; }
    }

    public static class Characters
    {
        public static readonly CharacterDef[] All =
        {
            new CharacterDef("rasta01", "Personagens/rasta01.glb", "ERNIE I"),
            new CharacterDef("rasta02", "Personagens/rasta02.glb", "JERRY BLACK"),
            new CharacterDef("rasta03", "Personagens/rasta03.glb", "TAYLOR MYSTIC"),
            new CharacterDef("rasta04", "Personagens/rasta04.glb", "RUBY YOUTH"),
            new CharacterDef("rasta05", "Personagens/rasta05.glb", "TONY GIBSON"),
            new CharacterDef("rasta06", "Personagens/rasta06.glb", "MARION BHING"),
            new CharacterDef("rasta07", "Personagens/rasta07.glb", "RAS PRYCE"),
            new CharacterDef("rasta08", "Personagens/rasta08.glb", "BAGGA CHUNG"),
        };
    }

    public static class Levels
    {
        // montado na primeira consulta (depois que os bairros abaixo já existem)
        static List<LevelDef> all;
        public static List<LevelDef> All => all ??= Build();
        public static int BonusIndex => All.FindIndex(l => l.id == "bonus");
        public static int BlockchainIndex => All.FindIndex(l => l.id == "blockchain");

        // novos desafios de pulo (sorteados nas fases e espalhados nas fases da história)
        static readonly string[] Novos = { "cascata", "piscante", "trampolins", "postes" };

        class Bairro
        {
            public string ceu, clima, trilha; public string[] paleta, especiais; public bool relampago, metal;
        }

        static readonly Dictionary<string, Bairro> Bairros = new Dictionary<string, Bairro>
        {
            ["barro"] = new Bairro { ceu = "pordosol", clima = "poeira", trilha = "f1", paleta = new[] { "#e8b48a", "#d9825a", "#c96a4a", "#f0c890", "#b85a48", "#e8a070" }, especiais = new[] { "tanks", "mureta" } },
            ["favela"] = new Bairro { ceu = "crepusculo", clima = "varal", trilha = "f2", paleta = new[] { "#f26d7d", "#ffd166", "#06d6a0", "#4cc9f0", "#f4a261", "#b388eb" }, especiais = new[] { "varal", "toldo" } },
            ["lua"] = new Bairro { ceu = "lua", clima = "estrelas", trilha = "f3", paleta = new[] { "#5a6e9a", "#3e4f78", "#7a8cb8", "#4a5a80", "#8a96c0" }, especiais = new[] { "drone", "giro", "antena", "escuro" } },
            ["chuva"] = new Bairro { ceu = "chuva", clima = "chuva", trilha = "f4", relampago = true, paleta = new[] { "#5f7470", "#4a5e5c", "#708a86", "#3e504e", "#86a09a" }, especiais = new[] { "liso", "telhas", "calha", "raio" } },
            ["torres"] = new Bairro { ceu = "torres", clima = "digital", trilha = "f5", metal = true, paleta = new[] { "#9fb8cc", "#7c96ac", "#b8ccd8", "#6a8298", "#cfdbe4" }, especiais = new[] { "laser", "elevador", "vento", "outdoor" } },
            ["neon"] = new Bairro { ceu = "neon", clima = "digital", trilha = "race", paleta = new[] { "#cfa6de", "#f0a9a0", "#a3bbdc", "#f2c64c", "#86cdbd" }, especiais = new[] { "laser", "giro", "outdoor", "drone" } },
            ["noite"] = new Bairro { ceu = "noite", clima = "estrelas", trilha = "f3", paleta = new[] { "#a3bbdc", "#cfa6de", "#eee7dc", "#86cdbd", "#f0a9a0" }, especiais = new[] { "drone", "escuro", "varal" } },
            ["tempestade"] = new Bairro { ceu = "tempestade", clima = "chuva", trilha = "f4", relampago = true, paleta = new[] { "#9a9aa8", "#7a7a88", "#b0aab8", "#6a6878", "#c8c0c8" }, especiais = new[] { "raio", "telhas", "vento", "liso" } },
            ["aurora"] = new Bairro { ceu = "aurora", clima = "amanhecer", trilha = "f6", paleta = new[] { "#f3d9a8", "#cfa6de", "#f0a9a0", "#eee7dc", "#a3bbdc" }, especiais = new[] { "subida", "varal", "elevador", "telhas" } },
        };

        // Sorteia o roteiro dos desafios (fases 7–20): seções de trechos que terminam num checkpoint.
        static string[] MakeSeq(int seed, float D, int sections, string[] special)
        {
            var rnd = new Mulberry32(seed * 7919 + 13);
            var pool = new List<string> { "roof", "climb", "pillars", "beam", "mover", "bounce", "gapLong", "mureta", "stairs", "zig", "cascata", "postes", "trampolins" };
            if (D >= 0.35f) pool.Add("piscante");
            pool.AddRange(special);
            if (D >= 0.3f) { pool.Add("tower"); pool.Add("leap"); pool.AddRange(special); }
            if (D >= 0.5f) { pool.Add("mover2"); pool.Add("subida"); pool.AddRange(special); }
            string Pick() => pool[(int)(rnd.Next() * pool.Count) % pool.Count];
            var seq = new List<string> { "roof", "roof" };
            string prev = "";
            for (int i = 0; i < sections; i++)
            {
                int n = 3 + (int)Math.Round(D * 2, MidpointRounding.AwayFromZero) + (rnd.Next() < 0.5f ? 1 : 0);
                for (int k = 0; k < n; k++)
                {
                    string c = Pick();
                    for (int t = 0; t < 4 && c == prev; t++) c = Pick();
                    seq.Add(c); prev = c;
                    if (c != "roof" && rnd.Next() > 0.35f + D * 0.5f) { seq.Add("roof"); prev = "roof"; }
                }
                if (i % 2 == 1) seq.Add("turn");
                seq.Add("roof"); seq.Add("CP");
            }
            seq.AddRange(new[] { "roof", "turn", "roof", D > 0.5f ? "leap" : "gapLong", "roof", "finish" });
            return seq.ToArray();
        }

        static LevelDef L(int n, string nome, string bairro, float diff, int sections, int seed, string[] especiais, Action<LevelDef> visual)
        {
            var b = Bairros[bairro];
            var d = new LevelDef
            {
                n = n, id = "fase" + n, nome = nome, estrelas = 1 + (int)Math.Round(diff * 4, MidpointRounding.AwayFromZero),
                ceu = b.ceu, clima = b.clima, trilha = b.trilha, paleta = b.paleta, relampago = b.relampago, metal = b.metal,
                seed = seed, diff = diff,
            };
            visual?.Invoke(d);
            d.obstaculos = MakeSeq(seed, diff, sections + 2, especiais ?? b.especiais); // fases maiores: +2 seções
            return d;
        }

        static string[] S(params string[] s) => s;

        // Fases escritas à mão (1–6, 22, 23 e bônus): ganham um trecho a mais antes da chegada,
        // com os novos desafios de pulo e os obstáculos da própria fase.
        static void Aumenta(LevelDef d, int blocos)
        {
            var seq = new List<string>(d.obstaculos);
            int fim = seq.LastIndexOf("finish");
            if (fim < 1) return;
            var rnd = new Mulberry32(d.seed * 31 + 5);
            var proprios = new List<string>();
            foreach (var c in d.obstaculos) if (c != "roof" && c != "CP" && c != "turn" && c != "finish" && !c.StartsWith("letra") && !proprios.Contains(c)) proprios.Add(c);
            var extra = new List<string> { "CP" };
            int k0 = (int)(rnd.Next() * Novos.Length);
            for (int i = 0; i < blocos; i++)
            {
                string novo = Novos[(k0 + i) % Novos.Length];
                if (novo == "piscante" && d.diff < 0.2f) novo = "postes"; // na primeira fase, sem blocos que somem
                extra.Add(novo); extra.Add("roof");
                if (proprios.Count > 0) { extra.Add(proprios[(int)(rnd.Next() * proprios.Count) % proprios.Count]); extra.Add("roof"); }
                if (i == 0) extra.Add("turn");
                extra.Add(i % 2 == 1 || i == blocos - 1 ? "CP" : "roof");
                if (extra[extra.Count - 1] == "CP") extra.Add("roof");
            }
            seq.InsertRange(fim, extra);
            d.obstaculos = seq.ToArray();
            if (d.tempoAlvo > 0) d.tempoAlvo = Mathf.Round(d.tempoAlvo * (1 + 0.14f * blocos));
        }

        static List<LevelDef> Build()
        {
            var list = new List<LevelDef>
            {
                new LevelDef { n = 1, id = "fase1", nome = "Lá Vem a Tribo", estrelas = 1, ceu = "pordosol", clima = "poeira", trilha = "f1",
                    abertura = "Os CryptoRastas estão chegando. Aprende o caminho.", fim = "A Tribo chegou. As primeiras letras são nossas.",
                    paleta = S("#e8b48a", "#d9825a", "#c96a4a", "#f0c890", "#b85a48", "#e8a070", "#f3d9a8", "#cf7a5a"), telhado = "#c99478",
                    obstaculos = S("roof", "mureta", "roof", "tanks", "CP", "roof", "climb", "roof", "letra", "pillars", "CP",
                        "roof", "turn", "beam", "roof", "climb", "CP", "bounce", "roof", "letra!", "gapLong", "roof", "CP",
                        "mureta", "turn", "roof", "leap", "roof", "finish"),
                    pulso = 0.2f, dica = "A Tribo está chegando: aprenda o caminho", tempoAlvo = 150, seed = 7, diff = 0 },
                new LevelDef { n = 2, id = "fase2", nome = "Bam Bam nos Varais", estrelas = 2, ceu = "crepusculo", clima = "varal", trilha = "f2",
                    abertura = "Bam bam! Roupa no varal também é chão.", fim = "A favela dançou e abriu caminho pra Tribo.",
                    paleta = S("#f26d7d", "#ffd166", "#06d6a0", "#4cc9f0", "#f4a261", "#b388eb", "#ef476f", "#8ecae6"), telhado = "#b8a8a8",
                    obstaculos = S("roof", "varal", "roof", "CP", "toldo", "bounce", "beam", "roof", "letra", "CP",
                        "turn", "stairs", "roof", "varal", "roof", "CP", "toldo", "roof", "letra!", "zig", "roof", "CP",
                        "turn", "beam", "roof", "varal", "roof", "finish"),
                    tremor = 0.28f, velocidade = 1.04f, dica = "Bam bam: toldos e varais pulam na batida", tempoAlvo = 175, seed = 202, diff = 0.2f },
                new LevelDef { n = 3, id = "fase3", nome = "Rumo à Lua", estrelas = 3, ceu = "lua", clima = "estrelas", trilha = "f3",
                    abertura = "Rumo à lua. Aqui em cima o pulo vai longe.", fim = "Passou debaixo do olho de Babilônia, a caminho da lua.",
                    paleta = S("#5a6e9a", "#3e4f78", "#7a8cb8", "#4a5a80", "#8a96c0", "#33406a", "#6878a8", "#9aa6cc"), telhado = "#7a84a0",
                    obstaculos = S("roof", "drone", "roof", "CP", "antena", "giro", "roof", "letra", "CP",
                        "turn", "escuro", "roof", "drone", "roof", "CP", "giro", "anel", "letra!", "antena", "CP",
                        "turn", "escuro", "drone", "roof", "finish"),
                    gravidade = 0.82f, pulso = 0.15f, dica = "Rumo à lua: gravidade leve, anéis de impulso", tempoAlvo = 195, seed = 303, diff = 0.4f },
                new LevelDef { n = 4, id = "fase4", nome = "Mundo Rasta na Chuva", estrelas = 3, ceu = "chuva", clima = "chuva", trilha = "f4", relampago = true,
                    abertura = "O mundo é rasta. Nem a chuva de Babilônia segura.", fim = "A chuva lavou o caminho.",
                    paleta = S("#5f7470", "#4a5e5c", "#708a86", "#3e504e", "#86a09a", "#56686a", "#647c80", "#9ab0aa"), telhado = "#5a6668",
                    obstaculos = S("roof", "liso", "roof", "CP", "calha", "roof", "telhas", "roof", "letra", "CP",
                        "turn", "raio", "roof", "liso", "CP", "telhas", "roof", "letra!", "calha", "roof", "CP",
                        "turn", "raio", "roof", "telhas", "roof", "finish"),
                    vento = 2, dica = "Babilônia treme: chuva, raio e rajadas de vento", tempoAlvo = 195, seed = 404, diff = 0.5f },
                new LevelDef { n = 5, id = "fase5", nome = "Dread Digital", estrelas = 4, ceu = "torres", clima = "digital", trilha = "f5", metal = true,
                    abertura = "Dread digital: agora é dentro da casa deles.", fim = "O Sistema não segura a Tribo.",
                    paleta = S("#9fb8cc", "#7c96ac", "#b8ccd8", "#6a8298", "#cfdbe4", "#8aa4b8", "#5c7488", "#a8bccb"), telhado = "#8a98a4",
                    obstaculos = S("roof", "laser", "roof", "CP", "elevador", "roof", "vento", "letra", "CP",
                        "turn", "outdoor", "roof", "laser", "CP", "elevador", "vento", "letra!", "roof", "outdoor", "CP",
                        "turn", "laser", "roof", "finish"),
                    pulso = 0.35f, dica = "Dread digital: lasers e luzes no ritmo", tempoAlvo = 205, seed = 505, diff = 0.65f },
                new LevelDef { n = 6, id = "fase6", nome = "Vai Sem Medo", estrelas = 5, ceu = "madrugada", ceuFinal = "siao", clima = "amanhecer", trilha = "f6", subida = true,
                    abertura = "Vai sem medo. Último telhado antes do amanhecer.", fim = "A cidade lembrou de nós. Amanheceu.",
                    paleta = S("#c8a0b8", "#a88aa8", "#e0b8a0", "#9a7c98", "#f0d0b0", "#b894a8", "#d8b0b0", "#8a7090"), telhado = "#b0a0a8",
                    obstaculos = S("roof", "varal", "roof", "drone", "CP", "telhas", "roof", "laser", "letra", "CP",
                        "turn", "vento", "subida", "CP", "outdoor", "roof", "letra!", "elevador", "roof", "CP",
                        "turn", "subida", "roof", "finish"),
                    velocidade = 1.06f, pulso = 0.15f, dica = "Vai sem medo: a subida final até o amanhecer", tempoAlvo = 240, seed = 606, diff = 0.82f },

                // ---------- desafios 7–20 ----------
                L(7, "Sonho Cripto", "aurora", 0.3f, 6, 77, S("anel", "bounce", "giro", "elevador"), d => { d.ceu = "sonho"; d.clima = "sonho"; d.paleta = S("#d8b8f0", "#f0c0d8", "#b8c8f8", "#f8d8c0", "#c8a8e0", "#e0d0f8"); d.telhado = "#c8b8d0"; d.flutuante = true; d.gravidade = 0.85f; d.pulso = 0.25f; d.neblina = 0.8f; d.dica = "Sonho cripto: ilhas no céu e pulo leve"; }),
                L(8, "Pergunta a Jah", "favela", 0.35f, 6, 88, S("stairs", "tanks", "varal", "toldo"), d => { d.ceu = "jah"; d.clima = "poeira"; d.paleta = S("#e8c060", "#5aa050", "#d8604a", "#f0d890", "#4a8a5a", "#c89850"); d.telhado = "#b8a070"; d.velocidade = 0.95f; d.pulso = 0.12f; d.dica = "Paz de Jah: escadas e quintais, suba com calma"; }),
                L(9, "Dub Estranho", "neon", 0.4f, 6, 93, S("escuro", "giro", "drone", "laser"), d => { d.ceu = "estranho"; d.clima = "estranho"; d.paleta = S("#6a5a8a", "#4a7a4a", "#8a6aa8", "#3a5a3a", "#a0c070", "#5a4a70"); d.telhado = "#5a6058"; d.apagao = 7; d.neblina = 0.7f; d.dica = "A luz apaga no dub: decore o caminho"; }),
                L(10, "Em Busca da Raiz", "barro", 0.45f, 7, 104, S("climb", "tower", "tanks", "mureta"), d => { d.ceu = "raiz"; d.clima = "poeira"; d.paleta = S("#8a6a48", "#6a7a48", "#a8805a", "#5a4a30", "#9aa070", "#7a5a3a"); d.telhado = "#7a6a50"; d.subida = true; d.dica = "Raiz é subida: escale até o topo"; }),
                L(11, "Rocha do Trovão", "tempestade", 0.5f, 7, 117, S("raio", "telhas", "vento", "liso"), d => { d.ceu = "rock"; d.clima = "chuva"; d.paleta = S("#a87058", "#8a6a60", "#c8906a", "#6a5048", "#b8a090", "#905040"); d.telhado = "#7a6a64"; d.relampago = true; d.tremor = 0.35f; d.dica = "O rock treme o chão: o relâmpago mostra o caminho"; }),
                L(12, "Cidade Submersa", "lua", 0.55f, 7, 128, S("anel", "bounce", "mover", "mover2"), d => { d.ceu = "fundo"; d.clima = "bolhas"; d.paleta = S("#2a8a90", "#3aa0a0", "#1a6a78", "#50b8b0", "#2a7090", "#60c8c0"); d.telhado = "#3a7a80"; d.gravidade = 0.7f; d.velocidade = 0.9f; d.neblina = 0.65f; d.dica = "Debaixo d’água: pulo leve e passo lento"; }),
                L(13, "Reis Digitais", "torres", 0.6f, 7, 139, S("elevador", "laser", "outdoor", "anel"), d => { d.ceu = "reis"; d.clima = "reis"; d.paleta = S("#6a3a90", "#e0b040", "#8a50b0", "#c09030", "#4a2a6a", "#f0d070"); d.telhado = "#7a6090"; d.metal = true; d.pulso = 0.3f; d.dica = "Palácio digital: lasers no ritmo da coroa"; }),
                L(14, "CryptoRasta Town", "neon", 0.65f, 7, 142, S("telhas", "laser", "vento", "outdoor"), d => { d.ceu = "fogo"; d.clima = "brasa"; d.paleta = S("#c83a20", "#e86a30", "#a02818", "#f0a040", "#7a2014", "#e05028"); d.telhado = "#6a3a30"; d.vento = 2.5f; d.velocidade = 1.05f; d.tremor = 0.15f; d.dica = "Fogo na cidade: telhas desabam e o calor empurra"; }),
                L(15, "Chuva Mansa", "chuva", 0.7f, 8, 151, S("liso", "calha", "varal", "toldo"), d => { d.ceu = "chuvarosa"; d.clima = "chuva"; d.paleta = S("#c8a0b8", "#90a0c0", "#e0b0c0", "#7a8aa8", "#d8c0d0", "#a890b0"); d.telhado = "#8a8098"; d.relampago = false; d.neblina = 0.8f; d.pulso = 0.12f; d.dica = "Chuva mansa: telhado molhado escorrega"; }),
                L(16, "Respeita-te", "tempestade", 0.75f, 8, 166, S("vento", "raio", "telhas", "liso"), d => { d.ceu = "respeito"; d.clima = "chuva"; d.paleta = S("#6a5a8a", "#8a6a9a", "#4a3a6a", "#a08ab8", "#5a4a78", "#c0a8d0"); d.telhado = "#6a6078"; d.relampago = true; d.vento = 4; d.dica = "Furacão: rajadas fortes, respeite o vento"; }),
                L(17, "Só um Cara Tranquilo", "noite", 0.8f, 8, 173, S("escuro", "drone", "varal", "beam"), d => { d.ceu = "chill"; d.clima = "estrelas"; d.paleta = S("#3a6a7a", "#5a8a90", "#2a4a5a", "#e0b070", "#4a7a8a", "#80a8a8"); d.telhado = "#4a5a64"; d.velocidade = 0.93f; d.gravidade = 0.9f; d.dica = "Tranquilo: drones de vigia, sem correria"; }),
                L(18, "Femina Ganja", "aurora", 0.86f, 8, 181, S("subida", "varal", "toldo", "anel"), d => { d.ceu = "femina"; d.clima = "ganja"; d.paleta = S("#f0a0c0", "#70c070", "#f8c8d8", "#50a050", "#e080a8", "#a8e0a0"); d.telhado = "#c8a8b0"; d.tremor = 0.2f; d.pulso = 0.3f; d.dica = "Dancehall: o chão pulsa na batida"; }),
                L(19, "Slim Ting", "torres", 0.93f, 8, 199, S("beam", "pillars", "laser", "elevador"), d => { d.ceu = "slim"; d.clima = "digital"; d.paleta = S("#d0dce8", "#a8c0d8", "#e8f0f8", "#90a8c0", "#c0d8e8", "#b8c8d8"); d.telhado = "#a8b4c0"; d.velocidade = 1.1f; d.dica = "Slim ting: vigas finas e passo rápido"; }),
                L(20, "Desculpa Aí", "lua", 1.0f, 9, 207, S("subida", "giro", "drone", "anel"), d => { d.ceu = "sorry"; d.clima = "estrelas"; d.paleta = S("#7a6aa8", "#9a88c8", "#5a4a88", "#b8a8e0", "#6a5a98", "#c8b8f0"); d.telhado = "#6a6488"; d.gravidade = 0.85f; d.neblina = 0.75f; d.dica = "Lua violeta: gravidade leve no último monte"; }),

                // ---------- deslize 22–23 ----------
                new LevelDef { n = 22, id = "fase22", nome = "Rasteira", estrelas = 3, ceu = "crepusculo", clima = "varal", trilha = "f2",
                    abertura = "Babilônia baixou faixas listradas nos telhados para parar a Tribo. Rasta não para: passa por baixo.",
                    paleta = S("#f26d7d", "#ffd166", "#06d6a0", "#4cc9f0", "#f4a261", "#b388eb"), telhado = "#b89a8a",
                    obstaculos = S("roof", "roof", "baixo", "roof", "CP", "mureta", "roof", "climb", "roof", "baixo", "CP",
                        "turn", "roof", "rasteira", "roof", "CP", "bounce", "roof", "baixo", "gapLong", "roof", "CP",
                        "toldo", "roof", "turn", "rasteira", "roof", "finish"),
                    seed = 222, diff = 0.45f, pulso = 0.15f, dica = "Faixa listrada: deslize por baixo" },
                new LevelDef { n = 23, id = "fase23", nome = "Por Baixo da Babilônia", estrelas = 5, ceu = "neon", clima = "digital", trilha = "race",
                    abertura = "O último bloqueio: faixas em dobro, lasers e drones. Deslize na hora certa e a cidade é da Tribo.",
                    paleta = S("#cfa6de", "#f0a9a0", "#a3bbdc", "#f2c64c", "#86cdbd"), telhado = "#8a7a98",
                    obstaculos = S("roof", "roof", "baixo", "roof", "laser", "CP", "rasteira", "roof", "mover", "roof", "baixo", "CP",
                        "turn", "telhas", "roof", "baixo", "tower", "CP", "drone", "roof", "rasteira", "gapLong", "CP",
                        "mover2", "roof", "turn", "baixo", "roof", "leap", "roof", "finish"),
                    seed = 233, diff = 0.9f, pulso = 0.25f, dica = "Faixas em dobro: um deslize na hora passa as duas" },

                // ---------- bônus ----------
                new LevelDef { n = 21, id = "bonus", bonus = true, nome = "All Time High", estrelas = 3, ceu = "dourado", clima = "ouro", trilha = "bonus",
                    flutuante = true, gravidade = 0.72f, dourado = true,
                    abertura = "All time high: aqui o nome da Tribo brilha pra sempre.", fim = "O nome da Tribo brilha no ponto mais alto.",
                    paleta = S("#fff1c8", "#ffe2a0", "#f6d48a", "#fff8e4", "#f0c878", "#ffe9b8", "#f8dca0", "#fff4d6"), telhado = "#f0dcb0",
                    obstaculos = S("roof", "anel", "roof", "anel", "roof", "CP", "bounce", "roof", "anel", "pillars", "CP",
                        "turn", "anel", "roof", "giro", "roof", "CP", "anel", "roof", "anel", "roof", "finish"),
                    pulso = 0.3f, dica = "All time high: ilhas no céu, gravidade leve", tempoAlvo = 150, seed = 777, diff = 0.3f },

                // ---------- BLOCKCHAIN: o mapa secreto ----------
                new LevelDef { n = 24, id = "blockchain", blockchain = true, nome = "Bloco Gênese", estrelas = 5, ceu = "blockchain", clima = "digital", trilha = "f5",
                    flutuante = true, metal = true, gravidade = 0.94f,
                    abertura = "Bloco gênese. 10.422 rastas gravados na corrente, um bloco depois do outro. One Love inna Decentralized Style.",
                    fim = "Bloco minerado. O nome da Tribo está na blockchain pra sempre.",
                    paleta = S("#2c3a5e", "#3a2a5e", "#1f4a48", "#463c66", "#2a4a5e", "#4a3050"), telhado = "#34405e",
                    murais = S("BLOCKCHAIN", "GENESIS", "ONE LOVE", "HODL", "0XJAH"),
                    obstaculos = S("roof", "roof", "postes", "roof", "letra", "CP",
                        "piscante", "roof", "laser", "roof", "cascata", "letra", "CP",
                        "turn", "trampolins", "roof", "piscante", "roof", "mover2", "letra!", "CP",
                        "zig", "roof", "elevador", "roof", "piscante", "letra", "CP",
                        "turn", "anel", "roof", "postes", "roof", "laser", "piscante", "letra!", "CP",
                        "cascata", "roof", "drone", "roof", "trampolins", "roof", "CP",
                        "turn", "piscante", "roof", "leap", "roof", "finish"),
                    seed = 1024, diff = 0.78f, pulso = 0.32f, dica = "Blocos minerados somem no ritmo" },
            };
            foreach (var d in list)
                if (d.n <= 6 || d.n >= 21 && !d.blockchain) Aumenta(d, d.bonus ? 2 : 3);
            return list;
        }
    }
}
