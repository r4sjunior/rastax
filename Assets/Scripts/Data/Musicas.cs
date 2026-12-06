namespace Rastax
{
    // Uma faixa da playlist "CryptoRastas Family" (Audius · Digitaldubs) para cada fase — igual a js/levels/musicas.js.
    // Chave: número da fase (0 = bônus). Fases sem faixa (22, 23) tocam uma da playlist ao acaso.
    public class Faixa
    {
        public string id, titulo, artista; public float bpm; public string[] murais;
        public Faixa(string id, float bpm, string titulo, string artista, string[] murais) { this.id = id; this.bpm = bpm; this.titulo = titulo; this.artista = artista; this.murais = murais; }
    }

    public static class Musicas
    {
        public static readonly Faixa Menu = new Faixa("AloX0", 166, "Welcome the Crypto (official CryptoRastas Theme)", "Dada Yute", new string[0]);
        public static readonly System.Collections.Generic.Dictionary<int, Faixa> PorFase = new System.Collections.Generic.Dictionary<int, Faixa>
        {
            { 1, new Faixa("AQMYg3m", 156, "CryptoRastas dem ah come (dubplate)", "Macka B", new[] { "DEM AH COME", "MACKA B", "CRYPTORASTAS", "RASTAX", "SOBE!" }) },
            { 2, new Faixa("2RxZgJ2", 172, "CryptoRastas BAM BAM (dubplate)", "Sister Nancy", new[] { "BAM BAM", "SISTER NANCY", "CRYPTORASTAS", "DANCEHALL", "VARAL" }) },
            { 3, new Faixa("NlPrq90", 80, "CryptoRastas to the Moon (dubplate)", "Sizzla", new[] { "TO THE MOON", "SIZZLA", "LUA CHEIA", "CRYPTORASTAS", "HODL" }) },
            { 4, new Faixa("54gj2", 163, "World A CryptoRasta (dubplate)", "Anthony B", new[] { "WORLD A", "CRYPTORASTA", "ANTHONY B", "BABILÔNIA CAI", "LAVA A ALMA" }) },
            { 5, new Faixa("dGKzK", 130, "Digital Dread", "Tuff Like Iron ft. Knxtti", new[] { "DIGITAL DREAD", "TUFF LIKE IRON", "KNXTTI", "ON-CHAIN", "CRYPTORASTAS" }) },
            { 6, new Faixa("Xk5qVyR", 86, "Vai Sem Medo", "Arcanjo Ras feat. CryptoRastas", new[] { "VAI SEM MEDO", "ARCANJO RAS", "SIÃO", "AMANHECEU", "CRYPTORASTAS" }) },
            { 7, new Faixa("VEqBlPN", 123, "Crypto Dreamin", "RootCee", new[] { "CRYPTO DREAMIN", "ROOTCEE", "SONHA ALTO", "CRYPTORASTAS", "PAZ & AMOR" }) },
            { 8, new Faixa("VKzr5Ma", 122, "Jah I Wanna Know (version)", "Digitaldubs", new[] { "JAH", "I WANNA KNOW", "VERSION", "DIGITALDUBS", "CRYPTORASTAS" }) },
            { 9, new Faixa("O7w5KZg", 83, "Stranger Dubs", "Digitaldubs", new[] { "STRANGER DUBS", "DUB", "ESTRANHO", "DIGITALDUBS", "CRYPTORASTAS" }) },
            { 10, new Faixa("3mWAJ", 79, "In Search Of Roots (Bim One Production Mix)", "Hibikilla", new[] { "IN SEARCH", "OF ROOTS", "HIBIKILLA", "BIM ONE", "RAIZ" }) },
            { 11, new Faixa("1V97Y", 119, "CryptoRastaRock (dubplate)", "Ranking Joe", new[] { "CRYPTORASTA", "ROCK", "RANKING JOE", "TROVÃO", "DUBPLATE" }) },
            { 12, new Faixa("WYKB6dv", 104, "Jilly Underwater", "Hibikilla", new[] { "UNDERWATER", "JILLY", "HIBIKILLA", "MERGULHA", "CRYPTORASTAS" }) },
            { 13, new Faixa("r2OaNz", 119, "Digikal Kings (dubplate) ft. Junior Dread", "Digitaldubs", new[] { "DIGIKAL KINGS", "JUNIOR DREAD", "REIS", "COROA", "CRYPTORASTAS" }) },
            { 14, new Faixa("7dN3zwW", 141, "CryptoRasta Town (dubplate)", "Capleton", new[] { "CRYPTORASTA", "TOWN", "CAPLETON", "FOGO!", "DUBPLATE" }) },
            { 15, new Faixa("Wagdrwl", 149, "Little Girl ft. Dada Yute", "Digitaldubs", new[] { "LITTLE GIRL", "DADA YUTE", "CHUVA MANSA", "AMOR", "CRYPTORASTAS" }) },
            { 16, new Faixa("lJGP9AA", 114, "Respeita-te ft. Tianobless", "Digitaldubs", new[] { "RESPEITA-TE", "TIANOBLESS", "RESPEITO", "FURACÃO", "CRYPTORASTAS" }) },
            { 17, new Faixa("y223kN4", 118, "I'm Just a Chill Guy", "Taylor Youth", new[] { "CHILL GUY", "TAYLOR YOUTH", "TRANQUILO", "MADRUGADA", "CRYPTORASTAS" }) },
            { 18, new Faixa("OPObmBQ", 160, "Femina Ganja Riddim", "Digitaldubs", new[] { "FEMINA", "GANJA", "RIDDIM", "SIÃO", "CRYPTORASTAS" }) },
            { 19, new Faixa("r79dAz", 132, "Slim Ting Riddim (mix 1)", "Digitaldubs", new[] { "SLIM TING", "RIDDIM", "SOBRECARGA", "DIGITALDUBS", "CRYPTORASTAS" }) },
            { 20, new Faixa("yyaG1mE", 118, "Sorry Man (Chill Guy Riddim)", "DonTuran", new[] { "SORRY MAN", "DONTURAN", "CHILL GUY", "ZION", "CRYPTORASTAS" }) },
            { 0, new Faixa("AKQmk", 144, "All Time High (ATH)", "Tuff Like Iron ft. Pukupu", new[] { "ALL TIME HIGH", "ATH", "TUFF LIKE IRON", "PUKUPU", "ALTO DOURADO" }) },
        };
        // BLOCKCHAIN: o tema oficial da coleção (Welcome the Crypto)
        public static Faixa Da(LevelDef lv) => lv.blockchain ? Menu : PorFase.TryGetValue(lv.bonus ? 0 : lv.n, out var f) ? f : null;
    }
}
