// Uma faixa da playlist "CryptoRastas Family" (Audius · Digitaldubs) para cada fase.
// id = id da faixa no Audius (não muda se o título for editado). murais = palavras pintadas nos
// murais e outdoors da fase. bpm/mood vêm do Audius: o bpm marca o pulso e o tremor da fase
// (efeitos em js/main.js). O menu toca o tema oficial.
// Trocar a música de uma fase: mude o id/título aqui (o percurso da fase continua o mesmo).
export const MENU_MUSICA = { id: 'AloX0', bpm: 166, mood: 'Energizing', titulo: 'Welcome the Crypto (official CryptoRastas Theme)', artista: 'Dada Yute' };

export const MUSICAS = {
  1: { id: 'AQMYg3m', bpm: 156, mood: 'Empowering', titulo: 'CryptoRastas dem ah come (dubplate)', artista: 'Macka B', murais: ['DEM AH COME', 'MACKA B', 'CRYPTORASTAS', 'RASTAX', 'SOBE!'] },
  2: { id: '2RxZgJ2', bpm: 172, mood: 'Excited', titulo: 'CryptoRastas BAM BAM (dubplate)', artista: 'Sister Nancy', murais: ['BAM BAM', 'SISTER NANCY', 'CRYPTORASTAS', 'DANCEHALL', 'VARAL'] },
  3: { id: 'NlPrq90', bpm: 80, mood: 'Empowering', titulo: 'CryptoRastas to the Moon (dubplate)', artista: 'Sizzla', murais: ['TO THE MOON', 'SIZZLA', 'LUA CHEIA', 'CRYPTORASTAS', 'HODL'] },
  4: { id: '54gj2', bpm: 163, mood: 'Defiant', titulo: 'World A CryptoRasta (dubplate)', artista: 'Anthony B', murais: ['WORLD A', 'CRYPTORASTA', 'ANTHONY B', 'BABILÔNIA CAI', 'LAVA A ALMA'] },
  5: { id: 'dGKzK', bpm: 130, mood: 'Empowering', titulo: 'Digital Dread', artista: 'Tuff Like Iron ft. Knxtti', murais: ['DIGITAL DREAD', 'TUFF LIKE IRON', 'KNXTTI', 'ON-CHAIN', 'CRYPTORASTAS'] },
  6: { id: 'Xk5qVyR', bpm: 86, mood: 'Energizing', titulo: 'Vai Sem Medo', artista: 'Arcanjo Ras feat. CryptoRastas', murais: ['VAI SEM MEDO', 'ARCANJO RAS', 'SIÃO', 'AMANHECEU', 'CRYPTORASTAS'] },
  7: { id: 'VEqBlPN', bpm: 123, mood: 'Empowering', titulo: 'Crypto Dreamin', artista: 'RootCee', murais: ['CRYPTO DREAMIN', 'ROOTCEE', 'SONHA ALTO', 'CRYPTORASTAS', 'PAZ & AMOR'] },
  8: { id: 'VKzr5Ma', bpm: 122, mood: 'Peaceful', titulo: 'Jah I Wanna Know (version)', artista: 'Digitaldubs', murais: ['JAH', 'I WANNA KNOW', 'VERSION', 'DIGITALDUBS', 'CRYPTORASTAS'] },
  9: { id: 'O7w5KZg', bpm: 83, mood: 'Melancholy', titulo: 'Stranger Dubs', artista: 'Digitaldubs', murais: ['STRANGER DUBS', 'DUB', 'ESTRANHO', 'DIGITALDUBS', 'CRYPTORASTAS'] },
  10: { id: '3mWAJ', bpm: 79, mood: 'Fiery', titulo: 'In Search Of Roots (Bim One Production Mix)', artista: 'Hibikilla', murais: ['IN SEARCH', 'OF ROOTS', 'HIBIKILLA', 'BIM ONE', 'RAIZ'] },
  11: { id: '1V97Y', bpm: 119, mood: 'Excited', titulo: 'CryptoRastaRock (dubplate)', artista: 'Ranking Joe', murais: ['CRYPTORASTA', 'ROCK', 'RANKING JOE', 'TROVÃO', 'DUBPLATE'] },
  12: { id: 'WYKB6dv', bpm: 104, mood: 'Cool', titulo: 'Jilly Underwater', artista: 'Hibikilla', murais: ['UNDERWATER', 'JILLY', 'HIBIKILLA', 'MERGULHA', 'CRYPTORASTAS'] },
  13: { id: 'r2OaNz', bpm: 119, mood: 'Sophisticated', titulo: 'Digikal Kings (dubplate) ft. Junior Dread', artista: 'Digitaldubs', murais: ['DIGIKAL KINGS', 'JUNIOR DREAD', 'REIS', 'COROA', 'CRYPTORASTAS'] },
  14: { id: '7dN3zwW', bpm: 141, mood: 'Sophisticated', titulo: 'CryptoRasta Town (dubplate)', artista: 'Capleton', murais: ['CRYPTORASTA', 'TOWN', 'CAPLETON', 'FOGO!', 'DUBPLATE'] },
  15: { id: 'Wagdrwl', bpm: 149, mood: 'Romantic', titulo: 'Little Girl ft. Dada Yute', artista: 'Digitaldubs', murais: ['LITTLE GIRL', 'DADA YUTE', 'CHUVA MANSA', 'AMOR', 'CRYPTORASTAS'] },
  16: { id: 'lJGP9AA', bpm: 114, mood: '', titulo: 'Respeita-te ft. Tianobless', artista: 'Digitaldubs', murais: ['RESPEITA-TE', 'TIANOBLESS', 'RESPEITO', 'FURACÃO', 'CRYPTORASTAS'] },
  17: { id: 'y223kN4', bpm: 118, mood: 'Easygoing', titulo: "I'm Just a Chill Guy", artista: 'Taylor Youth', murais: ['CHILL GUY', 'TAYLOR YOUTH', 'TRANQUILO', 'MADRUGADA', 'CRYPTORASTAS'] },
  18: { id: 'OPObmBQ', bpm: 160, mood: 'Energizing', titulo: 'Femina Ganja Riddim', artista: 'Digitaldubs', murais: ['FEMINA', 'GANJA', 'RIDDIM', 'SIÃO', 'CRYPTORASTAS'] },
  19: { id: 'r79dAz', bpm: 132, mood: 'Energizing', titulo: 'Slim Ting Riddim (mix 1)', artista: 'Digitaldubs', murais: ['SLIM TING', 'RIDDIM', 'SOBRECARGA', 'DIGITALDUBS', 'CRYPTORASTAS'] },
  20: { id: 'yyaG1mE', bpm: 118, mood: 'Easygoing', titulo: 'Sorry Man (Chill Guy Riddim)', artista: 'DonTuran', murais: ['SORRY MAN', 'DONTURAN', 'CHILL GUY', 'ZION', 'CRYPTORASTAS'] },
  bonus: { id: 'AKQmk', bpm: 144, mood: 'Romantic', titulo: 'All Time High (ATH)', artista: 'Tuff Like Iron ft. Pukupu', murais: ['ALL TIME HIGH', 'ATH', 'TUFF LIKE IRON', 'PUKUPU', 'ALTO DOURADO'] },
};
