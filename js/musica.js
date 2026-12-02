// Trilha do jogo: playlist "CryptoRastas Family" (Digitaldubs) no Audius, tocada pelo mixer do jogo
// (mudo, pausa e volume continuam valendo). Se o Audius não responder, o jogo volta para a música
// gerada em tempo real (audio.js). Forçar a música gerada: ?musica=gerada
//
// Menu: o tema oficial ("Welcome the Crypto"). Cada fase tem a sua faixa (js/levels/musicas.js),
// tocando em repetição. Se a faixa da fase sumir da playlist, entra outra ao acaso.
const API = 'https://api.audius.co/v1';
const APP = 'RASTAX';
const PLAYLIST = { handle: 'digitaldubs', slug: 'cryptorastas-family-playlist' };
const THEME_TITLE = /welcome the crypto/i;
const CACHE = 'rastax.audius.v1';
const FADE = 1.6; // segundos de crossfade

async function getJSON(url) {
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('Audius HTTP ' + r.status);
  return r.json();
}

// lista de faixas tocáveis (guardada na sessão para não perguntar de novo a cada carregamento)
async function loadPlaylist() {
  try { const c = JSON.parse(sessionStorage.getItem(CACHE) || 'null'); if (c && c.length) return c; } catch { /* sem storage */ }
  const pl = await getJSON(`${API}/playlists/by_permalink/${PLAYLIST.handle}/${PLAYLIST.slug}?app_name=${APP}`);
  const id = pl.data?.[0]?.id;
  if (!id) throw new Error('playlist não encontrada');
  const tr = await getJSON(`${API}/playlists/${id}/tracks?app_name=${APP}`);
  const list = (tr.data || [])
    .filter((t) => t.is_streamable !== false && !t.is_stream_gated && t.access?.stream !== false)
    .map((t) => ({ id: t.id, title: String(t.title || '').trim(), artist: t.user?.name || '', url: `https://audius.co${t.permalink || ''}` }));
  if (!list.length) throw new Error('playlist vazia');
  try { sessionStorage.setItem(CACHE, JSON.stringify(list)); } catch { /* ok */ }
  return list;
}

export class AudiusMusic {
  constructor(ctx, out) {
    this.ctx = ctx; this.out = out;
    this.active = false;     // tocando pelo Audius
    this.failed = false;     // desistiu: o jogo usa a música gerada
    this.mode = 'menu';
    this.song = null;        // id da faixa da fase (Audius)
    this.decks = [this.makeDeck(), this.makeDeck()];
    this.cur = null;
    this.errors = 0;
    this.onActive = () => {};
    this.onFail = () => {};
    this.onTrack = () => {};
    this.ready = loadPlaylist().then((list) => {
      this.byId = new Map(list.map((t) => [t.id, t]));
      this.theme = list.find((t) => THEME_TITLE.test(t.title)) || list[0];
      this.pool = list.filter((t) => t !== this.theme);
      if (!this.pool.length) this.pool = [this.theme];
      this.bag = [];
      this.play(this.pick());
    }).catch((e) => this.fail(e));
  }

  makeDeck() {
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    el.loop = true; // a faixa da fase (ou o tema do menu) repete até trocar
    const src = this.ctx.createMediaElementSource(el);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain); gain.connect(this.out);
    const deck = { el, gain, track: null };
    el.addEventListener('error', () => { if (deck === this.cur) this.trackError(); });
    return deck;
  }

  // menu: tema · fase: a faixa dela (ou, se não existir mais, uma da sacola embaralhada)
  pick() {
    if (this.mode === 'menu') return this.theme;
    const own = this.song && this.byId.get(this.song);
    if (own) return own;
    if (!this.bag.length) {
      this.bag = this.pool.slice();
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return this.bag.pop();
  }

  play(track) {
    if (this.failed || !track) return;
    const t = this.ctx.currentTime;
    const old = this.cur;
    const deck = this.decks[0] === old ? this.decks[1] : this.decks[0];
    this.cur = deck;
    deck.track = track;
    deck.el.src = `${API}/tracks/${track.id}/stream?app_name=${APP}`;
    deck.gain.gain.cancelScheduledValues(t);
    deck.gain.gain.setValueAtTime(0, t);
    const p = deck.el.play();
    if (p && p.catch) p.catch((e) => { if (e.name !== 'AbortError' && deck === this.cur) this.trackError(); });
    deck.el.addEventListener('playing', () => {
      if (deck !== this.cur || deck.track !== track) return;
      const now = this.ctx.currentTime;
      deck.gain.gain.setTargetAtTime(1, now, FADE / 4);
      this.errors = 0;
      if (!this.active) { this.active = true; this.onActive(); }
      this.onTrack(track);
    }, { once: true });
    if (old && old.track) {
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.linearRampToValueAtTime(0, t + FADE);
      const el = old.el;
      setTimeout(() => { if (old !== this.cur) { el.pause(); el.removeAttribute('src'); el.load(); old.track = null; } }, FADE * 1000 + 200);
    }
  }

  trackError() {
    this.errors++;
    if (this.errors >= 3) { this.fail(new Error('faixas não carregam')); return; }
    this.play(this.pick());
  }

  fail(e) {
    if (this.failed) return;
    console.warn('[música] Audius indisponível, usando a trilha gerada:', e && e.message);
    this.failed = true;
    const wasActive = this.active;
    this.active = false;
    for (const d of this.decks) { try { d.el.pause(); d.gain.gain.value = 0; } catch { /* ok */ } }
    this.onFail(wasActive);
  }

  // troca de trilha: menu ou a faixa da fase (song = id no Audius)
  setMode(mode, song = null) {
    this.mode = mode;
    this.song = song;
    if (this.failed || !this.theme) return;
    const next = this.pick();
    if (this.cur && this.cur.track === next) return; // já está tocando
    this.play(next);
  }

  // ctx suspenso (pausa / aba escondida): os elementos <audio> também param
  pause(p) {
    if (this.failed) return;
    for (const d of this.decks) {
      if (!d.track) continue;
      if (p) d.el.pause();
      else if (d === this.cur) { const r = d.el.play(); if (r && r.catch) r.catch(() => {}); }
    }
  }
}
